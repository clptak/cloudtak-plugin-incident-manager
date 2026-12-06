import KV from '../host/kv.ts';
import { std } from '../host/std.ts';
import { resolveMeta, resolveRoster } from './d4hRosterSource.ts';
import { saveRoster, savedRoster } from './d4hRosterStore.ts';
import { loadPluginSettings } from './pluginSettings.ts';
import { selectEffectiveMembers } from './personnel.ts';
import type {
    D4HRoster,
    D4HRosterMeta,
    D4HMember,
    D4HExternalResource,
} from './d4hTypes.ts';

export const D4H_ROSTER_KEY = 'd4h:roster';
export const D4H_META_KEY = 'd4h:meta';

/** Short enough that an unreachable server falls back quickly. */
const SERVER_TIMEOUT_MS = 10_000;

/** D4H Personnel's own browser key. */
async function browserValue<T>(key: string): Promise<T | null> {
    const raw = await KV.value(key);
    if (!raw) return null;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

/** Server first, then our saved copy, then D4H Personnel's browser keys (#57). */
export function loadD4hRoster(): Promise<D4HRoster | null> {
    return resolveRoster({
        server: () => std('/api/d4h/roster', { timeout: SERVER_TIMEOUT_MS }),
        saved: savedRoster,
        save: saveRoster,
        browser: () => browserValue<D4HRoster>(D4H_ROSTER_KEY),
    });
}

export function loadD4hMeta(): Promise<D4HRosterMeta | null> {
    return resolveMeta({
        server: () => std('/api/d4h/meta', { timeout: SERVER_TIMEOUT_MS }),
        saved: async () => (await savedRoster())?.meta ?? null,
        browser: () => browserValue<D4HRosterMeta>(D4H_META_KEY),
    });
}

/** D4H members when Settings D4H personnel is on; otherwise the uploaded list. */
export async function loadEffectiveMembers(): Promise<D4HMember[]> {
    const settings = loadPluginSettings();
    const roster = settings.useD4hPersonnel ? await loadD4hRoster() : null;
    return selectEffectiveMembers(settings.useD4hPersonnel, roster?.members, settings.personnel);
}

export function formatD4hSyncTime(iso?: string): string {
    if (!iso) return '';
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return iso;
    return new Date(ms).toLocaleString();
}

/** Ascending sort for D4H badge/ref (numeric when possible, else A→Z; blank refs last). */
export function compareD4hRefAsc(a?: string, b?: string): number {
    const ar = String(a ?? '').trim();
    const br = String(b ?? '').trim();
    if (!ar && !br) return 0;
    if (!ar) return 1;
    if (!br) return -1;

    const an = Number(ar);
    const bn = Number(br);
    const aNum = !Number.isNaN(an);
    const bNum = !Number.isNaN(bn);
    if (aNum && bNum) return an - bn;
    if (aNum && !bNum) return -1;
    if (!aNum && bNum) return 1;
    return ar.localeCompare(br, undefined, { sensitivity: 'base' });
}

export function memberMatchesPaletteFilter(m: D4HMember, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = [m.name, m.ref, m.position, m.callsign, m.email]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return hay.includes(q);
}

export function sortMembersByRefAsc(members: D4HMember[]): D4HMember[] {
    return [...members].sort((a, b) => compareD4hRefAsc(a.ref, b.ref));
}

export function sortMembersByNameAsc(members: D4HMember[]): D4HMember[] {
    return [...members].sort((a, b) =>
        (a.name ?? '').localeCompare(b.name ?? '', undefined, { sensitivity: 'base' }),
    );
}

export function filterAndSortPaletteMembers(
    members: D4HMember[],
    query: string,
): D4HMember[] {
    return sortMembersByRefAsc(members.filter((m) => memberMatchesPaletteFilter(m, query)));
}

export function externalResourceMatchesFilter(r: D4HExternalResource, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || String(r.id).includes(q);
}

export function sortExternalResources(
    resources: D4HExternalResource[],
    sortBy: 'id' | 'name',
    sortDir: 'asc' | 'desc',
): D4HExternalResource[] {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...resources].sort((a, b) => {
        if (sortBy === 'id') return (a.id - b.id) * dir;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * dir;
    });
}

export function filterAndSortExternalResources(
    resources: D4HExternalResource[],
    query: string,
    sortBy: 'id' | 'name',
    sortDir: 'asc' | 'desc',
): D4HExternalResource[] {
    return sortExternalResources(
        resources.filter((r) => externalResourceMatchesFilter(r, query)),
        sortBy,
        sortDir,
    );
}
