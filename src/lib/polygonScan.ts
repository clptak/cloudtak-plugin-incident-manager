/** Read the drawn polygons from every DataSync in polygonSources.ts (#73). */
import type { ActiveMission } from '../composables/useIncident.ts';
import type { OpPeriodRegistryEntry } from '../domain/entities.ts';
import { useMapStore } from '../host/map-store.ts';
import type { Feature } from '../host/types.ts';
import { loadSchemaSubscription, missionAuthToken } from './incidentSubscription.ts';
import { loadSubscription } from './offline.ts';
import { loadMissionSchema } from './missionSchema.ts';
import { opAssignmentsFromSchema } from './opAssignmentPersistence.ts';
import { isPublishedCopy, polygonSources, type PolygonSource } from './polygonSources.ts';
import { isSegmentCandidate, uidsInIncidentManagerFolders } from './segmentCandidates.ts';
import { segmentsFromSchema } from './segmentsPersistence.ts';

function activeDataSync(): { guid: string; name?: string; token?: string } | null {
    try {
        const active = useMapStore().mission;
        return active?.meta?.guid
            ? { guid: active.meta.guid, name: active.meta.name, token: active.missiontoken }
            : null;
    } catch {
        return null;
    }
}

/**
 * Polygons that could be a segment, with where each was found. Ones Incident
 * Manager made (its own folders, assignment copies in OP syncs) are left out.
 */
export async function scanPolygons(
    mission: ActiveMission,
    ops: readonly OpPeriodRegistryEntry[],
): Promise<{ feature: Feature; source: PolygonSource }[]> {
    let copies = new Set<string>();
    let segmentNames: string[] | null = null;
    try {
        const { schema } = await loadMissionSchema(await loadSchemaSubscription(mission));
        copies = new Set(opAssignmentsFromSchema(schema).flatMap((a) => (a.opFeatureUid ? [a.opFeatureUid] : [])));
        segmentNames = Object.values(segmentsFromSchema(schema)).map((segment) => segment.callsign);
    } catch { /* unreadable: isPublishedCopy then holds every number back */ }

    const sources = polygonSources({
        guid: mission.guid,
        token: missionAuthToken(mission) || undefined,
        mgmt: mission.mgmt ? { guid: mission.mgmt.guid, token: mission.mgmt.missionToken } : undefined,
    }, ops, activeDataSync());

    // Read together so a long incident does not wait on one OP after another.
    const reads = await Promise.all(sources.map(async (source) => {
        try {
            const sub = source.onMgmt
                ? await loadSchemaSubscription(mission)
                // Avoid Subscription.refresh -> layer.refresh during picker load;
                // feature.list({ refresh: true }) refreshes CoTs only.
                : await loadSubscription(source.guid, { missiontoken: source.token, reload: false });
            let own = new Set<string>();
            try {
                own = uidsInIncidentManagerFolders(await sub.layer.list());
            } catch { /* no folder list means no filtering */ }
            return { source, own, features: await sub.feature.list({ refresh: true }) as unknown as Feature[] };
        } catch {
            return null; // unreachable source
        }
    }));

    // Merged in source order, so a polygon already on MGMT wins.
    const found: { feature: Feature; source: PolygonSource }[] = [];
    const seen = new Set<string>();
    for (const read of reads) {
        if (!read) continue;
        const { source, own, features } = read;
        for (const feature of features) {
            const uid = String(feature.id ?? '');
            const type = (feature.geometry as { type?: string } | undefined)?.type;
            if (!uid || seen.has(uid)) continue;
            if (type !== 'Polygon' && type !== 'MultiPolygon') continue;
            const callsign = (feature.properties as { callsign?: string } | undefined)?.callsign;
            if (isPublishedCopy(source, { uid, callsign }, copies, segmentNames)) continue;
            // Any drawn polygon can become a segment, named or not (#69).
            if (!isSegmentCandidate(callsign, own.has(uid))) continue;
            seen.add(uid);
            found.push({ feature, source });
        }
    }
    return found;
}
