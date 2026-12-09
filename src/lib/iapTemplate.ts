/**
 * IAP templates (ADR-005): the standing parts of an IAP saved as a file, so a
 * regular event can start from last time instead of retyping them. A template
 * fills the plan the IMT is editing without ever replacing what is there:
 * lists get the template's missing items, and single fields are filled only
 * when empty. Nothing here touches the network or CloudTAK, so a bundle and
 * the built-in plugin behave the same.
 */
import type { IapAssignmentPlan, IapCommsRow, IapContactRow, IapDivision, IapMedical, IapPlan } from './iapPlanPersistence.ts';
import { copyMedical, mergeMedicalRows, medicalFromValue, type IapMedicalText } from './iapMedical.ts';

export const TEMPLATE_SCHEMA_VERSION = 1;

/** Past this a file is not a template; it keeps a bad file from locking the page. */
export const MAX_TEMPLATE_CHARS = 500_000;

/**
 * A standing ICS 204 line. It is not tied to a map segment: the IMT links it
 * to one later, or leaves it as a plain assignment.
 */
export interface TemplateAssignment {
    label: string;
    supervisor: string;
    workAssignment: string;
    specialInstructions: string;
    /** Division/Group name; matched to the plan's divisions, or added. */
    division: string;
    /** The operational period this line is for; undefined means every period. */
    operationalPeriod?: number;
    contacts: IapContactRow[];
}

export interface TemplateDivision {
    name: string;
    supervisor: string;
}

export interface IapTemplate {
    kind: 'template';
    schemaVersion: number;
    name: string;
    /** YYYY-MM-DD the standing facts were last checked (hospitals, channels). */
    reviewedOn: string;
    base: {
        objectives: string[];
        commandEmphasis: string;
        situationalAwareness: string;
        comms: IapCommsRow[];
        commsSpecialInstructions: string;
        medical: IapMedical;
        safetyMessage: string;
        siteSafetyRequired: 'yes' | 'no' | '';
        siteSafetyLocation: string;
    };
    divisions: TemplateDivision[];
    assignments: TemplateAssignment[];
}

function str(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function strList(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean)
        : [];
}

function commsRows(value: unknown): IapCommsRow[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
        .map((r) => ({
            zone: str(r.zone), ch: str(r.ch), func: str(r.func),
            channelName: str(r.channelName), assignment: str(r.assignment),
            rxFreq: str(r.rxFreq), rxTone: str(r.rxTone),
            txFreq: str(r.txFreq), txTone: str(r.txTone),
            mode: str(r.mode), remarks: str(r.remarks),
        }))
        .filter((row) => Object.values(row).some(Boolean));
}

function templateAssignments(value: unknown): TemplateAssignment[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && !Array.isArray(a))
        .map((a) => {
            const period = typeof a.operationalPeriod === 'number' && Number.isInteger(a.operationalPeriod) && a.operationalPeriod > 0
                ? a.operationalPeriod
                : undefined;
            return {
                label: str(a.label),
                supervisor: str(a.supervisor),
                workAssignment: str(a.workAssignment),
                specialInstructions: str(a.specialInstructions),
                division: str(a.division),
                ...(period ? { operationalPeriod: period } : {}),
                contacts: (Array.isArray(a.contacts) ? a.contacts : [])
                    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && !Array.isArray(c))
                    .map((c) => ({ nameFunction: str(c.nameFunction), contact: str(c.contact) }))
                    .filter((c) => c.nameFunction || c.contact),
            };
        })
        .filter((a) => a.label);
}

