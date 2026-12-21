/**
 * Network side of the shared settings DataSync (#53). REST only (no host
 * Subscription), so it carries over unchanged to a runtime plugin bundle.
 */

import { server } from '../host/std.ts';
import {
    MissionPropertyError,
    createMissionPropertyClient,
    type MissionPropertyClient,
} from './missionProperties.ts';
import { cloudtakPropertyTransport } from './missionPropertiesTransport.ts';
import { fetchMissionFileText, uploadMissionFile } from './missionUpload.ts';
import type { SharedSettingsStorage } from './pluginSettings.ts';
import {
    SHARED_SETTINGS_FILENAME,
    SHARED_SETTINGS_KEYWORD,
    SHARED_SETTINGS_PREFIX,
    changedProperties,
    decodeSharedFile,
    decodeSharedProperties,
    duplicateAgencyMessage,
    encodeSharedFile,
    encodeSharedProperties,
    settingsDataSyncName,
    settingsDataSyncs,
    type SettingsDataSync,
} from './sharedSettings.ts';
import { isNameConflict, missionNameTaken, missionNames } from './dataSyncNames.ts';

function propertyClient(guid: string, token?: string): MissionPropertyClient {
    return createMissionPropertyClient({ missionGuid: guid, missionToken: token, transport: cloudtakPropertyTransport });
}

function authHeaders(token?: string): Record<string, string> {
    return token ? { MissionAuthorization: token } : {};
}

/** Every DataSync on the user's channels, newest first. */
export async function listVisibleMissions(): Promise<unknown[]> {
    // defaultRole: true, or TAK leaves out role-enabled missions like these.
    const { data, error } = await server.GET('/api/marti/mission', {
        params: { query: { defaultRole: true, sort: 'createTime', order: 'desc' } },
    });
    if (error) throw new Error(`Could not list DataSyncs: ${String(error.message ?? error)}`);
    return data?.items ?? [];
}

/** Settings DataSyncs on the user's channels, newest first. */
export async function findSettingsDataSyncs(): Promise<SettingsDataSync[]> {
    return settingsDataSyncs(await listVisibleMissions());
}

/** True when this user is an owner of the DataSync (can change shared settings). */
export async function canEditSettings(guid: string, token?: string): Promise<boolean> {
    const { data, error } = await server.GET('/api/marti/missions/{:guid}/role', {
        params: { path: { ':guid': guid } },
        headers: authHeaders(token),
    });
    if (error || !data) return false;
    const role = data as { type?: unknown; permissions?: unknown };
    if (role.type === 'MISSION_OWNER') return true;
    return Array.isArray(role.permissions) && role.permissions.includes('MISSION_WRITE')
        && role.type !== 'MISSION_READONLY_SUBSCRIBER' && role.type !== 'MISSION_SUBSCRIBER';
}

/** Properties under the settings prefix, or null when the TAK Server has no Mission Properties. */
async function listProperties(client: MissionPropertyClient): Promise<{ key: string; value: string }[] | null> {
    try {
        return await client.list(SHARED_SETTINGS_PREFIX);
    } catch (err) {
        if (err instanceof MissionPropertyError && (err.status === 401 || err.status === 403)) throw err;
        return null;
    }
}

async function latestSettingsFile(guid: string, token?: string): Promise<{ hash: string; name: string } | null> {
    const { data, error } = await server.GET('/api/marti/missions/{:guid}', {
        params: { path: { ':guid': guid }, query: { changes: false, logs: false } },
        headers: authHeaders(token),
    });
    if (error || !data) throw new Error(`Could not read the settings DataSync: ${String(error?.message ?? 'not found')}`);
    let latest: { hash: string; name: string; at: string } | null = null;
    for (const item of data.contents ?? []) {
        const file = item.data;
        const name = file.name ?? file.filename ?? '';
        if (!name.endsWith(SHARED_SETTINGS_FILENAME)) continue;
        const at = file.submissionTime ?? item.timestamp ?? '';
        if (!latest || at > latest.at) latest = { hash: file.hash, name, at };
    }
    return latest;
}

