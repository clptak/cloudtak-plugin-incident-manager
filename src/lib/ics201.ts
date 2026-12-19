/** ICS 201 Incident Briefing form model, mission-log persistence, and auto-fill. */

import {
    blankObjectiveRows,
    ensureStrategy,
    ensureTactic,
    hasPostKeyword,
    MAX_OBJECTIVES,
    parseObjectiveStatusFromKeywords,
    pickPostObjectiveRows,
    rowHasContent,
    type ObjectiveRow,
} from './incidentPost.ts';
import { incidentPostFromSchema, incidentPostSavedAt } from './incidentPostPersistence.ts';
import {
    normalizeLogKeywords,
    type MissionLogLike,
} from './incidentInfo.ts';
import { ippAfterSavedForm, resolveDefaultIpp, resolveDisplayedIpp } from './defaultIpp.ts';
import {
    formatIppAsUtm,
    nowBriefingDate,
    nowBriefingTime,
    resolveIppLatLng,
} from './irBriefing.ts';
import {
    ics201OrganizationFromTree,
    organizationFromOrgChartLogs,
    type Ics201TreeOrganization,
} from './orgChartExport.ts';
import type { ActiveMission } from '../composables/useIncident.ts';
import { listAllIncidentLogs, loadSchemaSubscription } from './incidentSubscription.ts';
import {
    assignmentDataFromSchema,
    incidentFormFromSchema,
    loadMissionSchema,
    type MissionSchema,
} from './missionSchema.ts';
import { orgChartFromSchemaValue } from './orgChartPersistence.ts';
import { treeHasContent } from './hastyTeamTree.ts';
import { loadResourceAssignmentsFromMission } from './resourceAssignmentPersistence.ts';
import type { ResourceAssignment } from './resourceAssignments.ts';
import { workAssignmentsFromSchema } from './workAssignmentPersistence.ts';
import type { WorkAssignment } from './workAssignments.ts';
import { legacyResourceNotes, refreshAutoNotes, resourceNotes } from './ics201ResourceNotes.ts';
import { listLogs, loadSubscription } from './offline.ts';

export const ICS201_KEYWORD = 'ics-201';
export const RESOURCES_KEYWORD = 'resources';
export const PLANNED_KEYWORD = 'planned';
export const CURRENT_KEYWORD = 'current';
/** Mission-log keyword for ICS 201 §8 Current/Planned Actions rows. */
export const ACTION_201_KEYWORD = '201';
/** ATAK requires a leading # on the same action tag. */
export const ACTION_201_HASH_KEYWORD = '#201';

export const MAX_ACTION_ROWS = 22;
export const MAX_RESOURCE_ROWS = 17;
/** Soft cap on extra §8 Letter pages the user can add. */
export const MAX_ACTION_CONTINUATION_PAGES = 10;

export interface Ics201ActionRow {
    time: string;
    actions: string;
}

export interface Ics201PlannedObjective {
    text: string;
    /** YYYY-MM-DD */
    date: string;
}

export interface Ics201ResourceRow {
    resource: string;
    identifier: string;
    dateTimeOrdered: string;
    eta: string;
    arrived: boolean;
    notes: string;
    /** The notes as pre-filled; unchanged notes follow the board on refresh (#38). */
    autoNotes?: string;
}

export interface Ics201Form {
    incidentName: string;
    incidentNumber: string;
    date: string;
    time: string;
    initialPlanningPoint: string;
    weatherSummary: string;
    adamRepeatedChannel: string;
    carToCarChannel: string;
    alternateChannel: string;
    situationSummary: string;
    preparedByName: string;
    positionTitle: string;
    signature: string;
    preparedDateTime: string;
    /** Derived PDF snapshot of currentObjectives + plannedObjectives. */
    objectives: string;
    currentObjectives: string[];
    plannedObjectives: Ics201PlannedObjective[];
    actions: Ics201ActionRow[];
    /** Extra Letter pages for §8 Time/Actions overflow (no §7 box). */
    actionContinuationPages: number;
    incidentCommanders: string;
    liaisonOfficer: string;
    safetyOfficer: string;
    publicInformationOfficer: string;
    planningSectionChief: string;
    operationsSectionChief: string;
    financeSectionChief: string;
    logisticsSectionChief: string;
    /** Teams/personnel under each section chief (§9), one per line. */
    planningSectionUnits: string;
    operationsSectionUnits: string;
    financeSectionUnits: string;
    logisticsSectionUnits: string;
    organizationNotes: string;
    resources: Ics201ResourceRow[];
    logId?: string;
}

export interface Ics201Sources {
    ippLatLng: { lat: number; lng: number } | null;
    /** "Subject 01", "Search Area IPP", or "Map marker". Empty when none resolved. */
    ippSource: string;
    /** Resolver text, before any user edit or saved form value. */
    ippText: string;
    missionName: string;
    missionGuid: string;
}

function blankActionRow(): Ics201ActionRow {
    return { time: '', actions: '' };
}

function blankResourceRow(): Ics201ResourceRow {
    return {
        resource: '',
        identifier: '',
        dateTimeOrdered: '',
        eta: '',
        arrived: false,
        notes: '',
    };
}

export function normalizeActionContinuationPages(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), MAX_ACTION_CONTINUATION_PAGES);
}

/** Total §8 Time/Actions rows across the primary page + continuation pages. */
export function actionRowCapacity(continuationPages: number): number {
    return MAX_ACTION_ROWS * (1 + normalizeActionContinuationPages(continuationPages));
}

