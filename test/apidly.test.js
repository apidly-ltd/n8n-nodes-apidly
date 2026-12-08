'use strict';
// Offline unit tests: every HTTP call goes to a mock, nothing reaches the network.
// Run with `npm test` (builds first, then runs `node --test test/`).

const test = require('node:test');
const assert = require('node:assert/strict');

const { Apidly } = require('../dist/nodes/Apidly/Apidly.node.js');
const { ApidlyApi } = require('../dist/credentials/ApidlyApi.credentials.js');

/**
 * Builds a fake IExecuteFunctions.
 * @param {Record<string, unknown>} params node parameters (same for every item)
 * @param {(opts: any) => unknown} respond answers one request
 */
function makeContext(params, respond, { items = 1, continueOnFail = false } = {}) {
	const calls = [];
	const ctx = {
		calls,
		getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
		getNodeParameter: (name, _i, fallback) =>
			Object.prototype.hasOwnProperty.call(params, name) ? params[name] : fallback,
		getNode: () => ({
			id: 'n1',
			name: 'Apidly',
			type: 'n8n-nodes-apidly.apidly',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		continueOnFail: () => continueOnFail,
		getCredentials: async () => ({ apiKey: 'apc_live_test', baseUrl: 'https://api.test/api/v1/' }),
		helpers: {
			httpRequestWithAuthentication: async function (credentialType, opts) {
				assert.equal(credentialType, 'apidlyApi');
				calls.push(opts);
				return respond(opts, calls.length);
			},
		},
	};
	return ctx;
}

const run = (ctx) => new Apidly().execute.call(ctx);

test('credentials send a Bearer key and test against GET /me', () => {
	const cred = new ApidlyApi();
	assert.equal(cred.name, 'apidlyApi');
	assert.equal(
		cred.authenticate.properties.headers.Authorization,
		'=Bearer {{$credentials.apiKey}}',
	);
	assert.equal(cred.test.request.url, '/me');
	assert.equal(
		cred.properties.find((p) => p.name === 'baseUrl').default,
		'https://apidly.com/api/v1',
	);
});

test('GPU: get many follows the cursor and honours the limit', async () => {
	const ctx = makeContext(
		{ resource: 'gpu', operation: 'getAll', returnAll: false, limit: 3 },
		(opts, n) =>
			n === 1
				? { gpus: [{ gpuModel: 'A' }, { gpuModel: 'B' }], nextCursor: 'c2' }
				: { gpus: [{ gpuModel: 'C' }, { gpuModel: 'D' }], nextCursor: 'c3' },
	);
	const [out] = await run(ctx);
	assert.deepEqual(
		out.map((o) => o.json.gpuModel),
		['A', 'B', 'C'],
	);
	assert.equal(ctx.calls[0].baseURL, 'https://api.test/api/v1');
	assert.equal(ctx.calls[0].url, '/gpus');
	assert.equal(ctx.calls[0].qs.limit, 3);
	assert.equal(ctx.calls[1].qs.cursor, 'c2');
	assert.equal(ctx.calls[1].qs.limit, 1);
});

test('GPU: list plans passes filters and drops empty ones', async () => {
	const ctx = makeContext(
		{
			resource: 'gpu',
			operation: 'listPlans',
			returnAll: true,
			filters: { gpu: 'RTX 4090', minVramGb: 24, region: '' },
		},
		() => ({ plans: [{ id: 'pln_1' }], nextCursor: null }),
	);
	const [out] = await run(ctx);
	assert.equal(out[0].json.id, 'pln_1');
	assert.equal(ctx.calls[0].url, '/plans');
	assert.deepEqual(ctx.calls[0].qs, { gpu: 'RTX 4090', minVramGb: 24, limit: 200 });
});

const launchParams = {
	resource: 'server',
	planId: 'pln_1',
	templateId: 'tpl_1',
	label: 'job',
	diskGb: 100,
	spendCapUsd: 12.345,
	maxRuntimeHours: 3,
	additionalFields: {
		tags: 'a, b',
		sshKeyIds: 'key_1',
		idempotencyKey: 'idem-1',
		env: { variable: [{ name: 'MODEL_ID', value: 'x' }] },
	},
};

test('Server: get quote is a dry run carrying the guards', async () => {
	const ctx = makeContext({ ...launchParams, operation: 'getQuote' }, () => ({
		dryRun: true,
		quote: { totalHourlyUsd: '0.354000', blockers: [] },
	}));
	const [out] = await run(ctx);
	assert.equal(out[0].json.quote.totalHourlyUsd, '0.354000');
	const req = ctx.calls[0];
	assert.equal(req.method, 'POST');
	assert.equal(req.url, '/servers');
	assert.deepEqual(req.qs, { dryRun: '1' });
	assert.deepEqual(req.body.automation, { spendCapCents: 1235, maxRuntimeHours: 3 });
	assert.deepEqual(req.body.tags, ['a', 'b']);
	assert.deepEqual(req.body.sshKeyIds, ['key_1']);
	assert.deepEqual(req.body.env, { MODEL_ID: 'x' });
	assert.equal(req.headers['Idempotency-Key'], 'idem-1');
});

test('Server: launch sends spend cap and max runtime, no dry run', async () => {
	const ctx = makeContext({ ...launchParams, operation: 'create' }, () => ({
		deployment: { id: 'dep_1' },
		server: { id: 'ins_1' },
	}));
	const [out] = await run(ctx);
	assert.equal(out[0].json.server.id, 'ins_1');
	assert.equal(ctx.calls[0].qs, undefined);
	assert.deepEqual(ctx.calls[0].body.automation, { spendCapCents: 1235, maxRuntimeHours: 3 });
	assert.equal(ctx.calls[0].body.planId, 'pln_1');
});

for (const [name, override, pattern] of [
	['missing spend cap', { spendCapUsd: '' }, /Spend Cap/],
	['spend cap under 0.10', { spendCapUsd: 0.04 }, /Spend Cap/],
	['missing max runtime', { maxRuntimeHours: undefined }, /Max Runtime/],
	['max runtime under 15 minutes', { maxRuntimeHours: 0.1 }, /Max Runtime/],
	['max runtime over 2160 hours', { maxRuntimeHours: 5000 }, /Max Runtime/],
]) {
	test(`Server: launch refuses ${name} before any request`, async () => {
		const params = { ...launchParams, operation: 'create', ...override };
		if (override.maxRuntimeHours === undefined && 'maxRuntimeHours' in override) {
			delete params.maxRuntimeHours;
		}
		const ctx = makeContext(params, () => assert.fail('no request expected'));
		await assert.rejects(run(ctx), pattern);
		assert.equal(ctx.calls.length, 0);
	});
}

test('Server: start sets automation first, then starts', async () => {
	const ctx = makeContext(
		{
			resource: 'server',
			operation: 'start',
			serverId: 'ins_1',
			spendCapUsd: 5,
			maxRuntimeHours: 1,
		},
		(opts) =>
			opts.method === 'PUT'
				? { rules: { spendCapCents: 500 } }
				: { server: { id: 'ins_1', status: 'starting' } },
	);
	const [out] = await run(ctx);
	assert.equal(ctx.calls.length, 2);
	assert.equal(ctx.calls[0].method, 'PUT');
	assert.equal(ctx.calls[0].url, '/servers/ins_1/automation');
	assert.deepEqual(ctx.calls[0].body, { spendCapCents: 500, maxRuntimeHours: 1 });
	assert.equal(ctx.calls[1].method, 'POST');
	assert.equal(ctx.calls[1].url, '/servers/ins_1/start');
	assert.equal(out[0].json.server.status, 'starting');
	assert.equal(out[0].json.automation.rules.spendCapCents, 500);
});

test('Server: start does not start when setting the guards fails', async () => {
	const ctx = makeContext(
		{
			resource: 'server',
			operation: 'start',
			serverId: 'ins_1',
			spendCapUsd: 5,
			maxRuntimeHours: 1,
		},
		() => {
			const err = new Error('Request failed with status code 403');
			err.response = {
				status: 403,
				body: { error: { code: 'forbidden', message: 'Missing automation.manage' } },
			};
			throw err;
		},
	);
	await assert.rejects(run(ctx), /Missing automation\.manage \(forbidden\)/);
	assert.equal(ctx.calls.length, 1);
});

test('Server: start without guards is refused', async () => {
	const ctx = makeContext({ resource: 'server', operation: 'start', serverId: 'ins_1' }, () =>
		assert.fail('no request expected'),
	);
	await assert.rejects(run(ctx), /Spend Cap/);
});

test('Server: stop, get and delete (with force) hit the right paths', async () => {
	for (const [operation, extra, method, url, qs] of [
		['stop', {}, 'POST', '/servers/ins_9/stop', undefined],
		['get', {}, 'GET', '/servers/ins_9', undefined],
		['delete', { force: true }, 'DELETE', '/servers/ins_9', { force: 'true' }],
		['delete', { force: false }, 'DELETE', '/servers/ins_9', undefined],
	]) {
		const ctx = makeContext({ resource: 'server', operation, serverId: 'ins_9', ...extra }, () => ({
			server: { id: 'ins_9' },
		}));
		await run(ctx);
		assert.equal(ctx.calls[0].method, method);
		assert.equal(ctx.calls[0].url, url);
		assert.deepEqual(ctx.calls[0].qs, qs);
	}
});

test('Server: get many returns one item per server with filters', async () => {
	const ctx = makeContext(
		{ resource: 'server', operation: 'getAll', returnAll: true, filters: { status: 'running' } },
		() => ({ servers: [{ id: 'ins_1' }, { id: 'ins_2' }], nextCursor: null }),
	);
	const [out] = await run(ctx);
	assert.equal(out.length, 2);
	assert.equal(ctx.calls[0].qs.status, 'running');
});

const chatAnswer = {
	id: 'chatcmpl-1',
	model: 'my-model',
	choices: [{ index: 0, message: { role: 'assistant', content: 'Hello!' }, finish_reason: 'stop' }],
	usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
};

test('Endpoint: chat posts to the OpenAI-compatible path and simplifies', async () => {
	const ctx = makeContext(
		{
			resource: 'endpoint',
			operation: 'chat',
			endpointId: 'epn_1',
			model: 'my-model',
			messages: {
				message: [
					{ role: 'system', content: 'Be brief.' },
					{ role: 'user', content: 'Hi' },
					{ role: 'user', content: '' },
				],
			},
			options: { temperature: 0.2 },
			simplify: true,
		},
		() => chatAnswer,
	);
	const [out] = await run(ctx);
	const req = ctx.calls[0];
	assert.equal(req.url, '/endpoints/epn_1/openai/v1/chat/completions');
	assert.equal(req.body.stream, false);
	assert.equal(req.body.model, 'my-model');
	assert.equal(req.body.temperature, 0.2);
	assert.equal(req.body.messages.length, 2);
	assert.deepEqual(out[0].json, {
		content: 'Hello!',
		finishReason: 'stop',
		model: 'my-model',
		usage: chatAnswer.usage,
	});
});

test('Endpoint: chat returns the full answer when simplify is off', async () => {
	const ctx = makeContext(
		{
			resource: 'endpoint',
			operation: 'chat',
			endpointId: 'epn_1',
			messages: { message: [{ role: 'user', content: 'Hi' }] },
			simplify: false,
		},
		() => chatAnswer,
	);
	const [out] = await run(ctx);
	assert.equal(out[0].json.id, 'chatcmpl-1');
	assert.equal('model' in ctx.calls[0].body, false);
});

test('Endpoint: chat without content is refused', async () => {
	const ctx = makeContext(
		{ resource: 'endpoint', operation: 'chat', endpointId: 'epn_1', messages: { message: [] } },
		() => assert.fail('no request expected'),
	);
	await assert.rejects(run(ctx), /at least one message/);
});

test('continueOnFail turns an API error into an item per input', async () => {
	const ctx = makeContext(
		{ resource: 'server', operation: 'get', serverId: 'ins_x' },
		() => {
			const err = new Error('Request failed with status code 404');
			err.response = {
				status: 404,
				body: { error: { code: 'not_found', message: 'Server not found' } },
			};
			throw err;
		},
		{ items: 2, continueOnFail: true },
	);
	const [out] = await run(ctx);
	assert.equal(out.length, 2);
	assert.match(out[0].json.error, /Server not found/);
	assert.deepEqual(out[1].pairedItem, { item: 1 });
});

test('load options list available plans with their price', async () => {
	const node = new Apidly();
	const ctx = makeContext({}, () => ({
		plans: [{ id: 'pln_1', name: '1x RTX 4090', hourlyPriceUsd: '0.340000' }],
		nextCursor: null,
	}));
	const options = await node.methods.loadOptions.getPlans.call(ctx);
	assert.deepEqual(options, [{ name: '1x RTX 4090 (0.340000 USD/h)', value: 'pln_1' }]);
	assert.equal(ctx.calls[0].qs.availability, 'available');
});

test('node description: every launch and start exposes required guards', () => {
	const { properties } = new Apidly().description;
	for (const name of ['spendCapUsd', 'maxRuntimeHours']) {
		const prop = properties.find((p) => p.name === name);
		assert.equal(prop.required, true);
		assert.deepEqual(prop.displayOptions.show.operation.sort(), [
			'create',
			'getQuote',
			'restart',
			'setAutomation',
			'start',
		]);
	}
});

test('Server: restart also sets the guards first', async () => {
	const ctx = makeContext(
		{
			resource: 'server',
			operation: 'restart',
			serverId: 'ins_1',
			spendCapUsd: 2,
			maxRuntimeHours: 0.5,
		},
		() => ({ server: { id: 'ins_1' } }),
	);
	await run(ctx);
	assert.equal(ctx.calls[0].url, '/servers/ins_1/automation');
	assert.deepEqual(ctx.calls[0].body, { spendCapCents: 200, maxRuntimeHours: 0.5 });
	assert.equal(ctx.calls[1].url, '/servers/ins_1/restart');
});

test('Budget: get status reads /budget/status', async () => {
	const ctx = makeContext({ resource: 'budget', operation: 'getStatus' }, () => ({
		status: { level: 'ok', percent: 12 },
	}));
	const [out] = await run(ctx);
	assert.equal(ctx.calls[0].method, 'GET');
	assert.equal(ctx.calls[0].url, '/budget/status');
	assert.equal(out[0].json.status.level, 'ok');
});

test('Server: get automation reads the rules', async () => {
	const ctx = makeContext(
		{ resource: 'server', operation: 'getAutomation', serverId: 'ins_1' },
		() => ({
			rules: { spendCapCents: 500, maxRuntimeHours: 2 },
			nextStopAt: null,
			nextStartAt: null,
		}),
	);
	const [out] = await run(ctx);
	assert.equal(ctx.calls[0].method, 'GET');
	assert.equal(ctx.calls[0].url, '/servers/ins_1/automation');
	assert.equal(out[0].json.rules.spendCapCents, 500);
});

test('Server: set automation sends the guards and an optional idle rule, without starting', async () => {
	const ctx = makeContext(
		{
			resource: 'server',
			operation: 'setAutomation',
			serverId: 'ins_1',
			spendCapUsd: 3,
			maxRuntimeHours: 4,
			idleRule: { thresholdPct: 5, minutes: 30 },
		},
		() => ({ rules: {} }),
	);
	await run(ctx);
	assert.equal(ctx.calls.length, 1);
	assert.equal(ctx.calls[0].method, 'PUT');
	assert.equal(ctx.calls[0].url, '/servers/ins_1/automation');
	assert.deepEqual(ctx.calls[0].body, {
		spendCapCents: 300,
		maxRuntimeHours: 4,
		idle: { thresholdPct: 5, minutes: 30 },
	});
});

test('Server: set automation refuses a missing cap or a half idle rule', async () => {
	const noCap = makeContext(
		{
			resource: 'server',
			operation: 'setAutomation',
			serverId: 'ins_1',
			spendCapUsd: '',
			maxRuntimeHours: 2,
		},
		() => ({}),
	);
	await assert.rejects(run(noCap), /Spend Cap/);
	assert.equal(noCap.calls.length, 0);
	const half = makeContext(
		{
			resource: 'server',
			operation: 'setAutomation',
			serverId: 'ins_1',
			spendCapUsd: 1,
			maxRuntimeHours: 2,
			idleRule: { minutes: 30 },
		},
		() => ({}),
	);
	await assert.rejects(run(half), /Idle Rule needs both/);
	assert.equal(half.calls.length, 0);
});

test('Server: wait until running polls until the status is running', async () => {
	const statuses = ['starting', 'starting', 'running'];
	const ctx = makeContext(
		{
			resource: 'server',
			operation: 'waitUntilRunning',
			serverId: 'ins_1',
			timeoutSeconds: 60,
			pollIntervalSeconds: 0.01,
		},
		(_o, n) => ({ server: { id: 'ins_1', status: statuses[n - 1] } }),
	);
	const [out] = await run(ctx);
	assert.equal(ctx.calls.length, 3);
	assert.equal(ctx.calls[0].url, '/servers/ins_1');
	assert.equal(out[0].json.server.status, 'running');
});

test('Server: wait until running fails on an error status and on timeout', async () => {
	const failed = makeContext(
		{
			resource: 'server',
			operation: 'waitUntilRunning',
			serverId: 'ins_1',
			pollIntervalSeconds: 0.01,
		},
		() => ({ server: { status: 'error' } }),
	);
	await assert.rejects(run(failed), /Server is error/);
	assert.equal(failed.calls.length, 1);
	const slow = makeContext(
		{
			resource: 'server',
			operation: 'waitUntilRunning',
			serverId: 'ins_1',
			timeoutSeconds: 0.05,
			pollIntervalSeconds: 0.02,
		},
		() => ({ server: { status: 'provisioning' } }),
	);
	await assert.rejects(run(slow), /still provisioning/);
});

test('Account: get reads /me (organization, key and balance)', async () => {
	const ctx = makeContext({ resource: 'account', operation: 'get' }, () => ({
		org: { id: 'org_1' },
		key: { scope: 'servers' },
		balance: { state: 'ok' },
	}));
	const [out] = await run(ctx);
	assert.equal(ctx.calls[0].method, 'GET');
	assert.equal(ctx.calls[0].url, '/me');
	assert.equal(out[0].json.key.scope, 'servers');
});
