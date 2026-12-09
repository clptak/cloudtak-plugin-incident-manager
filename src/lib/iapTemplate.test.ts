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
    safetyMessage: '', divisions: [], assignments: [],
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

const WITH_LINES = JSON.stringify({
    kind: 'template', schemaVersion: 1, name: 'Barricade',
    divisions: [{ name: 'Inner', supervisor: 'Sgt Lee' }],
    assignments: [
        { label: 'Entry team', supervisor: 'Lee', workAssignment: 'Make entry', division: 'Inner',
          contacts: [{ nameFunction: 'Team lead', contact: '555-0101' }, {}] },
        { label: 'Day two only', division: 'Inner', operationalPeriod: 2 },
        { label: '', workAssignment: 'no label, dropped' },
        { label: 'Bad period', operationalPeriod: 0 },
    ],
});

test('standing assignments become 204 lines not tied to a segment', () => {
    const parsed = parseTemplate(WITH_LINES);
    assert.ok('template' in parsed);
    assert.equal(parsed.template.assignments.length, 3);
    const { plan, changes } = applyTemplate({ ...blankPlan(), divisions: [], assignments: [] }, parsed.template);
    assert.deepEqual(plan.assignments.map((a) => a.label), ['Entry team', 'Bad period']);
    assert.equal(plan.assignments[0].segmentUid, '');
    assert.equal(plan.assignments[0].contacts.length, 1);
    assert.equal(plan.divisions.length, 1);
    assert.equal(plan.assignments[0].divisionId, plan.divisions[0].id);
    assert.equal(plan.divisions[0].supervisor, 'Sgt Lee');
    assert.ok(changes.some((c) => c.includes('2 assignments')));
});

test('a period-tagged line applies only to its own period', () => {
    const parsed = parseTemplate(WITH_LINES);
    assert.ok('template' in parsed);
    const second = { ...blankPlan(), opNumber: 2, divisions: [], assignments: [] };
    assert.deepEqual(applyTemplate(second, parsed.template).plan.assignments.map((a) => a.label),
        ['Entry team', 'Day two only', 'Bad period']);
});

test('an assignment the plan already has, and an existing division, are reused', () => {
    const parsed = parseTemplate(WITH_LINES);
    assert.ok('template' in parsed);
    const mine = {
        ...blankPlan(),
        divisions: [{ id: 'd1', name: 'inner', supervisor: '' }],
        assignments: [{ segmentUid: 's1', label: 'ENTRY TEAM', supervisor: '', workAssignment: '', specialInstructions: '', resources: [], divisionId: '', contacts: [] }],
    } as IapPlan;
    const { plan } = applyTemplate(mine, parsed.template);
    assert.deepEqual(plan.assignments.map((a) => a.label), ['ENTRY TEAM', 'Bad period']);
    assert.equal(plan.divisions.length, 1);
    assert.equal(plan.assignments[1].divisionId, '');
});

test('saving a plan as a template carries its lines and divisions', () => {
    const plan = {
        ...blankPlan(),
        divisions: [{ id: 'd1', name: 'A', supervisor: 'Pat' }],
        assignments: [{ segmentUid: 's1', label: 'Seg 1', supervisor: 'T1', workAssignment: 'Sweep', specialInstructions: '', resources: [], divisionId: 'd1', contacts: [{ nameFunction: 'Lead', contact: '' }] }],
    } as IapPlan;
    const template = templateFromPlan(plan, 'X', '2026-01-01');
    assert.equal(template.assignments[0].division, 'A');
    const parsed = parseTemplate(JSON.stringify(template));
    assert.ok('template' in parsed);
    assert.deepEqual(parsed.template.assignments, template.assignments);
});

const WITH_ROWS = JSON.stringify({
    kind: 'template', schemaVersion: 1, name: 'Parade', reviewedOn: '2026-05-01',
    base: {
        medical: {
            aidStations: 'First aid tent',
            aidStationRows: [{ name: 'Tent 1', location: 'Main St', contact: 'Med 1', paramedics: 'yes' }],
            ambulanceRows: [{ service: 'Guardian', location: 'Station 3', contact: '911', level: 'ALS' }],
            hospitalRows: [
                { name: 'FMC', address: '1200 N Beaver', contact: '555-0100', airTime: '10', groundTime: '25', traumaCenter: true, traumaLevel: 'I', burnCenter: 'no', helipad: 'yes' },
                { name: 'Mercy', address: '2 Oak', contact: '555-0111' },
            ],
        },
    },
});

