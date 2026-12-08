import type { INodeProperties } from 'n8n-workflow';

/* -------------------------------------------------------------------------- */
/*                                    GPU                                     */
/* -------------------------------------------------------------------------- */

export const gpuOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['gpu'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get GPU models with their lowest hourly price and availability',
				action: 'Get many GPU models',
			},
			{
				name: 'List Plans',
				value: 'listPlans',
				description: 'Server plans (GPU, memory, price) you can launch',
				action: 'List plans',
			},
		],
		default: 'getAll',
	},
];

export const gpuFields: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: { show: { resource: ['gpu'] } },
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: { resource: ['gpu'], returnAll: [false] } },
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		displayOptions: { show: { resource: ['gpu'], operation: ['listPlans'] } },
		default: {},
		options: [
			{
				displayName: 'Availability',
				name: 'availability',
				type: 'string',
				default: 'available',
				description: 'Only plans with this availability, for example "available"',
			},
			{
				displayName: 'GPU Model',
				name: 'gpu',
				type: 'string',
				default: '',
				placeholder: 'RTX 4090',
			},
			{
				displayName: 'Max Hourly Price (USD)',
				name: 'maxPriceUsd',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 4 },
				default: 1,
			},
			{
				displayName: 'Min GPU Memory (GB)',
				name: 'minVramGb',
				type: 'number',
				typeOptions: { minValue: 0 },
				default: 24,
			},
			{
				displayName: 'Min GPUs',
				name: 'minGpus',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
			},
			{
				displayName: 'Region',
				name: 'region',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Sort',
				name: 'sort',
				type: 'string',
				default: '',
				placeholder: 'price',
			},
		],
	},
];

/* -------------------------------------------------------------------------- */
/*                                   Server                                   */
/* -------------------------------------------------------------------------- */

export const serverOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['server'] } },
		options: [
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a server and its disk',
				action: 'Delete a server',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get one server',
				action: 'Get a server',
			},
			{
				name: 'Get Automation',
				value: 'getAutomation',
				description: "Read a server's spend cap, maximum runtime and other automatic rules",
				action: 'Get the automation rules of a server',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List your servers, newest first',
				action: 'Get many servers',
			},
			{
				name: 'Get Quote',
				value: 'getQuote',
				description: 'Price a launch without creating or charging anything (dry run of Launch)',
				action: 'Get a quote for a server',
			},
			{
				name: 'Launch',
				value: 'create',
				description: 'Launch a new server with a spend cap and a maximum runtime',
				action: 'Launch a server',
			},
			{
				name: 'Restart',
				value: 'restart',
				description: 'Restart a server after setting its spend cap and maximum runtime',
				action: 'Restart a server',
			},
			{
				name: 'Set Automation',
				value: 'setAutomation',
				description: "Set a server's spend cap and maximum runtime (and optionally an idle rule)",
				action: 'Set the automation rules of a server',
			},
			{
				name: 'Start',
				value: 'start',
				description: 'Start a stopped server after setting its spend cap and maximum runtime',
				action: 'Start a server',
			},
			{
				name: 'Stop',
				value: 'stop',
				description: 'Stop a running server (the disk is kept and still billed)',
				action: 'Stop a server',
			},
			{
				name: 'Wait Until Running',
				value: 'waitUntilRunning',
				description: 'Poll a server until it is running, fails, or the time runs out',
				action: 'Wait until a server is running',
			},
		],
		default: 'getQuote',
	},
];

const launchOps = ['create', 'getQuote'];

