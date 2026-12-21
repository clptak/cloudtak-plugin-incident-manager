/**
 * DataSync (mission) names are unique across a TAK Server. The plugin checks
 * a new name against the DataSyncs the user can see before creating one, and
 * explains the server's refusal when the clash is with one they can't see.
 */

const MAX_NAME = 1024;

function key(name: string): string {
    return name.trim().toLowerCase();
}

/** Names of the missions in a list response's items. */
export function missionNames(missions: unknown): string[] {
    if (!Array.isArray(missions)) return [];
    return missions
        .map((m) => (m && typeof m === 'object' ? (m as { name?: unknown }).name : undefined))
        .filter((n): n is string => typeof n === 'string');
}

/** True when a visible mission already has this name (TAK compares names without case). */
export function missionNameTaken(name: string, taken: readonly string[]): boolean {
    const k = key(name);
    return !!k && taken.some((t) => key(t) === k);
}

/** The base name, or the first "<base> (2)", "<base> (3)"… not taken. */
export function freeMissionName(base: string, taken: readonly string[]): string {
    const name = base.trim();
    if (!missionNameTaken(name, taken)) return name;
    for (let n = 2; n < 1000; n++) {
        const next = `${name} (${n})`;
        if (!missionNameTaken(next, taken)) return next;
    }
    return name;
}

/** Why a new DataSync name can't be used, or null when it can. */
export function missionNameProblem(name: string): string | null {
    const n = name.trim();
    if (!n) return 'Enter a name.';
    if (n.length > MAX_NAME) return `Use a name of at most ${MAX_NAME} characters.`;
    if (n.includes('/')) return 'The name cannot contain a forward slash (/).';
    return null;
}

/** The server refused because the name is in use (by a DataSync this user may not see). */
export function isNameConflict(status: number | undefined, message: string): boolean {
    return status === 409 || /already exists|duplicate|name.*(in use|taken)/i.test(message);
}

export function nameTakenMessage(name: string): string {
    return `A DataSync named "${name.trim()}" already exists on this TAK Server. Pick a different name.`;
}
