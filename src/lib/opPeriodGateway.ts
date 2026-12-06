/**
 * OpPeriodGateway adapter: OP DataSync lifecycle over CloudTAK's Marti routes.
 * Phase 0 findings applied here:
 * - OP syncs are created role-enabled (`defaultRole: MISSION_READONLY_SUBSCRIBER`)
 *   or later role flips would 400 (MissionApi.java:2972);
 * - every privileged op sends the owner token via MissionAuthorization —
 *   without it the request rides the defaultRole and 403s;
 * - the owner token from create MUST be persisted (registry, Sworn-side).
 */

import { server } from '../host/std.ts';
import type { OpPeriodRegistryEntry } from '../domain/entities.ts';
import type { OpPeriodGateway } from '../domain/ports.ts';
import { sameChannels } from '../domain/registry.ts';
import { ensureMissionFolder } from './folder.ts';
import { loadSubscription } from './offline.ts';
import { assertWritable } from './savedData.ts';

function authHeaders(op: OpPeriodRegistryEntry): Record<string, string> {
    return op.ownerToken ? { MissionAuthorization: op.ownerToken } : {};
}

/** A mission's groups from a Marti response (array, single string, or absent). */
function groupsOf(mission: unknown): string[] | null {
    const groups = (mission as { groups?: unknown } | undefined)?.groups;
    if (Array.isArray(groups)) return groups.filter((g): g is string => typeof g === 'string');
    if (typeof groups === 'string' && groups) return [groups];
    return null;
}

async function currentGroups(op: OpPeriodRegistryEntry): Promise<string[] | null> {
    const res = await server.GET('/api/marti/missions/{:guid}', {
        params: { path: { ':guid': op.guid }, query: { changes: false, logs: false } },
        headers: authHeaders(op),
    });
    return res.error ? null : groupsOf(res.data);
}

export function createOpPeriodGateway(): OpPeriodGateway {
    return {
        async create(op) {
            // Writable by default (Paul, 2026-08-06): field personnel must add
            // markers/logs immediately on subscribe. OP-close enforcement is the
            // channel strip (volunteers lose the mission entirely) — stronger and
            // simpler than per-user demotion, which is illegal below defaultRole
            // on password-less missions anyway (MissionServiceDefaultImpl.java:4219).
            // No keywords on create: node-tak sets them with a second request
            // and returns THAT response, which has no token - the owner token
            // would be lost. Keywords are set afterwards with the token.
            assertWritable();
            const res = await server.POST('/api/marti/mission', {
                body: {
                    name: op.name,
                    group: op.channels,
                    description: op.description ?? '',
                    defaultRole: 'MISSION_SUBSCRIBER',
                },
            });
            if (res.error) throw new Error(res.error.message);
            const entry: OpPeriodRegistryEntry = {
                opNumber: op.opNumber,
                name: res.data.name,
                guid: res.data.guid,
                status: 'open',
                channels: op.channels,
            };
            const token = (res.data as { token?: string }).token;
            if (token) entry.ownerToken = token;
            if (op.keywords?.length) {
                const kw = await server.PATCH('/api/marti/missions/{:guid}', {
                    params: { path: { ':guid': entry.guid } },
                    headers: authHeaders(entry),
                    body: { keywords: op.keywords },
                });
                if (kw.error) throw new Error(`OP sync created, but setting its keywords failed: ${kw.error.message}`);
            }
            return entry;
        },

        async setSubscriberRole(op, subscriber) {
            assertWritable();
            const res = await server.PUT('/api/marti/missions/{:guid}/role', {
                params: { path: { ':guid': op.name } },
                headers: authHeaders(op),
                body: {
                    clientUid: subscriber.clientUid,
                    username: subscriber.username,
                    role: subscriber.role,
                },
            });
            if (res.error) throw new Error(res.error.message);
        },

        async listSubscribers(op) {
            const res = await server.GET('/api/marti/missions/{:guid}/subscriptions/roles', {
                params: { path: { ':guid': op.name } },
                headers: authHeaders(op),
            });
            if (res.error) throw new Error(res.error.message);
            const data = (res.data as { data?: unknown }).data;
            if (!Array.isArray(data)) return [];
            return data.map((raw) => {
                const rec = raw as {
                    clientUid?: string;
                    username?: string;
                    role?: { type?: string };
                };
                return {
                    clientUid: rec.clientUid ?? '',
                    username: rec.username ?? '',
                    role: rec.role?.type ?? '',
                };
            }).filter((s) => s.clientUid || s.username);
        },

        async setChannels(op, channels) {
            // By guid, not name: with no owner token saved (OPs created before
            // the token fix), CloudTAK falls back to the caller's own stored
            // subscription token, which it can only find by mission guid.
            assertWritable();
            const res = await server.PATCH('/api/marti/missions/{:guid}', {
                params: { path: { ':guid': op.guid } },
                headers: authHeaders(op),
                body: { groups: channels },
            });
            if (res.error) throw new Error(res.error.message);
            // TAK Server can answer 200 and leave the groups as they were
            // (caller not the mission owner, or not in every group being set).
            // Trust only what the mission reports back.
            const applied = groupsOf(res.data) ?? await currentGroups(op);
            if (!applied || !sameChannels(applied, channels)) {
                const why = op.ownerToken
                    ? 'You must be a member of every channel being set, and the OP owner token must be valid.'
                    : 'No owner token is saved for this OP, and your own subscription to it does not carry '
                        + 'owner rights. Close and reopen the OP from the account that created it, or change '
                        + 'its channels as a TAK admin.';
                throw new Error(
                    `TAK Server did not apply the channel change to ${op.name} `
                    + `(asked for ${channels.join(', ')}; it has ${applied?.join(', ') || 'unknown'}). ${why}`,
                );
            }
        },

        async ensureFolder(op, name) {
            // Mission folders are UID-typed MissionLayers. ensureMissionFolder
            // needs a Subscription for its local layer cache, so load one with
            // the OP owner token — the manager is not necessarily subscribed
            // to the OP sync, and without the token the request rides the
            // mission defaultRole (Phase 0 finding).
            const sub = await loadSubscription(op.guid, {
                missiontoken: op.ownerToken || undefined,
                reload: false,
            });
            const layer = await ensureMissionFolder(sub, name);
            return layer.uid;
        },
    };
}
