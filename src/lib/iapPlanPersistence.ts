/**
 * The editable IAP plan for one operational period.
 *
 * Everything the generated PDF prints lives here: prefilled from incident data
 * (org chart, Incident POST objectives, OP assignments, Resources) and from the
 * previous OP's plan for the parts that carry forward (comms, medical, safety),
 * then reviewed and edited by the IMT before generating. Stored Sworn-side in
 * mission_schema.json under `incident_response.iap_plans[<opNumber>]`.
 */

import type { ActiveMission } from '../composables/useIncident.ts';
import type { OpPeriodRegistryEntry } from '../domain/entities.ts';
import { loadSchemaSubscription, schemaMissionToken } from './incidentSubscription.ts';
import { loadMissionSchema, saveMissionSchema, type MissionSchema } from './missionSchema.ts';
import { loadIapInputs, type IapInputs } from './iapData.ts';
import {
    applyChartToIapPlan,
    closingIapPlan,
    iapOrgFromChart,
    iapOrgFromSources,
    iapOrgFromValue,
} from './iapOrgChart.ts';
import { priorPlanFor } from '../domain/iap.ts';
import { countsInSearchMath, workAssignmentText } from '../domain/assignmentKind.ts';
import { blankMedical, copyMedical, medicalFromValue, type IapMedical } from './iapMedical.ts';



export interface IapCommsRow {
    zone: string;
    ch: string;
    func: string;
    channelName: string;
    assignment: string;
    rxFreq: string;
    rxTone: string;
    txFreq: string;
    txTone: string;
    mode: string;
    remarks: string;
}

export interface IapResourceRow {
    identifier: string;
    leader: string;
    persons: string;
    contact: string;
    reporting: string;
}

/** ICS-204 §8 Communications row: who to contact and how. */
export interface IapContactRow {
    nameFunction: string;
    contact: string;
}

export function blankContactRow(): IapContactRow {
    return { nameFunction: '', contact: '' };
}

export interface IapAssignmentPlan {
    /**
     * The OP assignment this 204 is for. Each resource on a segment gets its
     * own 204 (and its own POD at debrief); empty on plans saved before ids.
     */
    assignmentId?: string;
    segmentUid: string;
    label: string;
    supervisor: string;
    workAssignment: string;
    specialInstructions: string;
    resources: IapResourceRow[];
    /** Division this assignment belongs to (ICS-203 rows / ICS-204 §3). */
    divisionId: string;
    /** ICS-204 §8 Communications — the official form holds 4 rows. */
    contacts: IapContactRow[];
}

/** ICS-205A row: who is on the incident and how to reach them. */
export interface IapCommsListRow {
    position: string;
    name: string;
    contact: string;
}

export function blankCommsListRow(): IapCommsListRow {
    return { position: '', name: '', contact: '' };
}

/** A Division/Group and its supervisor (ICS-203 §5 rows, ICS-204 §3). */
export interface IapDivision {
    id: string;
    name: string;
    supervisor: string;
    /** Index into `org.branchDirectors`: the ICS 203 Branch block this row sits in. */
    branch?: number;
}

/** ICS-220 §10 aircraft table row. */
export interface IapAircraftRow {
    faaId: string;
    category: string;
    makeModel: string;
    baseOwner: string;
    available: string;
    start: string;
    remarks: string;
}

export function blankAircraftRow(): IapAircraftRow {
    return { faaId: '', category: '', makeModel: '', baseOwner: '', available: '', start: '', remarks: '' };
}

export function blankDivision(index: number): IapDivision {
    return {
        id: `div-${Date.now()}-${index}`,
        name: String.fromCharCode(65 + (index % 26)),
        supervisor: '',
    };
}

export interface IapOrg {
    incidentCommander: string;
    deputy: string;
    safetyOfficer: string;
    publicInformationOfficer: string;
    liaisonOfficer: string;
    operationsChief: string;
    planningChief: string;
    logisticsChief: string;
    financeChief: string;
    /** ICS 203 §7 Branch blocks, in order (three on the form). */
    branchDirectors: string[];
    airOpsBranchDirector: string;
    resourcesUnit: string;
    situationUnit: string;
    documentationUnit: string;
    demobilizationUnit: string;
    supportBranchDirector: string;
    supplyUnit: string;
    facilitiesUnit: string;
    groundSupportUnit: string;
    serviceBranchDirector: string;
    communicationsUnit: string;
    medicalUnit: string;
    foodUnit: string;
}

