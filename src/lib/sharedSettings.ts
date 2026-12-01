/**
 * The agency's shared settings DataSync (#53): pure parts, kept apart from
 * the network calls so they can be tested.
 *
 * Found by keyword on the user's channels, so each agency on a TAK Server
 * sees its own. Stored as one Mission Property per setting on TAK 5.9+
 * (two owners editing different settings don't overwrite each other), else
 * as one JSON file on the DataSync.
 */

import {
    normalizeChannelNames,
    parseCadUtcOffset,
    parseEventIcons,
    parseWisarUrl,
    type PluginSettings,
} from './pluginSettings.ts';
import { normalizeIncidentTypes } from './incidentTypes.ts';
import { normalizePersonnel } from './personnel.ts';
import { normalizeSubjectProfiles } from './subjectProfiles.ts';

export const SHARED_SETTINGS_KEYWORD = 'im-settings';
export const SHARED_SETTINGS_PREFIX = 'im.settings.';
export const SHARED_SETTINGS_VERSION_KEY = `${SHARED_SETTINGS_PREFIX}version`;
export const SHARED_SETTINGS_VERSION = 1;
export const SHARED_SETTINGS_FILENAME = 'incident-manager-settings.json';

/** Every setting kept on the DataSync, by PluginSettings field name. */
export const SHARED_SETTING_FIELDS = [
    'yourAgency',
    'useD4hAidingAgencies',
    'aidingAgencies',
    'useD4hPersonnel',
    'personnel',
    'subjectProfiles',
    'lpbTable',
    'searchOpTemplateId',
    'wisarUrl',
    'defaultFieldChannels',
    'defaultMgmtChannels',
    'cadUtcOffset',
    'eventIcons',
    'incidentTypes',
] as const satisfies readonly (keyof PluginSettings)[];

type SharedField = typeof SHARED_SETTING_FIELDS[number];

/** The settings as stored on the DataSync: every field, normalized. */
export function sharedRecordFromSettings(settings: PluginSettings): Record<SharedField, unknown> {
    return {
        yourAgency: settings.yourAgency.trim(),
        useD4hAidingAgencies: settings.useD4hAidingAgencies,
        aidingAgencies: normalizeSubjectProfiles(settings.aidingAgencies),
        useD4hPersonnel: settings.useD4hPersonnel,
        personnel: normalizePersonnel(settings.personnel),
        subjectProfiles: normalizeSubjectProfiles(settings.subjectProfiles),
        lpbTable: settings.lpbTable,
        searchOpTemplateId: settings.searchOpTemplateId.trim(),
        wisarUrl: parseWisarUrl(settings.wisarUrl) ?? '',
        defaultFieldChannels: normalizeChannelNames(settings.defaultFieldChannels),
        defaultMgmtChannels: normalizeChannelNames(settings.defaultMgmtChannels),
        cadUtcOffset: parseCadUtcOffset(settings.cadUtcOffset),
        eventIcons: parseEventIcons(settings.eventIcons),
        incidentTypes: normalizeIncidentTypes(settings.incidentTypes),
    };
}

function isSharedField(name: string): name is SharedField {
    return (SHARED_SETTING_FIELDS as readonly string[]).includes(name);
}

/** One property per field (JSON text), plus the format version. */
export function encodeSharedProperties(record: Record<string, unknown>): Map<string, string> {
    const props = new Map<string, string>();
    props.set(SHARED_SETTINGS_VERSION_KEY, String(SHARED_SETTINGS_VERSION));
    for (const field of SHARED_SETTING_FIELDS) {
        if (field in record) props.set(`${SHARED_SETTINGS_PREFIX}${field}`, JSON.stringify(record[field]));
    }
    return props;
}

/** Fields read back from properties; unknown keys are ignored, unreadable ones reported. */
export function decodeSharedProperties(
    props: Iterable<{ key: string; value: string }>,
): { record: Record<string, unknown>; invalid: string[] } {
    const record: Record<string, unknown> = {};
    const invalid: string[] = [];
    for (const { key, value } of props) {
        if (!key.startsWith(SHARED_SETTINGS_PREFIX) || key === SHARED_SETTINGS_VERSION_KEY) continue;
        const field = key.slice(SHARED_SETTINGS_PREFIX.length);
        if (!isSharedField(field)) continue;
        try {
            record[field] = JSON.parse(value);
        } catch {
            invalid.push(key);
        }
    }
    return { record, invalid };
}

/** Only the properties whose value changed, so concurrent edits of other settings survive. */
export function changedProperties(before: Map<string, string>, after: Map<string, string>): [string, string][] {
    return [...after].filter(([key, value]) => before.get(key) !== value);
}

export function encodeSharedFile(record: Record<string, unknown>): string {
    const settings: Record<string, unknown> = {};
    for (const field of SHARED_SETTING_FIELDS) {
        if (field in record) settings[field] = record[field];
    }
    return JSON.stringify({ version: SHARED_SETTINGS_VERSION, settings }, null, 2);
}

export function decodeSharedFile(text: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(text);
    const settings = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as { settings?: unknown }).settings
        : undefined;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return {};
    const record: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(settings)) {
        if (isSharedField(field)) record[field] = value;
    }
    return record;
}

/** A settings DataSync the user can see. */
export interface SettingsDataSync {
    guid: string;
    name: string;
    groups: string[];
    createTime: string;
}

/** The settings DataSyncs in a mission list, newest first. */
export function settingsDataSyncs(missions: unknown): SettingsDataSync[] {
    if (!Array.isArray(missions)) return [];
    const found: SettingsDataSync[] = [];
    for (const m of missions) {
        if (!m || typeof m !== 'object') continue;
        const rec = m as Record<string, unknown>;
        const keywords = Array.isArray(rec.keywords) ? rec.keywords : [];
        if (!keywords.includes(SHARED_SETTINGS_KEYWORD)) continue;
        if (typeof rec.guid !== 'string' || typeof rec.name !== 'string') continue;
        const groups = Array.isArray(rec.groups)
            ? rec.groups.filter((g): g is string => typeof g === 'string')
            : typeof rec.groups === 'string' ? [rec.groups] : [];
        found.push({
            guid: rec.guid,
            name: rec.name,
            groups,
            createTime: typeof rec.createTime === 'string' ? rec.createTime : '',
        });
    }
    return found.sort((a, b) => (a.createTime < b.createTime ? 1 : a.createTime > b.createTime ? -1 : 0));
}

/** The one this browser picked before, else the newest. Null when there are none. */
export function chooseSettingsDataSync(found: SettingsDataSync[], rememberedGuid?: string): SettingsDataSync | null {
    return found.find((d) => d.guid === rememberedGuid) ?? found[0] ?? null;
}

/** The DataSync name for an agency's shared settings. */
export function settingsDataSyncName(agency: string): string {
    const name = agency.trim();
    return name ? `${name} - Incident Manager Settings` : 'Incident Manager Settings';
}
