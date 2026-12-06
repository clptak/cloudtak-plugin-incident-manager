/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Stand-in for CloudTAK src/std.ts: std, stdurl, getRuntimeToken and the typed `server` client. */
import { getToken, std } from './host.ts';
import { serverBase } from './context.ts';

export { std };
export const getRuntimeToken = getToken;

export function stdurl(url: string | URL): URL {
    const text = String(url);
    return /^[a-z][a-z0-9+.-]*:/i.test(text) ? new URL(text) : new URL(serverBase() + text);
}

interface Options {
    params?: { path?: Record<string, unknown>; query?: Record<string, unknown> };
    headers?: Record<string, string>;
    body?: unknown;
    parseAs?: 'json' | 'text' | 'arrayBuffer' | 'blob';
}

async function request(method: string, path: string, opts: Options = {}): Promise<{ data: any; error: any; response: Response }> {
    const url = stdurl(path.replace(/\{(:[^}]+)\}/g, (_, key) => encodeURIComponent(String(opts.params?.path?.[key]))));
    for (const [key, value] of Object.entries(opts.params?.query ?? {})) {
        if (value === undefined || value === null) continue;
        for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(v));
    }

    const headers: Record<string, string> = { ...opts.headers };
    const token = await getToken();
    if (token) headers.Authorization ??= `Bearer ${token}`;
    if (opts.body !== undefined) headers['Content-Type'] ??= 'application/json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
        const response = await fetch(url, {
            method,
            headers,
            body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
            signal: controller.signal,
        });
        if (!response.ok) {
            if (response.status === 401) console.warn('Incident Manager bundle: 401 from', url.pathname);
            const error = await response.json().catch(() => ({ message: `Status Code: ${response.status}` }));
            return { data: undefined, error, response };
        }
        const as = opts.parseAs ?? 'json';
        const data = response.status === 204 ? undefined : await response[as]();
        return { data, error: undefined, response };
    } finally {
        clearTimeout(timer);
    }
}

export const server = {
    GET: (path: string, opts?: Options) => request('GET', path, opts),
    POST: (path: string, opts?: Options) => request('POST', path, opts),
    PUT: (path: string, opts?: Options) => request('PUT', path, opts),
    PATCH: (path: string, opts?: Options) => request('PATCH', path, opts),
    DELETE: (path: string, opts?: Options) => request('DELETE', path, opts),
};
