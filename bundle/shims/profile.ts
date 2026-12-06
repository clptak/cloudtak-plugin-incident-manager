/** Stand-in for CloudTAK base/profile.ts: the Plugin API's read-only profile. */
import { getApi } from './context.ts';

export default class ProfileConfig {
    static async fetch(): Promise<Record<string, unknown>> {
        return await getApi().profile.list() as Record<string, unknown>;
    }
}