export const serverFields: INodeProperties[] = [
	// ---------------------------------------------------------------- launch / quote
	{
		displayName: 'Plan Name or ID',
		name: 'planId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getPlans' },
		required: true,
		displayOptions: { show: { resource: ['server'], operation: launchOps } },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Template Name or ID',
		name: 'templateId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTemplates' },
		required: true,
		displayOptions: { show: { resource: ['server'], operation: launchOps } },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Label',
		name: 'label',
		type: 'string',
		required: true,
		displayOptions: { show: { resource: ['server'], operation: launchOps } },
		default: 'n8n-server',
		description: 'Name of the server',
	},
	{
		displayName: 'Disk (GB)',
		name: 'diskGb',
		type: 'number',
		required: true,
		typeOptions: { minValue: 1 },
		displayOptions: { show: { resource: ['server'], operation: launchOps } },
		default: 100,
		description: 'Disk size in GB. The disk is billed while the server exists, also when stopped.',
	},
	// ---------------------------------------------------------------- guards (mandatory)
	{
		displayName: 'Spend Cap (USD)',
		name: 'spendCapUsd',
		type: 'number',
		required: true,
		typeOptions: { minValue: 0.1, maxValue: 1000000, numberPrecision: 2 },
		displayOptions: {
			show: {
				resource: ['server'],
				operation: ['create', 'getQuote', 'restart', 'setAutomation', 'start'],
			},
		},
		default: 5,
		description:
			'Apidly stops the server once its charges reach this amount. Required: this node never starts a server without a spend cap.',
	},
	{
		displayName: 'Max Runtime (Hours)',
		name: 'maxRuntimeHours',
		type: 'number',
		required: true,
		typeOptions: { minValue: 0.25, maxValue: 2160, numberPrecision: 2 },
		displayOptions: {
			show: {
				resource: ['server'],
				operation: ['create', 'getQuote', 'restart', 'setAutomation', 'start'],
			},
		},
		default: 2,
		description:
			'Apidly stops the server after it has run this many hours. Required: this node never starts a server without a time limit.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		displayOptions: { show: { resource: ['server'], operation: launchOps } },
		default: {},
		options: [
			{
				displayName: 'Environment Variables',
				name: 'env',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				default: {},
				placeholder: 'Add Variable',
				options: [
					{
						displayName: 'Variable',
						name: 'variable',
						values: [
							{ displayName: 'Name', name: 'name', type: 'string', default: '' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '' },
						],
					},
				],
			},
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				description:
					'A retry with the same key and body within 24 hours returns the first answer instead of launching again',
			},
			{
				displayName: 'Pricing',
				name: 'pricing',
				type: 'options',
				options: [
					{ name: 'On Demand', value: 'on_demand' },
					{ name: 'Interruptible', value: 'interruptible' },
				],
				default: 'on_demand',
			},
			{
				displayName: 'Shown Hourly Price (Micros)',
				name: 'shownHourlyMicros',
				type: 'string',
				default: '',
				description:
					'The "totalHourlyMicros" of a quote. When today\'s price is higher the launch is refused and nothing is charged.',
			},
			{
				displayName: 'SSH Key IDs',
				name: 'sshKeyIds',
				type: 'string',
				default: '',
				description: "Comma-separated SSH key IDs. Left empty: the organization's default keys.",
			},
			{
				displayName: 'Tags',
				name: 'tags',
				type: 'string',
				default: '',
				description: 'Comma-separated tags',
			},
		],
	},
	// ---------------------------------------------------------------- one server
	{
		displayName: 'Server ID',
		name: 'serverId',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['server'],
				operation: [
					'get',
					'getAutomation',
					'restart',
					'setAutomation',
					'start',
					'stop',
					'delete',
					'waitUntilRunning',
				],
			},
		},
		default: '',
		placeholder: 'ins_...',
	},
	{
		displayName: 'Force',
		name: 'force',
		type: 'boolean',
		displayOptions: { show: { resource: ['server'], operation: ['delete'] } },
		default: false,
		description: 'Whether to delete even while a backup or copy of the server is unfinished',
	},
	// ---------------------------------------------------------------- list
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: { show: { resource: ['server'], operation: ['getAll'] } },
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: { resource: ['server'], operation: ['getAll'], returnAll: [false] } },
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		displayOptions: { show: { resource: ['server'], operation: ['getAll'] } },
		default: {},
		options: [
			{
				displayName: 'Search',
				name: 'q',
				type: 'string',
				default: '',
				description: 'Text found in the ID, label, GPU model, note or a tag',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'string',
				default: '',
				placeholder: 'running,stopped',
				description: 'Comma-separated statuses',
			},
			{
				displayName: 'Tag',
				name: 'tag',
				type: 'string',
				default: '',
				description: 'Comma-separated tags; a server must carry every tag listed',
			},
		],
	},
];

/* -------------------------------------------------------------------------- */
/*                                  Endpoint                                  */
/* -------------------------------------------------------------------------- */

