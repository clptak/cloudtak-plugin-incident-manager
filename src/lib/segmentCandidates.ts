/**
 * Which polygons can become segments, and what number each gets (#69).
 * Any drawn polygon can be a segment, whatever it is named. The plugin owns the
 * numbering: 01, 02, 03... handed out in the order the polygons are ticked,
 * filling the lowest gap first. A gap or repeat is reported so it can be fixed. Polygons
 * Incident Manager made itself (search areas, LPB rings, assignments) are left
 * out so the list stays about what the planner drew. Pure: no I/O.
 */
import { sameSegmentName } from './declaredSegments.ts';

/** Folders Incident Manager files its own polygons under. */
const OWN_FOLDERS = new Set([
    'search area', 'row segments', 'segments', 'assignments', 'wisar distance traveled',
]);

/** True when a mission folder (layer) name is one Incident Manager writes to. */
export function isIncidentManagerFolder(name: string | undefined): boolean {
    // A repeat run gets its own folder with a counter: "WiSAR Distance Traveled (2)".
    const top = (name ?? '').trim().toLowerCase().replace(/\s*\(\d+\)$/, '');
    if (!top) return false;
    return OWN_FOLDERS.has(top) || top.startsWith('lpb ') || top.includes(' lpb ');
}

/** True when a feature's folder path is one Incident Manager writes to. */
export function isIncidentManagerPath(path: string | undefined): boolean {
    return isIncidentManagerFolder((path ?? '').split('/').map((p) => p.trim()).find(Boolean));
}

/**
 * Uids of the features filed in Incident Manager's own folders, read from the
 * mission's folder (layer) list. A feature's own `path` does not follow the
 * folder it is filed in, so the folders are the reliable source.
 */
export function uidsInIncidentManagerFolders(
    layers: readonly { name?: string; uids?: readonly { data: string }[] }[],
): Set<string> {
    const out = new Set<string>();
    for (const layer of layers) {
        if (!isIncidentManagerFolder(layer.name)) continue;
        for (const entry of layer.uids ?? []) out.add(entry.data);
    }
    return out;
}

/** ICS segment numbers are whole numbers; letters are for Divisions. */
export function isSegmentNumber(callsign: string | undefined): boolean {
    return /^\d+$/.test((callsign ?? '').trim());
}

/**
 * Whether a polygon is offered as a segment: numbered ones always (as before),
 * others unless Incident Manager made them (it is in one of its own folders).
 */
export function isSegmentCandidate(callsign: string | undefined, madeByIncidentManager: boolean): boolean {
    return isSegmentNumber(callsign) || !madeByIncidentManager;
}

/**
 * The renames needed to give segment `uid` the number `wanted`: just that
 * segment when the number is free, or a swap when another segment has it.
 * Returns uid -> new number (empty when nothing changes), or why it cannot be
 * done. Only segments in the search hold numbers.
 */
export function planRenumber(
    segments: Readonly<Record<string, { callsign: string }>>,
    uid: string,
    wanted: string,
): { renames: Record<string, string> } | { error: string } {
    const current = segments[uid]?.callsign;
    if (current === undefined) return { error: 'That segment is no longer in the search.' };
    if (!isSegmentNumber(wanted) || Number(wanted) < 1) return { error: 'Segment numbers are whole numbers, starting at 1.' };
    const name = formatSegmentNumber(Number(wanted));
    if (sameSegmentName(current, name)) return { renames: {} };
    const holders = Object.keys(segments).filter((id) => id !== uid && sameSegmentName(segments[id].callsign, name));
    if (holders.length > 1) return { error: `More than one segment is numbered ${name}. Renumber one of those first.` };
    if (holders.length === 1) return { renames: { [uid]: name, [holders[0]]: isSegmentNumber(current) ? formatSegmentNumber(Number(current)) : current } };
    return { renames: { [uid]: name } };
}

/** Segment numbers are always written with two digits: 01, 02... 10, 11. */
export function formatSegmentNumber(n: number): string {
    return String(n).padStart(2, '0');
}

function numbersIn(names: readonly string[]): number[] {
    return names.filter((t) => isSegmentNumber(t)).map((t) => Number(t.trim()));
}

/** The lowest `count` segment numbers not in `taken`, so a removed number is used again. */
export function freeSegmentNames(taken: readonly string[], count: number): string[] {
    const used = new Set(numbersIn(taken));
    const out: string[] = [];
    for (let n = 1; out.length < count; n++) {
        if (!used.has(n)) out.push(formatSegmentNumber(n));
    }
    return out;
}

/**
 * The new name of each polygon being added, in the order given (the order they
 * were ticked), whatever it is called now. `existingNames` are the numbers in
 * use. Returns uid -> new name, leaving out polygons already named that way.
 */
export function numbersForPolygons(
    polygons: readonly { uid: string; callsign: string }[],
    existingNames: readonly string[],
): Record<string, string> {
    const names = freeSegmentNames(existingNames, polygons.length);
    return Object.fromEntries(polygons.flatMap((p, i) => (p.callsign === names[i] ? [] : [[p.uid, names[i]]])));
}

/**
 * What is wrong with the numbering, in words, or '' when it runs 01, 02, 03...
 * `reserved` are numbers held outside this list (R.O.W. segments): they are not
 * missing.
 */
export function numberingProblem(names: readonly string[], reserved: readonly string[] = []): string {
    if (!names.length) return '';
    const own = numbersIn(names);
    const held = new Set([...own, ...numbersIn(reserved)]);
    const missing: string[] = [];
    for (let n = 1; n < Math.max(0, ...own); n++) {
        if (!held.has(n)) missing.push(formatSegmentNumber(n));
    }
    const repeated = [...new Set(own.filter((n, i) => own.indexOf(n) !== i))].map(formatSegmentNumber);
    const odd = names.filter((t) => !isSegmentNumber(t) || t !== formatSegmentNumber(Number(t)));
    const problems: string[] = [];
    if (missing.length) problems.push(`Missing: ${missing.join(', ')}.`);
    if (repeated.length) problems.push(`Used twice: ${repeated.join(', ')}.`);
    if (odd.length) problems.push(`Not in the 01, 02 form: ${odd.join(', ')}.`);
    return problems.join(' ');
}

/**
 * The renames that make the segments run 01, 02, 03... keeping their present
 * order and stepping over `reserved` numbers. Returns uid -> new name.
 */
export function planSequence(
    segments: Readonly<Record<string, { callsign: string }>>,
    reserved: readonly string[] = [],
): Record<string, string> {
    const rank = (uid: string): number => (isSegmentNumber(segments[uid].callsign)
        ? Number(segments[uid].callsign) : Number.MAX_SAFE_INTEGER);
    const ordered = Object.keys(segments).sort((a, b) => rank(a) - rank(b));
    const names = freeSegmentNames(reserved, ordered.length);
    return Object.fromEntries(ordered.flatMap((uid, i) => (segments[uid].callsign === names[i] ? [] : [[uid, names[i]]])));
}
