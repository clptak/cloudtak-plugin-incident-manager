/** ICS 234-CG Work Analysis Matrix — shared types, caps, and formatters. */

export const MAX_OBJECTIVES = 8;
export const MAX_STRATEGIES_PER_OBJECTIVE = 5;
export const MAX_TACTICS_PER_STRATEGY = 5;

export const DEFAULT_OBJECTIVE = 'Provide for safety of incident personnel and public';

export const POST_KEYWORDS = ['incident-post', 'risk-assessment'] as const;

/** Exact keywords on objective logs for ICS 201 §7 current/planned split. */
export const OBJECTIVE_CURRENT_KEYWORD = 'current';
export const OBJECTIVE_PLANNED_KEYWORD = 'planned';
export const OBJECTIVE_PLANNED_DATE_PREFIX = 'planned-date:';

export type ObjectiveStatus = 'current' | 'planned';

export const OBJECTIVE_STATUSES: { value: ObjectiveStatus; label: string }[] = [
    { value: 'current', label: 'Current' },
    { value: 'planned', label: 'Planned' },
];

export function hasPostKeyword(keywords: string[]): boolean {
    return keywords.some((k) => (POST_KEYWORDS as readonly string[]).includes(k));
}

export interface TacticCell {
    text: string;
    id?: string;
}

export interface StrategyCell {
    text: string;
    id?: string;
    tactics: TacticCell[];
}

export interface ObjectiveRow {
    objective: string;
    objectiveId?: string;
    strategies: StrategyCell[];
    legacy: boolean;
    status: ObjectiveStatus;
    /** YYYY-MM-DD when status is planned; empty otherwise. */
    plannedDate: string;
}

export interface SavedObjectiveRow {
    row: number;
    objective: string;
    strategies: StrategyCell[];
    legacy: boolean;
    status: ObjectiveStatus;
    plannedDate: string;
}

export function blankTactic(): TacticCell {
    return { text: '' };
}

export function blankStrategy(): StrategyCell {
    return { text: '', tactics: [blankTactic()] };
}

export function blankObjectiveRows(): ObjectiveRow[] {
    const rows: ObjectiveRow[] = Array.from({ length: MAX_OBJECTIVES }, (): ObjectiveRow => ({
        objective: '',
        strategies: [blankStrategy()],
        legacy: false,
        status: 'current',
        plannedDate: '',
    }));
    rows[0].objective = DEFAULT_OBJECTIVE;
    return rows;
}

export function objectiveKeyword(obj: number): string {
    return `objective:${obj}`;
}

export function plannedDateKeyword(isoDate: string): string {
    return `${OBJECTIVE_PLANNED_DATE_PREFIX}${isoDate.trim()}`;
}

export function normalizeObjectiveStatus(value: unknown): ObjectiveStatus {
    return value === 'planned' ? 'planned' : 'current';
}

/** Parse status + planned date from an objective mission-log keyword list. */
export function parseObjectiveStatusFromKeywords(keywords: string[]): {
    status: ObjectiveStatus;
    plannedDate: string;
} {
    const kws = keywords.map((k) => String(k).trim()).filter(Boolean);
    const hasPlanned = kws.some((k) => k.toLowerCase() === OBJECTIVE_PLANNED_KEYWORD);
    const hasCurrent = kws.some((k) => k.toLowerCase() === OBJECTIVE_CURRENT_KEYWORD);
    const dateKw = kws.find((k) => k.toLowerCase().startsWith(OBJECTIVE_PLANNED_DATE_PREFIX));
    const plannedDate = dateKw
        ? dateKw.slice(OBJECTIVE_PLANNED_DATE_PREFIX.length).trim()
        : '';
    if (hasPlanned) return { status: 'planned', plannedDate };
    if (hasCurrent) return { status: 'current', plannedDate: '' };
    return { status: 'current', plannedDate: '' };
}

/** Keywords for an objective log (status + optional planned date). */
export function buildObjectiveLogKeywords(obj: number, row: Pick<ObjectiveRow, 'status' | 'plannedDate'>): string[] {
    const kws = ['incident-post', objectiveKeyword(obj)];
    if (row.status === 'planned') {
        kws.push(OBJECTIVE_PLANNED_KEYWORD);
        const date = row.plannedDate.trim();
        if (date) kws.push(plannedDateKeyword(date));
    } else {
        kws.push(OBJECTIVE_CURRENT_KEYWORD);
    }
    return kws;
}

export function strategyKeyword(obj: number, strat: number): string {
    return `strategy:${obj}-${strat}`;
}

export function tacticKeyword(obj: number, strat: number, tac: number): string {
    return `tactic:${obj}-${strat}-${tac}`;
}

export function formatNumberedList(entries: string[]): string {
    const items = entries.map((entry) => entry.trim()).filter(Boolean);
    if (items.length === 0) return '\u2014';
    return items.map((entry, index) => `${index + 1}. ${entry}`).join('; ');
}

export function formatStrategiesForDisplay(strategies: StrategyCell[]): string {
    return formatNumberedList(strategies.map((s) => s.text));
}

/** One row of the ICS 234-CG matrix as printed: boxes 4, 5 and 6. */
export interface Ics234MatrixRow {
    objective: string;
    strategy: string;
    tactics: string;
}

/**
 * ICS 234-CG rows (#80): one per strategy, with that strategy's tactics. An
 * objective's second and later strategy rows leave the Objective box empty;
 * an objective with no strategy still gets one row. Numbering matches the
 * screen (strategy 2 is "2.", its first tactic "2.1").
 */
