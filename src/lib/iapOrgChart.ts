/**
 * IAP ICS 203/207 names from the Personnel org chart (#83).
 *
 * The chart is the source of truth: a box with a name replaces the IAP's
 * value for that position, on a fresh prefill and on a saved plan alike.
 * Boxes nobody has named leave the IAP as it is.
 *
 * The chart is one per incident and always current, so only OPs that are
 * being planned or still running follow it. Once an OP is debriefing or
 * closed, its IAP keeps the names it was saved with: it is the record of who
 * held each position, and the chart may already be moving to the next OP.
 */

/** True when this OP's IAP should take its names from the org chart. */
export function chartAppliesToOp(op: Pick<OpPeriodRegistryEntry, 'status'>): boolean {
    return op.status === 'planning' || op.status === 'open';
}

import type { OpPeriodRegistryEntry } from '../domain/entities.ts';
import type { HastyTreeNode } from './hastyTeamTree.ts';
import type { IapDivision, IapOrg, IapOrgNameField, IapPlan } from './iapPlanPersistence.ts';
import { formatPersonNameFirstLast } from './personName.ts';

/** Chart role key → the IAP org field it fills. */
const ROLE_KEY_TO_ORG_FIELD: Record<string, IapOrgNameField> = {
    ic: 'incidentCommander',
    dic: 'deputy',
    so: 'safetyOfficer',
    pio: 'publicInformationOfficer',
    lo: 'liaisonOfficer',
    ops: 'operationsChief',
    plan: 'planningChief',
    log: 'logisticsChief',
    fin: 'financeChief',
    'air-ops': 'airOpsBranchDirector',
    'resources-unit': 'resourcesUnit',
    'situation-unit': 'situationUnit',
    'documentation-unit': 'documentationUnit',
    'demob-unit': 'demobilizationUnit',
    'support-branch': 'supportBranchDirector',
    'supply-unit': 'supplyUnit',
    'facilities-unit': 'facilitiesUnit',
    'ground-support-unit': 'groundSupportUnit',
    'service-branch': 'serviceBranchDirector',
    'comms-unit': 'communicationsUnit',
    'medical-unit': 'medicalUnit',
    'food-unit': 'foodUnit',
};

/** Every one-name IapOrg field, for parsing and blank plans. */
export const IAP_ORG_NAME_FIELDS: readonly IapOrgNameField[] = [
    'incidentCommander', 'deputy', 'safetyOfficer', 'publicInformationOfficer', 'liaisonOfficer',
    'operationsChief', 'planningChief', 'logisticsChief', 'financeChief',
    'airOpsBranchDirector', 'resourcesUnit', 'situationUnit', 'documentationUnit', 'demobilizationUnit',
    'supportBranchDirector', 'supplyUnit', 'facilitiesUnit', 'groundSupportUnit',
    'serviceBranchDirector', 'communicationsUnit', 'medicalUnit', 'foodUnit',
];

/** An IapOrg from loose stored data; missing names are blank. */
export function iapOrgFromValue(raw: unknown): IapOrg {
    const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const text = (v: unknown): string => (typeof v === 'string' ? v : '');
    const names = Object.fromEntries(IAP_ORG_NAME_FIELDS.map((k) => [k, text(rec[k])])) as Record<IapOrgNameField, string>;
    const branches = Array.isArray(rec.branchDirectors) ? rec.branchDirectors.map(text) : [];
    return { ...names, branchDirectors: branches };
}

/** The ICS 201 §9 boxes a fresh IAP starts from, before the chart. */
export interface Ics201OrgNames {
    incidentCommanders: string;
    safetyOfficer: string;
    publicInformationOfficer: string;
    liaisonOfficer: string;
    operationsSectionChief: string;
    planningSectionChief: string;
    logisticsSectionChief: string;
    financeSectionChief: string;
}

/** A fresh IAP's org: the ICS 201 boxes, else the previous OP's plan. */
export function iapOrgFromSources(form201: Ics201OrgNames, previous?: IapOrg | null): IapOrg {
    const prior = iapOrgFromValue(previous);
    return {
        ...prior,
        incidentCommander: form201.incidentCommanders || prior.incidentCommander,
        safetyOfficer: form201.safetyOfficer || prior.safetyOfficer,
        publicInformationOfficer: form201.publicInformationOfficer || prior.publicInformationOfficer,
        liaisonOfficer: form201.liaisonOfficer || prior.liaisonOfficer,
        operationsChief: form201.operationsSectionChief || prior.operationsChief,
        planningChief: form201.planningSectionChief || prior.planningChief,
        logisticsChief: form201.logisticsSectionChief || prior.logisticsChief,
        financeChief: form201.financeSectionChief || prior.financeChief,
        branchDirectors: [...prior.branchDirectors],
    };
}

/** Branch blocks and Division/Group rows on the ICS 203. */
export const ICS203_BRANCH_BLOCKS = 3;
export const ICS203_ROWS_PER_BRANCH = 5;
export const ICS203_DIVISION_ROWS = ICS203_BRANCH_BLOCKS * ICS203_ROWS_PER_BRANCH;

