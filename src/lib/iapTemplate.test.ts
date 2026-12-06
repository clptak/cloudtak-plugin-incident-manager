import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTemplate, parseTemplate, templateFromPlan } from './iapTemplate.ts';
import type { IapCommsRow, IapPlan } from './iapPlanPersistence.ts';

const blankCommsRow = (): IapCommsRow => ({
    zone: '', ch: '', func: '', channelName: '', assignment: '',
    rxFreq: '', rxTone: '', txFreq: '', txTone: '', mode: '', remarks: '',
});

// Only the fields a template touches matter here.
const blankPlan = (): IapPlan => ({
    opNumber: 1, objectives: [], commandEmphasis: '', situationalAwareness: '',
    siteSafetyRequired: '', siteSafetyLocation: '', comms: [], commsSpecialInstructions: '',
    medical: { aidStations: '', transportation: '', hospitals: '', emergencyProcedures: '' },
    safetyMessage: '',
} as unknown as IapPlan);

const FILE = JSON.stringify({
    kind: 'template', schemaVersion: 1, name: 'County fair', reviewedOn: '2026-05-01',
    base: {
        objectives: ['Keep people safe', ' '],
        comms: [{ zone: '1', ch: '2', func: 'Command', channelName: 'CMD', rxFreq: '151.1', junk: 'x' }, {}],
        medical: { hospitals: 'County General', aidStations: 5 },
        safetyMessage: 'Hydrate', siteSafetyRequired: 'yes', siteSafetyLocation: 'Trailer 2',
    },
});

test('a template file is cleaned', () => {
    const parsed = parseTemplate(FILE);
    assert.ok('template' in parsed);
    const { base } = parsed.template;
    assert.deepEqual(base.objectives, ['Keep people safe']);
    assert.equal(base.comms.length, 1);
    assert.equal(base.comms[0].channelName, 'CMD');
    assert.equal(base.medical.aidStations, '');
    assert.equal(base.medical.hospitals, 'County General');
    assert.equal(parsed.template.reviewedOn, '2026-05-01');
});

test('files that are not usable templates are explained', () => {
    for (const text of ['{nope', '[]', '{"kind":"other"}', '{"kind":"template","schemaVersion":2}', 'x'.repeat(600_000)]) {
        assert.ok('error' in parseTemplate(text), text.slice(0, 30));
    }
});

test('a template fills an empty plan', () => {
    const parsed = parseTemplate(FILE);
    assert.ok('template' in parsed);
    const { plan, changes } = applyTemplate(blankPlan(), parsed.template);
    assert.deepEqual(plan.objectives, ['Keep people safe']);
    assert.equal(plan.comms.length, 1);
    assert.equal(plan.safetyMessage, 'Hydrate');
    assert.equal(plan.siteSafetyRequired, 'yes');
    assert.equal(plan.medical.hospitals, 'County General');
    assert.ok(changes.length >= 5);
});

test('what the IMT has typed is never replaced, and lists are not doubled', () => {
    const parsed = parseTemplate(FILE);
    assert.ok('template' in parsed);
    const mine = blankPlan();
    mine.objectives = ['Keep people safe', 'My own objective'];
    mine.safetyMessage = 'Wear helmets';
    mine.siteSafetyRequired = 'no';
    mine.medical.hospitals = 'Mercy';
    mine.comms = [{ ...blankCommsRow(), zone: '1', ch: '2', func: 'Command', channelName: 'CMD', rxFreq: '151.1' }];
    const { plan, changes } = applyTemplate(mine, parsed.template);
    assert.deepEqual(plan.objectives, ['Keep people safe', 'My own objective']);
    assert.equal(plan.safetyMessage, 'Wear helmets');
    assert.equal(plan.siteSafetyRequired, 'no');
    assert.equal(plan.medical.hospitals, 'Mercy');
    assert.equal(plan.comms.length, 1);
    assert.deepEqual(changes, ['Site safety plan location (ICS 208)']);
    assert.deepEqual(mine.objectives, ['Keep people safe', 'My own objective']);
});

test('a plan saved as a template reads back the same', () => {
    const plan = blankPlan();
    plan.objectives = ['A'];
    plan.safetyMessage = 'S';
    plan.comms = [{ ...blankCommsRow(), zone: '3', func: 'Tac' }];
    const template = templateFromPlan(plan, ' Fair ', '2026-06-01');
    const parsed = parseTemplate(JSON.stringify(template));
    assert.ok('template' in parsed);
    assert.deepEqual(parsed.template, { ...template, name: 'Fair' });
    assert.equal(applyTemplate(plan, parsed.template).changes.length, 0);
});
