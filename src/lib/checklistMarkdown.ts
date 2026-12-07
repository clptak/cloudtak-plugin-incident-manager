/**
 * Checklists written in Markdown (#18). A file like this needs no special
 * markup:
 *
 *   # Questions to ask the lost subject
 *   ## 1. Location
 *   - [ ] Where did you start from?
 *   - [ ] How much water do you have? (number)
 *   - [ ] Can you see the city? (choice: yes/no/unsure)
 *
 * `#` is the title, `##` starts a section and each `- [ ]` line is an item.
 * Every item gets a checkbox, a time it was checked and an answer box. The
 * only markers are `(number)` and `(choice: a/b/c)` at the end of an item.
 *
 * An optional header at the very top describes the checklist:
 *
 *   ---
 *   type: action               (investigative, the default, or action)
 *   role: Planning Section Chief
 *   category: Subject interview   (the heading it is listed under)
 *   keywords: lost-subject, phone-interview
 *   ---
 * Pure: no network, so it behaves the same in a bundle.
 */

export type ChecklistItemKind = 'text' | 'number' | 'choice';

export interface ChecklistItem {
    /** Stable from the question's text, so a saved answer keeps finding its item. */
    id: string;
    text: string;
    kind: ChecklistItemKind;
    choices?: string[];
}

export interface ChecklistSection {
    title: string;
    items: ChecklistItem[];
}

/** An investigative checklist gathers answers; an action checklist is steps someone takes. */
export type ChecklistKind = 'investigative' | 'action';

export interface Checklist {
    id: string;
    title: string;
    kind: ChecklistKind;
    /** Who the checklist is for, for example "Planning Section Chief". */
    role: string;
    /** The heading the checklist is listed under (#66); '' when not set. */
    category: string;
    /** Extra keywords for the log entries this checklist writes. */
    keywords: string[];
    /** Text between the title and the first section. */
    intro: string;
    sections: ChecklistSection[];
}

export const MAX_CHECKLIST_CHARS = 200_000;
export const MAX_CHECKLIST_ITEMS = 300;
const MAX_ITEM_CHARS = 500;
const MAX_CHOICES = 12;

export const MAX_CHECKLIST_KEYWORDS = 8;
export const MAX_CATEGORY_CHARS = 60;

/** Heading for checklists with no category. */
export const NO_CATEGORY = 'Other';

/**
 * Checklists under their category headings (#66), headings A to Z with
 * "Other" last. Categories that differ only in case share a heading.
 * Order within a heading is kept.
 */
export function groupByCategory<T>(items: readonly T[], categoryOf: (item: T) => string): { category: string; items: T[] }[] {
    const groups = new Map<string, { category: string; items: T[] }>();
    for (const item of items) {
        const name = categoryOf(item).trim() || NO_CATEGORY;
        const key = name.toLowerCase();
        const group = groups.get(key) ?? { category: name, items: [] };
        group.items.push(item);
        groups.set(key, group);
    }
    const other = NO_CATEGORY.toLowerCase();
    return [...groups.entries()]
        .sort(([a], [b]) => (a === other ? 1 : b === other ? -1 : a.localeCompare(b)))
        .map(([, g]) => g);
}

/**
 * Keywords other code reads to decide what a log entry is. A checklist may
 * not set them: that would let a file make its entries look like clues or
 * incident records. System keywords with a value contain a colon.
 */
const RESERVED_KEYWORDS = new Set([
    'clue-log', 'ics-201', 'initial-information', 'ics-org', 'assignments-org-chart',
    'mission-schema', 'search-area', 'subject-information', 'resources', 'work-assignment',
    'planned', 'current', '201',
]);
const RESERVED_PREFIXES = ['clue-', 'ics-', 'im-', 'checklist', 'risk-', 'org-', 'op-'];

export function slugify(text: string, max = 60): string {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');
}

function plain(text: string): string {
    return text.replace(/\*\*/g, '').replace(/^\*+|\*+$/g, '').replace(/\s+/g, ' ').trim();
}

/** The header at the top of a file: its settings, and the line the body starts on. */
function readHeader(lines: string[], warnings: string[]): { start: number; kind: ChecklistKind; role: string; category: string; keywords: string[] } {
    const out = { start: 0, kind: 'investigative' as ChecklistKind, role: '', category: '', keywords: [] as string[] };
    const first = lines.findIndex((l) => l.trim());
    if (first < 0 || lines[first].trim() !== '---') return out;
    const end = lines.findIndex((l, i) => i > first && l.trim() === '---');
    if (end < 0) return out;
    out.start = end + 1;
    for (const [offset, raw] of lines.slice(first + 1, end).entries()) {
        const line = raw.trim();
        if (!line) continue;
        const where = `Line ${first + offset + 2}`;
        const colon = line.indexOf(':');
        const key = colon > 0 ? line.slice(0, colon).trim().toLowerCase() : '';
        const value = colon > 0 ? plain(line.slice(colon + 1)) : '';
        if (key === 'type') {
            if (value.toLowerCase() === 'action' || value.toLowerCase() === 'investigative') out.kind = value.toLowerCase() as ChecklistKind;
            else warnings.push(`${where}: type must be "investigative" or "action".`);
        } else if (key === 'role') {
            out.role = value.slice(0, 80);
        } else if (key === 'category') {
            out.category = value.slice(0, MAX_CATEGORY_CHARS);
        } else if (key === 'keywords') {
            for (const word of value.split(',')) {
                const kw = word.trim().toLowerCase();
                if (!kw) continue;
                if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(kw) || kw.length > 40) {
                    warnings.push(`${where}: keyword "${kw}" skipped (use lowercase letters, digits and dashes).`);
                } else if (RESERVED_KEYWORDS.has(kw) || RESERVED_PREFIXES.some((p) => kw.startsWith(p))) {
                    warnings.push(`${where}: keyword "${kw}" skipped (reserved).`);
                } else if (!out.keywords.includes(kw)) {
                    if (out.keywords.length < MAX_CHECKLIST_KEYWORDS) out.keywords.push(kw);
                    else warnings.push(`${where}: only ${MAX_CHECKLIST_KEYWORDS} keywords are used.`);
                }
            }
        } else {
            warnings.push(`${where}: "${key || line}" is not a known setting (type, role, category, keywords).`);
        }
    }
    return out;
}

