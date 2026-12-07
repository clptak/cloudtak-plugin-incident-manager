import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChecklist } from './checklistMarkdown.ts';
import { runFromValue, runProgress, runsFromSchema, setAnswer, setChecked, setCheckedAt, startRun, withRun } from './checklistRun.ts';

const parsed = parseChecklist('# Intake\n## A\n- [ ] Where are you?\n- [ ] Battery % (number)\n- [ ] Lights? (choice: yes/no)\n');
if (!('checklist' in parsed)) throw new Error('fixture');
const T0 = '2026-12-06T10:00:00.000Z';
const fresh = () => startRun(parsed.checklist, { id: 'run-1', now: T0, by: 'Pat', label: ' caller ' });

test('a new run copies the questions and starts unchecked', () => {
    const run = fresh();
    assert.equal(run.label, 'caller');
    assert.equal(run.sections[0].items.length, 3);
    assert.deepEqual(runProgress(run), { done: 0, total: 3 });
    assert.equal(run.sections[0].items[1].kind, 'number');
});

test('ticking stamps the time and who; unticking clears them; the input is not changed', () => {
    const run = fresh();
    const ticked = setChecked(run, 'where-are-you', true, '2026-12-06T10:05:00.000Z', 'Pat');
    const item = ticked.sections[0].items[0];
    assert.equal(item.checkedAt, '2026-12-06T10:05:00.000Z');
    assert.equal(item.checkedBy, 'Pat');
    assert.equal(run.sections[0].items[0].checked, false);
    assert.deepEqual(runProgress(ticked), { done: 1, total: 3 });
    const again = setChecked(ticked, 'where-are-you', true, '2026-12-06T11:00:00.000Z', 'Sam');
    assert.equal(again.sections[0].items[0].checkedAt, '2026-12-06T10:05:00.000Z');
    const cleared = setChecked(ticked, 'where-are-you', false, T0, 'Pat');
    assert.equal(cleared.sections[0].items[0].checkedAt, '');
});

test('the checked time can be corrected, but only to a real time on a checked item', () => {
    let run = setChecked(fresh(), 'where-are-you', true, T0, 'Pat');
    run = setCheckedAt(run, 'where-are-you', '2026-12-06T09:30:00.000Z', T0);
    assert.equal(run.sections[0].items[0].checkedAt, '2026-12-06T09:30:00.000Z');
    assert.equal(setCheckedAt(run, 'where-are-you', 'nope', T0), run);
    assert.equal(setCheckedAt(fresh(), 'where-are-you', '2026-12-06T09:30:00.000Z', T0).sections[0].items[0].checkedAt, '');
});

test('answers are kept, and a choice must be one of its options', () => {
    let run = setAnswer(fresh(), 'where-are-you', 'By the creek', T0);
    run = setAnswer(run, 'lights', 'yes', T0);
    run = setAnswer(run, 'lights', 'maybe', T0);
    assert.equal(run.sections[0].items[0].answer, 'By the creek');
    assert.equal(run.sections[0].items[2].answer, 'yes');
});

test('saved runs read back; malformed ones are dropped; newest first', () => {
    const a = setChecked(fresh(), 'where-are-you', true, T0, 'Pat');
    const b = { ...fresh(), id: 'run-2', startedAt: '2026-12-07T10:00:00.000Z' };
    const schema = { incident_response: { checklist_runs: [JSON.parse(JSON.stringify(a)), b, { id: '' }, 'x', { id: 'z' }] } };
    const runs = runsFromSchema(schema);
    assert.deepEqual(runs.map((r) => r.id), ['run-2', 'run-1']);
    assert.equal(runs[1].sections[0].items[0].checked, true);
    assert.equal(runFromValue({ id: 'r', sections: [{ items: [{ id: 'i', text: 't', checked: false, checkedAt: 'x' }] }] })?.sections[0].items[0].checkedAt, '');
    assert.deepEqual(runsFromSchema({}), []);
});

test('saving a run replaces the one with the same id', () => {
    const run = fresh();
    const updated = setAnswer(run, 'where-are-you', 'x', T0);
    const list = withRun([run, { ...run, id: 'other' }], updated);
    assert.equal(list.length, 2);
    assert.equal(list.find((r) => r.id === 'run-1')?.sections[0].items[0].answer, 'x');
});

test('a run keeps its checklist category; older saved runs have none (#66)', () => {
    const p = parseChecklist('---\ncategory: Planning\n---\n# T\n- [ ] One\n');
    assert.ok('checklist' in p);
    const run = startRun(p.checklist, { id: 'r', now: T0, by: 'Pat' });
    assert.equal(run.category, 'Planning');
    assert.equal(runFromValue(JSON.parse(JSON.stringify(run)))?.category, 'Planning');
    assert.equal(runFromValue({ id: 'old', sections: [] })?.category, '');
});
