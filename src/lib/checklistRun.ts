/**
 * One use of a checklist on an incident (#18): who started it, when, and for
 * every item whether it was checked, when, by whom, and the answer. A run
 * keeps a copy of each question's text, so editing the checklist file later
 * never changes what was recorded. Pure, like checklistMarkdown.ts.
 */
import type { Checklist, ChecklistItemKind, ChecklistKind } from './checklistMarkdown.ts';

export interface RunItem {
    id: string;
    text: string;
    kind: ChecklistItemKind;
    choices?: string[];
    checked: boolean;
    /** ISO time the box was checked; the user can correct it. */
    checkedAt: string;
    checkedBy: string;
    answer: string;
}

export interface RunSection {
    title: string;
    items: RunItem[];
}

export interface ChecklistRun {
    id: string;
    checklistId: string;
    title: string;
    kind: ChecklistKind;
    role: string;
    /** The heading the run is listed under (#66); '' when not set. */
    category: string;
    /** Extra keywords for this run's log entries, from the checklist's header. */
    keywords: string[];
    /** Free text to tell runs apart, for example the caller. */
    label: string;
    startedAt: string;
    startedBy: string;
    updatedAt: string;
    /** Ids of items already listed in a log entry, so each is logged once. */
    logged: string[];
    sections: RunSection[];
}

const MAX_ANSWER_CHARS = 5000;

export function startRun(
    checklist: Checklist,
    opts: { id: string; now: string; by: string; label?: string },
): ChecklistRun {
    return {
        id: opts.id,
        checklistId: checklist.id,
        title: checklist.title,
        kind: checklist.kind,
        role: checklist.role,
        category: checklist.category,
        keywords: [...checklist.keywords],
        label: (opts.label ?? '').trim(),
        startedAt: opts.now,
        startedBy: opts.by,
        updatedAt: opts.now,
        logged: [],
        sections: checklist.sections.map((s) => ({
            title: s.title,
            items: s.items.map((i) => ({
                id: i.id, text: i.text, kind: i.kind,
                ...(i.choices ? { choices: [...i.choices] } : {}),
                checked: false, checkedAt: '', checkedBy: '', answer: '',
            })),
        })),
    };
}

function withItem(run: ChecklistRun, itemId: string, change: (item: RunItem) => RunItem, now: string): ChecklistRun {
    return {
        ...run,
        updatedAt: now,
        sections: run.sections.map((s) => ({
            ...s,
            items: s.items.map((i) => (i.id === itemId ? change(i) : i)),
        })),
    };
}

/** Tick or untick an item. Ticking stamps the time and who; unticking clears both. */
export function setChecked(run: ChecklistRun, itemId: string, checked: boolean, now: string, by: string): ChecklistRun {
    return withItem(run, itemId, (i) => ({
        ...i,
        checked,
        checkedAt: checked ? (i.checkedAt || now) : '',
        checkedBy: checked ? (i.checkedBy || by) : '',
    }), now);
}

/** Correct the time an item was checked, for a call logged afterwards. Ignores a bad time. */
export function setCheckedAt(run: ChecklistRun, itemId: string, iso: string, now: string): ChecklistRun {
    if (!Number.isFinite(Date.parse(iso))) return run;
    return withItem(run, itemId, (i) => (i.checked ? { ...i, checkedAt: iso } : i), now);
}

export function setAnswer(run: ChecklistRun, itemId: string, answer: string, now: string): ChecklistRun {
    return withItem(run, itemId, (i) => {
        let value = answer.slice(0, MAX_ANSWER_CHARS);
        if (i.kind === 'choice' && value && !(i.choices ?? []).includes(value)) value = i.answer;
        return { ...i, answer: value };
    }, now);
}

/** Record that these items are now in a log entry. */
export function markLogged(run: ChecklistRun, itemIds: readonly string[], now: string): ChecklistRun {
    return { ...run, updatedAt: now, logged: [...new Set([...run.logged, ...itemIds])] };
}

export function runProgress(run: ChecklistRun): { done: number; total: number } {
    const items = run.sections.flatMap((s) => s.items);
    return { done: items.filter((i) => i.checked).length, total: items.length };
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** A saved run read back safely; anything malformed is dropped. */
export function runFromValue(raw: unknown): ChecklistRun | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const rec = raw as Record<string, unknown>;
    const id = str(rec.id).trim();
    if (!id || !Array.isArray(rec.sections)) return null;
    const sections: RunSection[] = [];
    for (const s of rec.sections) {
        if (!s || typeof s !== 'object') continue;
        const section = s as Record<string, unknown>;
        const items: RunItem[] = [];
        for (const it of Array.isArray(section.items) ? section.items : []) {
            if (!it || typeof it !== 'object') continue;
            const item = it as Record<string, unknown>;
            const itemId = str(item.id).trim();
            const text = str(item.text).trim();
            if (!itemId || !text) continue;
            const kind: ChecklistItemKind = item.kind === 'number' || item.kind === 'choice' ? item.kind : 'text';
            const choices = Array.isArray(item.choices)
                ? item.choices.filter((c): c is string => typeof c === 'string' && !!c.trim())
                : [];
            const checked = item.checked === true;
            items.push({
                id: itemId, text, kind,
                ...(kind === 'choice' && choices.length ? { choices } : {}),
                checked,
                checkedAt: checked ? str(item.checkedAt) : '',
                checkedBy: checked ? str(item.checkedBy) : '',
                answer: str(item.answer).slice(0, MAX_ANSWER_CHARS),
            });
        }
        sections.push({ title: str(section.title), items });
    }
    return {
        id,
        checklistId: str(rec.checklistId),
        title: str(rec.title),
        kind: rec.kind === 'action' ? 'action' : 'investigative',
        role: str(rec.role).slice(0, 80),
        category: str(rec.category).trim().slice(0, 60),
        keywords: Array.isArray(rec.keywords)
            ? rec.keywords.filter((k): k is string => typeof k === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(k)).slice(0, 8)
            : [],
        label: str(rec.label),
        startedAt: str(rec.startedAt),
        startedBy: str(rec.startedBy),
        updatedAt: str(rec.updatedAt),
        logged: Array.isArray(rec.logged) ? rec.logged.filter((v): v is string => typeof v === 'string') : [],
        sections,
    };
}

/** Saved runs from the schema, newest started first. */
export function runsFromSchema(schema: { incident_response?: unknown }): ChecklistRun[] {
    const raw = (schema.incident_response as Record<string, unknown> | undefined)?.checklist_runs;
    if (!Array.isArray(raw)) return [];
    return raw.map(runFromValue).filter((r): r is ChecklistRun => !!r)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** The runs with this one added or replaced (matched by id). */
export function withRun(runs: readonly ChecklistRun[], run: ChecklistRun): ChecklistRun[] {
    return [...runs.filter((r) => r.id !== run.id), run];
}