/** The IapOrg fields that hold one name. */
export type IapOrgNameField = Exclude<keyof IapOrg, 'branchDirectors'>;



// The Medical Plan (ICS 206) and its optional rows live in iapMedical.ts (#65).
export type { IapMedical } from './iapMedical.ts';

export interface IapUas {
    /** Explicit include switch — defaults on when a UAS resource is assigned. */
    include: boolean;
    /** §10 aircraft table; overflows onto duplicated pages beyond 5 rows. */
    aircraft: IapAircraftRow[];
    sunrise: string;
    sunset: string;
    tfrAltitude: string;
    tfrCenter: string;
    briefingTime: string;
    briefingLocation: string;
    personnel: string[];
}

export interface IapPlan {
    opNumber: number;
    dateFrom: string;
    timeFrom: string;
    dateTo: string;
    timeTo: string;
    preparedBy: string;
    preparedByPosition: string;
    approvedBy: string;
    objectives: string[];
    commandEmphasis: string;
    situationalAwareness: string;
    siteSafetyRequired: 'yes' | 'no' | '';
    siteSafetyLocation: string;
    org: IapOrg;
    divisions: IapDivision[];
    assignments: IapAssignmentPlan[];
    comms: IapCommsRow[];
    /** ICS-205 §5 Special Instructions. */
    commsSpecialInstructions: string;
    /** ICS-205A communications list (34 rows on the official form). */
    commsList: IapCommsListRow[];
    /** Optional forms the IMT chose to include (220 lives on `uas.include`). */
    includeForms: { ics207: boolean; ics209: boolean; ics205a: boolean };
    /**
     * Per-form "Prepared by" overrides — several ICS forms are signed by a
     * specific unit leader rather than the plan's author. Blank falls back to
     * `preparedBy`.
     */
    preparers: { ics205: string; ics206: string; ics220: string };
    medical: IapMedical;
    safetyMessage: string;
    uas: IapUas;
    updated?: string;
}

export function blankCommsRow(): IapCommsRow {
    return {
        zone: '', ch: '', func: '', channelName: '', assignment: '',
        rxFreq: '', rxTone: '', txFreq: '', txTone: '', mode: '', remarks: '',
    };
}

function str(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value : fallback;
}

