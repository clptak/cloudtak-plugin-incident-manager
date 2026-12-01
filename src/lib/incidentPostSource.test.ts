import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankObjectiveRows, pickPostObjectiveRows, type ObjectiveRow } from './incidentPost.ts';

function rows(text: string): ObjectiveRow[] {
    const r = blankObjectiveRows();
    r[0].objective = text;
    return r;
}

test('pickPostObjectiveRows: the source with content', () => {
    assert.equal(pickPostObjectiveRows(rows(''), 0, rows('From schema'), 5)[0].objective, 'From schema');
    assert.equal(pickPostObjectiveRows(rows('From logs'), 5, [], 0)[0].objective, 'From logs');
    assert.equal(pickPostObjectiveRows(rows(''), 0, [], 0)[0].objective, '');
});

test('pickPostObjectiveRows: both have content, the one saved last wins', () => {
    assert.equal(pickPostObjectiveRows(rows('Logs'), 10, rows('Schema'), 20)[0].objective, 'Schema');
    assert.equal(pickPostObjectiveRows(rows('Logs'), 20, rows('Schema'), 10)[0].objective, 'Logs');
    assert.equal(pickPostObjectiveRows(rows('Logs'), 10, rows('Schema'), 10)[0].objective, 'Logs');
});
