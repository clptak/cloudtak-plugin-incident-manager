/**
 * Where the D4H roster comes from (#57): the D4H Personnel server route, then
 * this plugin's saved copy of its last answer, then the browser keys that
 * D4H Personnel fills (installs without the server routes).
 */
import type { D4HRoster, D4HRosterMeta } from './d4hTypes.ts';

export interface SourceDeps<T> {
    /** The server's answer, unchecked. Throws when it cannot be had. */
    server(): Promise<unknown>;
    /** This plugin's saved copy. */
    saved(): Promise<T | null>;
    /** D4H Personnel's own browser storage. */
    browser(): Promise<T | null>;
}

type Row = Record<string, unknown>;

const MEMBER_FIELDS = ['id', 'ref', 'name', 'callsign', 'position', 'status', 'email', 'mobile', 'phone', 'qualifications'];
const EQUIPMENT_FIELDS = ['id', 'ref', 'name', 'make', 'model', 'category', 'status'];
const RESOURCE_FIELDS = ['id', 'name'];
const META_FIELDS = [
    'fetchedAt', 'region', 'context', 'contextId', 'contextName',
    'memberCount', 'equipmentCount', 'externalResourceCount', 'warnings',
];

function isRow(value: unknown): value is Row {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function pick(row: unknown, fields: readonly string[]): Row {
    if (!isRow(row)) return {};
    return Object.fromEntries(fields.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]));
}

function rows(value: unknown, fields: readonly string[]): Row[] {
    return Array.isArray(value) ? value.filter(isRow).map((row) => pick(row, fields)) : [];
}

/** A server that has never synced from D4H dates its empty answer 1970. */
function neverSynced(meta: Row): boolean {
    const at = Date.parse(String(meta.fetchedAt ?? ''));
    return !Number.isNaN(at) && at <= 0;
}

/** The roster in a server reply, keeping only the fields the plugin declares; null if it is not one. */
export function rosterFromReply(reply: unknown): D4HRoster | null {
    if (!isRow(reply) || !isRow(reply.meta) || !Array.isArray(reply.members)) return null;
    return {
        meta: pick(reply.meta, META_FIELDS),
        members: rows(reply.members, MEMBER_FIELDS),
        equipment: rows(reply.equipment, EQUIPMENT_FIELDS),
        externalResources: rows(reply.externalResources, RESOURCE_FIELDS),
    } as unknown as D4HRoster;
}

/**
 * A synced server answer wins and is saved, even with no members: that is the
 * server's group filter. A server that has never synced leaves D4H Personnel's
 * browser sync in charge.
 */
export async function resolveRoster(
    deps: SourceDeps<D4HRoster> & { save(roster: D4HRoster): Promise<void> },
): Promise<D4HRoster | null> {
    try {
        const roster = rosterFromReply(await deps.server());
        if (roster) {
            if (neverSynced(roster.meta as unknown as Row)) return await deps.browser();
            await deps.save(roster).catch(() => undefined);
            return roster;
        }
    } catch {
        // no route, refused, timed out or offline: use what is stored
    }
    return await deps.saved().catch(() => null) ?? await deps.browser();
}

/** The same order for the sync header; the server wraps it as `{ meta }`. */
export async function resolveMeta(deps: SourceDeps<D4HRosterMeta>): Promise<D4HRosterMeta | null> {
    try {
        const reply = await deps.server();
        if (isRow(reply) && isRow(reply.meta) && typeof reply.meta.fetchedAt === 'string' && !neverSynced(reply.meta)) {
            return pick(reply.meta, META_FIELDS) as unknown as D4HRosterMeta;
        }
    } catch {
        // as above
    }
    return await deps.saved().catch(() => null) ?? await deps.browser();
}

/** The signed-in user's name from a CloudTAK session token, or null. */
export function tokenUser(token: string | undefined): string | null {
    const body = token?.split('.')[1];
    if (!body) return null;
    try {
        const base64 = body.replace(/-/g, '+').replace(/_/g, '/');
        const claims: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
        return isRow(claims) && typeof claims.email === 'string' && claims.email ? claims.email : null;
    } catch {
        return null;
    }
}
