/**
 * Which DataSyncs to search for drawn polygons (#73). CloudTAK draws onto
 * whatever DataSync is active, so the planner should not have to switch first.
 * Pure: no I/O.
 */
import { sameSegmentName } from './declaredSegments.ts';
import { isSegmentNumber } from './segmentCandidates.ts';

export interface PolygonSource {
    guid: string;
    token?: string;
    label: string;
    /** Already on the management sync: nothing to move. */
    onMgmt: boolean;
    /** An operational period's sync, which holds published assignment copies. */
    isOp: boolean;
    /** Not part of this incident: copy a chosen polygon, never delete it there. */
    keepOriginal: boolean;
}

export function polygonSources(
    mission: { guid: string; token?: string; mgmt?: { guid: string; token?: string } },
    ops: readonly { guid: string; name: string; ownerToken?: string }[],
    active?: { guid: string; name?: string; token?: string } | null,
): PolygonSource[] {
    const own = (guid: string, token: string | undefined, label: string, onMgmt = false): PolygonSource =>
        ({ guid, token, label, onMgmt, isOp: false, keepOriginal: false });
    // MGMT first, so a polygon seen twice counts as already being there.
    const sources = [
        ...(mission.mgmt ? [own(mission.mgmt.guid, mission.mgmt.token, 'MGMT', true)] : []),
        own(mission.guid, mission.token, 'common map'),
        // Closed periods too: their DataSync may still be the active one.
        ...ops.map((op) => ({ ...own(op.guid, op.ownerToken, op.name), isOp: true })),
    ];
    if (active?.guid && !sources.some((s) => s.guid === active.guid)) {
        sources.push({ ...own(active.guid, active.token, active.name || 'active DataSync'), keepOriginal: true });
    }
    return sources;
}

/**
 * Whether a polygon may be a published assignment copy that the field is using,
 * which must never be offered (picking it would move it off their map). Copies
 * are recorded on the assignment; on an OP sync a polygon carrying an existing
 * segment's number is treated as one too, in case that record is missing. A new
 * number (04 when 01-03 are registered) is the planner's own drawing.
 * `segmentNames` null means they could not be read: any number is then held back.
 */
export function isPublishedCopy(
    source: PolygonSource,
    polygon: { uid: string; callsign?: string },
    recorded: ReadonlySet<string>,
    segmentNames: readonly string[] | null,
): boolean {
    if (source.onMgmt) return false;
    if (recorded.has(polygon.uid)) return true;
    const callsign = polygon.callsign ?? '';
    if (!source.isOp || !isSegmentNumber(callsign)) return false;
    return segmentNames === null || segmentNames.some((name) => sameSegmentName(name, callsign));
}