export function blankIcs201Form(): Ics201Form {
    return {
        incidentName: '',
        incidentNumber: '',
        date: nowBriefingDate(),
        time: nowBriefingTime(),
        initialPlanningPoint: '',
        weatherSummary: '',
        adamRepeatedChannel: '',
        carToCarChannel: '',
        alternateChannel: '',
        situationSummary: '',
        preparedByName: '',
        positionTitle: '',
        signature: '',
        preparedDateTime: `${nowBriefingDate()} ${nowBriefingTime()}`,
        objectives: '',
        currentObjectives: [],
        plannedObjectives: [],
        actions: Array.from({ length: MAX_ACTION_ROWS }, blankActionRow),
        actionContinuationPages: 0,
        incidentCommanders: '',
        liaisonOfficer: '',
        safetyOfficer: '',
        publicInformationOfficer: '',
        planningSectionChief: '',
        operationsSectionChief: '',
        financeSectionChief: '',
        logisticsSectionChief: '',
        planningSectionUnits: '',
        operationsSectionUnits: '',
        financeSectionUnits: '',
        logisticsSectionUnits: '',
        organizationNotes: '',
        resources: Array.from({ length: MAX_RESOURCE_ROWS }, blankResourceRow),
    };
}

/** Grow or shrink the actions array to match continuation-page capacity. */
export function ensureActionRowCapacity(form: Ics201Form): void {
    const capacity = actionRowCapacity(form.actionContinuationPages);
    if (form.actions.length < capacity) {
        while (form.actions.length < capacity) {
            form.actions.push(blankActionRow());
        }
    } else if (form.actions.length > capacity) {
        form.actions.splice(capacity);
    }
}

export function blankPlannedObjective(): Ics201PlannedObjective {
    return { text: '', date: '' };
}

/** Format YYYY-MM-DD (or loose date) as M/D/YY for ICS forms. */
export function formatPlannedObjectiveDateDisplay(isoDate: string): string {
    const raw = isoDate.trim();
    if (!raw) return '';
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
        const year = Number(m[1]) % 100;
        return `${Number(m[2])}/${Number(m[3])}/${String(year).padStart(2, '0')}`;
    }
    return raw;
}

/**
 * ICS 201 §7 text: Current Objectives numbered list, then Planned Objectives
 * grouped by date (first-seen order).
 */
export function formatObjectivesForPdf(
    currentObjectives: string[],
    plannedObjectives: Ics201PlannedObjective[],
): string {
    const blocks: string[] = [];
    const current = currentObjectives.map((t) => t.trim()).filter(Boolean);
    if (current.length) {
        blocks.push('Current Objectives:');
        current.forEach((text, i) => {
            blocks.push(`${i + 1}. ${text}`);
        });
    }

    const planned = plannedObjectives
        .map((row) => ({ text: row.text.trim(), date: row.date.trim() }))
        .filter((row) => row.text);
    if (planned.length) {
        const groups: { date: string; items: string[] }[] = [];
        const indexByDate = new Map<string, number>();
        for (const row of planned) {
            const key = row.date;
            let idx = indexByDate.get(key);
            if (idx === undefined) {
                idx = groups.length;
                indexByDate.set(key, idx);
                groups.push({ date: key, items: [] });
            }
            groups[idx].items.push(row.text);
        }
        for (const group of groups) {
            if (blocks.length) blocks.push('');
            const display = formatPlannedObjectiveDateDisplay(group.date);
            blocks.push(display ? `Planned Objectives for ${display}:` : 'Planned Objectives:');
            group.items.forEach((text, i) => {
                blocks.push(`${i + 1}. ${text}`);
            });
        }
    }

    return blocks.join('\n');
}

/** Sync the derived `objectives` PDF snapshot from structured lists. */
export function syncObjectivesSnapshot(form: Ics201Form): void {
    form.objectives = formatObjectivesForPdf(form.currentObjectives, form.plannedObjectives);
}

export function objectivesListsHaveContent(
    currentObjectives: string[],
    plannedObjectives: Ics201PlannedObjective[],
): boolean {
    if (currentObjectives.some((t) => t.trim())) return true;
    return plannedObjectives.some((row) => row.text.trim());
}

/**
 * Normalize structured objective fields from a partial / legacy payload.
 * Prefer currentObjectives/plannedObjectives; migrate legacy `objectives` string.
 */
export function normalizeObjectivesFromPartial(partial: Partial<Ics201Form>): {
    currentObjectives: string[];
    plannedObjectives: Ics201PlannedObjective[];
    objectives: string;
} {
    const hasStructured = Array.isArray(partial.currentObjectives)
        || Array.isArray(partial.plannedObjectives);

    let currentObjectives: string[] = [];
    let plannedObjectives: Ics201PlannedObjective[] = [];

    if (hasStructured) {
        currentObjectives = (partial.currentObjectives ?? [])
            .map((t) => String(t ?? ''));
        plannedObjectives = (partial.plannedObjectives ?? []).map((row) => ({
            text: String(row?.text ?? ''),
            date: String(row?.date ?? ''),
        }));
    } else if (typeof partial.objectives === 'string' && partial.objectives.trim()) {
        currentObjectives = partial.objectives
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => line.replace(/^\d+\.\s*/, ''));
    }

    const objectives = formatObjectivesForPdf(currentObjectives, plannedObjectives)
        || (typeof partial.objectives === 'string' ? partial.objectives : '');

    return { currentObjectives, plannedObjectives, objectives };
}

