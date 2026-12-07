import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupByCategory, parseChecklist } from './checklistMarkdown.ts';

const SAMPLE = `# Intake questions*

Ask these of anyone who calls in.

## 1. Location

- [ ] Where did you start?
- [ ] How much water do you have? (number)
- [ ] Can you see lights? (choice: yes/no/unsure)
- [ ] Is there anyone we can
contact to reassure them?

## 2. Medical

- [x] Any allergies?
- [ ] Any allergies?
- plain note, not a question

- *Compiled by someone*
`;

test('headings, items and markers are read', () => {
    const parsed = parseChecklist(SAMPLE);
    assert.ok('checklist' in parsed);
    const { checklist } = parsed;
    assert.equal(checklist.title, 'Intake questions');
    assert.equal(checklist.id, 'intake-questions');
    assert.equal(checklist.intro, 'Ask these of anyone who calls in.');
    assert.deepEqual(checklist.sections.map((s) => s.title), ['Location', 'Medical']);
    const [loc, med] = checklist.sections;
    assert.deepEqual(loc.items.map((i) => i.kind), ['text', 'number', 'choice', 'text']);
    assert.deepEqual(loc.items[2].choices, ['yes', 'no', 'unsure']);
    assert.equal(loc.items[1].text, 'How much water do you have?');
    assert.equal(loc.items[3].text, 'Is there anyone we can contact to reassure them?');
    assert.equal(med.items.length, 2);
});

test('item ids come from the text and stay unique', () => {
    const parsed = parseChecklist(SAMPLE);
    assert.ok('checklist' in parsed);
    const ids = parsed.checklist.sections.flatMap((s) => s.items.map((i) => i.id));
    assert.equal(ids[0], 'where-did-you-start');
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(ids.slice(-2), ['any-allergies', 'any-allergies-2']);
    // Moving a question to another section keeps its id.
    const moved = parseChecklist('## B\n- [ ] Where did you start?\n');
    assert.ok('checklist' in moved);
    assert.equal(moved.checklist.sections[0].items[0].id, 'where-did-you-start');
});

test('a conversion error in the file is reported but does not stop the import', () => {
    const parsed = parseChecklist('## A\n- [ ] What car (make/plat- [ ]?\n');
    assert.ok('checklist' in parsed);
    assert.equal(parsed.warnings.length, 1);
    assert.match(parsed.warnings[0], /^Line 2:/);
});

test('files without items or that are too large are refused', () => {
    assert.ok('error' in parseChecklist('# Title\njust text'));
    assert.ok('error' in parseChecklist('x'.repeat(300_000)));
    const many = `## A\n${Array.from({ length: 301 }, (_, i) => `- [ ] Question ${i}`).join('\n')}`;
    assert.ok('error' in parseChecklist(many));
});

test('items before any heading, and a missing title, still work', () => {
    const parsed = parseChecklist('- [ ] One\n- [ ] Two (choice: only)\n', 'From the file name');
    assert.ok('checklist' in parsed);
    assert.equal(parsed.checklist.title, 'From the file name');
    assert.equal(parsed.checklist.sections[0].items[1].kind, 'text');
    assert.equal(parsed.checklist.sections[0].items[1].text, 'Two (choice: only)');
});

test('the header sets the kind, the role and cleaned keywords', () => {
    const parsed = parseChecklist([
        '---', 'type: Action', 'role: Planning Section Chief',
        'keywords: Lost-Subject, phone-interview, clue-log, ics-201, uid:x, Bad Word, lost-subject, checklist-log, im-settings',
        'owner: me', '---', '# T', '- [ ] One',
    ].join('\n'));
    assert.ok('checklist' in parsed);
    assert.equal(parsed.checklist.kind, 'action');
    assert.equal(parsed.checklist.role, 'Planning Section Chief');
    assert.deepEqual(parsed.checklist.keywords, ['lost-subject', 'phone-interview']);
    assert.equal(parsed.checklist.title, 'T');
    assert.equal(parsed.warnings.length, 7);
    assert.ok(parsed.warnings.some((w) => w.includes('reserved')));
    assert.ok(parsed.warnings.some((w) => w.includes('"owner"')));
});

test('a file with no header is investigative with no keywords; a bad type is reported', () => {
    const plain = parseChecklist('# T\n- [ ] One\n');
    assert.ok('checklist' in plain);
    assert.equal(plain.checklist.kind, 'investigative');
    assert.deepEqual(plain.checklist.keywords, []);
    const bad = parseChecklist('---\ntype: planning\n---\n# T\n- [ ] One\n');
    assert.ok('checklist' in bad);
    assert.equal(bad.checklist.kind, 'investigative');
    assert.equal(bad.warnings.length, 1);
    const unclosed = parseChecklist('---\ntype: action\n# T\n- [ ] One\n');
    assert.ok('checklist' in unclosed);
    assert.equal(unclosed.checklist.kind, 'investigative');
});

test('the header sets the category a checklist is listed under (#66)', () => {
    const parsed = parseChecklist('---\ncategory: **Subject interview**\n---\n# T\n- [ ] One\n');
    assert.ok('checklist' in parsed);
    assert.equal(parsed.checklist.category, 'Subject interview');
    assert.equal(parsed.warnings.length, 0);
    const none = parseChecklist('# T\n- [ ] One\n');
    assert.ok('checklist' in none);
    assert.equal(none.checklist.category, '');
});

test('checklists group under their categories, A to Z, with Other last (#66)', () => {
    const lists = [
        { t: 'a', c: 'Planning' }, { t: 'b', c: '' }, { t: 'c', c: 'investigation' },
        { t: 'd', c: 'planning' }, { t: 'e', c: 'Other' },
    ];
    const groups = groupByCategory(lists, (l) => l.c);
    assert.deepEqual(groups.map((g) => g.category), ['investigation', 'Planning', 'Other']);
    assert.deepEqual(groups.map((g) => g.items.map((l) => l.t)), [['c'], ['a', 'd'], ['b', 'e']]);
    assert.deepEqual(groupByCategory([], () => ''), []);
});
