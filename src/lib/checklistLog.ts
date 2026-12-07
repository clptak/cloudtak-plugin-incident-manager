/**
 * The MGMT log entry a checklist save adds (#18), so checked items show up on
 * the Dashboard. One entry per save, listing the items checked since the last
 * one: the question, the answer and the time it was checked. Pure.
 */
import type { ChecklistRun, RunItem } from './checklistRun.ts';

export const CHECKLIST_LOG_KEYWORD = 'checklist-log';

/** Items checked but not yet in a log entry, in checklist order. */
export function pendingLogItems(run: ChecklistRun): RunItem[] {
    const done = new Set(run.logged);
    return run.sections.flatMap((s) => s.items).filter((i) => i.checked && !done.has(i.id));
}

function clip(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** The log entry for these items, or null when there are none. */
export function buildChecklistLog(
    run: ChecklistRun,
    items: readonly RunItem[],
    formatTime: (iso: string) => string,
): { content: string; keywords: string[] } | null {
    if (!items.length) return null;
    // One line per item, and its answer on the line below (#67), so the entry
    // reads as a list in Mission Logs and on the Dashboard.
    const answerLabel = run.kind === 'action' ? 'Result' : 'Answer';
    const lines = items.flatMap((i) => {
        const when = i.checkedAt ? formatTime(i.checkedAt) : '';
        const answer = i.answer.trim().replace(/\s+/g, ' ');
        return [
            `• ${when ? `${when} ` : ''}${clip(i.text, 160)}`,
            ...(answer ? [`    ${answerLabel}: ${clip(answer, 300)}`] : []),
        ];
    });
    const label = run.label ? ` (${run.label})` : '';
    const role = run.role ? ` [${run.role}]` : '';
    const roleTag = run.role.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    const header = `${run.kind === 'action' ? 'Action checklist' : 'Checklist'}: ${run.title}${role}${label} · ${items.length} item${items.length === 1 ? '' : 's'} checked`;
    return {
        content: [header, ...lines].join('\n'),
        keywords: [
            CHECKLIST_LOG_KEYWORD,
            `checklist:${run.checklistId}`,
            `checklist-type:${run.kind}`,
            ...(roleTag ? [`checklist-role:${roleTag}`] : []),
            ...run.keywords,
        ],
    };
}
