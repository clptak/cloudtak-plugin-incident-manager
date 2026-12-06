import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveMeta, resolveRoster, rosterFromReply, tokenUser } from './d4hRosterSource.ts';
import type { D4HRoster, D4HRosterMeta } from './d4hTypes.ts';

function roster(name: string, fetchedAt = '2026-12-01T00:00:00Z'): D4HRoster {
    return {
        meta: { fetchedAt, region: 'us', context: 'team', contextId: 1, memberCount: 1, equipmentCount: 0, warnings: [] },
        members: [{ id: 1, name }],
        equipment: [],
        externalResources: [],
    };
}

function deps(server: () => Promise<unknown>, saved: D4HRoster | null = roster('saved'), browser: D4HRoster | null = roster('browser')) {
    const written: D4HRoster[] = [];
    return {
        written,
        server,
        saved: async () => saved,
        browser: async () => browser,
        save: async (r: D4HRoster) => { written.push(r); },
    };
}

const fail = async (): Promise<never> => { throw new Error('offline'); };

test('the server answer wins and is saved, even with no members (#57)', async () => {
    const empty = { ...roster('x'), members: [] };
    const d = deps(async () => empty);
    assert.deepEqual((await resolveRoster(d))?.members, []);
    assert.equal(d.written.length, 1);
});

test('a failed or odd reply falls back to the saved copy and never overwrites it (#57)', async () => {
    for (const server of [fail, async () => ({ message: 'nope' }), async () => '<html>', async () => null]) {
        const d = deps(server);
        assert.equal((await resolveRoster(d))?.members[0].name, 'saved');
        assert.equal(d.written.length, 0);
    }
});

test('with nothing saved, D4H Personnel\'s browser copy is used, as before (#57)', async () => {
    assert.equal((await resolveRoster(deps(fail, null)))?.members[0].name, 'browser');
    assert.equal(await resolveRoster(deps(fail, null, null)), null);
});

test('a server that never synced leaves the browser sync in charge', async () => {
    const d = deps(async () => ({ ...roster('x', new Date(0).toISOString()), members: [] }));
    assert.equal((await resolveRoster(d))?.members[0].name, 'browser');
    assert.equal(d.written.length, 0);
});

test('a failing save still returns the server roster', async () => {
    const d = { ...deps(async () => roster('server')), save: fail };
    assert.equal((await resolveRoster(d))?.members[0].name, 'server');
});

test('only declared fields are kept from the server', () => {
    const reply = { ...roster('a'), incidents: [{ id: 9 }], members: [{ id: 1, name: 'a', groups: ['g'] }] };
    const kept = rosterFromReply(reply);
    assert.ok(kept && !('incidents' in kept));
    assert.deepEqual(kept.members, [{ id: 1, name: 'a' }]);
});

test('sync header: server, then saved, then browser', async () => {
    const meta = (contextName: string): D4HRosterMeta => ({ ...roster('x').meta, contextName });
    const source = (server: () => Promise<unknown>, saved: D4HRosterMeta | null) => ({
        server, saved: async () => saved, browser: async () => meta('browser'),
    });
    assert.equal((await resolveMeta(source(async () => ({ meta: meta('server'), server: {} }), meta('saved'))))?.contextName, 'server');
    assert.equal((await resolveMeta(source(async () => ({ meta: null }), meta('saved'))))?.contextName, 'saved');
    assert.equal((await resolveMeta(source(fail, null)))?.contextName, 'browser');
});

test('the user is read from the session token', () => {
    const token = `x.${Buffer.from(JSON.stringify({ email: 'a@example.test' })).toString('base64url')}.y`;
    assert.equal(tokenUser(token), 'a@example.test');
    assert.equal(tokenUser('garbage'), null);
    assert.equal(tokenUser(undefined), null);
});
