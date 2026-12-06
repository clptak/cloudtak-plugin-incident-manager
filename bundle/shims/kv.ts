/**
 * Stand-in for CloudTAK base/kv.ts. The plugin reads only D4H Personnel's
 * browser keys through it, and a bundle cannot reach CloudTAK's database;
 * lib/d4hRoster.ts asks the server and keeps its own copy instead.
 */
export default class KV {
    static async value(): Promise<string | undefined> {
        return undefined;
    }
}