const ITEM = /^\s*[-*+]\s+\[[ xX]\]\s+(.*\S)\s*$/;
const BULLET_OR_HEADING = /^\s*([-*+]\s|#{1,6}\s|\d+[.)]\s)/;
const NUMBER_MARK = /\s*\(number\)\s*$/i;
const CHOICE_MARK = /\s*\(choice:\s*([^)]+)\)\s*$/i;
/** A PDF conversion that turned a closing bracket into a checkbox. */
const BROKEN_CHECKBOX = /\S- \[[ xX]\]/;

export interface ParsedChecklist {
    checklist: Checklist;
    /** Things worth fixing in the file; the checklist is still usable. */
    warnings: string[];
}

/** A Markdown checklist as a checklist, or why it cannot be used. */
export function parseChecklist(markdown: string, fallbackTitle = 'Checklist'): ParsedChecklist | { error: string } {
    if (markdown.length > MAX_CHECKLIST_CHARS) return { error: 'That file is too large to be a checklist.' };
    const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
    const warnings: string[] = [];
    let title = '';
    const intro: string[] = [];
    const sections: ChecklistSection[] = [];
    let current: ChecklistSection | null = null;
    let last: ChecklistItem | null = null;
    let blankSinceItem = 0;
    let count = 0;
    const used = new Set<string>();
    const header = readHeader(lines, warnings);

    for (const [index, raw] of lines.entries()) {
        if (index < header.start) continue;
        const line = raw.trimEnd();
        const where = `Line ${index + 1}`;
        if (!line.trim()) {
            if (last) blankSinceItem++;
            continue;
        }
        const heading = /^(#{1,6})\s+(.*\S)\s*$/.exec(line);
        if (heading) {
            last = null;
            const text = plain(heading[2]);
            if (heading[1].length === 1 && !title) {
                title = text;
            } else {
                current = { title: text.replace(/^\d+[.)]\s*/, ''), items: [] };
                sections.push(current);
            }
            continue;
        }
        const item = ITEM.exec(line);
        if (item) {
            if (count >= MAX_CHECKLIST_ITEMS) return { error: `A checklist can have at most ${MAX_CHECKLIST_ITEMS} items.` };
            if (!current) {
                current = { title: '', items: [] };
                sections.push(current);
            }
            let text = item[1];
            if (BROKEN_CHECKBOX.test(text)) warnings.push(`${where}: "- [ ]" inside the text looks like a PDF conversion error.`);
            let kind: ChecklistItemKind = 'text';
            let choices: string[] | undefined;
            const choice = CHOICE_MARK.exec(text);
            if (choice) {
                choices = choice[1].split('/').map((c) => plain(c)).filter(Boolean).slice(0, MAX_CHOICES);
                if (choices.length >= 2) {
                    kind = 'choice';
                    text = text.replace(CHOICE_MARK, '');
                } else {
                    choices = undefined;
                }
            } else if (NUMBER_MARK.test(text)) {
                kind = 'number';
                text = text.replace(NUMBER_MARK, '');
            }
            text = plain(text);
            if (text.length > MAX_ITEM_CHARS) {
                text = text.slice(0, MAX_ITEM_CHARS);
                warnings.push(`${where}: item cut to ${MAX_ITEM_CHARS} characters.`);
            }
            let id = slugify(text) || `item-${count + 1}`;
            for (let n = 2; used.has(id); n++) id = `${slugify(text) || 'item'}-${n}`;
            used.add(id);
            last = { id, text, kind, ...(choices && kind === 'choice' ? { choices } : {}) };
            current.items.push(last);
            blankSinceItem = 0;
            count++;
            continue;
        }
        if (BULLET_OR_HEADING.test(line)) {
            last = null; // a note or an attribution line, not part of a question
            continue;
        }
        if (last && blankSinceItem <= 1) {
            // A question that wrapped onto the next line.
            last.text = plain(`${last.text} ${line}`);
            blankSinceItem = 0;
            continue;
        }
        if (!sections.length) intro.push(plain(line));
    }

    if (!count) return { error: 'No checklist items found. Items are lines like "- [ ] Question".' };
    const kept = sections.filter((s) => s.items.length);
    const name = title.replace(/\*+$/, '').trim() || fallbackTitle;
    return {
        checklist: {
            id: slugify(name) || 'checklist',
            title: name,
            kind: header.kind,
            role: header.role,
            category: header.category,
            keywords: header.keywords,
            intro: intro.join(' ').trim(),
            sections: kept,
        },
        warnings,
    };
}
