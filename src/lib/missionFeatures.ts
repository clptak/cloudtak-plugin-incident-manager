/**
 * Push GeoJSON features into a TAK mission (DataSync) via SubscriptionFeature.update
 * (same path as CloudTAK draw/buffer). Raw sendCOT can silently no-op when the
 * Atlas websocket is closed and does not refresh the mission overlay cache.
 */
import COT, { OriginMode } from '../host/cot.ts';
import { useMapStore } from '../host/map-store.ts';
import { server } from '../host/std.ts';
import type { Atlas, Feature } from '../host/types.ts';
import { withMissionFolderDest } from './folder.ts';
import { loadSubscription } from './offline.ts';
import { assertWritable } from './savedData.ts';

export interface RingStyle {
    stroke?: string;
    fill?: string;
    fillOpacity?: number;
    strokeWidth?: number;
    strokeStyle?: 'solid' | 'dashed' | 'dotted' | 'outlined';
}

function uuid(): string {
    return (globalThis.crypto && 'randomUUID' in globalThis.crypto)
        ? globalThis.crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
}

/** Strip Vue reactive proxies before IndexedDB / Comlink structured clone. */
function toPlainFeature(feat: Feature): Feature {
    return JSON.parse(JSON.stringify(feat)) as Feature;
}

function plainRing(ring: [number, number][]): [number, number][] {
    return ring.map(([lng, lat]) => [lng, lat] as [number, number]);
}

function plainCenter(center: [number, number]): [number, number] {
    return [center[0], center[1]];
}

async function ensureConnOpen(worker: ReturnType<typeof useMapStore>['worker']): Promise<void> {
    if (await worker.conn.isOpen) return;
    await worker.conn.connect(await worker.username);
    if (!(await worker.conn.isOpen)) {
        throw new Error('TAK connection is not open. Connect to the map and try again.');
    }
}

async function pushFeatureToMission(
    missionGuid: string,
    feat: Feature,
    missionToken?: string,
    folderUid?: string,
): Promise<string> {
    const mapStore = useMapStore();
    await ensureConnOpen(mapStore.worker);

    const sub = await loadSubscription(missionGuid, {
        missiontoken: missionToken,
        subscribed: true,
        reload: false,
    });

    const plain = toPlainFeature(feat);
    const cot = await COT.load(plain, {
        mode: OriginMode.MISSION,
        mode_id: missionGuid,
    }, { skipSave: true });

    if (folderUid) {
        // SubscriptionFeature.update overwrites dest to { 'mission-guid' } only,
        // losing the folder. Send with an explicit dest.path (= layer UID) so
        // TAK files the CoT into the folder on ingest, and only write locally.
        await sub.feature.update(mapStore.worker as unknown as Atlas, cot, { skipNetwork: true });
        await mapStore.worker.conn.sendCOT(withMissionFolderDest(plain, missionGuid, folderUid));
    } else {
        await sub.feature.update(mapStore.worker as unknown as Atlas, cot);
    }

    return String(feat.id);
}

/**
 * Send a single closed polygon ring to a mission. `ring` is a closed array of
 * [lng, lat] (first == last). Returns the feature id sent.
 *
 * Pass `id` to reuse an existing CoT uuid: TAK treats a repeat uid as an update,
 * so the polygon is replaced in place rather than duplicated. Omit it for a new
 * ring (a uuid is generated and returned).
 */
export async function pushPolygonToMission(opts: {
    missionGuid: string;
    missionToken?: string;
    callsign: string;
    ring: [number, number][];
    center: [number, number];
    style?: RingStyle;
    id?: string;
    /** Mission layer (folder) UID to file the CoT under on ingest. */
    folderUid?: string;
}): Promise<string> {
    const now = new Date().toISOString();
    const id = opts.id ?? uuid();
    const style = opts.style ?? {};

    const center = plainCenter(opts.center);
    const ring = plainRing(opts.ring);

    const feat: Feature = {
        id,
        type: 'Feature',
        path: '/',
        properties: {
            id,
            type: 'u-d-f',
            how: 'h-g-i-g-o',
            callsign: opts.callsign,
            center,
            time: now,
            start: now,
            stale: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
            stroke: style.stroke ?? '#ff9900',
            'stroke-opacity': 1,
            'stroke-width': style.strokeWidth ?? 3,
            'stroke-style': style.strokeStyle ?? 'solid',
            fill: style.fill ?? style.stroke ?? '#ff9900',
            'fill-opacity': style.fillOpacity ?? 0.15,
        },
        geometry: {
            type: 'Polygon',
            coordinates: [ring],
        },
    } as unknown as Feature;

    return pushFeatureToMission(opts.missionGuid, feat, opts.missionToken, opts.folderUid);
}

/**
 * Send a LineString (GPS track log, route) to a mission. `line` is an ordered
 * array of [lng, lat]. Returns the feature id sent.
 *
 * `u-d-f` with a LineString geometry is the same CoT type CloudTAK's own line
 * draw tool emits, so the track renders and edits like any drawn line.
 */
