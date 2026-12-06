/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/**
 * Stand-in for CloudTAK base/subscription.ts. Uses CloudTAK's own class, reached
 * through a mission the map has loaded (keeps the offline cache; entirely private),
 * and public REST routes, with no cache, when no mission is available.
 */
import { server } from './std.ts';
import { store } from './context.ts';
import { refreshOverlays } from './overlay.ts';

let hostClass: any;

async function findHostClass(guid: string): Promise<any> {
    if (hostClass) return hostClass;
    const map = store('cloudtak');
    let sample = map.mission;
    if (!sample) {
        await refreshOverlays();
        sample = await map.loadMission(guid).catch(() => null);
    }
    hostClass = sample?.constructor;
    return hostClass;
}

/** Writes go through the app's worker, the same path its draw tools use. */
async function saveFeature(guid: string, cot: any, skipNetwork: boolean): Promise<void> {
    const feature = JSON.parse(JSON.stringify(cot.feature));
    feature.origin = { mode: 'Mission', mode_id: guid };
    await store('cloudtak').worker.db.add(feature, { authored: !skipNetwork });
}

class RestSubscription {
    guid: string;
    name: string;
    meta: any;
    role: any;
    missiontoken?: string;
    templateid: string | null = null;
    log: any;
    feature: any;
    layer: any;
    contents: any;

    constructor(meta: any, role: any, missiontoken?: string) {
        this.guid = meta.guid;
        this.name = meta.name;
        this.meta = meta;
        this.role = role;
        this.missiontoken = missiontoken;
        const template = (meta.keywords ?? []).find((k: string) => k.startsWith('template:') && k.length >= 45);
        if (template) this.templateid = template.slice(9);

        const headers = (): Record<string, string> => (this.missiontoken ? { MissionAuthorization: this.missiontoken } : {});
        const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, extra: any = {}) => {
            const res = await server[method](path, {
                ...extra,
                params: { ...extra.params, path: { ':guid': this.guid, ...extra.params?.path } },
                headers: headers(),
            });
            if (res.error) throw new Error(res.error.message);
            return res.data;
        };

        this.log = {
            list: async () => {
                const data = await call('GET', '/api/marti/missions/{:guid}/log', { params: { query: { format: 'json', download: false } } });
                return data.items
                    .map((l: any) => ({ ...l, mission: this.guid, content: l.content || '' }))
                    .sort((a: any, b: any) => Date.parse(a.created) - Date.parse(b.created));
            },
            create: async (body: any) => (await call('POST', '/api/marti/missions/{:guid}/log', { body })).data,
            update: async (id: string, body: any) => (await call('PATCH', '/api/marti/missions/{:guid}/log/{:logid}', { params: { path: { ':logid': id } }, body })).data,
            delete: async (id: string) => { await call('DELETE', '/api/marti/missions/{:guid}/log/{:log}', { params: { path: { ':log': id } } }); },
        };
        this.feature = {
            list: async () => (await call('GET', '/api/marti/missions/{:guid}/cot')).features,
            update: async (_worker: unknown, cot: any, opts?: { skipNetwork?: boolean }) => {
                await saveFeature(this.guid, cot, Boolean(opts?.skipNetwork));
            },
        };
        const layer = {
            list: async () => (await call('GET', '/api/marti/missions/{:guid}/layer')).data,
            attachFeatures: async (uid: string, uids: string[]) => {
                await call('PUT', '/api/marti/missions/{:guid}/layer/{:uid}/cot', { params: { path: { ':uid': uid } }, body: { uids } });
            },
        };
        this.layer = Object.defineProperty(layer, 'missiontoken', { get: () => this.missiontoken });
        const contents = async () => (await call('GET', '/api/marti/missions/{:guid}', { params: { query: { changes: false, logs: false } } })).contents;
        this.contents = {
            list: async () => (await contents())
                .map((c: any) => ({ ...c.data, mission: this.guid, timestamp: c.timestamp, creatorUid: c.creatorUid, keywords: c.data.keywords || [], name: c.data.name ?? c.data.hash, submissionTime: c.data.submissionTime || c.timestamp }))
                .sort((a: any, b: any) => Date.parse(b.submissionTime) - Date.parse(a.submissionTime)),
            delete: async (hash: string) => { await call('DELETE', '/api/marti/missions/{:guid}/upload/{:hash}', { params: { path: { ':hash': hash } } }); },
        };
    }

    async fetch(): Promise<any> {
        const res = await server.GET('/api/marti/missions/{:guid}', {
            params: { path: { ':guid': this.guid }, query: { changes: false, logs: false } },
            headers: this.missiontoken ? { MissionAuthorization: this.missiontoken } : {},
        });
        if (res.error) throw new Error('Failed to fetch mission');
        this.meta = res.data;
        return res.data;
    }

    static async load(guid: string, opts: { missiontoken?: string } = {}): Promise<RestSubscription> {
        const headers: Record<string, string> = opts.missiontoken ? { MissionAuthorization: opts.missiontoken } : {};
        const mission = await server.GET('/api/marti/missions/{:guid}', {
            params: { path: { ':guid': guid }, query: { changes: false, logs: false } },
            headers,
        });
        if (mission.error) throw new Error('Failed to load mission');
        const role = await server.GET('/api/marti/missions/{:guid}/role', { params: { path: { ':guid': guid } }, headers });
        if (role.error) throw new Error('Failed to load mission role');
        return new RestSubscription(mission.data, role.data, opts.missiontoken);
    }
}

export default class Subscription {
    static async list(): Promise<any> {
        const { data, error } = await server.GET('/api/marti/mission', {
            params: { query: { passwordProtected: true, defaultRole: true, sort: 'createTime', order: 'desc' } },
        });
        if (error) throw new Error('Failed to list missions');
        return data;
    }

    static async load(guid: string, opts: any = {}): Promise<any> {
        const cls = await findHostClass(guid);
        if (!cls) return await RestSubscription.load(guid, opts);
        const sub = await cls.load(guid, opts);
        // The app's feature writer needs its own COT objects, which a bundle cannot make
        sub.feature.update = async (_worker: unknown, cot: any, o?: { skipNetwork?: boolean }) => {
            await saveFeature(guid, cot, Boolean(o?.skipNetwork));
        };
        return sub;
    }
}