function templateDivisions(value: unknown): TemplateDivision[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object' && !Array.isArray(d))
        .map((d) => ({ name: str(d.name), supervisor: str(d.supervisor) }))
        .filter((d) => d.name);
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/**
 * The text of a template file as a clean template, or why it cannot be used.
 * `skipped` names anything left out for being the wrong type, so the preview
 * can say so instead of dropping it silently (#65).
 */
export function parseTemplate(text: string): { template: IapTemplate; skipped: string[] } | { error: string } {
    if (text.length > MAX_TEMPLATE_CHARS) return { error: 'That file is too large to be a template.' };
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return { error: 'That file is not valid JSON.' };
    }
    const rec = record(raw);
    if (rec.kind !== 'template') return { error: 'That file is not an IAP template.' };
    if (rec.schemaVersion !== TEMPLATE_SCHEMA_VERSION) {
        return { error: `This template uses version ${String(rec.schemaVersion)}; this Incident Manager reads version ${TEMPLATE_SCHEMA_VERSION}.` };
    }
    const base = record(rec.base);
    const skipped: string[] = [];
    const cleanMedical = medicalFromValue(base.medical, skipped);
    const safety = str(base.siteSafetyRequired);
    return {
        template: {
            kind: 'template',
            schemaVersion: TEMPLATE_SCHEMA_VERSION,
            name: str(rec.name),
            reviewedOn: str(rec.reviewedOn),
            base: {
                objectives: strList(base.objectives),
                commandEmphasis: str(base.commandEmphasis),
                situationalAwareness: str(base.situationalAwareness),
                comms: commsRows(base.comms),
                commsSpecialInstructions: str(base.commsSpecialInstructions),
                medical: cleanMedical,
                safetyMessage: str(base.safetyMessage),
                siteSafetyRequired: safety === 'yes' || safety === 'no' ? safety : '',
                siteSafetyLocation: str(base.siteSafetyLocation),
            },
            divisions: templateDivisions(rec.divisions),
            assignments: templateAssignments(rec.assignments),
        },
        skipped,
    };
}

/** A template holding the standing parts of this plan, to save as a file. */
export function templateFromPlan(plan: IapPlan, name: string, reviewedOn: string): IapTemplate {
    return {
        kind: 'template',
        schemaVersion: TEMPLATE_SCHEMA_VERSION,
        name: name.trim(),
        reviewedOn,
        base: {
            objectives: plan.objectives.map((o) => o.trim()).filter(Boolean),
            commandEmphasis: plan.commandEmphasis.trim(),
            situationalAwareness: plan.situationalAwareness.trim(),
            comms: plan.comms.map((row) => ({ ...row })),
            commsSpecialInstructions: plan.commsSpecialInstructions.trim(),
            medical: medicalFromValue(plan.medical),
            safetyMessage: plan.safetyMessage.trim(),
            siteSafetyRequired: plan.siteSafetyRequired,
            siteSafetyLocation: plan.siteSafetyLocation.trim(),
        },
        divisions: plan.divisions
            .map((d) => ({ name: d.name.trim(), supervisor: d.supervisor.trim() }))
            .filter((d) => d.name),
        assignments: plan.assignments
            .filter((a) => a.label.trim())
            .map((a) => ({
                label: a.label.trim(),
                supervisor: a.supervisor.trim(),
                workAssignment: a.workAssignment.trim(),
                specialInstructions: a.specialInstructions.trim(),
                division: plan.divisions.find((d) => d.id === a.divisionId)?.name.trim() ?? '',
                contacts: a.contacts.filter((c) => c.nameFunction.trim() || c.contact.trim()).map((c) => ({ ...c })),
            })),
    };
}

function sameRow(a: IapCommsRow, b: IapCommsRow): boolean {
    return a.zone === b.zone && a.ch === b.ch && a.func === b.func && a.channelName === b.channelName
        && a.rxFreq === b.rxFreq && a.txFreq === b.txFreq;
}

export interface TemplateApplication {
    /** The plan with the template merged in; the input plan is not changed. */
    plan: IapPlan;
    /** One line per thing added, for the preview. Empty when nothing would change. */
    changes: string[];
}