function strArray(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function sanitizeComms(raw: unknown): IapCommsRow[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((r) => r && typeof r === 'object').map((r) => {
        const rec = r as Record<string, unknown>;
        return {
            zone: str(rec.zone), ch: str(rec.ch), func: str(rec.func),
            channelName: str(rec.channelName), assignment: str(rec.assignment),
            rxFreq: str(rec.rxFreq), rxTone: str(rec.rxTone),
            txFreq: str(rec.txFreq), txTone: str(rec.txTone),
            mode: str(rec.mode), remarks: str(rec.remarks),
        };
    });
}

function sanitizeCommsList(raw: unknown): IapCommsListRow[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((r) => r && typeof r === 'object').map((r) => {
        const rec = r as Record<string, unknown>;
        return { position: str(rec.position), name: str(rec.name), contact: str(rec.contact) };
    });
}

function sanitizeDivisions(raw: unknown): IapDivision[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((d) => d && typeof d === 'object').map((d, i) => {
        const rec = d as Record<string, unknown>;
        return {
            id: str(rec.id) || `div-${i}`,
            name: str(rec.name),
            supervisor: str(rec.supervisor),
            ...(typeof rec.branch === 'number' && Number.isInteger(rec.branch) && rec.branch >= 0
                ? { branch: rec.branch }
                : {}),
        };
    });
}

function sanitizeAircraft(raw: unknown): IapAircraftRow[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((a) => a && typeof a === 'object').map((a) => {
        const rec = a as Record<string, unknown>;
        return {
            faaId: str(rec.faaId), category: str(rec.category),
            makeModel: str(rec.makeModel), baseOwner: str(rec.baseOwner),
            available: str(rec.available), start: str(rec.start),
            remarks: str(rec.remarks),
        };
    });
}

function sanitizeAssignments(raw: unknown): IapAssignmentPlan[] {
    if (!Array.isArray(raw)) return [];
    return raw.filter((a) => a && typeof a === 'object').map((a) => {
        const rec = a as Record<string, unknown>;
        const resources = Array.isArray(rec.resources)
            ? rec.resources.filter((r) => r && typeof r === 'object').map((r) => {
                const rr = r as Record<string, unknown>;
                return {
                    identifier: str(rr.identifier), leader: str(rr.leader),
                    persons: str(rr.persons), contact: str(rr.contact),
                    reporting: str(rr.reporting),
                };
            })
            : [];
        // Migrate the earlier single contactName/contactPhone pair into row 1.
        const contacts: IapContactRow[] = Array.isArray(rec.contacts)
            ? rec.contacts.filter((c) => c && typeof c === 'object').map((c) => {
                const cc = c as Record<string, unknown>;
                return { nameFunction: str(cc.nameFunction), contact: str(cc.contact) };
            })
            : (str(rec.contactName) || str(rec.contactPhone))
                ? [{ nameFunction: str(rec.contactName), contact: str(rec.contactPhone) }]
                : [];

        const plan: IapAssignmentPlan = {
            segmentUid: str(rec.segmentUid),
            label: str(rec.label),
            supervisor: str(rec.supervisor),
            workAssignment: str(rec.workAssignment),
            specialInstructions: str(rec.specialInstructions),
            resources,
            divisionId: str(rec.divisionId),
            contacts,
        };
        if (str(rec.assignmentId)) plan.assignmentId = str(rec.assignmentId);
        return plan;
    });
}

export function iapPlanFromValue(raw: unknown, opNumber: number): IapPlan | null {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    const uas = (rec.uas && typeof rec.uas === 'object' ? rec.uas : {}) as Record<string, unknown>;
    const safety = str(rec.siteSafetyRequired);
    return {
        opNumber,
        dateFrom: str(rec.dateFrom), timeFrom: str(rec.timeFrom),
        dateTo: str(rec.dateTo), timeTo: str(rec.timeTo),
        preparedBy: str(rec.preparedBy),
        preparedByPosition: str(rec.preparedByPosition),
        approvedBy: str(rec.approvedBy),
        objectives: strArray(rec.objectives),
        commandEmphasis: str(rec.commandEmphasis),
        situationalAwareness: str(rec.situationalAwareness),
        siteSafetyRequired: safety === 'yes' || safety === 'no' ? safety : '',
        siteSafetyLocation: str(rec.siteSafetyLocation),
        org: iapOrgFromValue(rec.org),
        divisions: sanitizeDivisions(rec.divisions),
        assignments: sanitizeAssignments(rec.assignments),
        comms: sanitizeComms(rec.comms),
        commsSpecialInstructions: str(rec.commsSpecialInstructions),
        commsList: sanitizeCommsList(rec.commsList),
        includeForms: {
            ics207: (rec.includeForms as Record<string, unknown> | undefined)?.ics207 === true,
            ics209: (rec.includeForms as Record<string, unknown> | undefined)?.ics209 === true,
            ics205a: (rec.includeForms as Record<string, unknown> | undefined)?.ics205a === true,
        },
        preparers: {
            ics205: str((rec.preparers as Record<string, unknown> | undefined)?.ics205),
            ics206: str((rec.preparers as Record<string, unknown> | undefined)?.ics206),
            ics220: str((rec.preparers as Record<string, unknown> | undefined)?.ics220),
        },
        medical: medicalFromValue(rec.medical),
        safetyMessage: str(rec.safetyMessage),
        uas: {
            include: uas.include === true,
            aircraft: sanitizeAircraft(uas.aircraft),
            sunrise: str(uas.sunrise), sunset: str(uas.sunset),
            tfrAltitude: str(uas.tfrAltitude), tfrCenter: str(uas.tfrCenter),
            briefingTime: str(uas.briefingTime), briefingLocation: str(uas.briefingLocation),
            personnel: strArray(uas.personnel),
        },
        updated: str(rec.updated) || undefined,
    };
}

function plansFromSchema(schema: MissionSchema): Record<string, unknown> {
    const raw = (schema.incident_response as Record<string, unknown>).iap_plans;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw as Record<string, unknown>
        : {};
}

/**
 * Build a fresh plan from incident data, carrying comms/medical/safety and the
 * command team forward from the most recent previous OP plan (those rarely
 * change between periods and re-typing them each OP is the main friction).
 */
export function prefillIapPlan(input: IapInputs, previous?: IapPlan | null): IapPlan {
    const f = input.form201;
    const base: IapPlan = {
        opNumber: input.op.opNumber,
        dateFrom: input.dateFrom || previous?.dateFrom || '',
        timeFrom: input.timeFrom || previous?.timeFrom || '',
        dateTo: input.dateTo,
        timeTo: input.timeTo,
        preparedBy: input.preparedBy || previous?.preparedBy || '',
        preparedByPosition: f.positionTitle || previous?.preparedByPosition || '',
        approvedBy: f.incidentCommanders || previous?.approvedBy || '',
        objectives: input.objectives.length ? input.objectives : (previous?.objectives ?? []),
        commandEmphasis: f.situationSummary || previous?.commandEmphasis || '',
        situationalAwareness: f.weatherSummary || previous?.situationalAwareness || '',
        siteSafetyRequired: previous?.siteSafetyRequired ?? '',
        siteSafetyLocation: previous?.siteSafetyLocation ?? '',
        org: iapOrgFromSources(f, previous?.org),
        // Divisions carry forward; a default "A" appears so ICS-203 has a row
        // to populate even before the IMT structures the incident.
        divisions: previous?.divisions?.length
            ? previous.divisions.map((d) => ({ ...d }))
            : [blankDivision(0)],
        commsSpecialInstructions: previous?.commsSpecialInstructions ?? '',
        commsList: previous?.commsList?.length
            ? previous.commsList.map((r) => ({ ...r }))
            : [],
        includeForms: previous?.includeForms
            ? { ...previous.includeForms }
            : { ics207: false, ics209: false, ics205a: false },
        preparers: previous?.preparers
            ? { ...previous.preparers }
            : { ics205: '', ics206: '', ics220: '' },
        // One ICS 204 per assignment: a ground team and a helicopter on the
        // same segment each get their own 204 and report their own POD.
        assignments: input.assignments.map((a) => {
            const prior = priorPlanFor(previous?.assignments ?? [], a);
            const resources = input.resources
                .filter((r) => !a.team || r.resourceIdentifier === a.team)
                .map((r) => ({
                    identifier: r.resourceIdentifier,
                    leader: r.agency,
                    persons: '',
                    contact: '',
                    reporting: '',
                }));
            return {
                divisionId: prior?.divisionId ?? '',
                // Seed §8 with the team/supervisor so there is a line to fill.
                contacts: prior?.contacts?.length
                    ? prior.contacts.map((c) => ({ ...c }))
                    : (a.team ? [{ nameFunction: a.team, contact: '' }] : []),
                ...(a.id ? { assignmentId: a.id } : {}),
                segmentUid: a.segmentUid,
                label: a.label,
                supervisor: a.team ?? prior?.supervisor ?? '',
                workAssignment: prior?.workAssignment || workAssignmentText(a),
                // POD and coverage are search-only (#35).
                specialInstructions: prior?.specialInstructions
                    ?? (countsInSearchMath(a) ? 'Report POD and coverage at debrief.' : ''),
                resources: resources.length ? resources : (prior?.resources ?? []),
            };
        }),
        comms: previous?.comms?.length
            ? previous.comms.map((c) => ({ ...c }))
            : [
                { ...blankCommsRow(), func: 'Command', channelName: f.adamRepeatedChannel, assignment: 'All personnel' },
                { ...blankCommsRow(), func: 'Tactical', channelName: f.carToCarChannel, assignment: 'Field teams' },
                { ...blankCommsRow(), func: 'Alternate', channelName: f.alternateChannel, assignment: 'As directed' },
            ].filter((c) => c.channelName.trim()),
        medical: previous?.medical ? copyMedical(previous.medical) : blankMedical(),
        safetyMessage: previous?.safetyMessage
            || [f.situationSummary, f.weatherSummary].filter(Boolean).join('\n\n'),
        uas: {
            ...(previous?.uas ?? {
                sunrise: '', sunset: '', tfrAltitude: '', tfrCenter: '',
                briefingTime: '', briefingLocation: '', personnel: [], aircraft: [],
            }),
            aircraft: previous?.uas.aircraft?.length
                ? previous.uas.aircraft.map((r) => ({ ...r }))
                : [],
            // Auto-on when the OP has a drone/UAS resource; the builder lets
            // the IMT include it regardless (aviation planned before tasking).
            include: input.hasUas || previous?.uas.include === true,
            personnel: previous?.uas.personnel?.length
                ? previous.uas.personnel
                : input.resources
                    .filter((r) => /drone|uas|uav/i.test(`${r.resource} ${r.resourceIdentifier}`))
                    .map((r) => r.resourceIdentifier),
        },
    };
    // The Personnel chart replaces the ICS 201 and previous OP's names (#83).
    const plan = input.orgChart ? applyChartToIapPlan(base, iapOrgFromChart(input.orgChart)) : base;
    if (!plan.commsList.length) {
        plan.commsList = [
            { position: 'Incident Commander', name: plan.org.incidentCommander, contact: '' },
            { position: 'Safety Officer', name: plan.org.safetyOfficer, contact: '' },
            { position: 'Operations Section Chief', name: plan.org.operationsChief, contact: '' },
            { position: 'Planning Section Chief', name: plan.org.planningChief, contact: '' },
            { position: 'Logistics Section Chief', name: plan.org.logisticsChief, contact: '' },
        ].filter((r) => r.name.trim());
    }
    return plan;
}

/** Load the saved plan for an OP (null when never saved). */
export async function loadIapPlan(
    mission: ActiveMission,
    opNumber: number,
): Promise<IapPlan | null> {
    const sub = await loadSchemaSubscription(mission);
    const { schema } = await loadMissionSchema(sub);
    return iapPlanFromValue(plansFromSchema(schema)[String(opNumber)], opNumber);
}

/** Most recent saved plan before this OP — the carry-forward source. */
export async function loadPreviousIapPlan(
    mission: ActiveMission,
    opNumber: number,
    registry: OpPeriodRegistryEntry[],
): Promise<IapPlan | null> {
    const sub = await loadSchemaSubscription(mission);
    const { schema } = await loadMissionSchema(sub);
    const plans = plansFromSchema(schema);
    const earlier = registry
        .map((op) => op.opNumber)
        .filter((n) => n < opNumber)
        .sort((a, b) => b - a);
    for (const n of earlier) {
        const plan = iapPlanFromValue(plans[String(n)], n);
        if (plan) return plan;
    }
    return null;
}

export async function saveIapPlan(mission: ActiveMission, plan: IapPlan): Promise<void> {
    const sub = await loadSchemaSubscription(mission);
    const loaded = await loadMissionSchema(sub);
    const ir = loaded.schema.incident_response as Record<string, unknown>;
    const plans = plansFromSchema(loaded.schema);
    ir.iap_plans = { ...plans, [String(plan.opNumber)]: { ...plan, updated: new Date().toISOString() } };
    await saveMissionSchema(sub, loaded.schema, {
        contentHash: loaded.contentHash,
        legacyLogId: loaded.legacyLogId,
        missionToken: schemaMissionToken(sub, mission),
    });
}

/**
 * Save the OP's IAP with the org chart's current names, just before the OP
 * closes (#85). A closed OP no longer follows the chart, so this is the
 * record of who held each position when the OP ended.
 */
export async function snapshotIapPlanAtClose(
    mission: ActiveMission,
    op: OpPeriodRegistryEntry,
    registry: OpPeriodRegistryEntry[],
): Promise<void> {
    const inputs = await loadIapInputs(mission, op);
    const saved = await loadIapPlan(mission, op.opNumber);
    const chart = inputs.orgChart ? iapOrgFromChart(inputs.orgChart) : null;
    const previous = saved ? null : await loadPreviousIapPlan(mission, op.opNumber, registry);
    const plan = closingIapPlan(saved, chart, () => prefillIapPlan(inputs, previous));
    await saveIapPlan(mission, plan);
}