export async function pushLineToMission(opts: {
    missionGuid: string;
    missionToken?: string;
    callsign: string;
    line: [number, number][];
    remarks?: string;
    stroke?: string;
    strokeWidth?: number;
    id?: string;
    /** Mission layer (folder) UID to file the CoT under on ingest. */
    folderUid?: string;
}): Promise<string> {
    if (opts.line.length < 2) throw new Error('A track needs at least two points');

    const now = new Date().toISOString();
    const id = opts.id ?? uuid();
    const line = opts.line.map(([lng, lat]) => [lng, lat] as [number, number]);
    const mid = line[Math.floor(line.length / 2)];

    const feat: Feature = {
        id,
        type: 'Feature',
        path: '/',
        properties: {
            id,
            type: 'u-d-f',
            how: 'h-g-i-g-o',
            callsign: opts.callsign,
            center: plainCenter(mid),
            time: now,
            start: now,
            stale: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
            remarks: opts.remarks,
            stroke: opts.stroke ?? '#00d1ff',
            'stroke-opacity': 1,
            'stroke-width': opts.strokeWidth ?? 3,
            'stroke-style': 'solid',
        },
        geometry: {
            type: 'LineString',
            coordinates: line,
        },
    } as unknown as Feature;

    return pushFeatureToMission(opts.missionGuid, feat, opts.missionToken, opts.folderUid);
}

/**
 * Send a single point marker to a mission. `point` is [lng, lat]. Returns the
 * feature id sent. Pass `id` to update an existing marker in place.
 */
export async function pushPointToMission(opts: {
    missionGuid: string;
    missionToken?: string;
    callsign: string;
    point: [number, number];
    type?: string;
    icon?: string;
    id?: string;
}): Promise<string> {
    const now = new Date().toISOString();
    const id = opts.id ?? uuid();

    const feat: Feature = {
        id,
        type: 'Feature',
        path: '/',
        properties: {
            id,
            type: opts.type ?? 'a-f-G',
            how: 'h-g-i-g-o',
            callsign: opts.callsign,
            icon: opts.icon,
            time: now,
            start: now,
            stale: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
        },
        geometry: {
            type: 'Point',
            coordinates: plainCenter(opts.point),
        },
    } as unknown as Feature;

    return pushFeatureToMission(opts.missionGuid, feat, opts.missionToken);
}

/**
 * Update an existing mission CoT's remarks in place (same path as draw/buffer).
 * Returns `missing` when the uuid is not on the mission.
 */
export async function updateMissionFeatureRemarks(opts: {
    missionGuid: string;
    missionToken?: string;
    uid: string;
    remarks: string;
}): Promise<'updated' | 'missing'> {
    const sub = await loadSubscription(opts.missionGuid, {
        missiontoken: opts.missionToken,
        subscribed: true,
        reload: false,
    });

    const feats = await sub.feature.list({ refresh: true }) as Feature[];
    const match = feats.find((f) => String(f.id) === opts.uid);
    if (!match) return 'missing';

    const feat = toPlainFeature(match);
    feat.properties = {
        ...feat.properties,
        remarks: opts.remarks.trim(),
    };

    await pushFeatureToMission(opts.missionGuid, feat, opts.missionToken);
    return 'updated';
}

/**
 * Rename an existing mission CoT in place: same uid, shape and style.
 * Returns `missing` when the uuid is not on the mission.
 */
export async function renameMissionFeature(opts: {
    missionGuid: string;
    missionToken?: string;
    uid: string;
    callsign: string;
}): Promise<'updated' | 'missing'> {
    const sub = await loadSubscription(opts.missionGuid, {
        missiontoken: opts.missionToken,
        subscribed: true,
        reload: false,
    });

    const feats = await sub.feature.list({ refresh: true }) as Feature[];
    const match = feats.find((f) => String(f.id) === opts.uid);
    if (!match) return 'missing';

    const feat = toPlainFeature(match);
    feat.properties = { ...feat.properties, callsign: opts.callsign };

    await pushFeatureToMission(opts.missionGuid, feat, opts.missionToken);
    return 'updated';
}

/**
 * Delete a feature from a mission by its CoT uuid via the REST endpoint
 * (DELETE /api/marti/missions/:guid/cot/:uid). Used to drop a ring polygon when
 * its search-area log entry is removed.
 */
export async function deletePolygonFromMission(opts: {
    missionGuid: string;
    uid: string;
    missiontoken?: string;
}): Promise<void> {
    const headers: Record<string, string> = {};
    if (opts.missiontoken) headers.MissionAuthorization = opts.missiontoken;

    assertWritable();
    const { error } = await server.DELETE('/api/marti/missions/{:guid}/cot/{:uid}', {
        params: { path: { ':guid': opts.missionGuid, ':uid': opts.uid } },
        headers,
    });

    if (error) throw new Error('Failed to delete mission feature');
}
