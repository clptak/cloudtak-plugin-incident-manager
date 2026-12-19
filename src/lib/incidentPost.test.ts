import assert from 'node:assert/strict';
import { test } from 'node:test';

import { blankObjectiveRows, ics234MatrixRows, type ObjectiveRow } from './incidentPost.ts';

function rowsWith(...objectives: Array<Partial<ObjectiveRow>>): ObjectiveRow[] {
    const rows = blankObjectiveRows();
    objectives.forEach((o, i) => Object.assign(rows[i], o));
    return rows;
}

test('each strategy gets its own row; later strategies leave the objective empty', () => {
    const rows = rowsWith({
        objective: 'Find subject',
        strategies: [
            { text: 'Hasty search', tactics: [{ text: 'Trail A' }, { text: 'Trail B' }] },
            { text: 'Containment', tactics: [{ text: 'Road block' }] },
        ],
    });
    assert.deepEqual(ics234MatrixRows(rows), [
        { objective: 'Find subject', strategy: '1. Hasty search', tactics: '1.1 Trail A\n1.2 Trail B' },
        { objective: '', strategy: '2. Containment', tactics: '2.1 Road block' },
    ]);
});

test('an objective with no strategy still gets one row', () => {
    const rows = rowsWith({ objective: 'Safety' });
    assert.deepEqual(ics234MatrixRows(rows), [{ objective: 'Safety', strategy: '', tactics: '' }]);
});

test('blank strategies are skipped but keep their numbers', () => {
    const rows = rowsWith({
        objective: 'Find subject',
        strategies: [
            { text: '', tactics: [{ text: '' }] },
            { text: 'Air', tactics: [{ text: '' }, { text: 'Drone' }] },
        ],
    });
    assert.deepEqual(ics234MatrixRows(rows), [
        { objective: 'Find subject', strategy: '2. Air', tactics: '2.2 Drone' },
    ]);
});

test('a strategy with tactics but no text still gets a row', () => {
    const rows = rowsWith({ objective: 'X', strategies: [{ text: ' ', tactics: [{ text: 'Grid' }] }] });
    assert.deepEqual(ics234MatrixRows(rows), [{ objective: 'X', strategy: '', tactics: '1.1 Grid' }]);
});

test('empty objectives and rows past visibleCount are left out', () => {
    const rows = rowsWith({ objective: 'One' }, {}, { objective: 'Three' });
    assert.deepEqual(ics234MatrixRows(rows).map((r) => r.objective), ['One', 'Three']);
    assert.deepEqual(ics234MatrixRows(rows, 2).map((r) => r.objective), ['One']);
});
