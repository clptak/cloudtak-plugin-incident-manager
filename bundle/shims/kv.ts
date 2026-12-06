/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Stand-in for CloudTAK base/kv.ts: reads the D4H roster from the D4H Personnel server route. */
import { std } from './host.ts';

export default class KV {
    static async value(key: string): Promise<string | undefined> {
        const meta = key === 'd4h:meta';
        try {
            const data = await std(meta ? '/api/d4h/meta' : '/api/d4h/roster') as any;
            const value = meta ? data?.meta : data;
            return value ? JSON.stringify(value) : undefined;
        } catch (err) {
            console.warn(`${key} not available`, err);
            return undefined;
        }
    }
}