/** Map/Sketch text block: TAK mission, IPP, weather, comms. */
export function buildMapSketchText(
    form: Ics201Form,
    sources: Pick<Ics201Sources, 'missionName' | 'missionGuid'>,
): string {
    const lines: string[] = [];
    const missionLabel = sources.missionName.trim() || '—';
    const guid = sources.missionGuid.trim();
    lines.push(guid ? `TAK MISSION: ${missionLabel} (${guid})` : `TAK MISSION: ${missionLabel}`);
    if (form.initialPlanningPoint.trim()) {
        lines.push(`IPP: ${form.initialPlanningPoint.trim()}`);
    }
    if (form.weatherSummary.trim()) {
        lines.push('');
        lines.push('Weather:');
        lines.push(form.weatherSummary.trim());
    }
    const comms = [
        form.adamRepeatedChannel.trim() && `Repeated: ${form.adamRepeatedChannel.trim()}`,
        form.carToCarChannel.trim() && `Car to Car: ${form.carToCarChannel.trim()}`,
        form.alternateChannel.trim() && `Alternate: ${form.alternateChannel.trim()}`,
    ].filter(Boolean);
    if (comms.length) {
        lines.push('');
        lines.push('Comms:');
        lines.push(...comms);
    }
    return lines.join('\n');
}

export function buildIcs201Content(form: Ics201Form): string {
    const parts: string[] = ['ICS 201 Incident Briefing'];
    if (form.incidentName.trim()) parts.push(`Incident: ${form.incidentName.trim()}`);
    if (form.incidentNumber.trim()) parts.push(`Number: ${form.incidentNumber.trim()}`);
    if (form.date.trim() || form.time.trim()) {
        parts.push(`Date/Time: ${form.date.trim()} ${form.time.trim()}`.trim());
    }
    return parts.join('; ');
}

export function buildIcs201Keywords(form: Ics201Form): string[] {
    const kws = [ICS201_KEYWORD];
    if (form.incidentName.trim()) kws.push(`incidentName:${form.incidentName.trim()}`);
    if (form.incidentNumber.trim()) kws.push(`incidentNumber:${form.incidentNumber.trim()}`);
    return kws;
}

/** Serialize full form for mission-log content (JSON payload after a human-readable line). */
export function serializeIcs201Form(form: Ics201Form): string {
    const payload: Omit<Ics201Form, 'logId'> & { logId?: string } = { ...form };
    delete payload.logId;
    return `${buildIcs201Content(form)}\n---ics201-json---\n${JSON.stringify(payload)}`;
}

