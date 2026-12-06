/**
 * The signed-in user's channels, from CloudTAK's public /api/marti/group route
 * (#63). If that fails, CloudTAK's own channel list is used as before.
 */
import { server } from '../host/std.ts';
import { useMapStore } from '../host/map-store.ts';
import { mergeGroups, type ChannelLike, type GroupRow } from './channelDefaults.ts';

export async function loadUserChannels(): Promise<ChannelLike[]> {
    try {
        const res = await server.GET('/api/marti/group', { params: { query: { useCache: true } } });
        if (!res.error && res.data) return mergeGroups(res.data.data as GroupRow[]);
    } catch {
        // fall through to CloudTAK's own list
    }
    return await useMapStore().worker.profile.loadChannels();
}
