/** The CloudTAK side of reading saved copies (#61); the rules are in savedData.ts. */
import Subscription from '../host/subscription.ts';
import { getRuntimeToken, stdurl } from '../host/std.ts';
import { ownedStore } from './ownedStore.ts';
import { guardWrites, loadOrSaved } from './savedData.ts';
import type { MissionSchema } from './missionSchema.ts';

const PROBE_TIMEOUT_MS = 8_000;

/** No answer, or a server-side failure. A refusal (401/403/404) means it was reached. */
export async function serverUnreachable(guid: string, missionToken?: string): Promise<boolean> {
    const headers: Record<string, string> = {};
    const token = await getRuntimeToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (missionToken) headers.MissionAuthorization = missionToken;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
        const url = stdurl(`/api/marti/missions/${encodeURIComponent(guid)}?changes=false&logs=false`);
        const res = await fetch(url, { headers, signal: controller.signal, cache: 'no-store' });
        return res.status >= 500;
    } catch {
        return true;
    } finally {
        clearTimeout(timer);
    }
}

/** Subscription.load, with writes refused while saved data is shown. */
export async function loadSubscription(...args: Parameters<typeof Subscription.load>): Promise<Subscription> {
    return guardWrites(await Subscription.load(...args));
}

/** A DataSync's logs from the server, or CloudTAK's saved copy of them. */
export function listLogs(sub: Subscription): ReturnType<Subscription['log']['list']> {
    return loadOrSaved({
        load: () => sub.log.list({ refresh: true }),
        unreachable: () => serverUnreachable(sub.guid, sub.missiontoken),
        saved: async () => {
            const logs = await sub.log.list();
            // An empty cache cannot be told from one never filled.
            return logs.length ? { value: logs } : null;
        },
    });
}

interface SchemaCopy {
    schema: MissionSchema;
    savedAt: string;
}

const schemas = ownedStore<SchemaCopy>('incident-manager-incidents');

/** Remember what the server last held for this incident. */
export async function keepSchema(guid: string, schema: MissionSchema): Promise<void> {
    try {
        await schemas.put(guid, {
            schema: JSON.parse(JSON.stringify(schema)) as MissionSchema,
            savedAt: new Date().toISOString(),
        });
    } catch (err) {
        console.warn('Incident Manager: could not keep an offline copy of the incident.', err);
    }
}

export function savedSchema(guid: string): Promise<SchemaCopy | null> {
    return schemas.get(guid);
}