export const endpointOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['endpoint'] } },
		options: [
			{
				name: 'Chat Completion',
				value: 'chat',
				description: 'Send messages to a serverless endpoint (OpenAI-compatible chat)',
				action: 'Send a chat completion to an endpoint',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List your serverless endpoints',
				action: 'Get many endpoints',
			},
		],
		default: 'chat',
	},
];

export const endpointFields: INodeProperties[] = [
	{
		displayName: 'Endpoint Name or ID',
		name: 'endpointId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getEndpoints' },
		required: true,
		displayOptions: { show: { resource: ['endpoint'], operation: ['chat'] } },
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Model',
		name: 'model',
		type: 'string',
		displayOptions: { show: { resource: ['endpoint'], operation: ['chat'] } },
		default: '',
		description:
			'Model name the endpoint serves (see its /v1/models). Leave empty if the endpoint serves one model and does not need it.',
	},
	{
		displayName: 'Messages',
		name: 'messages',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, sortable: true },
		required: true,
		displayOptions: { show: { resource: ['endpoint'], operation: ['chat'] } },
		default: { message: [{ role: 'user', content: '' }] },
		placeholder: 'Add Message',
		options: [
			{
				displayName: 'Message',
				name: 'message',
				values: [
					{
						displayName: 'Role',
						name: 'role',
						type: 'options',
						options: [
							{ name: 'System', value: 'system' },
							{ name: 'User', value: 'user' },
							{ name: 'Assistant', value: 'assistant' },
						],
						default: 'user',
					},
					{
						displayName: 'Content',
						name: 'content',
						type: 'string',
						typeOptions: { rows: 3 },
						default: '',
					},
				],
			},
		],
	},
	{
		displayName: 'Simplify Output',
		name: 'simplify',
		type: 'boolean',
		displayOptions: { show: { resource: ['endpoint'], operation: ['chat'] } },
		default: true,
		description: 'Whether to return only the reply text and token usage instead of the full answer',
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		displayOptions: { show: { resource: ['endpoint'], operation: ['chat'] } },
		default: {},
		options: [
			{
				displayName: 'Max Tokens',
				name: 'max_tokens',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 512,
			},
			{
				displayName: 'Temperature',
				name: 'temperature',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 2 },
				default: 0.7,
			},
			{
				displayName: 'Top P',
				name: 'top_p',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 },
				default: 1,
			},
		],
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: { show: { resource: ['endpoint'], operation: ['getAll'] } },
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: { resource: ['endpoint'], operation: ['getAll'], returnAll: [false] } },
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
	},
];

/* -------------------------------------------------------------------------- */
/*                                   Budget                                   */
/* -------------------------------------------------------------------------- */

export const budgetOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['budget'] } },
		options: [
			{
				name: 'Get Status',
				value: 'getStatus',
				description: "This month's spend against the organization's budget",
				action: 'Get the budget status',
			},
		],
		default: 'getStatus',
	},
];

export const accountOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description:
					'The organization, this API key (scope, permissions, spending limit, expiry) and the balance',
				action: 'Get the account and key',
			},
		],
		default: 'get',
	},
];

export const serverAutomationFields: INodeProperties[] = [
	{
		displayName: 'Idle Rule',
		name: 'idleRule',
		type: 'collection',
		placeholder: 'Add Idle Rule',
		displayOptions: { show: { resource: ['server'], operation: ['setAutomation'] } },
		default: {},
		description: 'Stop the server when its GPU stays below a load for a while. Set both fields.',
		options: [
			{
				displayName: 'GPU Load Below (%)',
				name: 'thresholdPct',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 50, numberPrecision: 0 },
				default: 5,
			},
			{
				displayName: 'For (Minutes)',
				name: 'minutes',
				type: 'number',
				typeOptions: { minValue: 10, maxValue: 1440, numberPrecision: 0 },
				default: 30,
			},
		],
	},
	{
		displayName: 'Timeout (Seconds)',
		name: 'timeoutSeconds',
		type: 'number',
		typeOptions: { minValue: 5, maxValue: 3600 },
		displayOptions: { show: { resource: ['server'], operation: ['waitUntilRunning'] } },
		default: 600,
		description: 'Give up (and fail) when the server is not running after this long',
	},
	{
		displayName: 'Poll Interval (Seconds)',
		name: 'pollIntervalSeconds',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 120 },
		displayOptions: { show: { resource: ['server'], operation: ['waitUntilRunning'] } },
		default: 5,
	},
];
