import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    defaultSubject,
    prefillTheoreticalTimes,
    timesForPickedSubject,
    type SubjectTimes,
} from './theoreticalTimes.ts';

const jane: SubjectTimes = { id: '01', label: '01 — Jane', wentMissing: '2026-12-06T08:00', reportedMissing: '2026-12-06T10:30' };
const sam: SubjectTimes = { id: '02', label: '02 — Sam', wentMissing: '2026-12-06T09:00', reportedMissing: '' };
const CAD = '2026-12-06T11:00';

test('empty fields fill from the subject; the subject\'s reported time beats the CAD time (#68)', () => {
    assert.deepEqual(prefillTheoreticalTimes({ missing: '', reported: '' }, jane, CAD), {
        missing: '2026-12-06T08:00', reported: '2026-12-06T10:30',
    });
});

test('the CAD time is the fallback when the subject has no reported time', () => {
    assert.deepEqual(prefillTheoreticalTimes({ missing: '', reported: '' }, sam, CAD), {
        missing: '2026-12-06T09:00', reported: CAD,
    });
    assert.deepEqual(prefillTheoreticalTimes({ missing: '', reported: '' }, undefined, CAD), { missing: '', reported: CAD });
    assert.deepEqual(prefillTheoreticalTimes({ missing: '', reported: '' }, undefined, ''), { missing: '', reported: '' });
});

test('what the operator already has is never overwritten', () => {
    assert.deepEqual(
        prefillTheoreticalTimes({ missing: '2026-12-05T20:00', reported: '2026-12-05T22:00' }, jane, CAD),
        { missing: '2026-12-05T20:00', reported: '2026-12-05T22:00' },
    );
    assert.deepEqual(
        prefillTheoreticalTimes({ missing: '2026-12-05T20:00', reported: '' }, jane, CAD),
        { missing: '2026-12-05T20:00', reported: '2026-12-06T10:30' },
    );
});

test('the default subject is the first one', () => {
    assert.equal(defaultSubject([jane, sam]), jane);
    assert.equal(defaultSubject([]), undefined);
});

test('picking a subject replaces both times, never keeping the previous subject\'s', () => {
    assert.deepEqual(timesForPickedSubject(jane, CAD), { missing: '2026-12-06T08:00', reported: '2026-12-06T10:30' });
    assert.deepEqual(timesForPickedSubject(sam, CAD), { missing: '2026-12-06T09:00', reported: CAD });
    assert.deepEqual(timesForPickedSubject({ ...sam, wentMissing: '' }, ''), { missing: '', reported: '' });
});
