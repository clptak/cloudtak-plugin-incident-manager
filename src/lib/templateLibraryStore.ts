/**
 * Network side of the Template Library DataSync (ADR-005). REST only, through
 * the same helpers as shared settings, so it works unchanged in a bundle.
 */
import { server } from '../host/std.ts';
import { canEditSettings } from './sharedSettingsStore.ts';
import { saveOwnerToken } from './pluginSettings.ts';
import { fetchMissionFileText, uploadMissionFile } from './missionUpload.ts';
import {
    TEMPLATE_LIBRARY_KEYWORD,
    checklistFilesIn,
    libraryDataSyncs,
    templateFileName,
    templateFilesIn,
    type LibraryDataSync,
    type LibraryTemplateFile,
} from './templateLibrary.ts';

/** The template library on the user's channels (the newest, when there are several). */
export async function findTemplateLibrary(): Promise<LibraryDataSync | null> {
    // defaultRole: true, or TAK leaves out role-enabled missions like this one.
    const { data, error } = await server.GET('/api/marti/mission', {
        params: { query: { defaultRole: true, sort: 'createTime', order: 'desc' } },
    });
    if (error) throw new Error(`Could not list DataSyncs: ${String(error.message ?? error)}`);
    return libraryDataSyncs(data?.items)[0] ?? null;
}

async function libraryContents(guid: string, token?: string): Promise<unknown> {
    const { data, error } = await server.GET('/api/marti/missions/{:guid}', {
        params: { path: { ':guid': guid }, query: { changes: false, logs: false } },
        headers: token ? { MissionAuthorization: token } : {},
    });
    if (error || !data) throw new Error(`Could not read the template library: ${String(error?.message ?? 'not found')}`);
    return data.contents;
}

export async function listLibraryTemplates(guid: string, token?: string): Promise<LibraryTemplateFile[]> {
    return templateFilesIn(await libraryContents(guid, token));
}

/** The Markdown checklists in the library (#18). */
export async function listLibraryChecklists(guid: string, token?: string): Promise<LibraryTemplateFile[]> {
    return checklistFilesIn(await libraryContents(guid, token));
}

export function readLibraryTemplate(file: LibraryTemplateFile): Promise<string> {
    return fetchMissionFileText(file.hash, file.file);
}

/** True when this user owns the library, so can add templates. */
export function canEditLibrary(guid: string, token?: string): Promise<boolean> {
    return canEditSettings(guid, token);
}

export async function saveLibraryTemplate(guid: string, title: string, json: string, token?: string): Promise<void> {
    const bytes = new TextEncoder().encode(json);
    await uploadMissionFile(guid, templateFileName(title), bytes, { missionToken: token });
}

/** Create the library on the chosen channels. The creator owns it; everyone else reads. */
export async function createTemplateLibrary(opts: { name: string; groups: string[] }): Promise<LibraryDataSync> {
    if (!opts.groups.length) throw new Error('Pick at least one channel to share the templates on.');
    const { data, error } = await server.POST('/api/marti/mission', {
        body: {
            name: opts.name,
            group: opts.groups,
            description: 'Incident Manager IAP templates. Owners add; everyone else reads.',
            keywords: [TEMPLATE_LIBRARY_KEYWORD],
            defaultRole: 'MISSION_READONLY_SUBSCRIBER',
        },
    });
    if (error || !data) throw new Error(`Could not create the template library: ${String(error?.message ?? 'no response')}`);
    // The creator's owner token is what lets this browser add templates later.
    saveOwnerToken(data.guid, data.token ?? undefined);
    return { guid: data.guid, name: data.name, createTime: new Date().toISOString() };
}