/** Merge a template into a plan: add what is missing, replace nothing. */
export function applyTemplate(plan: IapPlan, template: IapTemplate): TemplateApplication {
    const next: IapPlan = {
        ...plan,
        objectives: [...plan.objectives],
        comms: plan.comms.map((row) => ({ ...row })),
        medical: copyMedical(plan.medical),
        divisions: plan.divisions.map((d) => ({ ...d })),
        assignments: [...plan.assignments],
    };
    const changes: string[] = [];
    const { base } = template;

    const newObjectives = base.objectives.filter((o) => !next.objectives.some((have) => have.trim() === o));
    if (newObjectives.length) {
        next.objectives.push(...newObjectives);
        changes.push(`${newObjectives.length} objective${newObjectives.length === 1 ? '' : 's'} (ICS 202)`);
    }

    const newComms = base.comms.filter((row) => !next.comms.some((have) => sameRow(have, row)));
    if (newComms.length) {
        next.comms.push(...newComms);
        changes.push(`${newComms.length} communications row${newComms.length === 1 ? '' : 's'} (ICS 205)`);
    }

    const fill = <K extends 'commandEmphasis' | 'situationalAwareness' | 'commsSpecialInstructions' | 'safetyMessage' | 'siteSafetyLocation'>(
        key: K, label: string,
    ): void => {
        if (!base[key] || next[key].trim()) return;
        next[key] = base[key];
        changes.push(label);
    };
    fill('commandEmphasis', 'Command emphasis (ICS 202)');
    fill('situationalAwareness', 'Situational awareness (ICS 202)');
    fill('commsSpecialInstructions', 'Communications special instructions (ICS 205)');
    fill('safetyMessage', 'Safety message (ICS 208)');
    fill('siteSafetyLocation', 'Site safety plan location (ICS 208)');
    if (base.siteSafetyRequired && !next.siteSafetyRequired) {
        next.siteSafetyRequired = base.siteSafetyRequired;
        changes.push('Site safety plan required (ICS 208)');
    }

    const medicalLabels: Record<keyof IapMedicalText, string> = {
        aidStations: 'Aid stations', transportation: 'Transportation',
        hospitals: 'Hospitals', emergencyProcedures: 'Emergency procedures',
    };
    for (const key of Object.keys(medicalLabels) as (keyof IapMedicalText)[]) {
        if (!base.medical[key] || next.medical[key].trim()) continue;
        next.medical[key] = base.medical[key];
        changes.push(`${medicalLabels[key]} (ICS 206)`);
    }
    const rows = mergeMedicalRows(next.medical, base.medical);
    next.medical = rows.medical;
    changes.push(...rows.changes);

    const lower = (text: string): string => text.trim().toLowerCase();

    const added: IapAssignmentPlan[] = [];
    let addedDivisions = 0;
    for (const line of template.assignments) {
        if (line.operationalPeriod !== undefined && line.operationalPeriod !== next.opNumber) continue;
        if (next.assignments.some((have) => lower(have.label) === lower(line.label))) continue;
        let division: IapDivision | undefined = line.division
            ? next.divisions.find((d) => lower(d.name) === lower(line.division))
            : undefined;
        if (!division && line.division) {
            const fromTemplate = template.divisions.find((d) => lower(d.name) === lower(line.division));
            division = {
                id: `div-template-${lower(line.division).replace(/[^a-z0-9]+/g, '-')}`,
                name: line.division,
                supervisor: fromTemplate?.supervisor ?? '',
            };
            next.divisions.push(division);
            addedDivisions++;
        }
        added.push({
            segmentUid: '',
            label: line.label,
            supervisor: line.supervisor,
            workAssignment: line.workAssignment,
            specialInstructions: line.specialInstructions,
            resources: [],
            divisionId: division?.id ?? '',
            contacts: line.contacts.map((c) => ({ ...c })),
        });
    }
    if (added.length) {
        next.assignments.push(...added);
        changes.push(`${added.length} assignment${added.length === 1 ? '' : 's'} (ICS 204, not linked to a map segment)`);
    }
    if (addedDivisions) changes.push(`${addedDivisions} division${addedDivisions === 1 ? '' : 's'} (ICS 203)`);

    return { plan: next, changes };
}