export function parseIcs201FormFromContent(content: string): Partial<Ics201Form> | null {
    const marker = '---ics201-json---';
    const idx = content.indexOf(marker);
    if (idx < 0) return null;
    const json = content.slice(idx + marker.length).trim();
    try {
        const parsed = JSON.parse(json) as Partial<Ics201Form>;
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

function padActions(
    rows: Ics201ActionRow[] | undefined,
    capacity = MAX_ACTION_ROWS,
): Ics201ActionRow[] {
    const out = Array.from({ length: capacity }, blankActionRow);
    if (!rows?.length) return out;
    for (let i = 0; i < Math.min(rows.length, capacity); i++) {
        out[i] = {
            time: String(rows[i]?.time ?? ''),
            actions: String(rows[i]?.actions ?? ''),
        };
    }
    return out;
}

function padResources(rows: Ics201ResourceRow[] | undefined): Ics201ResourceRow[] {
    const out = Array.from({ length: MAX_RESOURCE_ROWS }, blankResourceRow);
    if (!rows?.length) return out;
    for (let i = 0; i < Math.min(rows.length, MAX_RESOURCE_ROWS); i++) {
        const r = rows[i];
        out[i] = {
            resource: String(r?.resource ?? ''),
            identifier: String(r?.identifier ?? ''),
            dateTimeOrdered: String(r?.dateTimeOrdered ?? ''),
            eta: String(r?.eta ?? ''),
            arrived: Boolean(r?.arrived),
            notes: String(r?.notes ?? ''),
            ...(typeof r?.autoNotes === 'string' ? { autoNotes: r.autoNotes } : {}),
        };
    }
    return out;
}

export function applyPartialIcs201Form(base: Ics201Form, partial: Partial<Ics201Form>): Ics201Form {
    const hasStructuredKey = 'currentObjectives' in partial || 'plannedObjectives' in partial;
    let objectivesNorm: {
        currentObjectives: string[];
        plannedObjectives: Ics201PlannedObjective[];
        objectives: string;
    };
    if (hasStructuredKey) {
        objectivesNorm = normalizeObjectivesFromPartial({
            currentObjectives: partial.currentObjectives ?? [],
            plannedObjectives: partial.plannedObjectives ?? [],
        });
    } else if (typeof partial.objectives === 'string') {
        objectivesNorm = normalizeObjectivesFromPartial({ objectives: partial.objectives });
    } else {
        objectivesNorm = {
            currentObjectives: base.currentObjectives,
            plannedObjectives: base.plannedObjectives,
            objectives: base.objectives,
        };
    }
    return {
        ...base,
        ...partial,
        ...objectivesNorm,
        actionContinuationPages: normalizeActionContinuationPages(
            partial.actionContinuationPages ?? base.actionContinuationPages,
        ),
        actions: padActions(
            partial.actions ?? base.actions,
            actionRowCapacity(
                partial.actionContinuationPages ?? base.actionContinuationPages,
            ),
        ),
        resources: padResources(partial.resources ?? base.resources),
        logId: partial.logId ?? base.logId,
    };
}

export function latestIcs201FromLogs(logs: MissionLogLike[]): {
    form: Partial<Ics201Form>;
    logId: string;
} | null {
    let best: { form: Partial<Ics201Form>; logId: string; created: string } | null = null;
    for (const log of logs) {
        const keywords = normalizeLogKeywords(log.keywords);
        if (!keywords.includes(ICS201_KEYWORD)) continue;
        const content = log.content ?? '';
        const parsed = parseIcs201FormFromContent(content);
        if (!parsed) continue;
        const created = log.created || log.dtg || '';
        const logId = String(log.id ?? '');
        if (!logId) continue;
        if (!best || created > best.created) {
            best = { form: { ...parsed, logId }, logId, created };
        }
    }
    return best ? { form: best.form, logId: best.logId } : null;
}

function stripQuotes(value: string): string {
    const t = value.trim();
    if (
        (t.startsWith('"') && t.endsWith('"'))
        || (t.startsWith("'") && t.endsWith("'"))
    ) {
        return t.slice(1, -1).trim();
    }
    return t;
}

function parseArrivedFlag(raw: string): boolean {
    const v = stripQuotes(raw).toLowerCase();
    return v === 'y' || v === 'yes' || v === 'true' || v === '1';
}

/** Format ISO / datetime-local ordered times for the ICS 201 cell. */
export function formatResourceOrdered(raw: string): string {
    const value = stripQuotes(raw);
    if (!value) return '';
    const ms = Date.parse(value);
    if (Number.isNaN(ms)) return value;
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${String(d.getFullYear()).slice(-2)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function hasResourcesKeyword(keywords: string[]): boolean {
    return keywords.some((k) => k.toLowerCase() === RESOURCES_KEYWORD);
}

/**
 * Parse one DataSync resource log body.
 *
 * Preferred key/value form (one resource per log):
 * ```
 * ETA: "1800"
 * Notes: Ground team to access and stabilize
 * Agency: SO
 * Status: Current
 * Arrived: false
 * Date / Time Ordered: 2026-06-27T23:00:00Z
 * Resource Identifier: SO GROUND TEAM 1
 * ```
 *
 * Also accepts pipe lines:
 * `Resource | Identifier | Ordered | ETA | Arrived(Y/N) | Notes`
 */
export function parseResourcesLogContent(content: string): Ics201ResourceRow[] {
    const text = (content ?? '').trim();
    if (!text) return [];

    const fields = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const colon = trimmed.indexOf(':');
        if (colon <= 0) continue;
        const key = trimmed.slice(0, colon).trim().toLowerCase().replace(/\s+/g, ' ');
        const value = stripQuotes(trimmed.slice(colon + 1));
        if (key) fields.set(key, value);
    }

    const agency = fields.get('agency') ?? fields.get('resource') ?? '';
    const identifier = fields.get('resource identifier')
        ?? fields.get('identifier')
        ?? fields.get('resource id')
        ?? '';
    const ordered = fields.get('date / time ordered')
        ?? fields.get('date/time ordered')
        ?? fields.get('datetime ordered')
        ?? fields.get('ordered')
        ?? '';
    const eta = fields.get('eta') ?? '';
    const arrivedRaw = fields.get('arrived') ?? '';
    const notes = fields.get('notes') ?? '';
    const status = fields.get('status') ?? '';

    if (agency || identifier || ordered || eta || notes || arrivedRaw) {
        const noteParts = [notes, status && !['current', 'have'].includes(status.toLowerCase()) ? `Status: ${status}` : '']
            .map((p) => p.trim())
            .filter(Boolean);
        return [{
            resource: agency,
            identifier,
            dateTimeOrdered: formatResourceOrdered(ordered),
            eta,
            arrived: parseArrivedFlag(arrivedRaw),
            notes: noteParts.join('; '),
        }];
    }

    // Fallback: pipe-delimited rows (legacy / manual).
    const rows: Ics201ResourceRow[] = [];
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('|')) continue;
        const parts = trimmed.split('|').map((p) => stripQuotes(p));
        if (parts.length < 2) continue;
        rows.push({
            resource: parts[0] ?? '',
            identifier: parts[1] ?? '',
            dateTimeOrdered: formatResourceOrdered(parts[2] ?? ''),
            eta: parts[3] ?? '',
            arrived: parseArrivedFlag(parts[4] ?? ''),
            notes: parts[5] ?? '',
        });
        if (rows.length >= MAX_RESOURCE_ROWS) break;
    }
    return rows;
}

/** One ICS 201 resource row per mission log tagged `resources` / `RESOURCES` (oldest first). */
export function resourcesFromLogs(logs: MissionLogLike[]): Ics201ResourceRow[] {
    const entries: { created: string; row: Ics201ResourceRow }[] = [];
    for (const log of logs) {
        const keywords = normalizeLogKeywords(log.keywords);
        if (!hasResourcesKeyword(keywords)) continue;
        const parsed = parseResourcesLogContent(log.content ?? '');
        if (!parsed.length) continue;
        const created = log.created || log.dtg || '';
        for (const row of parsed) {
            entries.push({ created, row });
        }
    }
    if (!entries.length) return padResources([]);
    entries.sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : 0));
    return padResources(entries.slice(0, MAX_RESOURCE_ROWS).map((e) => e.row));
}

/**
 * Map Resources-screen mission assignments (mission_schema.json) to ICS 201
 * resource rows. The ICS 201 is an Initial Response product: only resources
 * on the Initial Response period (no OP assignment) are included — OP1+
 * resources belong to that period's IAP, not the 201.
 */
export function resourceRowsFromAssignments(
    assignments: ResourceAssignment[],
    work: WorkAssignment[] = [],
): Ics201ResourceRow[] {
    return assignments
        .filter((a) => a.opNumber == null)
        .slice(0, MAX_RESOURCE_ROWS).map((a) => {
        // Assignments and their status first, then status and agency (#38).
        const notes = resourceNotes(a, work);
        return {
            resource: a.resource.trim(),
            identifier: a.resourceIdentifier.trim(),
            dateTimeOrdered: formatResourceOrdered(a.timeOrdered),
            eta: a.eta != null ? String(a.eta) : '',
            arrived: !!a.timeArrived.trim(),
            notes,
            autoNotes: notes,
        };
    });
}

