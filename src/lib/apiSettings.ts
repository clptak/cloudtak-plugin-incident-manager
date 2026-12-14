/**
 * Agency defaults kept on the CloudTAK server (#60), for a plugin loaded as an
 * uploaded bundle. One JSON value holds the same fields as config.local.ts,
 * plus the text of any staged deployment/ file the config names:
 *   { "config": { "yourAgency": "..." }, "files": { "personnel.json": "[...]" } }
 * Every signed-in user can read it, so it must never hold a secret.
 */
import type { DeploymentConfig } from './deploymentDefaults.ts';
import { deploymentFromConfig, type ResolvedDeployment } from './pluginSettings.ts';

export const AGENCY_DEFAULTS_KEY = 'agency-defaults';

/** A value over this is refused by the server (1 MB); stay under it. */
export const MAX_AGENCY_DEFAULTS_BYTES = 900_000;

export interface AgencyDefaults {
    config: DeploymentConfig;
    files: Record<string, string>;
}

/** The stored value as agency defaults, or undefined when it is not usable. */
export function parseAgencyDefaults(raw: unknown): AgencyDefaults | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const { config, files } = raw as { config?: unknown; files?: unknown };
    if (!config || typeof config !== 'object' || Array.isArray(config)) return undefined;
    const texts: Record<string, string> = {};
    if (files && typeof files === 'object' && !Array.isArray(files)) {
        for (const [name, text] of Object.entries(files)) {
            if (typeof text === 'string') texts[name] = text;
        }
    }
    return { config: config as DeploymentConfig, files: texts };
}

export function deploymentFromAgencyDefaults(defaults: AgencyDefaults): ResolvedDeployment {
    return deploymentFromConfig(defaults.config, defaults.files);
}

/** The administrator's pasted text as a value to save, or the reason it cannot be. */
export function agencyDefaultsFromText(text: string): { value: AgencyDefaults } | { error: string } {
    if (text.length > MAX_AGENCY_DEFAULTS_BYTES) return { error: 'That is too large to save (limit about 900 KB).' };
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return { error: 'That is not valid JSON.' };
    }
    const value = parseAgencyDefaults(parsed);
    if (!value) return { error: 'Expected an object with a "config" object, for example {"config": {"yourAgency": "..."}}.' };
    return { value };
}

/** Text for the editor: the saved value, or a starting example. */
export function agencyDefaultsToText(defaults: AgencyDefaults | undefined): string {
    return JSON.stringify(defaults ?? { config: { yourAgency: '' }, files: {} }, null, 2);
}
