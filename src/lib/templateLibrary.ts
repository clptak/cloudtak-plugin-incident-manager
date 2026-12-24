/**
 * Template Library DataSyncs (ADR-005): DataSyncs on the agency's channels
 * holding IAP template files and Markdown checklists. There can be several;
 * users see templates from every one on their channels, grouped by library.
 * Owners add templates; everyone on its channels can pick one. Pure helpers
 * only, so they are unit-tested; the network side is templateLibraryStore.ts.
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
    groups: string[];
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

/** One library as read: its templates, its checklists, and whether this user can add to it. */
export interface LibraryListing {
    library: LibraryDataSync;
    templates: LibraryTemplateFile[];
    checklists: LibraryTemplateFile[];
    editable: boolean;
}

/** The suggested DataSync name for an agency's template library. */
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
        const groups = Array.isArray(rec.groups)
            ? rec.groups.filter((g): g is string => typeof g === 'string')
            : typeof rec.groups === 'string' ? [rec.groups] : [];
        found.push({
            guid: rec.guid,
            name: rec.name,
            groups,
            createTime: typeof rec.createTime === 'string' ? rec.createTime : '',
        });
    }
    return found.sort((a, b) => b.createTime.localeCompare(a.createTime));
}

/** Library GUIDs as saved on the agency's settings: strings only, trimmed, lower case, each once. */
export function normalizeLibraryGuids(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const guids: string[] = [];
    for (const item of raw) {
        if (typeof item !== 'string') continue;
        const guid = item.trim().toLowerCase();
        if (guid && !guids.includes(guid)) guids.push(guid);
    }
    return guids;
}

/**
 * The libraries Import and Save use: the agency's linked ones, or every
 * visible one when none are linked (servers set up before links keep
 * working). `missing` lists linked GUIDs that are not among the visible
 * libraries: deleted, or not on this user's channels.
 */
export function linkedLibraries(
    visible: LibraryDataSync[],
    linked: readonly string[],
): { libraries: LibraryDataSync[]; missing: string[] } {
    const guids = normalizeLibraryGuids(linked);
    if (!guids.length) return { libraries: visible, missing: [] };
    const seen = new Set(visible.map((l) => l.guid.toLowerCase()));
    return {
        libraries: visible.filter((l) => guids.includes(l.guid.toLowerCase())),
        missing: guids.filter((g) => !seen.has(g)),
    };
}

/** Link or unlink one library, keeping the others in order. */
export function toggleLibraryLink(linked: readonly string[], guid: string, on: boolean): string[] {
    const id = guid.trim().toLowerCase();
    const kept = normalizeLibraryGuids(linked).filter((g) => g !== id);
    return on && id ? [...kept, id] : kept;
}

/**
 * Read every library, keeping the order given (newest first). A library that
 * can't be read is left out and named in `errors`, so one broken library
 * doesn't hide the others.
 */
export async function collectLibraries(
    libraries: LibraryDataSync[],
    read: (library: LibraryDataSync) => Promise<{ contents: unknown; editable: boolean }>,
): Promise<{ listings: LibraryListing[]; errors: string[] }> {
    const results = await Promise.all(libraries.map(async (library) => {
        try {
            const { contents, editable } = await read(library);
            return { library, templates: templateFilesIn(contents), checklists: checklistFilesIn(contents), editable };
        } catch (err) {
            return `${library.name}: ${err instanceof Error ? err.message : String(err)}`;
        }
    }));
    return {
        listings: results.filter((r): r is LibraryListing => typeof r !== 'string'),
        errors: results.filter((r): r is string => typeof r === 'string'),
    };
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

// ── checklist references on incident types (#18) ──

/** A checklist in one of the visible libraries. */
export interface LibraryChecklist {
    library: LibraryDataSync;
    file: LibraryTemplateFile;
    /** The reference saved on an incident type: "<library guid>/<file name>". */
    ref: string;
}

const QUALIFIED_REF = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(.+)$/i;

export function checklistRef(libraryGuid: string, file: string): string {
    return `${libraryGuid}/${file}`;
}

/** A saved reference: "<guid>/<file>", or a bare file name from before there were several libraries. */
export function parseChecklistRef(ref: string): { libraryGuid?: string; file: string } {
    const m = QUALIFIED_REF.exec(ref);
    return m ? { libraryGuid: m[1].toLowerCase(), file: m[2] } : { file: ref };
}

/** Every checklist in the listings, libraries in the order given (newest first). */
export function libraryChecklists(listings: LibraryListing[]): LibraryChecklist[] {
    return listings.flatMap(({ library, checklists }) => checklists.map((file) => ({
        library,
        file,
        ref: checklistRef(library.guid, file.file),
    })));
}

/**
 * The checklist a reference points to. A qualified reference needs its
 * library; a bare name is found in the newest library that has a file of
 * that name.
 */
export function resolveChecklistRef(ref: string, checklists: LibraryChecklist[]): LibraryChecklist | undefined {
    const { libraryGuid, file } = parseChecklistRef(ref);
    if (libraryGuid) return checklists.find((c) => c.library.guid.toLowerCase() === libraryGuid && c.file.file === file);
    return checklists.find((c) => c.file.file === file);
}

/** The checklists the references point to, in reference order, each once. Missing ones are left out. */
export function resolveChecklistRefs(refs: readonly string[], checklists: LibraryChecklist[]): LibraryChecklist[] {
    const out: LibraryChecklist[] = [];
    for (const ref of refs) {
        const hit = resolveChecklistRef(ref, checklists);
        if (hit && !out.includes(hit)) out.push(hit);
    }
    return out;
}

/** References that point to no visible checklist. */
export function unresolvedChecklistRefs(refs: readonly string[], checklists: LibraryChecklist[]): string[] {
    return refs.filter((ref) => !resolveChecklistRef(ref, checklists));
}

/**
 * Turn one checklist on or off in a type's references. Turning off drops
 * every reference that points to it (bare or qualified); turning on adds a
 * qualified reference, so it stays tied to its library.
 */
export function toggleChecklistRef(
    refs: readonly string[],
    item: LibraryChecklist,
    on: boolean,
    checklists: LibraryChecklist[],
): string[] {
    const kept = refs.filter((ref) => resolveChecklistRef(ref, checklists) !== item);
    return on ? [...kept, item.ref] : kept;
}

/** How a checklist reads in a list: its title, plus its library when several libraries are visible. */
export function checklistLabel(item: LibraryChecklist, checklists: LibraryChecklist[]): string {
    const several = new Set(checklists.map((c) => c.library.guid)).size > 1;
    return several ? `${item.file.title} (${item.library.name})` : item.file.title;
}
