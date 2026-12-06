/**
 * Reading saved copies while the server cannot be reached (#61). Once any
 * saved copy is shown, the plugin's saves are refused until the user reloads,
 * so stale screens cannot overwrite newer entries.
 */

export interface SavedState {
    showing: boolean;
    /** When the oldest saved incident data on show was fetched, if known. */
    savedAt?: string;
}

let state: SavedState = { showing: false };
const listeners = new Set<(state: SavedState) => void>();

function set(next: SavedState): void {
    state = next;
    for (const listener of listeners) listener(state);
}

export function savedState(): SavedState {
    return state;
}

export function onSavedState(listener: (state: SavedState) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function markSaved(savedAt?: string): void {
    const oldest = [state.savedAt, savedAt].filter((v): v is string => !!v).sort()[0];
    set({ showing: true, savedAt: oldest });
}

/** Call when every screen is about to be loaded again. */
export function clearSaved(): void {
    set({ showing: false });
}

export const SAVE_REFUSED = 'Not saved: this shows saved data that may be out of date. '
    + 'Press Reload once the server can be reached, then try again.';

export function assertWritable(): void {
    if (state.showing) throw new Error(SAVE_REFUSED);
}

/**
 * `load` from the server; if that fails and the server cannot be reached, the
 * saved copy. Any other failure (no access, bad data) is thrown as before.
 */
export async function loadOrSaved<T>(opts: {
    load(): Promise<T>;
    unreachable(): Promise<boolean>;
    saved(): Promise<{ value: T; savedAt?: string } | null>;
}): Promise<T> {
    try {
        return await opts.load();
    } catch (err) {
        if (!await opts.unreachable()) throw err;
        const copy = await opts.saved().catch(() => null);
        if (!copy) throw err;
        markSaved(copy.savedAt);
        return copy.value;
    }
}

type Method = (...args: never[]) => unknown;

function refuseWhileSaved(target: unknown, names: readonly string[]): void {
    const record = target as Record<string, unknown> | undefined;
    for (const name of names) {
        const original = record?.[name];
        if (typeof original !== 'function') continue;
        record![name] = async (...args: never[]) => {
            assertWritable();
            return await (original as Method).apply(record, args);
        };
    }
}

/** Make one loaded DataSync subscription refuse writes while saved data is shown. */
export function guardWrites<T extends object>(sub: T): T {
    const parts = sub as { log?: unknown; contents?: unknown; feature?: unknown; layer?: unknown };
    refuseWhileSaved(parts.log, ['create', 'update', 'delete']);
    refuseWhileSaved(parts.contents, ['delete']);
    refuseWhileSaved(parts.feature, ['update', 'delete']);
    refuseWhileSaved(parts.layer, ['create', 'update', 'delete']);
    return sub;
}
