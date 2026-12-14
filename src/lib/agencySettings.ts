/**
 * Reads and saves the agency defaults on the server (#60) through the plugin
 * API's `settings`. That property throws when the plugin is compiled into
 * CloudTAK, so it is only used when it works, and the built-in plugin keeps
 * reading deployment/ as before.
 */
import type { PluginAPI } from '../host/types.ts';
import {
    AGENCY_DEFAULTS_KEY,
    deploymentFromAgencyDefaults,
    parseAgencyDefaults,
    type AgencyDefaults,
} from './apiSettings.ts';
import { useServerDeployment } from './pluginSettings.ts';

type ServerSettings = PluginAPI['settings'];

let settings: ServerSettings | undefined;

/** Call once when the plugin is enabled, before any screen reads its defaults. */
export async function loadAgencySettings(api: PluginAPI): Promise<void> {
    try {
        settings = api.settings;
    } catch {
        settings = undefined; // compiled into CloudTAK
        return;
    }
    try {
        const defaults = parseAgencyDefaults(await settings.get(AGENCY_DEFAULTS_KEY));
        if (defaults) useServerDeployment(deploymentFromAgencyDefaults(defaults));
    } catch (err) {
        console.warn('Incident Manager: could not read the agency defaults.', err);
    }
}

/** True when the plugin was loaded from the server and can keep settings there. */
export function agencySettingsAvailable(): boolean {
    return settings !== undefined;
}

export async function readAgencyDefaults(): Promise<AgencyDefaults | undefined> {
    return settings ? parseAgencyDefaults(await settings.get(AGENCY_DEFAULTS_KEY)) : undefined;
}

/** Saves for everyone; the server refuses anyone who is not a System Administrator. */
export async function saveAgencyDefaults(value: AgencyDefaults): Promise<void> {
    if (!settings) throw new Error('Not loaded from the server.');
    await settings.set(AGENCY_DEFAULTS_KEY, value);
    useServerDeployment(deploymentFromAgencyDefaults(value));
}
