import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hypotheticalsFromPods, podsFromHypotheticals } from './whatIf.ts';

test('only boxes with a POD become searches in the next period (#74)', () => {
    const records = hypotheticalsFromPods({ a: 40, b: '', c: 0, d: 150 }, 2);
    assert.deepEqual(records, [
        { opNumber: 2, segmentUid: 'a', pod: 40 },
        { opNumber: 2, segmentUid: 'd', pod: 100 },
    ]);
    assert.deepEqual(podsFromHypotheticals(records), { a: 40, d: 100 });
});
