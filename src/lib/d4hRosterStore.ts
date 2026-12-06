/**
 * The plugin's own saved copy of the server's D4H roster (#57), in its own
 * IndexedDB database. The roster is filtered for one user, so the copy is
 * only handed back to the same user on the same server.
 */
import { getRuntimeToken, stdurl } from '../host/std.ts';
import { tokenUser } from './d4hRosterSource.ts';
import type { D4HRoster } from './d4hTypes.ts';

const DB_NAME = 'incident-manager-d4h';
const STORE = 'roster';
const KEY = 'latest';

interface Saved {
    owner: string;
    roster: D4HRoster;
}

async function currentOwner(): Promise<string | null> {
    const user = tokenUser(await getRuntimeToken());
    return user ? `${stdurl('/').origin} ${user}` : null;
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
    });
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = db.transaction(STORE, mode);
            const req = run(transaction.objectStore(STORE));
            transaction.oncomplete = () => resolve(req.result);
            transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('Roster storage failed'));
        });
    } finally {
        db.close();
    }
}

export async function savedRoster(): Promise<D4HRoster | null> {
    const owner = await currentOwner();
    if (!owner) return null;
    const saved = await transact('readonly', (store) => store.get(KEY)) as Saved | undefined;
    if (!saved || saved.owner === owner) return saved?.roster ?? null;
    // Someone else signed in here: drop the previous user's roster.
    await transact('readwrite', (store) => store.delete(KEY));
    return null;
}

export async function saveRoster(roster: D4HRoster): Promise<void> {
    const owner = await currentOwner();
    if (!owner) return;
    await transact('readwrite', (store) => store.put({ owner, roster } satisfies Saved, KEY));
}
