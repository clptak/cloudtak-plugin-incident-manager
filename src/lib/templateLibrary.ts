/**
 * The Template Library DataSync (ADR-005): one DataSync on the agency's
 * channels holding IAP template files. Owners add templates; everyone on its
 * channels can pick one. Pure helpers only, so they are unit-tested; the
 * network side is templateLibraryStore.ts.
 */

export const TEMPLATE_LIBRARY_KEYWORD = 'im-templates';
export const TEMPLATE_FILE_SUFFIX = '.iap-template.json';
/**
 * A file counts as a template when its name ends in iap-template.json, after a
 * dot or a dash: a downloaded template is named "<name>-iap-template.json".
 */
const TEMPLATE_FILE_PATTERN = /[.-]iap-template\.json$/i;

export interface LibraryDataSync {
    guid: string;
    name: string;
    createTime: string;
}

export interface LibraryTemplateFile {
    hash: string;
    /** The file name in the DataSync. */
    file: string;
    /** The template's name, from the file name. */
    title: string;
    at: string;
}

/** The DataSync name for an agency's template library. */
export function libraryDataSyncName(agency: string): string {
    const name = agency.trim();
    return name ? `${name} - Incident Manager Templates` : 'Incident Manager Templates';
}

/** The file name a template is stored under in the library. */
export function templateFileName(title: string): string {
    const base = title.trim().replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 80);
    return `${base || 'template'}${TEMPLATE_FILE_SUFFIX}`;
}

/** Template library DataSyncs in a mission list, newest first. */
export function libraryDataSyncs(missions: unknown): LibraryDataSync[] {
    if (!Array.isArray(missions)) return [];
    const found: LibraryDataSync[] = [];
    for (const m of missions) {
        if (!m || typeof m !== 'object') continue;
        const rec = m as Record<string, unknown>;
        const keywords = Array.isArray(rec.keywords) ? rec.keywords : [];
        if (!keywords.includes(TEMPLATE_LIBRARY_KEYWORD)) continue;
        if (typeof rec.guid !== 'string' || typeof rec.name !== 'string') continue;
        found.push({
            guid: rec.guid,
            name: rec.name,
            createTime: typeof rec.createTime === 'string' ? rec.createTime : '',
        });
    }
    return found.sort((a, b) => b.createTime.localeCompare(a.createTime));
}

/**
 * Template files among a DataSync's contents, newest first. A name uploaded
 * again replaces the older file of that name.
 */
export function templateFilesIn(contents: unknown): LibraryTemplateFile[] {
    if (!Array.isArray(contents)) return [];
    const byName = new Map<string, LibraryTemplateFile>();
    for (const item of contents) {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const data = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, unknown>;
        const file = String(data.name ?? data.filename ?? '');
        const hash = typeof data.hash === 'string' ? data.hash : '';
        if (!hash || !TEMPLATE_FILE_PATTERN.test(file)) continue;
        const at = String(data.submissionTime ?? rec.timestamp ?? '');
        const have = byName.get(file);
        if (have && have.at >= at) continue;
        byName.set(file, { hash, file, title: file.replace(TEMPLATE_FILE_PATTERN, '').replace(/_/g, ' '), at });
    }
    return [...byName.values()].sort((a, b) => b.at.localeCompare(a.at));
}

const CHECKLIST_FILE_PATTERN = /\.md$/i;

/** Markdown checklist files among a DataSync's contents (#18), newest version of each name. */
export function checklistFilesIn(contents: unknown): LibraryTemplateFile[] {
    if (!Array.isArray(contents)) return [];
    const byName = new Map<string, LibraryTemplateFile>();
    for (const item of contents) {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const data = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, unknown>;
        const file = String(data.name ?? data.filename ?? '');
        const hash = typeof data.hash === 'string' ? data.hash : '';
        if (!hash || !CHECKLIST_FILE_PATTERN.test(file)) continue;
        const at = String(data.submissionTime ?? rec.timestamp ?? '');
        const have = byName.get(file);
        if (have && have.at >= at) continue;
        byName.set(file, { hash, file, title: file.replace(CHECKLIST_FILE_PATTERN, '').replace(/_/g, ' '), at });
    }
    return [...byName.values()].sort((a, b) => a.title.localeCompare(b.title));
}
