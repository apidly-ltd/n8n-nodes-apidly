import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

import {
	accountOperations,
	budgetOperations,
	endpointFields,
	endpointOperations,
	gpuFields,
	gpuOperations,
	serverAutomationFields,
	serverFields,
	serverOperations,
} from './descriptions';
import {
	apidlyApiRequest,
	apidlyApiRequestAllItems,
	buildGuards,
	splitList,
} from './GenericFunctions';

/*
 * Programmatic style: launching and starting a server are guarded (spend cap and
 * maximum runtime are validated before any request, and Start sets the automation
 * rules before it starts the server), which needs more than one request per item.
 */
export class Apidly implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Apidly',
		name: 'apidly',
		icon: { light: 'file:apidly.svg', dark: 'file:apidly.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Price and launch GPU servers with a spend cap, and call serverless endpoints on Apidly',
		defaults: { name: 'Apidly' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'apidlyApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Budget', value: 'budget' },
					{ name: 'Endpoint', value: 'endpoint' },
					{ name: 'GPU', value: 'gpu' },
					{ name: 'Server', value: 'server' },
				],
				default: 'server',
			},
			...gpuOperations,
			...gpuFields,
			...serverOperations,
			...serverFields,
			...serverAutomationFields,
			...endpointOperations,
			...endpointFields,
			...budgetOperations,
			...accountOperations,
		],
	};

	methods = {
		loadOptions: {
			async getPlans(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const plans = await apidlyApiRequestAllItems.call(
					this,
					'plans',
					'/plans',
					{ availability: 'available' },
					200,
				);
				return plans.map((p) => ({
					name: `${p.name ?? p.slug ?? p.id} (${p.hourlyPriceUsd ?? '?'} USD/h)`,
					value: p.id as string,
				}));
			},
			async getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const templates = await apidlyApiRequestAllItems.call(
					this,
					'templates',
					'/templates',
					{},
					200,
				);
				return templates.map((t) => ({
					name: String(t.name ?? t.slug ?? t.id),
					value: t.id as string,
				}));
			},
			async getEndpoints(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const endpoints = await apidlyApiRequestAllItems.call(
					this,
					'endpoints',
					'/endpoints',
					{},
					200,
				);
				return endpoints.map((e) => ({
					name: String(e.name ?? e.id),
					value: e.id as string,
				}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let result: IDataObject | IDataObject[];

				if (resource === 'gpu') {
					result = await listResource.call(
						this,
						i,
						operation === 'listPlans' ? 'plans' : 'gpus',
						operation === 'listPlans' ? '/plans' : '/gpus',
						operation === 'listPlans'
							? cleanQuery(this.getNodeParameter('filters', i, {}) as IDataObject)
							: {},
					);
				} else if (resource === 'server') {
					result = await executeServer.call(this, operation, i);
				} else if (resource === 'budget') {
					result = await apidlyApiRequest.call(this, 'GET', '/budget/status');
				} else if (resource === 'account') {
					result = await apidlyApiRequest.call(this, 'GET', '/me');
				} else if (resource === 'endpoint') {
					result = await executeEndpoint.call(this, operation, i);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, {
						itemIndex: i,
					});
				}

				const list = Array.isArray(result) ? result : [result];
				for (const json of list) returnData.push({ json, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both constructors hand back an error that is already of their type.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

async function listResource(
	this: IExecuteFunctions,
	i: number,
	key: string,
	path: string,
	qs: IDataObject,
): Promise<IDataObject[]> {
	const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
	const limit = returnAll ? undefined : (this.getNodeParameter('limit', i, 50) as number);
	return apidlyApiRequestAllItems.call(this, key, path, qs, limit);
}

function cleanQuery(filters: IDataObject): IDataObject {
	const qs: IDataObject = {};
	for (const [k, v] of Object.entries(filters)) {
		if (v !== '' && v !== undefined && v !== null) qs[k] = v;
	}
	return qs;
}

function serverPath(this: IExecuteFunctions, i: number, suffix = ''): string {
	const id = String(this.getNodeParameter('serverId', i)).trim();
	if (!id) {
		throw new NodeOperationError(this.getNode(), 'Server ID is required', { itemIndex: i });
	}
	return `/servers/${encodeURIComponent(id)}${suffix}`;
}

async function executeServer(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	switch (operation) {
		case 'create':
		case 'getQuote': {
			const guards = buildGuards.call(
				this,
				this.getNodeParameter('spendCapUsd', i, ''),
				this.getNodeParameter('maxRuntimeHours', i, ''),
				i,
			);
			const extra = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
			const body: IDataObject = {
				planId: this.getNodeParameter('planId', i) as string,
				templateId: this.getNodeParameter('templateId', i) as string,
				label: this.getNodeParameter('label', i) as string,
				diskGb: this.getNodeParameter('diskGb', i) as number,
				automation: guards,
			};
			if (extra.pricing) body.pricing = extra.pricing;
			if (extra.shownHourlyMicros) body.shownHourlyMicros = String(extra.shownHourlyMicros);
			if (extra.sshKeyIds) body.sshKeyIds = splitList(extra.sshKeyIds);
			if (extra.tags) body.tags = splitList(extra.tags);
			const vars = ((extra.env as IDataObject | undefined)?.variable ?? []) as IDataObject[];
			if (vars.length > 0) {
				body.env = Object.fromEntries(
					vars.filter((v) => v.name).map((v) => [String(v.name), String(v.value ?? '')]),
				);
			}
			const headers = extra.idempotencyKey
				? { 'Idempotency-Key': String(extra.idempotencyKey) }
				: undefined;
			const qs = operation === 'getQuote' ? { dryRun: '1' } : undefined;
			return apidlyApiRequest.call(this, 'POST', '/servers', body, qs, headers);
		}
		case 'restart':
		case 'start': {
			const guards = buildGuards.call(
				this,
				this.getNodeParameter('spendCapUsd', i, ''),
				this.getNodeParameter('maxRuntimeHours', i, ''),
				i,
			);
			// Set the guards first: if this fails, nothing was started.
			const automation = await apidlyApiRequest.call(
				this,
				'PUT',
				serverPath.call(this, i, '/automation'),
				guards,
			);
			const started = await apidlyApiRequest.call(
				this,
				'POST',
				serverPath.call(this, i, `/${operation}`),
			);
			return { ...started, automation };
		}
		case 'getAutomation':
			return apidlyApiRequest.call(this, 'GET', serverPath.call(this, i, '/automation'));
		case 'setAutomation': {
			const body: IDataObject = {
				...buildGuards.call(
					this,
					this.getNodeParameter('spendCapUsd', i, ''),
					this.getNodeParameter('maxRuntimeHours', i, ''),
					i,
				),
			};
			const idle = this.getNodeParameter('idleRule', i, {}) as IDataObject;
			if (idle.thresholdPct !== undefined || idle.minutes !== undefined) {
				if (idle.thresholdPct === undefined || idle.minutes === undefined) {
					throw new NodeOperationError(
						this.getNode(),
						'Idle Rule needs both GPU Load Below (%) and For (Minutes)',
						{ itemIndex: i },
					);
				}
				body.idle = { thresholdPct: Number(idle.thresholdPct), minutes: Number(idle.minutes) };
			}
			return apidlyApiRequest.call(this, 'PUT', serverPath.call(this, i, '/automation'), body);
		}
		case 'waitUntilRunning':
			return waitUntilRunning.call(this, i);
		case 'stop':
			return apidlyApiRequest.call(this, 'POST', serverPath.call(this, i, '/stop'));
		case 'delete': {
			const force = this.getNodeParameter('force', i, false) as boolean;
			return apidlyApiRequest.call(
				this,
				'DELETE',
				serverPath.call(this, i),
				undefined,
				force ? { force: 'true' } : undefined,
			);
		}
		case 'get':
			return apidlyApiRequest.call(this, 'GET', serverPath.call(this, i));
		case 'getAll':
			return listResource.call(
				this,
				i,
				'servers',
				'/servers',
				cleanQuery(this.getNodeParameter('filters', i, {}) as IDataObject),
			);
		default:
			throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
				itemIndex: i,
			});
	}
}

async function executeEndpoint(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getAll') {
		return listResource.call(this, i, 'endpoints', '/endpoints', {});
	}
	if (operation !== 'chat') {
		throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
			itemIndex: i,
		});
	}

	const endpointId = String(this.getNodeParameter('endpointId', i)).trim();
	if (!endpointId) {
		throw new NodeOperationError(this.getNode(), 'Endpoint is required', { itemIndex: i });
	}
	const messages = (
		((this.getNodeParameter('messages', i, {}) as IDataObject).message ?? []) as IDataObject[]
	)
		.filter((m) => String(m.content ?? '').length > 0)
		.map((m) => ({ role: String(m.role ?? 'user'), content: String(m.content) }));
	if (messages.length === 0) {
		throw new NodeOperationError(this.getNode(), 'Add at least one message with content', {
			itemIndex: i,
		});
	}

	const model = String(this.getNodeParameter('model', i, '')).trim();
	const options = this.getNodeParameter('options', i, {}) as IDataObject;
	const body: IDataObject = { ...options, messages, stream: false };
	if (model) body.model = model;

	const answer = await apidlyApiRequest.call(
		this,
		'POST',
		`/endpoints/${encodeURIComponent(endpointId)}/openai/v1/chat/completions`,
		body,
	);

	if (!(this.getNodeParameter('simplify', i, true) as boolean)) return answer;
	const choice = ((answer.choices as IDataObject[] | undefined) ?? [])[0] ?? {};
	const message = (choice.message as IDataObject | undefined) ?? {};
	return {
		content: message.content ?? null,
		finishReason: choice.finish_reason ?? null,
		model: answer.model ?? null,
		usage: answer.usage ?? null,
	};
}

