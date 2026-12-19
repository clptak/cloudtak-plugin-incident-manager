import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newRoleNode, newTeamNode, type HastyTreeNode } from './hastyTeamTree.ts';
import {
    applyChartToIapPlan,
    chartAppliesToOp,
    closingIapPlan,
    ics203DivisionRows,
    ics207OperationsBoxes,
    iapOrgFromChart,
    iapOrgFromSources,
    iapOrgFromValue,
} from './iapOrgChart.ts';
import type { IapDivision, IapPlan } from './iapPlanPersistence.ts';

/** The plan fields the org helpers read, from loose data. */
function planFrom(raw: {
    org?: Record<string, unknown>;
    divisions?: IapDivision[];
    preparers?: { ics205: string; ics206: string };
    approvedBy?: string;
}): IapPlan {
    return {
        approvedBy: raw.approvedBy ?? '',
        org: iapOrgFromValue(raw.org),
        divisions: raw.divisions ?? [],
        preparers: raw.preparers ?? { ics205: '', ics206: '', ics220: '' },
    } as unknown as IapPlan;
}

function role(key: string, name = '', children: HastyTreeNode[] = []): HastyTreeNode {
    const node = newRoleNode('incident-command', key, key, '', name ? { assigneeName: name } : undefined);
    node.children = children;
    return node;
}

/** IC over Deputy and Ops; Ops over two Branches (with Divisions) and Air Ops; Planning with a unit. */
function sampleChart(): HastyTreeNode {
    return role('ic', 'Pat Commander', [
        role('dic', 'Dee Deputy'),
        role('ops', 'Ollie Ops', [
            role('branch', 'Bea Branch', [role('division', 'Dana Div'), role('division')]),
            role('branch', '', [role('division', 'Eli Div')]),
            role('air-ops', 'Ava Air'),
            role('division', 'Lou Loose'),
            newTeamNode('Team 1', 'Hasty'),
        ]),
        role('plan', '', [role('resources-unit', 'Rae Resources')]),
        role('log', 'Lee Logistics', [
            role('service-branch', 'Sid Service', [role('comms-unit', 'Cam Comms'), role('medical-unit', 'Mo Medic')]),
        ]),
    ]);
}

test('the chart gives names by position, branches in order, and named divisions under their branch', () => {
    const chart = iapOrgFromChart(sampleChart());
    assert.deepEqual(chart.names, {
        incidentCommander: 'Pat Commander',
        deputy: 'Dee Deputy',
        operationsChief: 'Ollie Ops',
        airOpsBranchDirector: 'Ava Air',
        resourcesUnit: 'Rae Resources',
        logisticsChief: 'Lee Logistics',
        serviceBranchDirector: 'Sid Service',
        communicationsUnit: 'Cam Comms',
        medicalUnit: 'Mo Medic',
    });
    assert.deepEqual(chart.branchDirectors, ['Bea Branch', '']);
    assert.deepEqual(chart.divisions, [
        { supervisor: 'Dana Div', branch: 0 },
        { supervisor: 'Eli Div', branch: 1 },
        { supervisor: 'Lou Loose' },
    ]);
});

test('a saved plan takes the chart names; unnamed boxes keep what the plan had', () => {
    const saved = planFrom({
        org: { incidentCommander: 'Old IC', planningChief: 'Pia Planner', branchDirectors: ['Old B1', 'Old B2'] },
        divisions: [{ id: 'd1', name: 'A', supervisor: 'old' }],
        preparers: { ics205: '', ics206: 'Already Set' },
        approvedBy: 'Old IC',
    });
    const plan = applyChartToIapPlan(saved, iapOrgFromChart(sampleChart()));
    assert.equal(plan.org.incidentCommander, 'Pat Commander');
    assert.equal(plan.approvedBy, 'Pat Commander');
    assert.equal(plan.org.planningChief, 'Pia Planner', 'the unnamed Planning box leaves the plan alone');
    assert.deepEqual(plan.org.branchDirectors, ['Bea Branch', 'Old B2']);
    // Row A keeps its id (ICS 204 links) and takes the first supervisor; the rest are added.
    assert.deepEqual(plan.divisions.map((d) => [d.id === 'd1', d.name, d.supervisor, d.branch]), [
        [true, 'A', 'Dana Div', 0],
        [false, 'B', 'Eli Div', 1],
        [false, 'C', 'Lou Loose', undefined],
    ]);
    assert.equal(plan.preparers.ics205, 'Cam Comms');
    assert.equal(plan.preparers.ics206, 'Already Set');
    assert.equal(saved.org.incidentCommander, 'Old IC', 'the saved plan is not changed in place');
});

