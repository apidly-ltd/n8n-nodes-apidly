import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export const DEFAULT_BASE_URL = 'https://apidly.com/api/v1';

/** Smallest and largest spend cap the API accepts, in US cents. */
export const SPEND_CAP_MIN_CENTS = 10;
export const SPEND_CAP_MAX_CENTS = 100_000_000;

/** Smallest and largest automatic stop the API accepts, in hours. */
export const MAX_RUNTIME_MIN_HOURS = 0.25;
export const MAX_RUNTIME_MAX_HOURS = 2160;

type Context = IExecuteFunctions | ILoadOptionsFunctions;

export async function apidlyApiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
	headers?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('apidlyApi');
	const baseURL = String(credentials.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');

	const options: IHttpRequestOptions = {
		method,
		baseURL,
		url: path,
		json: true,
		headers: { Accept: 'application/json', ...(headers ?? {}) },
	};
	if (body !== undefined) options.body = body;
	if (qs !== undefined && Object.keys(qs).length > 0) options.qs = qs;

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'apidlyApi',
			options,
		)) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: apidlyErrorMessage(error),
		});
	}
}

/**
 * Follows `nextCursor` until the list ends or `limit` items were collected.
 * `key` is the array property of the answer (for example `servers`).
 */
export async function apidlyApiRequestAllItems(
	this: Context,
	key: string,
	path: string,
	qs: IDataObject = {},
	limit?: number,
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | undefined;
	do {
		const pageSize = limit === undefined ? 200 : Math.min(200, Math.max(1, limit - items.length));
		const query: IDataObject = { ...qs, limit: pageSize };
		if (cursor) query.cursor = cursor;
		const page = await apidlyApiRequest.call(this, 'GET', path, undefined, query);
		const pageItems = (page[key] as IDataObject[] | undefined) ?? [];
		items.push(...pageItems);
		cursor = (page.nextCursor as string | null | undefined) ?? undefined;
		if (pageItems.length === 0) break;
	} while (cursor && (limit === undefined || items.length < limit));

	return limit === undefined ? items : items.slice(0, limit);
}

/** The API answers `{ error: { code, message } }`; surface that text when it is there. */
function apidlyErrorMessage(error: unknown): string | undefined {
	const e = error as {
		response?: { body?: unknown; data?: unknown };
		cause?: { response?: { body?: unknown; data?: unknown } };
		description?: unknown;
	};
	const body =
		e?.response?.body ?? e?.response?.data ?? e?.cause?.response?.body ?? e?.cause?.response?.data;
	const apiError = (body as { error?: { code?: string; message?: string } } | undefined)?.error;
	if (apiError?.message) {
		return apiError.code ? `${apiError.message} (${apiError.code})` : apiError.message;
	}
	return undefined;
}

/**
 * Checks the two guards every launch and start must carry and turns them into the
 * API's `automation` fields. Throws instead of sending a request without them.
 */
export function buildGuards(
	this: IExecuteFunctions,
	spendCapUsd: unknown,
	maxRuntimeHours: unknown,
	itemIndex: number,
): { spendCapCents: number; maxRuntimeHours: number } {
	const cap = Number(spendCapUsd);
	const hours = Number(maxRuntimeHours);
	const capCents = Math.round(cap * 100);

	if (
		spendCapUsd === '' ||
		spendCapUsd === null ||
		spendCapUsd === undefined ||
		!Number.isFinite(cap) ||
		capCents < SPEND_CAP_MIN_CENTS ||
		capCents > SPEND_CAP_MAX_CENTS
	) {
		throw new NodeOperationError(
			this.getNode(),
			`Spend Cap (USD) is required and must be between ${SPEND_CAP_MIN_CENTS / 100} and ${
				SPEND_CAP_MAX_CENTS / 100
			}`,
			{ itemIndex },
		);
	}
	if (
		maxRuntimeHours === '' ||
		maxRuntimeHours === null ||
		maxRuntimeHours === undefined ||
		!Number.isFinite(hours) ||
		hours < MAX_RUNTIME_MIN_HOURS ||
		hours > MAX_RUNTIME_MAX_HOURS
	) {
		throw new NodeOperationError(
			this.getNode(),
			`Max Runtime (Hours) is required and must be between ${MAX_RUNTIME_MIN_HOURS} and ${MAX_RUNTIME_MAX_HOURS}`,
			{ itemIndex },
		);
	}
	return { spendCapCents: capCents, maxRuntimeHours: hours };
}

/** Splits "a, b,c" into ["a", "b", "c"]. */
export function splitList(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String).filter((v) => v.length > 0);
	if (typeof value !== 'string') return [];
	return value
		.split(',')
		.map((v) => v.trim())
		.filter((v) => v.length > 0);
}
