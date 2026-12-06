/** The plugin's own saved copy of the server's D4H roster (#57). */
import { ownedStore } from './ownedStore.ts';
import type { D4HRoster } from './d4hTypes.ts';

const store = ownedStore<D4HRoster>('incident-manager-d4h');

export function savedRoster(): Promise<D4HRoster | null> {
    return store.get('latest');
}

export function saveRoster(roster: D4HRoster): Promise<void> {
    return store.put('latest', roster);
}
