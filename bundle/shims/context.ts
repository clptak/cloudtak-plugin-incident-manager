/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Shared state for the runtime bundle's stand-ins: the Plugin API and the server URL. */
import type { PluginAPI } from '../../../../plugin.ts';
import { getServerUrl, hostStore } from './host.ts';

let pluginApi: PluginAPI | null = null;
let base = '';

export async function initContext(api: PluginAPI): Promise<void> {
    pluginApi = api;
    base = (await getServerUrl()).replace(/\/$/, '');
}

export function getApi(): PluginAPI {
    if (!pluginApi) throw new Error('Bundle context is not initialised');
    return pluginApi;
}

export function serverBase(): string {
    return base;
}

export function store<T = any>(id: string): T {
    return hostStore<T>(getApi(), id);
}
