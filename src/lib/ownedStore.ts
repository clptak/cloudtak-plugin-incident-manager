/**
 * A small store in the plugin's own IndexedDB database. CloudTAK's data is
 * filtered per user, so entries are only handed back to the same user on the
 * same server; another user's entries are dropped.
 */
import { getRuntimeToken, stdurl } from '../host/std.ts';
import { tokenUser } from './d4hRosterSource.ts';

const STORE = 'saved';

interface Entry<T> {
    owner: string;
    value: T;
}

async function currentOwner(): Promise<string | null> {
    const user = tokenUser(await getRuntimeToken());
    return user ? `${stdurl('/').origin} ${user}` : null;
}

export function ownedStore<T>(dbName: string) {
    async function transact<R>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(dbName, 2);
            req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
        });
        try {
            return await new Promise<R>((resolve, reject) => {
                const transaction = db.transaction(STORE, mode);
                const req = run(transaction.objectStore(STORE));
                transaction.oncomplete = () => resolve(req.result);
                transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('Saving a copy failed'));
            });
        } finally {
            db.close();
        }
    }

    return {
        async get(key: string): Promise<T | null> {
            const owner = await currentOwner();
            if (!owner) return null;
            const entry = await transact('readonly', (store) => store.get(key)) as Entry<T> | undefined;
            if (!entry || entry.owner === owner) return entry?.value ?? null;
            // Someone else signed in here: drop the previous user's copies.
            await transact('readwrite', (store) => store.clear());
            return null;
        },
        async put(key: string, value: T): Promise<void> {
            const owner = await currentOwner();
            if (!owner) return;
            await transact('readwrite', (store) => store.put({ owner, value } satisfies Entry<T>, key));
        },
    };
}
