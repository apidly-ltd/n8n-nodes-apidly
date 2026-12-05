import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ApidlyApi implements ICredentialType {
	name = 'apidlyApi';

	displayName = 'Apidly API';

	icon: Icon = { light: 'file:../icons/apidly.svg', dark: 'file:../icons/apidly.dark.svg' };

	documentationUrl = 'https://github.com/apidly-ltd/n8n-nodes-apidly#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'apc_live_...',
			description:
				'An API key from the Apidly console (Settings, API keys). Use scope "servers" to launch, stop and delete servers and to call endpoints; scope "read" is enough for listing and quotes.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://apidly.com/api/v1',
			description: 'Leave as is unless Apidly gave you another API address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/me',
			method: 'GET',
		},
	};
}
