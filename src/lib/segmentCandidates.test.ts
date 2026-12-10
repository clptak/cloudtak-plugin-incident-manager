import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    isIncidentManagerFolder,
    isIncidentManagerPath,
    isSegmentCandidate,
    isSegmentNumber,
    numbersForPolygons,
    planRenumber,
    freeSegmentNames,
    numberingProblem,
    planSequence,
    uidsInIncidentManagerFolders,
} from './segmentCandidates.ts';

test('only whole numbers are segment numbers', () => {
    assert.equal(isSegmentNumber(' 04 '), true);
    for (const bad of ['Trail buffer', '4a', '', undefined, 'A']) assert.equal(isSegmentNumber(bad), false);
});

test('polygons Incident Manager made are not offered unless already numbered (#69)', () => {
    for (const name of ['Search Area', 'ROW Segments', 'Segments', 'Assignments', 'LPB Hiker - ISRID',
        'LPB Hiker - ISRID (2)', 'WiSAR Distance Traveled', 'WiSAR Distance Traveled (2)', 'Search Area (3)', 'ISRID LPB Hiker WiSAR']) {
        assert.equal(isIncidentManagerFolder(name), true, name);
    }
    for (const name of ['Planning sketches', 'Trails', '', undefined]) assert.equal(isIncidentManagerFolder(name), false, String(name));
    assert.equal(isSegmentCandidate('Buffer', true), false);
    assert.equal(isSegmentCandidate('05', true), true);
    assert.equal(isSegmentCandidate('Buffer', false), true);
    assert.equal(isSegmentCandidate('', false), true);
});

test('the features in Incident Manager\'s own folders come from the folder list', () => {
    const owned = uidsInIncidentManagerFolders([
        { name: 'Search Area', uids: [{ data: 'a' }, { data: 'b' }] },
        { name: 'Trails', uids: [{ data: 'c' }] },
        { name: 'LPB Hiker - ISRID' },
        { name: 'Segments', uids: [{ data: 'd' }] },
    ]);
    assert.deepEqual([...owned].sort(), ['a', 'b', 'd']);
    assert.equal(uidsInIncidentManagerFolders([]).size, 0);
});

const poly = (uid: string, callsign: string) => ({ uid, callsign });

test('polygons are numbered in the order they are ticked, filling gaps (#69)', () => {
    assert.deepEqual(numbersForPolygons([poly('b', 'Buffer'), poly('a', '')], []), { b: '01', a: '02' });
    assert.deepEqual(numbersForPolygons([poly('x', 'New Feature')], ['01', '03']), { x: '02' });
    assert.deepEqual(numbersForPolygons([], ['01']), {});
});

test('a polygon\'s own number does not override the scheme', () => {
    assert.deepEqual(numbersForPolygons([poly('a', '5'), poly('b', '6')], ['01', '02']), { a: '03', b: '04' });
    assert.deepEqual(numbersForPolygons([poly('a', '03')], ['01', '02']), {});
});

test('a removed segment\'s number is the next one used', () => {
    assert.deepEqual(freeSegmentNames(['01', '3', '04'], 3), ['02', '05', '06']);
    assert.deepEqual(freeSegmentNames([], 1), ['01']);
});

test('gaps, repeats and odd names are reported; R.O.W. numbers are not gaps', () => {
    assert.equal(numberingProblem([]), '');
    assert.equal(numberingProblem(['01', '02', '03']), '');
    assert.equal(numberingProblem(['01', '03'], ['02']), '');
    assert.equal(numberingProblem(['01', '02', '03', '5', '6']), 'Missing: 04. Not in the 01, 02 form: 5, 6.');
    assert.equal(numberingProblem(['01', '01']), 'Used twice: 01.');
});

test('putting segments in order keeps their order and closes gaps', () => {
    const segs = { f: { callsign: '6' }, a: { callsign: '01' }, e: { callsign: '5' }, b: { callsign: '03' } };
    assert.deepEqual(planSequence(segs), { b: '02', e: '03', f: '04' });
    assert.deepEqual(planSequence(segs, ['02']), { e: '04', f: '05' });
});

test('a path is read by its top folder', () => {
    assert.equal(isIncidentManagerPath('/Search Area/'), true);
    assert.equal(isIncidentManagerPath('/'), false);
    assert.equal(isIncidentManagerPath(undefined), false);
});

const SEGS = { a: { callsign: '1' }, b: { callsign: '2' } };

test('renumbering to a free number renames one segment; to a taken one swaps them (#69)', () => {
    assert.deepEqual(planRenumber(SEGS, 'a', '5'), { renames: { a: '05' } });
    assert.deepEqual(planRenumber(SEGS, 'b', '1'), { renames: { b: '01', a: '02' } });
    assert.deepEqual(planRenumber(SEGS, 'a', ' 01 '), { renames: {} });
});

test('a renumber that would repeat a number is refused', () => {
    assert.ok('error' in planRenumber(SEGS, 'a', 'A'));
    assert.ok('error' in planRenumber(SEGS, 'gone', '3'));
    assert.ok('error' in planRenumber({ ...SEGS, c: { callsign: '2' } }, 'a', '2'));
});

