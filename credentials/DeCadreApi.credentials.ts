import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
  Icon,
} from 'n8n-workflow';

export class DeCadreApi implements ICredentialType {
  name = 'deCadreApi';

  displayName = 'DeCadre API';

  icon: Icon = {
    light: 'file:../nodes/DeCadre/decadre.svg',
    dark: 'file:../nodes/DeCadre/decadre.dark.svg',
  };

  documentationUrl = 'https://aisflows.com/decadre/?tab=mcp';

  properties: INodeProperties[] = [
    {
      displayName: 'API Token',
      name: 'apiToken',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      placeholder: 'decadre_mcp_...',
      description:
        'Your personal DeCadre Studio API token from https://aisflows.com/decadre/?tab=mcp (requires Studio pack).',
    },
    {
      displayName: 'API Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://aisflows.com/api/decadre',
      required: true,
      description: 'DeCadre REST API base URL without trailing slash.',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        Authorization: '=Bearer {{$credentials.apiToken}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      url: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}/capabilities',
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  };
}
