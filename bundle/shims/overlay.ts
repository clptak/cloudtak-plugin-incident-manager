/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/**
 * Stand-in for CloudTAK base/overlay.ts (OverlayManager). Creates the overlay over REST,
 * then tries to get the running map to notice it: first with reconcileOverlays alone,
 * then by handing the record to the app's sync worker (private).
 */
import { server } from './std.ts';
import { store } from './context.ts';

const known: any[] = [];

export async function refreshOverlays(): Promise<void> {
    const { data, error } = await server.GET('/api/profile/overlay', {
        params: { query: { limit: 100, page: 0, order: 'asc', sort: 'pos' } },
    });
    if (error) {
        console.warn('Incident Manager bundle: could not list overlays', error.message);
        return;
    }
    known.splice(0, known.length, ...(data.items ?? []));
}

function onMap(record: any): boolean {
    try {
        return Boolean(store('cloudtak').map.getSource(String(record.id)));
    } catch {
        return false;
    }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForMap(record: any, tries: number): Promise<boolean> {
    for (let i = 0; i < tries; i++) {
        await store('cloudtak').reconcileOverlays();
        if (onMap(record)) return true;
        await sleep(500);
    }
    return false;
}

export default class OverlayManager {
    static loadedByMode(mode: string, modeId: string): any {
        return known.find((o) => o.mode === mode && o.mode_id === modeId && onMap(o));
    }

    static async createLoaded(body: any): Promise<any> {
        const find = () => known.find((o) => o.mode === body.mode && o.mode_id === body.mode_id);
        await refreshOverlays();
        let record = find();
        if (record && onMap(record)) return record;

        if (!record) {
            const res = await server.POST('/api/profile/overlay', { body });
            if (!res.error) {
                record = res.data;
                known.push(record);
            } else {
                await refreshOverlays();
                record = find();
                if (!record) throw new Error(res.error.message);
            }
        }

        // The open map usually does not notice a new overlay; hand it to the sync worker (private)
        if (!await waitForMap(record, 16)) {
            await store('cloudtak').worker.sync.event({ type: 'overlay', action: 'create', body: record });
            if (!await waitForMap(record, 10)) throw new Error('Overlay was created but could not be loaded');
        }

        // Mission overlays load their DataSync in the background
        if (body.mode === 'mission') {
            for (let i = 0; i < 20; i++) {
                if (await store('cloudtak').loadMission(body.mode_id)) return record;
                await sleep(500);
            }
            throw new Error('Failed to load the Data Sync onto the map');
        }
        return record;
    }
}