export interface LoadedSharedSettings {
    record: Record<string, unknown>;
    storage: SharedSettingsStorage;
    /** Property keys that could not be read. */
    invalid: string[];
}

/** Read the shared settings from the DataSync. */
export async function loadSharedSettings(guid: string, token?: string): Promise<LoadedSharedSettings> {
    const props = await listProperties(propertyClient(guid, token));
    if (props && props.length) {
        const { record, invalid } = decodeSharedProperties(props);
        return { record, storage: 'properties', invalid };
    }
    const file = await latestSettingsFile(guid, token);
    if (file) {
        const text = await fetchMissionFileText(file.hash, file.name);
        return { record: decodeSharedFile(text), storage: 'file', invalid: [] };
    }
    return { record: {}, storage: props ? 'properties' : 'file', invalid: [] };
}

function saveError(err: unknown): Error {
    if (err instanceof MissionPropertyError && (err.status === 401 || err.status === 403)) {
        return new Error('Only an owner of the shared settings DataSync can change shared settings.');
    }
    return err instanceof Error ? err : new Error(String(err));
}

/**
 * Write the shared settings. With properties, only the settings that differ
 * from `before` are sent, so another owner's change to a different setting
 * is kept.
 */
export async function saveSharedSettings(opts: {
    guid: string;
    record: Record<string, unknown>;
    before: Record<string, unknown> | null;
    storage: SharedSettingsStorage;
    token?: string;
}): Promise<void> {
    try {
        if (opts.storage === 'properties') {
            const client = propertyClient(opts.guid, opts.token);
            const before = opts.before ? encodeSharedProperties(opts.before) : new Map<string, string>();
            for (const [key, value] of changedProperties(before, encodeSharedProperties(opts.record))) {
                await client.set(key, value);
            }
            return;
        }
        const bytes = new TextEncoder().encode(encodeSharedFile(opts.record));
        await uploadMissionFile(opts.guid, SHARED_SETTINGS_FILENAME, bytes, { missionToken: opts.token });
    } catch (err) {
        throw saveError(err);
    }
}

export interface CreatedSettingsDataSync {
    guid: string;
    name: string;
    token?: string;
    storage: SharedSettingsStorage;
}

/**
 * Create an agency's settings DataSync on the chosen channels and write the
 * first settings. The creator is its owner; everyone else joins read-only.
 * One per agency: a name already in use is refused with a clear message.
 */
export async function createSettingsDataSync(opts: {
    agency: string;
    groups: string[];
    record: Record<string, unknown>;
}): Promise<CreatedSettingsDataSync> {
    if (!opts.groups.length) throw new Error('Pick at least one channel to share the settings on.');
    const name = settingsDataSyncName(opts.agency);
    if (missionNameTaken(name, missionNames(await listVisibleMissions()))) {
        throw new Error(duplicateAgencyMessage(opts.agency));
    }
    const { data, error, response } = await server.POST('/api/marti/mission', {
        body: {
            name,
            group: opts.groups,
            description: 'Incident Manager shared settings. Owners edit; everyone else reads.',
            keywords: [SHARED_SETTINGS_KEYWORD],
            defaultRole: 'MISSION_READONLY_SUBSCRIBER',
        },
    });
    if (error || !data) {
        const message = String(error?.message ?? 'no response');
        if (isNameConflict(response?.status, message)) throw new Error(duplicateAgencyMessage(opts.agency));
        throw new Error(`Could not create the settings DataSync: ${message}`);
    }

    const created = { guid: data.guid, name: data.name, token: data.token ?? undefined };
    const supported = await listProperties(propertyClient(created.guid, created.token));
    const storage: SharedSettingsStorage = supported ? 'properties' : 'file';
    await saveSharedSettings({ guid: created.guid, record: opts.record, before: null, storage, token: created.token });
    return { ...created, storage };
}
