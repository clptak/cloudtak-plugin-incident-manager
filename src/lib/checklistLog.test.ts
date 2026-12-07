import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChecklist } from './checklistMarkdown.ts';
import { markLogged, setAnswer, setChecked, startRun } from './checklistRun.ts';
import { buildChecklistLog, pendingLogItems } from './checklistLog.ts';

const parsed = parseChecklist('# Intake\n## A\n- [ ] Where are you?\n- [ ] Battery %\n- [ ] Lights?\n');
if (!('checklist' in parsed)) throw new Error('fixture');
const T = '2026-12-06T10:00:00.000Z';
const time = (iso: string) => iso.slice(11, 16);

test('only checked items that are not logged yet are pending, in order', () => {
    let run = startRun(parsed.checklist, { id: 'r', now: T, by: 'Pat', label: 'caller Sam' });
    assert.deepEqual(pendingLogItems(run), []);
    run = setChecked(run, 'lights', true, '2026-12-06T10:07:00.000Z', 'Pat');
    run = setChecked(run, 'where-are-you', true, '2026-12-06T10:05:00.000Z', 'Pat');
    run = setAnswer(run, 'where-are-you', 'By the creek', T);
    assert.deepEqual(pendingLogItems(run).map((i) => i.id), ['where-are-you', 'lights']);
    run = markLogged(run, ['where-are-you'], T);
    assert.deepEqual(pendingLogItems(run).map((i) => i.id), ['lights']);
    assert.deepEqual(markLogged(run, ['where-are-you'], T).logged, ['where-are-you']);
});

test('the entry lists the question, answer and time of each item', () => {
    let run = startRun(parsed.checklist, { id: 'r', now: T, by: 'Pat', label: 'caller Sam' });
    run = setChecked(run, 'where-are-you', true, '2026-12-06T10:05:00.000Z', 'Pat');
    run = setAnswer(run, 'where-are-you', 'By the\n creek', T);
    run = setChecked(run, 'lights', true, '2026-12-06T10:07:00.000Z', 'Pat');
    const log = buildChecklistLog(run, pendingLogItems(run), time);
    assert.ok(log);
    assert.equal(log.content, [
        'Checklist: Intake (caller Sam) · 2 items checked',
        '• 10:05 Where are you?',
        '    Answer: By the creek',
        '• 10:07 Lights?',
    ].join('\n'));
    assert.deepEqual(log.keywords, ['checklist-log', 'checklist:intake', 'checklist-type:investigative']);
    assert.equal(buildChecklistLog(run, [], time), null);
});

test('an action checklist says so, names its role, and adds its own keywords', () => {
    const action = parseChecklist('---\ntype: action\nrole: Planning Section Chief\nkeywords: planning, handoff\n---\n# Shift change\n- [ ] Brief the next shift\n');
    assert.ok('checklist' in action);
    let run = startRun(action.checklist, { id: 'r', now: T, by: 'Pat' });
    run = setChecked(run, 'brief-the-next-shift', true, '2026-12-06T10:05:00.000Z', 'Pat');
    const log = buildChecklistLog(run, pendingLogItems(run), time);
    assert.ok(log);
    assert.equal(log.content, 'Action checklist: Shift change [Planning Section Chief] · 1 item checked\n• 10:05 Brief the next shift');
    run = setAnswer(run, 'brief-the-next-shift', 'Done at the\n  ICP', T);
    assert.equal(buildChecklistLog(run, pendingLogItems(run), time)?.content.split('\n')[2], '    Result: Done at the ICP');
    assert.deepEqual(log.keywords, ['checklist-log', 'checklist:shift-change', 'checklist-type:action', 'checklist-role:planning-section-chief', 'planning', 'handoff']);
});