export function ics234MatrixRows(
    rows: ObjectiveRow[],
    visibleCount = MAX_OBJECTIVES,
): Ics234MatrixRow[] {
    const out: Ics234MatrixRow[] = [];
    const limit = Math.min(visibleCount, rows.length, MAX_OBJECTIVES);
    for (let i = 0; i < limit; i++) {
        const row = rows[i];
        if (!row || !rowHasContent(row)) continue;
        const objective = row.objective.trim();
        let first = true;
        row.strategies.forEach((strategy, si) => {
            const text = strategy.text.trim();
            const tactics = strategy.tactics
                .map((t, ti) => (t.text.trim() ? `${si + 1}.${ti + 1} ${t.text.trim()}` : ''))
                .filter(Boolean)
                .join('\n');
            if (!text && !tactics) return;
            out.push({
                objective: first ? objective : '',
                strategy: text ? `${si + 1}. ${text}` : '',
                tactics,
            });
            first = false;
        });
        if (first) out.push({ objective, strategy: '', tactics: '' });
    }
    return out;
}

/** Tactics grouped by parent strategy for the running-list table. */
export function formatTacticsForDisplay(strategies: StrategyCell[]): string {
    const parts: string[] = [];
    for (let si = 0; si < strategies.length; si++) {
        const strategyText = strategies[si].text.trim();
        const tacticTexts = strategies[si].tactics.map((t) => t.text);
        const tacticList = formatNumberedList(tacticTexts);
        if (tacticList === '\u2014') {
            if (strategyText) parts.push(`${si + 1}. (no tactics)`);
            continue;
        }
        const prefix = strategyText ? `${si + 1}. ${strategyText}: ` : `${si + 1}. `;
        parts.push(`${prefix}${tacticList}`);
    }
    return parts.length > 0 ? parts.join('\n') : '\u2014';
}

/**
 * ICS 201 §8 action lines from Obj | Strategy | Tactics (#84): one line per
 * tactic, led by its strategy ("1. Strategy - 1.1 Tactic"). Objectives are
 * left out, since §7 already lists them. A strategy with no tactics gets a
 * line of its own; numbering restarts for each objective.
 */
export function strategyTacticActionLines(objectiveRows: ObjectiveRow[]): string[] {
    const lines: string[] = [];
    for (const row of objectiveRows) {
        if (!rowHasContent(row)) continue;
        row.strategies.forEach((strategy, si) => {
            const stratText = strategy.text.trim();
            const strategyLabel = stratText ? `${si + 1}. ${stratText}` : '';
            let tactics = 0;
            strategy.tactics.forEach((tactic, ti) => {
                const tacText = tactic.text.trim();
                if (!tacText) return;
                tactics += 1;
                const tacticLabel = `${si + 1}.${ti + 1} ${tacText}`;
                lines.push(strategyLabel ? `${strategyLabel} - ${tacticLabel}` : tacticLabel);
            });
            if (!tactics && strategyLabel) lines.push(strategyLabel);
        });
    }
    return lines;
}

export function rowHasContent(row: ObjectiveRow): boolean {
    if (row.objective.trim()) return true;
    for (const strategy of row.strategies) {
        if (strategy.text.trim()) return true;
        for (const tactic of strategy.tactics) {
            if (tactic.text.trim()) return true;
        }
    }
    return false;
}

export function ensureStrategy(row: ObjectiveRow, stratIndex: number): StrategyCell {
    while (row.strategies.length <= stratIndex) {
        row.strategies.push(blankStrategy());
    }
    return row.strategies[stratIndex];
}

export function ensureTactic(strategy: StrategyCell, tacIndex: number): TacticCell {
    while (strategy.tactics.length <= tacIndex) {
        strategy.tactics.push(blankTactic());
    }
    return strategy.tactics[tacIndex];
}

export function stripObjectiveContent(content: string): string {
    return content.replace(/^Objective\s+\d+:\s*/, '').trim();
}

export function stripStrategyContent(content: string): string {
    return content.replace(/^Strategy\s+\d+(?:\.\d+)?:\s*/, '').trim();
}

export function stripTacticContent(content: string): string {
    return content.replace(/^Tactic\s+\d+(?:\.\d+){1,2}:\s*/, '').trim();
}

export function countEmptySavedCells(row: ObjectiveRow): number {
    let n = 0;
    if (!row.objective.trim() && row.objectiveId) n++;
    for (const strategy of row.strategies) {
        if (!strategy.text.trim() && strategy.id) n++;
        for (const tactic of strategy.tactics) {
            if (!tactic.text.trim() && tactic.id) n++;
        }
    }
    return n;
}

export function rowHasSavedData(row: ObjectiveRow): boolean {
    if (row.objectiveId) return true;
    for (const strategy of row.strategies) {
        if (strategy.id) return true;
        for (const tactic of strategy.tactics) {
            if (tactic.id) return true;
        }
    }
    return false;
}

/**
 * The objective rows other forms should read (#55). The matrix is saved two
 * ways: "Save to MGMT DataSync" (mission_schema.json) and "Add ... to MGMT
 * DataSync Log" (log entries). Use whichever has content; when both do, the
 * one saved last.
 */
export function pickPostObjectiveRows(
    logRows: ObjectiveRow[],
    logSavedAt: number,
    schemaRows: ObjectiveRow[],
    schemaSavedAt: number,
): ObjectiveRow[] {
    const logHas = logRows.some(rowHasContent);
    const schemaHas = schemaRows.some(rowHasContent);
    if (logHas && schemaHas) return schemaSavedAt > logSavedAt ? schemaRows : logRows;
    return schemaHas ? schemaRows : logRows;
}