/**
 * Statuses that end the wait with an error. `stopped` is not one of them: right after a
 * Start call the server can still report it for a moment, so it keeps polling until the timeout.
 */
const TERMINAL_STATUSES = ['error', 'suspended', 'destroyed'];

/** Polls GET /servers/{id} until `running`; fails on a terminal status or at the timeout. */
async function waitUntilRunning(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const path = serverPath.call(this, i);
	const timeoutMs = Number(this.getNodeParameter('timeoutSeconds', i, 600)) * 1000;
	const intervalMs = Math.max(
		10,
		Number(this.getNodeParameter('pollIntervalSeconds', i, 5)) * 1000,
	);
	const started = Date.now();
	for (;;) {
		const answer = await apidlyApiRequest.call(this, 'GET', path);
		const server = (answer.server as IDataObject | undefined) ?? answer;
		const status = String(server.status ?? '');
		if (status === 'running') return answer;
		if (TERMINAL_STATUSES.includes(status)) {
			throw new NodeOperationError(
				this.getNode(),
				`Server is ${status}, it will not become running by itself`,
				{ itemIndex: i },
			);
		}
		if (Date.now() - started + intervalMs > timeoutMs) {
			throw new NodeOperationError(
				this.getNode(),
				`Server is still ${status || 'not running'} after ${Math.round(timeoutMs / 1000)} seconds`,
				{ itemIndex: i },
			);
		}
		await sleep(intervalMs);
	}
}
