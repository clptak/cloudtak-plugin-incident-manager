import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublishedCopy, polygonSources } from './polygonSources.ts';

const mission = { guid: 'common', mgmt: { guid: 'mgmt' } };
const ops = [{ guid: 'op1', name: 'OP 1' }, { guid: 'op2', name: 'OP 2' }];

test('MGMT, the common map and every OP are searched, open or closed (#73)', () => {
    assert.deepEqual(polygonSources(mission, ops).map((s) => s.guid), ['mgmt', 'common', 'op1', 'op2']);
});

test('the active DataSync is added once, and only a foreign one keeps its original', () => {
    assert.equal(polygonSources(mission, ops, { guid: 'op1' }).length, 4);
    const foreign = polygonSources(mission, ops, { guid: 'other', name: 'Other' }).at(-1);
    assert.equal(foreign?.label, 'Other');
    assert.equal(foreign?.keepOriginal, true);
});

test('published assignment copies are never offered', () => {
    const [mgmt, common, op] = polygonSources(mission, ops);
    const recorded = new Set(['copy']);
    const names = ['01', '02', '03'];
    assert.equal(isPublishedCopy(op, { uid: 'copy', callsign: 'Area' }, recorded, names), true);
    assert.equal(isPublishedCopy(op, { uid: 'x', callsign: '01' }, recorded, names), true);
    // Drawn by the planner while the OP sync was active (#73).
    assert.equal(isPublishedCopy(op, { uid: 'x', callsign: '04' }, recorded, names), false);
    assert.equal(isPublishedCopy(op, { uid: 'x', callsign: '04' }, recorded, null), true);
    assert.equal(isPublishedCopy(op, { uid: 'x', callsign: 'New Feature' }, recorded, names), false);
    assert.equal(isPublishedCopy(common, { uid: 'x', callsign: '01' }, recorded, names), false);
    assert.equal(isPublishedCopy(mgmt, { uid: 'copy', callsign: '01' }, recorded, names), false);
});
