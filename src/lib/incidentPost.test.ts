import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    blankObjectiveRows,
    ics234MatrixRows,
    strategyTacticActionLines,
    type ObjectiveRow,
} from './incidentPost.ts';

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

test('ICS 201 actions: one line per tactic led by its strategy, no objective lines (#84)', () => {
    const rows = rowsWith(
        {
            objective: 'Provide for safety',
            strategies: [
                { text: 'Strategy 1', tactics: [{ text: 'Tactic 1.1' }, { text: 'Tactic 1.2' }] },
                { text: 'Strategy 2', tactics: [{ text: 'Tactic 2.1' }] },
            ],
        },
        {
            objective: 'Subject found by 0600',
            strategies: [{ text: 'Hasty', tactics: [{ text: 'Trail A' }] }],
        },
    );
    assert.deepEqual(strategyTacticActionLines(rows), [
        '1. Strategy 1 - 1.1 Tactic 1.1',
        '1. Strategy 1 - 1.2 Tactic 1.2',
        '2. Strategy 2 - 2.1 Tactic 2.1',
        '1. Hasty - 1.1 Trail A',
    ]);
});

test('ICS 201 actions: a strategy with no tactics keeps a line; a tactic with no strategy stands alone', () => {
    const rows = rowsWith({
        objective: 'Find subject',
        strategies: [
            { text: 'Containment', tactics: [{ text: '' }] },
            { text: '', tactics: [{ text: '' }, { text: 'Drone' }] },
        ],
    });
    assert.deepEqual(strategyTacticActionLines(rows), ['1. Containment', '2.2 Drone']);
});

test('ICS 201 actions: an objective with no strategies adds nothing', () => {
    assert.deepEqual(strategyTacticActionLines(rowsWith({ objective: 'Safety' })), []);
});
