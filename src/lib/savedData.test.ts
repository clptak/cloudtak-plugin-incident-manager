import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { assertWritable, clearSaved, guardWrites, loadOrSaved, markSaved, savedState } from './savedData.ts';

beforeEach(clearSaved);

const fail = async (): Promise<never> => { throw new Error('boom'); };
const copy = async () => ({ value: 'saved', savedAt: '2026-12-01T00:00:00Z' });

test('a reachable server behaves as before (#61)', async () => {
    assert.equal(await loadOrSaved({ load: async () => 'live', unreachable: async () => true, saved: copy }), 'live');
    await assert.rejects(loadOrSaved({ load: fail, unreachable: async () => false, saved: copy }), /boom/);
    assert.equal(savedState().showing, false);
});

test('an unreachable server shows the saved copy and marks it (#61)', async () => {
    assert.equal(await loadOrSaved({ load: fail, unreachable: async () => true, saved: copy }), 'saved');
    assert.deepEqual(savedState(), { showing: true, savedAt: '2026-12-01T00:00:00Z' });
});

test('with nothing saved the original error is thrown', async () => {
    await assert.rejects(loadOrSaved({ load: fail, unreachable: async () => true, saved: async () => null }), /boom/);
    assert.equal(savedState().showing, false);
});

test('the oldest saved time is kept', () => {
    markSaved('2026-12-03T00:00:00Z');
    markSaved('2026-12-01T00:00:00Z');
    markSaved();
    assert.equal(savedState().savedAt, '2026-12-01T00:00:00Z');
});

test('writes are refused while saved data is shown, and work after a reload (#61)', async () => {
    const written: string[] = [];
    const sub = guardWrites({ log: { create: async (text: string) => { written.push(text); } } });
    markSaved();
    assert.throws(assertWritable, /Not saved/);
    await assert.rejects(sub.log.create('stale'), /Not saved/);
    clearSaved();
    await sub.log.create('fresh');
    assert.deepEqual(written, ['fresh']);
});