test('a template with medical rows applies them and names them in the preview (#65)', () => {
    const parsed = parseTemplate(WITH_ROWS);
    assert.ok('template' in parsed);
    assert.deepEqual(parsed.skipped, []);
    const { plan, changes } = applyTemplate(blankPlan(), parsed.template);
    assert.equal(plan.medical.aidStationRows?.[0].paramedics, 'yes');
    assert.equal(plan.medical.ambulanceRows?.[0].level, 'ALS');
    assert.equal(plan.medical.hospitalRows?.length, 2);
    assert.equal(plan.medical.hospitalRows?.[0].traumaCenter, true);
    assert.ok(changes.includes('1 aid station (ICS 206)'));
    assert.ok(changes.includes('2 hospitals (ICS 206)'));
});

test('medical rows are added when missing and never replace the IMT\'s rows', () => {
    const parsed = parseTemplate(WITH_ROWS);
    assert.ok('template' in parsed);
    const mine = blankPlan();
    mine.medical.hospitalRows = [
        { name: 'fmc', address: 'my address', contact: '', airTime: '', groundTime: '', traumaCenter: false, traumaLevel: '', burnCenter: '', helipad: '' },
    ];
    const { plan, changes } = applyTemplate(mine, parsed.template);
    assert.equal(plan.medical.hospitalRows?.length, 2);
    assert.equal(plan.medical.hospitalRows?.[0].address, 'my address');
    assert.equal(plan.medical.hospitalRows?.[1].name, 'Mercy');
    assert.ok(changes.includes('1 hospital (ICS 206)'));
    assert.deepEqual(mine.medical.hospitalRows?.length, 1, 'the input plan is not changed');
    // Applying again adds nothing.
    assert.deepEqual(applyTemplate(plan, parsed.template).changes.filter((c) => c.includes('ICS 206')), []);
});

test('rows past the form\'s limit are reported, not silently dropped', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ name: `H${i}` }));
    const parsed = parseTemplate(JSON.stringify({ kind: 'template', schemaVersion: 1, base: { medical: { hospitalRows: many } } }));
    assert.ok('template' in parsed);
    assert.ok(parsed.skipped.some((s) => s.includes('past the form')));
    const mine = blankPlan();
    mine.medical.hospitalRows = [{ name: 'A', address: '', contact: '', airTime: '', groundTime: '', traumaCenter: false, traumaLevel: '', burnCenter: '', helipad: '' }];
    const { plan, changes } = applyTemplate(mine, parsed.template);
    assert.equal(plan.medical.hospitalRows?.length, 5);
    assert.ok(changes.some((c) => c.includes('not added')));
});

test('a field of the wrong type is skipped and named, never silently emptied (#65)', () => {
    const parsed = parseTemplate(JSON.stringify({
        kind: 'template', schemaVersion: 1,
        base: { medical: {
            aidStations: 5,
            hospitalRows: [{ name: 'FMC', airTime: 10, burnCenter: 'maybe' }, 'junk'],
            ambulanceRows: 'nope',
        } },
    }));
    assert.ok('template' in parsed);
    assert.equal(parsed.template.base.medical.hospitalRows?.[0].name, 'FMC');
    assert.deepEqual(parsed.skipped, [
        'aidStations: must be text (skipped)',
        'Ambulance service: not a list (skipped)',
        'Hospital 1: "airTime" has the wrong type (skipped)',
        'Hospital 1: "burnCenter" has the wrong type (skipped)',
        'Hospital 2: not a row (skipped)',
    ]);
});

test('a template saved from a plan carries its medical rows', () => {
    const plan = blankPlan();
    plan.medical.aidStationRows = [{ name: 'Tent', location: '', contact: '', paramedics: 'no' }];
    const template = templateFromPlan(plan, 'X', '2026-01-01');
    assert.equal(template.base.medical.aidStationRows?.[0].paramedics, 'no');
    template.base.medical.aidStationRows![0].name = 'Changed';
    assert.equal(plan.medical.aidStationRows[0].name, 'Tent');
    const again = parseTemplate(JSON.stringify(template));
    assert.ok('template' in again);
    assert.equal(again.template.base.medical.aidStationRows?.[0].paramedics, 'no');
});