function resourceRowKey(row: Ics201ResourceRow): string {
    return row.identifier.trim().toLowerCase();
}

/** Assignment rows first, then log rows not already present (by identifier), padded. */
export function mergeResourceRows(
    assignmentRows: Ics201ResourceRow[],
    logRows: Ics201ResourceRow[],
): Ics201ResourceRow[] {
    const rows = [...assignmentRows];
    const seen = new Set(assignmentRows.map(resourceRowKey).filter(Boolean));
    for (const row of logRows) {
        if (rows.length >= MAX_RESOURCE_ROWS) break;
        if (!resourceRowHasContent(row)) continue;
        const key = resourceRowKey(row);
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        rows.push(row);
    }
    return padResources(rows);
}

function hasExactKeyword(keywords: string[], keyword: string): boolean {
    const target = keyword.toLowerCase();
    return keywords.some((k) => k.toLowerCase() === target);
}

/** Exact `201` or ATAK `#201`. Does not match `ics-201`. */
function hasAction201Keyword(keywords: string[]): boolean {
    return hasExactKeyword(keywords, ACTION_201_KEYWORD)
        || hasExactKeyword(keywords, ACTION_201_HASH_KEYWORD);
}

/** Time cell for §8: date + time from log dtg/created. */
export function logActionTimeLabel(log: MissionLogLike): string {
    const raw = log.dtg || log.created || '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw.trim();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Collapse line breaks / runs of whitespace so §8 actions fit single-line row cells. */
export function collapseActionText(text: string): string {
    return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function logRemarks(log: MissionLogLike): string {
    return collapseActionText(log.content ?? '');
}

function sortLogsByTime(logs: MissionLogLike[]): MissionLogLike[] {
    return [...logs].sort((a, b) => {
        const ac = a.dtg || a.created || '';
        const bc = b.dtg || b.created || '';
        return ac < bc ? -1 : ac > bc ? 1 : 0;
    });
}

/**
 * Actions for ICS 201 §8:
 * 1. Mission logs tagged exactly `201` or `#201` (time = date/timestamp, actions = remarks/content)
 * 2. Logs tagged `planned` / `current`
 * 3. Incident POST: one row per Objective / strategy / tactic line
 */
export function actionsFromLogsAndPost(
    logs: MissionLogLike[],
    objectiveRows: ObjectiveRow[],
    maxRows: number = MAX_ACTION_ROWS,
): Ics201ActionRow[] {
    const capacity = Math.max(1, maxRows);
    const rows: Ics201ActionRow[] = [];
    const seen = new Set<string>();

    const pushLogRow = (log: MissionLogLike, actionsText: string): boolean => {
        const text = actionsText.trim();
        if (!text) return false;
        const key = `${log.dtg || log.created || ''}|${text}`;
        if (seen.has(key)) return false;
        seen.add(key);
        rows.push({ time: logActionTimeLabel(log), actions: text });
        return rows.length >= capacity;
    };

    // Primary: keyword `201` or `#201` → Time from log timestamp, Actions from remarks (content).
    for (const log of sortLogsByTime(logs)) {
        const kws = normalizeLogKeywords(log.keywords);
        if (!hasAction201Keyword(kws)) continue;
        if (pushLogRow(log, logRemarks(log))) return padActions(rows, capacity);
    }

    for (const log of sortLogsByTime(logs)) {
        const kws = normalizeLogKeywords(log.keywords);
        // Exact match only — do not treat `ics-201` as `201`.
        if (hasAction201Keyword(kws)) continue;
        if (!hasExactKeyword(kws, PLANNED_KEYWORD) && !hasExactKeyword(kws, CURRENT_KEYWORD)) {
            continue;
        }
        const tags: string[] = [];
        if (hasExactKeyword(kws, CURRENT_KEYWORD)) tags.push('Current');
        if (hasExactKeyword(kws, PLANNED_KEYWORD)) tags.push('Planned');
        const prefix = tags.length ? `[${tags.join('/')}] ` : '';
        if (pushLogRow(log, `${prefix}${logRemarks(log)}`)) return padActions(rows, capacity);
    }

    for (const row of objectiveRows) {
        if (!rowHasContent(row)) continue;
        if (rows.length >= capacity) break;

        const obj = row.objective.trim();
        if (obj) {
            rows.push({ time: '', actions: `Objective: ${obj}` });
            if (rows.length >= capacity) break;
        }

        for (let si = 0; si < row.strategies.length; si++) {
            if (rows.length >= capacity) break;
            const strategy = row.strategies[si];
            const stratText = strategy.text.trim();
            if (stratText) {
                rows.push({ time: '', actions: `${si + 1}. ${stratText}` });
                if (rows.length >= capacity) break;
            }
            for (let ti = 0; ti < strategy.tactics.length; ti++) {
                if (rows.length >= capacity) break;
                const tacText = strategy.tactics[ti].text.trim();
                if (!tacText) continue;
                rows.push({ time: '', actions: `${si + 1}.${ti + 1} ${tacText}` });
            }
        }
    }

    return padActions(rows, capacity);
}

function objectivesFromPost(objectiveRows: ObjectiveRow[]): {
    currentObjectives: string[];
    plannedObjectives: Ics201PlannedObjective[];
} {
    const currentObjectives: string[] = [];
    const plannedObjectives: Ics201PlannedObjective[] = [];
    for (const row of objectiveRows) {
        if (!rowHasContent(row)) continue;
        const obj = row.objective.trim();
        if (!obj) continue;
        if (row.status === 'planned') {
            plannedObjectives.push({ text: obj, date: row.plannedDate.trim() });
        } else {
            currentObjectives.push(obj);
        }
    }
    return { currentObjectives, plannedObjectives };
}

function situationFromMissionSchema(schema: MissionSchema): string {
    // IR Briefing is session-only; no dedicated log. Prefer schema assignment text.
    return assignmentDataFromSchema(schema).text;
}

/** Newest save time (ms) of the matrix's log entries, or 0. */
function postLogsSavedAt(logs: MissionLogLike[]): number {
    let latest = 0;
    for (const log of logs) {
        if (!hasPostKeyword(normalizeLogKeywords(log.keywords))) continue;
        // Each save stamps dtg with the save time; created stays the first save.
        latest = Math.max(latest, Date.parse(log.dtg || '') || 0, Date.parse(log.created || '') || 0);
    }
    return latest;
}

function loadObjectiveRowsFromLogs(logs: MissionLogLike[]): ObjectiveRow[] {
    const fresh = blankObjectiveRows();
    // blankObjectiveRows seeds a default safety objective; only keep log-backed content.
    fresh[0].objective = '';
    const seenAt: Record<string, number> = {};

    for (const log of logs) {
        const kws = normalizeLogKeywords(log.keywords);
        if (!hasPostKeyword(kws)) continue;
        const tag = kws.find((k) => /^(objective|strategy|tactic):/.test(k));
        if (!tag) continue;
        const parsed = parsePostTag(tag);
        if (!parsed || parsed.obj < 1 || parsed.obj > MAX_OBJECTIVES) continue;
        const created = Date.parse(log.created || log.dtg || '') || 0;
        if (seenAt[tag] !== undefined && created < seenAt[tag]) continue;
        seenAt[tag] = created;

        const row = fresh[parsed.obj - 1];
        const content = (log.content ?? '').replace(/^(Objective|Strategy|Tactic):\s*/i, '').trim();
            if (parsed.kind === 'objective') {
                row.objective = content;
                const statusMeta = parseObjectiveStatusFromKeywords(kws);
                row.status = statusMeta.status;
                row.plannedDate = statusMeta.plannedDate;
            } else if (parsed.kind === 'strategy' && parsed.strat) {
            ensureStrategy(row, parsed.strat - 1).text = content;
        } else if (parsed.kind === 'tactic' && parsed.strat && parsed.tac) {
            const strategy = ensureStrategy(row, parsed.strat - 1);
            ensureTactic(strategy, parsed.tac - 1).text = content;
        }
    }
    return fresh;
}

function parsePostTag(tag: string): {
    kind: 'objective' | 'strategy' | 'tactic';
    obj: number;
    strat?: number;
    tac?: number;
} | null {
    const objectiveMatch = tag.match(/^objective:(\d+)$/);
    if (objectiveMatch) {
        return { kind: 'objective', obj: Number(objectiveMatch[1]) };
    }
    const strategyMatch = tag.match(/^strategy:(\d+)-(\d+)$/);
    if (strategyMatch) {
        return {
            kind: 'strategy',
            obj: Number(strategyMatch[1]),
            strat: Number(strategyMatch[2]),
        };
    }
    const tacticMatch = tag.match(/^tactic:(\d+)-(\d+)-(\d+)$/);
    if (tacticMatch) {
        return {
            kind: 'tactic',
            obj: Number(tacticMatch[1]),
            strat: Number(tacticMatch[2]),
            tac: Number(tacticMatch[3]),
        };
    }
    return null;
}

/**
 * Read the Organization tab chart from mission_schema.json without the
 * migration/save side effects of loadOrgChartFromMission.
 */
async function loadIcs201OrgFromTree(
    mission: ActiveMission,
): Promise<Ics201TreeOrganization | null> {
    try {
        const sub = await loadSchemaSubscription(mission);
        const { schema } = await loadMissionSchema(sub);
        const tree = orgChartFromSchemaValue(schema.assignments_org_chart);
        if (!treeHasContent(tree)) return null;
        return ics201OrganizationFromTree(tree);
    } catch {
        // mission_schema.json may be absent or unreadable; log fallback applies
        return null;
    }
}

/** §9 officer and chief boxes, each filled from the org chart role of the same name. */
const ICS201_ORG_ROLE_FIELDS = [
    'incidentCommanders',
    'liaisonOfficer',
    'safetyOfficer',
    'publicInformationOfficer',
    'planningSectionChief',
    'operationsSectionChief',
    'financeSectionChief',
    'logisticsSectionChief',
] as const;

export interface LoadedIcs201 {
    form: Ics201Form;
    sources: Ics201Sources;
}

/** Load auto-filled + persisted ICS 201 values from mission logs and metadata. */
export async function loadIcs201FromMission(
    missionGuid: string,
    missionToken?: string,
    missionName?: string,
    /**
     * Full active mission (with `mgmt` for dual-sync incidents). Schema and
     * planning reads route to the management sync when present; logs and map
     * features always come from the main mission sync.
     */
    activeMission?: ActiveMission,
): Promise<LoadedIcs201> {
    const form = blankIcs201Form();
    const sources: Ics201Sources = {
        ippLatLng: null,
        ippSource: '',
        ippText: '',
        missionName: missionName ?? '',
        missionGuid,
    };

    const schemaTarget: ActiveMission = activeMission ?? {
        guid: missionGuid,
        name: missionName ?? '',
        missionToken,
    };

    const sub = await loadSubscription(missionGuid, { missiontoken: missionToken || undefined, reload: false });
    // Dual-sync incidents keep planning logs (objectives, ICS-201, org) on the
    // mgmt sync and field logs on the main sync — merge for the full picture.
    const logs = schemaTarget.mgmt
        ? await listAllIncidentLogs(schemaTarget)
        : await listLogs(sub);

    const schemaSub = schemaTarget.mgmt ? await loadSchemaSubscription(schemaTarget) : sub;
    const { schema } = await loadMissionSchema(schemaSub);
    const incident = incidentFormFromSchema(schema);
    if (
        incident.incidentName.trim()
        || incident.incidentId.trim()
        || incident.eventId.trim()
        || incident.icCoordinator.trim()
        || incident.assignmentText.trim()
    ) {
        form.incidentName = incident.incidentName.trim();
        form.incidentNumber = incident.incidentId.trim()
            || incident.eventId.trim();
        form.preparedByName = incident.icCoordinator.trim();
        form.incidentCommanders = incident.icCoordinator.trim();
        if (!form.situationSummary.trim()) {
            form.situationSummary = incident.assignmentText.trim();
        }
    }
    if (!form.incidentName && missionName) form.incidentName = missionName;

    const ipp = await resolveDefaultIpp({
        schema,
        logs,
        formatUtm: formatIppAsUtm,
        markerLookup: () => resolveIppLatLng(missionGuid, missionToken),
    });
    // Used for the weather lookup: falls back to the best known point when
    // the IPP text itself is not coordinates (UTM, a description, ...).
    sources.ippLatLng = ipp?.weatherLatLng ?? null;
    sources.ippSource = ipp?.source ?? '';
    sources.ippText = ipp?.text ?? '';
    if (ipp) form.initialPlanningPoint = ipp.text;

    // The matrix may be saved to the schema, the log, or both (#55).
    const objectiveRows = pickPostObjectiveRows(
        loadObjectiveRowsFromLogs(logs),
        postLogsSavedAt(logs),
        incidentPostFromSchema(schema),
        incidentPostSavedAt(schema),
    );
    const postObjectives = objectivesFromPost(objectiveRows);
    if (objectivesListsHaveContent(
        postObjectives.currentObjectives,
        postObjectives.plannedObjectives,
    )) {
        form.currentObjectives = postObjectives.currentObjectives;
        form.plannedObjectives = postObjectives.plannedObjectives;
        syncObjectivesSnapshot(form);
    }

    form.actions = actionsFromLogsAndPost(logs, objectiveRows);

    // Resource Summary: mission resource assignments (Resources screen →
    // mission_schema.json) first, then legacy `resources`-tagged logs.
    let assignmentRows: Ics201ResourceRow[] = [];
    const legacyNotes = new Map<string, string>();
    try {
        const { assignments } = await loadResourceAssignmentsFromMission(schemaTarget);
        const work = workAssignmentsFromSchema(schema);
        assignmentRows = resourceRowsFromAssignments(assignments, work);
        for (const a of assignments) {
            legacyNotes.set(a.resourceIdentifier.trim().toLowerCase(), legacyResourceNotes(a, work));
        }
    } catch {
        // mission_schema.json may be absent or unreadable; log rows still apply
    }
    form.resources = mergeResourceRows(assignmentRows, resourcesFromLogs(logs));
    const autoResources = form.resources;

    if (!form.situationSummary.trim()) {
        form.situationSummary = situationFromMissionSchema(schema);
    }

    // §9 Current Organization: prefer the live Organization tab chart
    // (assignments_org_chart in mission_schema.json); fall back to synced
    // `ics-org` logs for missions without a chart.
    const treeOrg = await loadIcs201OrgFromTree(schemaTarget);
    const orgChart = treeOrg
        ? {
            ...treeOrg.roles,
            organizationNotes: treeOrg.notes.join('\n'),
        }
        : organizationFromOrgChartLogs(logs);
    if (orgChart.incidentCommanders) form.incidentCommanders = orgChart.incidentCommanders;
    if (orgChart.liaisonOfficer) form.liaisonOfficer = orgChart.liaisonOfficer;
    if (orgChart.safetyOfficer) form.safetyOfficer = orgChart.safetyOfficer;
    if (orgChart.publicInformationOfficer) form.publicInformationOfficer = orgChart.publicInformationOfficer;
    if (orgChart.planningSectionChief) form.planningSectionChief = orgChart.planningSectionChief;
    if (orgChart.operationsSectionChief) form.operationsSectionChief = orgChart.operationsSectionChief;
    if (orgChart.financeSectionChief) form.financeSectionChief = orgChart.financeSectionChief;
    if (orgChart.logisticsSectionChief) form.logisticsSectionChief = orgChart.logisticsSectionChief;
    if (orgChart.organizationNotes) form.organizationNotes = orgChart.organizationNotes;
    const autoSectionUnits = {
        planningSectionUnits: treeOrg ? treeOrg.sections.plan.join('\n') : '',
        operationsSectionUnits: treeOrg ? treeOrg.sections.ops.join('\n') : '',
        financeSectionUnits: treeOrg ? treeOrg.sections.fin.join('\n') : '',
        logisticsSectionUnits: treeOrg ? treeOrg.sections.log.join('\n') : '',
    };
    Object.assign(form, autoSectionUnits);

    const saved = latestIcs201FromLogs(logs);
    if (saved) {
        Object.assign(form, applyPartialIcs201Form(form, saved.form));
        form.logId = saved.logId;
        // Re-apply auto sources that should always refresh from mission
        if (incident.incidentName.trim()) {
            form.incidentName = incident.incidentName.trim();
        }
        const number = incident.incidentId.trim() || incident.eventId.trim();
        if (number) form.incidentNumber = number;
        const savedIpp = typeof saved.form.initialPlanningPoint === 'string'
            ? saved.form.initialPlanningPoint
            : '';
        form.initialPlanningPoint = ippAfterSavedForm(savedIpp, ipp?.text ?? '');
        // A box left blank on the saved form still takes the org chart's name (#82).
        for (const field of ICS201_ORG_ROLE_FIELDS) {
            const fromChart = orgChart[field];
            if (!form[field].trim() && fromChart) form[field] = fromChart;
        }
        if (!form.organizationNotes.trim() && orgChart.organizationNotes) {
            form.organizationNotes = orgChart.organizationNotes;
        }
        if (!form.planningSectionUnits.trim()) form.planningSectionUnits = autoSectionUnits.planningSectionUnits;
        if (!form.operationsSectionUnits.trim()) form.operationsSectionUnits = autoSectionUnits.operationsSectionUnits;
        if (!form.financeSectionUnits.trim()) form.financeSectionUnits = autoSectionUnits.financeSectionUnits;
        if (!form.logisticsSectionUnits.trim()) form.logisticsSectionUnits = autoSectionUnits.logisticsSectionUnits;
        // Saved forms may wipe auto-filled objectives with empty structured lists.
        if (!objectivesListsHaveContent(form.currentObjectives, form.plannedObjectives)) {
            if (objectivesListsHaveContent(
                postObjectives.currentObjectives,
                postObjectives.plannedObjectives,
            )) {
                form.currentObjectives = postObjectives.currentObjectives;
                form.plannedObjectives = postObjectives.plannedObjectives;
            }
        }
        syncObjectivesSnapshot(form);

        // Saved forms serialize blank action rows; don't let them wipe auto-fill.
        if (!actionRowsHaveContent(form.actions)) {
            form.actions = actionsFromLogsAndPost(
                logs,
                objectiveRows,
                actionRowCapacity(form.actionContinuationPages),
            );
        } else {
            ensureActionRowCapacity(form);
        }

        // Saved forms serialize blank resource rows; don't let them wipe auto-fill.
        if (!resourceRowsHaveContent(form.resources)) {
            form.resources = autoResources;
        } else {
            // Untouched notes follow the board; edited notes stay (#38).
            form.resources = refreshAutoNotes(form.resources, autoResources, legacyNotes);
        }
    }

    ensureActionRowCapacity(form);
    return { form, sources };
}

/** Refresh auto-filled sources while preserving user-edited fields. */
export function mergeIcs201Sources(current: Ics201Form, loaded: Ics201Form, keepIpp = false): Ics201Form {
    const keepObjectives = objectivesListsHaveContent(
        current.currentObjectives,
        current.plannedObjectives,
    ) || current.objectives.trim();
    const merged: Ics201Form = {
        ...current,
        incidentName: loaded.incidentName || current.incidentName,
        incidentNumber: loaded.incidentNumber || current.incidentNumber,
        initialPlanningPoint: resolveDisplayedIpp(
            current.initialPlanningPoint,
            loaded.initialPlanningPoint,
            keepIpp,
        ),
        preparedByName: current.preparedByName.trim()
            ? current.preparedByName
            : loaded.preparedByName,
        incidentCommanders: current.incidentCommanders.trim()
            ? current.incidentCommanders
            : loaded.incidentCommanders,
        planningSectionUnits: current.planningSectionUnits.trim()
            ? current.planningSectionUnits
            : loaded.planningSectionUnits,
        operationsSectionUnits: current.operationsSectionUnits.trim()
            ? current.operationsSectionUnits
            : loaded.operationsSectionUnits,
        financeSectionUnits: current.financeSectionUnits.trim()
            ? current.financeSectionUnits
            : loaded.financeSectionUnits,
        logisticsSectionUnits: current.logisticsSectionUnits.trim()
            ? current.logisticsSectionUnits
            : loaded.logisticsSectionUnits,
        situationSummary: current.situationSummary.trim()
            ? current.situationSummary
            : loaded.situationSummary,
        currentObjectives: keepObjectives
            ? current.currentObjectives
            : loaded.currentObjectives,
        plannedObjectives: keepObjectives
            ? current.plannedObjectives
            : loaded.plannedObjectives,
        objectives: keepObjectives ? current.objectives : loaded.objectives,
        actionContinuationPages: Math.max(
            normalizeActionContinuationPages(current.actionContinuationPages),
            normalizeActionContinuationPages(loaded.actionContinuationPages),
        ),
        actions: actionRowsHaveContent(current.actions) ? current.actions : loaded.actions,
        resources: resourceRowsHaveContent(current.resources)
            ? refreshAutoNotes(current.resources, loaded.resources)
            : loaded.resources,
        logId: current.logId ?? loaded.logId,
    };
    ensureActionRowCapacity(merged);
    syncObjectivesSnapshot(merged);
    return merged;
}

function actionRowsHaveContent(rows: Ics201ActionRow[]): boolean {
    return rows.some((r) => r.time.trim() || r.actions.trim());
}

function resourceRowHasContent(r: Ics201ResourceRow): boolean {
    return !!(
        r.resource.trim()
        || r.identifier.trim()
        || r.dateTimeOrdered.trim()
        || r.eta.trim()
        || r.arrived
        || r.notes.trim()
    );
}

function resourceRowsHaveContent(rows: Ics201ResourceRow[]): boolean {
    return rows.some(resourceRowHasContent);
}

export async function saveIcs201ToMission(
    missionGuid: string,
    form: Ics201Form,
    missionToken?: string,
): Promise<string> {
    syncObjectivesSnapshot(form);
    const sub = await loadSubscription(missionGuid, { missiontoken: missionToken || undefined, reload: false });
    const body = {
        dtg: new Date().toISOString(),
        content: serializeIcs201Form(form),
        keywords: buildIcs201Keywords(form),
    };
    if (form.logId) {
        await sub.log.update(form.logId, body);
        return form.logId;
    }
    const created = await sub.log.create(body);
    return String(created.id);
}