test('a fresh IAP prefers the chart over the ICS 201, and the ICS 201 over the previous OP', () => {
    const form201 = {
        incidentCommanders: 'Form IC', safetyOfficer: 'Form Safety', publicInformationOfficer: '',
        liaisonOfficer: '', operationsSectionChief: 'Form Ops', planningSectionChief: '',
        logisticsSectionChief: '', financeSectionChief: '',
    };
    const previous = iapOrgFromValue({ safetyOfficer: 'Old Safety', financeChief: 'Fin From OP1', foodUnit: 'Food From OP1' });
    const fresh = planFrom({});
    fresh.org = iapOrgFromSources(form201, previous);
    const plan = applyChartToIapPlan(fresh, iapOrgFromChart(sampleChart()));
    assert.equal(plan.org.incidentCommander, 'Pat Commander');
    assert.equal(plan.org.operationsChief, 'Ollie Ops');
    assert.equal(plan.org.safetyOfficer, 'Form Safety', 'no Safety box on this chart: the ICS 201 fills it');
    assert.equal(plan.org.financeChief, 'Fin From OP1');
    assert.equal(plan.org.foodUnit, 'Food From OP1');
});

test('older saved plans read with blank new positions', () => {
    const org = iapOrgFromValue({ incidentCommander: 'X' });
    assert.equal(org.incidentCommander, 'X');
    assert.equal(org.medicalUnit, '');
    assert.deepEqual(org.branchDirectors, []);
});

function div(name: string, branch?: number): IapDivision {
    return branch === undefined ? { id: name, name, supervisor: name } : { id: name, name, supervisor: name, branch };
}

test('ICS 203 rows: each branch gets its block of five, the rest fill free rows', () => {
    const rows = ics203DivisionRows([div('A', 1), div('B'), div('C', 0), div('D', 1), div('E', 7)]);
    assert.equal(rows.length, 15);
    assert.equal(rows[0]?.name, 'C');
    assert.equal(rows[5]?.name, 'A');
    assert.equal(rows[6]?.name, 'D');
    assert.equal(rows[1]?.name, 'B');
    assert.equal(rows[2]?.name, 'E');
    assert.equal(rows.filter(Boolean).length, 5);
});

test('ICS 203 rows without branches stay in order', () => {
    const rows = ics203DivisionRows([div('A'), div('B'), div('C')]);
    assert.deepEqual(rows.slice(0, 3).map((r) => r?.name), ['A', 'B', 'C']);
});

test('ICS 207 Operations boxes list branches, Air Ops, then divisions, four at most', () => {
    const plan = planFrom({
        org: { branchDirectors: ['Bea', ''], airOpsBranchDirector: 'Ava' },
        divisions: [{ id: 'a', name: 'A', supervisor: 'Dana' }, { id: 'b', name: 'B', supervisor: '' },
            { id: 'c', name: 'C', supervisor: 'Cy' }, { id: 'd', name: 'D', supervisor: 'Di' }],
    });
    assert.deepEqual(ics207OperationsBoxes(plan), ['Branch 1: Bea', 'Air Ops: Ava', 'Div A: Dana', 'Div C: Cy']);
});

test('only planning and open OPs follow the chart; debriefing and closed OPs keep their saved IAP', () => {
    assert.equal(chartAppliesToOp({ status: 'planning' }), true);
    assert.equal(chartAppliesToOp({ status: 'open' }), true);
    assert.equal(chartAppliesToOp({ status: 'debriefing' }), false);
    assert.equal(chartAppliesToOp({ status: 'closed' }), false);
});

test('closing an OP keeps its saved IAP with the chart names put on, or prefills one', () => {
    const saved = planFrom({ org: { incidentCommander: 'Old IC', planningChief: 'Pia Planner' } });
    const chart = iapOrgFromChart(sampleChart());
    let prefilled = 0;
    const prefill = (): IapPlan => { prefilled += 1; return planFrom({ org: { incidentCommander: 'Fresh' } }); };

    const kept = closingIapPlan(saved, chart, prefill);
    assert.equal(kept.org.incidentCommander, 'Pat Commander');
    assert.equal(kept.org.planningChief, 'Pia Planner');
    assert.equal(prefilled, 0);

    assert.equal(closingIapPlan(saved, null, prefill), saved, 'no chart: the saved plan as it is');
    assert.equal(closingIapPlan(null, chart, prefill).org.incidentCommander, 'Fresh');
    assert.equal(prefilled, 1);
});
