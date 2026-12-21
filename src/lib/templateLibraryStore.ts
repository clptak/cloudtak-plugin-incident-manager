/**
 * Network side of the Template Library DataSyncs (ADR-005). REST only, through
 * the same helpers as shared settings, so it works unchanged in a bundle.
 */
import { server } from '../host/std.ts';
import { canEditSettings, listVisibleMissions } from './sharedSettingsStore.ts';
import { loadOwnerToken, saveOwnerToken } from './pluginSettings.ts';
import { fetchMissionFileText, uploadMissionFile } from './missionUpload.ts';
import {
    isNameConflict,
    missionNameProblem,
    missionNameTaken,
    missionNames,
    nameTakenMessage,
} from './dataSyncNames.ts';
import {
    TEMPLATE_LIBRARY_KEYWORD,
    collectLibraries,
    libraryDataSyncs,
    linkedLibraries,
    templateFileName,
    type LibraryDataSync,
    type LibraryListing,
    type LibraryTemplateFile,
} from './templateLibrary.ts';

/** Every template library on the user's channels, newest first. */
export async function findTemplateLibraries(): Promise<LibraryDataSync[]> {
    return libraryDataSyncs(await listVisibleMissions());
}

async function libraryContents(guid: string, token?: string): Promise<unknown> {
    const { data, error } = await server.GET('/api/marti/missions/{:guid}', {
        params: { path: { ':guid': guid }, query: { changes: false, logs: false } },
        headers: token ? { MissionAuthorization: token } : {},
    });
    if (error || !data) throw new Error(`Could not read the template library: ${String(error?.message ?? 'not found')}`);
    return data.contents;
}

export interface LoadedLibraries {
    listings: LibraryListing[];
    /** Libraries that could not be read. */
    errors: string[];
    /** Every library on the user's channels, linked or not. */
    visible: LibraryDataSync[];
    /** Linked GUIDs not on the user's channels. */
    missing: string[];
}

/**
 * The libraries in use, with their templates and checklists (#18), and
 * whether this user can add to each: the agency's linked libraries, or
 * every visible one when `linked` is empty. Libraries that can't be read
 * are named in `errors`.
 */
export async function loadTemplateLibraries(linked: readonly string[] = []): Promise<LoadedLibraries> {
    const visible = await findTemplateLibraries();
    const { libraries, missing } = linkedLibraries(visible, linked);
    const { listings, errors } = await collectLibraries(libraries, async (library) => {
        const token = loadOwnerToken(library.guid);
        const [contents, editable] = await Promise.all([
            libraryContents(library.guid, token),
            canEditSettings(library.guid, token),
        ]);
        return { contents, editable };
    });
    return { listings, errors, visible, missing };
}

export function readLibraryTemplate(file: LibraryTemplateFile): Promise<string> {
    return fetchMissionFileText(file.hash, file.file);
}

export async function saveLibraryTemplate(guid: string, title: string, json: string, token?: string): Promise<void> {
    const bytes = new TextEncoder().encode(json);
    await uploadMissionFile(guid, templateFileName(title), bytes, { missionToken: token });
}

/** Names of every DataSync this user can see, to check a new name against. */
export async function visibleMissionNames(): Promise<string[]> {
    return missionNames(await listVisibleMissions());
}

/**
 * Create a library with the name given, on the chosen channels. The creator
 * owns it; everyone else reads. DataSync names are unique on the TAK
 * Server, so a name in use is refused before or by the server.
 */
export async function createTemplateLibrary(opts: { name: string; groups: string[] }): Promise<LibraryDataSync> {
    const name = opts.name.trim();
    const problem = missionNameProblem(name);
    if (problem) throw new Error(problem);
    if (!opts.groups.length) throw new Error('Pick at least one channel to share the templates on.');
    if (missionNameTaken(name, await visibleMissionNames())) throw new Error(nameTakenMessage(name));
    const { data, error, response } = await server.POST('/api/marti/mission', {
        body: {
            name,
            group: opts.groups,
            description: 'Incident Manager IAP templates. Owners add; everyone else reads.',
            keywords: [TEMPLATE_LIBRARY_KEYWORD],
            defaultRole: 'MISSION_READONLY_SUBSCRIBER',
        },
    });
    if (error || !data) {
        const message = String(error?.message ?? 'no response');
        if (isNameConflict(response?.status, message)) throw new Error(nameTakenMessage(name));
        throw new Error(`Could not create the template library: ${message}`);
    }
    // The creator's owner token is what lets this browser add templates later.
    saveOwnerToken(data.guid, data.token ?? undefined);
    return { guid: data.guid, name: data.name, groups: opts.groups, createTime: new Date().toISOString() };
}