export interface IapChartOrg {
    /** First named box per position. */
    names: Partial<Record<IapOrgNameField, string>>;
    /** One entry per Branch Director box, in chart order; '' when unnamed. */
    branchDirectors: string[];
    /** Named Division/Group Supervisor boxes, with the Branch box above them. */
    divisions: { supervisor: string; branch?: number }[];
}

function nameOf(raw: unknown): string {
    return typeof raw === 'string' && raw.trim() ? formatPersonNameFirstLast(raw.trim()) : '';
}

/** Read the ICS positions the IAP names out of the org chart tree. */
export function iapOrgFromChart(tree: HastyTreeNode): IapChartOrg {
    const result: IapChartOrg = { names: {}, branchDirectors: [], divisions: [] };

    const visit = (node: HastyTreeNode, branch: number | undefined): void => {
        const self = node.self;
        let childBranch = branch;
        if (self && self.type === 'role' && self.roleCategory === 'incident-command' && self.roleKey) {
            const name = nameOf(self.assigneeName);
            const field = ROLE_KEY_TO_ORG_FIELD[self.roleKey];
            if (field) {
                if (name && !result.names[field]) result.names[field] = name;
            } else if (self.roleKey === 'branch') {
                childBranch = result.branchDirectors.length;
                result.branchDirectors.push(name);
            } else if (self.roleKey === 'division' && name) {
                result.divisions.push(branch === undefined ? { supervisor: name } : { supervisor: name, branch });
            }
        }
        for (const child of node.children ?? []) visit(child, childBranch);
    };

    visit(tree, undefined);
    return result;
}

function newDivision(index: number): IapDivision {
    return {
        id: `div-${Date.now()}-${index}`,
        name: String.fromCharCode(65 + (index % 26)),
        supervisor: '',
    };
}

/**
 * Put the chart's names on a plan. Named boxes replace the plan's values;
 * Division Supervisors fill the Division/Group rows in chart order, keeping
 * each row's id and name so ICS 204 links survive.
 */
export function applyChartToIapPlan(plan: IapPlan, chart: IapChartOrg): IapPlan {
    const org = { ...plan.org, ...chart.names };
    const branchCount = Math.max(plan.org.branchDirectors.length, chart.branchDirectors.length);
    org.branchDirectors = Array.from(
        { length: branchCount },
        (_, i) => chart.branchDirectors[i] || plan.org.branchDirectors[i] || '',
    );

    const divisions = plan.divisions.map((d) => ({ ...d }));
    chart.divisions.forEach((fromChart, i) => {
        const row = divisions[i] ?? newDivision(i);
        row.supervisor = fromChart.supervisor;
        if (fromChart.branch === undefined) delete row.branch;
        else row.branch = fromChart.branch;
        divisions[i] = row;
    });

    return {
        ...plan,
        approvedBy: chart.names.incidentCommander || plan.approvedBy,
        org,
        divisions,
        preparers: {
            ...plan.preparers,
            ics205: plan.preparers.ics205 || chart.names.communicationsUnit || '',
            ics206: plan.preparers.ics206 || chart.names.medicalUnit || '',
        },
    };
}

/**
 * The ICS 203's 15 Division/Group rows. Rows tied to a Branch go in that
 * Branch's block of five; the rest fill the free rows in order.
 */
export function ics203DivisionRows(divisions: IapDivision[]): (IapDivision | undefined)[] {
    const rows: (IapDivision | undefined)[] = Array.from({ length: ICS203_DIVISION_ROWS }, () => undefined);
    const loose: IapDivision[] = [];
    for (const d of divisions) {
        const b = d.branch;
        if (b === undefined || b >= ICS203_BRANCH_BLOCKS) {
            loose.push(d);
            continue;
        }
        const start = b * ICS203_ROWS_PER_BRANCH;
        const free = rows.findIndex((r, i) => !r && i >= start && i < start + ICS203_ROWS_PER_BRANCH);
        if (free >= 0) rows[free] = d;
        else loose.push(d);
    }
    for (const d of loose) {
        const free = rows.findIndex((r) => !r);
        if (free < 0) break;
        rows[free] = d;
    }
    return rows;
}

/** The four boxes under Operations on the ICS 207: Branches, Air Ops, then Divisions. */
export function ics207OperationsBoxes(plan: IapPlan): string[] {
    const boxes: string[] = [];
    plan.org.branchDirectors.forEach((name, i) => {
        if (name.trim()) boxes.push(`Branch ${i + 1}: ${name.trim()}`);
    });
    if (plan.org.airOpsBranchDirector.trim()) boxes.push(`Air Ops: ${plan.org.airOpsBranchDirector.trim()}`);
    for (const d of plan.divisions) {
        if (d.supervisor.trim()) boxes.push(`Div ${d.name.trim() || '?'}: ${d.supervisor.trim()}`);
    }
    return boxes.slice(0, 4);
}

/**
 * The IAP an OP keeps when it closes (#85): its saved plan with the chart's
 * names put on, or, with no saved plan, a fresh prefill (which takes the
 * chart's names itself).
 */
export function closingIapPlan(
    saved: IapPlan | null,
    chart: IapChartOrg | null,
    prefill: () => IapPlan,
): IapPlan {
    if (!saved) return prefill();
    return chart ? applyChartToIapPlan(saved, chart) : saved;
}
