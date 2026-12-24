import { computed, ref } from 'vue';
import bundledAzlpb from '../data/azlpb_table.json';
import {
    applyDeploymentDefaults,
    deploymentSubjectProfiles,
    loadPickedSettingsGuid,
    loadPluginSettings,
    loadOwnerToken,
    loadSharedSettingsCache,
    normalizeChannelNames,
    parseCadUtcOffset,
    parseEventIcons,
    parseWisarUrl,
    resolveDeployment,
    savePickedSettingsGuid,
    savePluginSettings,
    saveOwnerToken,
    saveSharedSettingsCache,
    type AzlpbEntry,
    type PluginSettings,
    type SharedSettingsCache,
} from '../lib/pluginSettings.ts';
import {
    effectiveIncidentTypes,
    incidentTypeDef,
    normalizeIncidentTypes,
    type IncidentTypeDef,
} from '../lib/incidentTypes.ts';
import {
    LOCAL_SETTINGS_PICK,
    chooseSettingsDataSync,
    duplicateAgencyMessage,
    settingsDataSyncName,
    sharedRecordFromSettings,
    type SettingsDataSync,
} from '../lib/sharedSettings.ts';
import { missionNameTaken } from '../lib/dataSyncNames.ts';
import {
    canEditSettings,
    createSettingsDataSync,
    findSettingsDataSyncs,
    loadSharedSettings,
    saveSharedSettings,
} from '../lib/sharedSettingsStore.ts';
import type { D4HMember } from '../lib/d4hTypes.ts';
import { normalizePersonnel } from '../lib/personnel.ts';
import {
    DEFAULT_SUBJECT_PROFILES,
    normalizeSubjectProfiles,
    subjectProfileEnumOptions,
} from '../lib/subjectProfiles.ts';
import { resolveWisarUrl } from '../lib/wisar.ts';
import { normalizeLibraryGuids } from '../lib/templateLibrary.ts';

const BUNDLED_LPB_TABLE = bundledAzlpb as AzlpbEntry[];

const state = ref<PluginSettings>(loadPluginSettings());

// ── shared settings DataSync (#53) ──────────────────────────────────────

/** The agency's settings DataSync this browser uses, or null for this browser's own settings. */
const shared = ref<SharedSettingsCache | null>(loadSharedSettingsCache());
/**
 * This user is an owner of the settings DataSync and can change shared
 * settings. Holding the owner token is enough, so an owner can edit before
 * (or without) reaching the server; the role check adds owners without one.
 */
const sharedEditable = ref(!!loadOwnerToken(shared.value?.guid));
/** Every settings DataSync on the user's channels (more than one: the user picks). */
const sharedFound = ref<SettingsDataSync[]>([]);
/** Several agencies' settings fit this user equally well and none was picked by hand (#86). */
const sharedAmbiguous = ref(false);
const sharedBusy = ref(false);
const sharedError = ref('');
let refreshStarted = false;
let saveChain: Promise<void> = Promise.resolve();

function normalize(next: PluginSettings): PluginSettings {
    return {
        subjectProfiles: normalizeSubjectProfiles(next.subjectProfiles),
        lpbTable: next.lpbTable,
        yourAgency: next.yourAgency.trim(),
        useD4hAidingAgencies: next.useD4hAidingAgencies,
        aidingAgencies: normalizeSubjectProfiles(next.aidingAgencies),
        useD4hPersonnel: next.useD4hPersonnel,
        personnel: normalizePersonnel(next.personnel),
        searchOpTemplateId: next.searchOpTemplateId.trim(),
        wisarUrl: parseWisarUrl(next.wisarUrl) ?? '',
        defaultFieldChannels: normalizeChannelNames(next.defaultFieldChannels),
        defaultMgmtChannels: normalizeChannelNames(next.defaultMgmtChannels),
        cadUtcOffset: parseCadUtcOffset(next.cadUtcOffset),
        eventIcons: parseEventIcons(next.eventIcons),
        incidentTypes: normalizeIncidentTypes(next.incidentTypes),
        templateLibraryGuids: normalizeLibraryGuids(next.templateLibraryGuids),
    };
}

function setShared(cache: SharedSettingsCache | null): void {
    if (cache?.ownerToken) saveOwnerToken(cache.guid, cache.ownerToken);
    shared.value = cache;
    saveSharedSettingsCache(cache);
    state.value = loadPluginSettings();
}

function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

/** Save to the shared DataSync, one save at a time; a failed save puts the old values back. */
function pushShared(next: PluginSettings): void {
    const current = shared.value;
    if (!current) return;
    const before = current.record;
    const record = sharedRecordFromSettings(next);
    setShared({ ...current, record, syncedAt: new Date().toISOString() });
    sharedError.value = '';
    saveChain = saveChain.then(async () => {
        try {
            await saveSharedSettings({
                guid: current.guid,
                record,
                before,
                storage: current.storage ?? 'properties',
                token: loadOwnerToken(current.guid),
            });
        } catch (err) {
            sharedError.value = `Shared settings were not saved: ${errorText(err)}`;
            if (shared.value?.guid === current.guid) setShared({ ...shared.value, record: before });
        }
    });
}

function persist(next: PluginSettings): void {
    const normalized = normalize(next);
    if (shared.value) {
        if (!sharedEditable.value) {
            sharedError.value = readOnlyMessage(shared.value.name);
            return;
        }
        state.value = normalized;
        pushShared(normalized);
        return;
    }
    state.value = normalized;
    savePluginSettings(state.value);
}

function readOnlyMessage(name: string): string {
    return `Only an owner of ${name} can change shared settings. If you are its owner on another `
        + `computer, or were made an owner in TAK, subscribe to ${name} in CloudTAK's Data Syncs once, then click Refresh.`;
}

/**
 * Find the settings DataSync on the user's channels and read it. Offline or
 * on error, the saved copy stays in use.
 */
async function refreshShared(pickGuid?: string): Promise<void> {
    sharedBusy.value = true;
    sharedError.value = '';
    if (pickGuid) savePickedSettingsGuid(pickGuid);
    try {
        const found = await findSettingsDataSyncs();
        // The list can leave out a DataSync that is still there (TAK list
        // filters); before switching away, check the one in use directly.
        const inUse = shared.value;
        if (inUse && !found.some((d) => d.guid === inUse.guid)) {
            try {
                await loadSharedSettings(inUse.guid, loadOwnerToken(inUse.guid));
                found.push({ guid: inUse.guid, name: inUse.name, groups: [], createTime: '' });
            } catch {
                // really gone or unreachable: fall through
            }
        }
        const picked = loadPickedSettingsGuid();
        if (picked && picked !== LOCAL_SETTINGS_PICK && !found.some((d) => d.guid === picked)) savePickedSettingsGuid(undefined);
        const { chosen, ambiguous } = chooseSettingsDataSync(found, picked, inUse?.guid);
        sharedFound.value = found;
        sharedAmbiguous.value = ambiguous;
        if (!chosen) {
            if (shared.value) {
                sharedError.value = `${shared.value.name} is no longer on your channels, so this browser's own settings are in use.`;
            }
            sharedEditable.value = false;
            setShared(null);
            return;
        }
        const ownerToken = loadOwnerToken(chosen.guid);
        const loaded = await loadSharedSettings(chosen.guid, ownerToken);
        sharedEditable.value = !!ownerToken || await canEditSettings(chosen.guid);
        setShared({
            guid: chosen.guid,
            name: chosen.name,
            record: loaded.record,
            storage: loaded.storage,
            ownerToken,
            syncedAt: new Date().toISOString(),
        });
        if (loaded.invalid.length) {
            sharedError.value = `Some shared settings could not be read and use defaults: ${loaded.invalid.join(', ')}`;
        }
    } catch (err) {
        sharedEditable.value = !!loadOwnerToken(shared.value?.guid);
        sharedError.value = shared.value
            ? `Could not reach the shared settings; using the copy saved ${shared.value.syncedAt ? 'on ' + new Date(shared.value.syncedAt).toLocaleString() : 'earlier'}. (${errorText(err)})`
            : `Could not look for shared settings: ${errorText(err)}`;
    } finally {
        sharedBusy.value = false;
    }
}

/** Create the settings DataSync from the settings in use now; this browser becomes its owner. */
async function createShared(groups: string[]): Promise<void> {
    sharedBusy.value = true;
    sharedError.value = '';
    try {
        const record = sharedRecordFromSettings(state.value);
        const created = await createSettingsDataSync({ agency: state.value.yourAgency, groups, record });
        sharedEditable.value = true;
        setShared({
            guid: created.guid,
            name: created.name,
            record,
            storage: created.storage,
            ownerToken: created.token,
            syncedAt: new Date().toISOString(),
        });
        savePickedSettingsGuid(created.guid);
        sharedAmbiguous.value = false;
        sharedFound.value = [
            { guid: created.guid, name: created.name, groups, createTime: new Date().toISOString() },
            ...sharedFound.value.filter((d) => d.guid !== created.guid),
        ];
    } catch (err) {
        sharedError.value = errorText(err);
        throw err;
    } finally {
        sharedBusy.value = false;
    }
}

/**
 * Create another agency's settings DataSync (#86), for an administrator who
 * sets up several agencies, with or without shared settings of their own.
 * One per agency. Starts from the deployment defaults with the agency's
 * name, and leaves the settings in use here untouched. This browser becomes
 * its owner; pick it in the Settings pane to edit it.
 */
async function createSharedForAgency(agency: string, groups: string[]): Promise<SettingsDataSync> {
    const name = agency.trim();
    if (!name) throw new Error('Enter the agency name.');
    sharedBusy.value = true;
    sharedError.value = '';
    try {
        const settingsName = settingsDataSyncName(name);
        if (missionNameTaken(settingsName, sharedFound.value.map((d) => d.name))) {
            throw new Error(duplicateAgencyMessage(name));
        }
        const record = sharedRecordFromSettings({ ...applyDeploymentDefaults(null), yourAgency: name });
        const created = await createSettingsDataSync({ agency: name, groups, record });
        saveOwnerToken(created.guid, created.token);
        // The new one may fit this user's channels better than what is in
        // use (shared or this browser's own); keep this user where they are
        // unless they pick it.
        if (!loadPickedSettingsGuid()) savePickedSettingsGuid(shared.value?.guid ?? LOCAL_SETTINGS_PICK);
        const entry = { guid: created.guid, name: created.name, groups, createTime: new Date().toISOString() };
        sharedFound.value = [entry, ...sharedFound.value.filter((d) => d.guid !== created.guid)];
        return entry;
    } catch (err) {
        sharedError.value = errorText(err);
        throw err;
    } finally {
        sharedBusy.value = false;
    }
}

/**
 * How an incident of this slug behaves, from the settings in effect.
 * Reactive inside computed(); does not start a shared-settings refresh.
 */
export function incidentTypeFor(slug: string | null | undefined): IncidentTypeDef {
    return incidentTypeDef(slug, state.value.incidentTypes);
}

/**
 * Template libraries linked to the agency in effect; empty means every
 * visible library. Reactive inside computed(); does not start a refresh.
 */
export function linkedTemplateLibraryGuids(): string[] {
    return state.value.templateLibraryGuids;
}

export function usePluginSettings() {
    if (!refreshStarted) {
        refreshStarted = true;
        void refreshShared();
    }
    const subjectProfiles = computed(() => state.value.subjectProfiles);
    const lpbTable = computed(() => state.value.lpbTable ?? BUNDLED_LPB_TABLE);
    const lpbIsCustom = computed(() => state.value.lpbTable !== null);
    const lpbCategoryCount = computed(() => lpbTable.value.length);
    const yourAgency = computed(() => state.value.yourAgency);
    const useD4hAidingAgencies = computed(() => state.value.useD4hAidingAgencies);
    const aidingAgencies = computed(() => state.value.aidingAgencies);
    const useD4hPersonnel = computed(() => state.value.useD4hPersonnel);
    const personnel = computed(() => state.value.personnel);
    const searchOpTemplateId = computed(() => state.value.searchOpTemplateId);
    /** Saved per-browser override ('' = default). */
    const wisarUrl = computed(() => state.value.wisarUrl);
    /** The WiSAR server to use: the override, else the branch default. */
    const wisarBaseUrl = computed(() => resolveWisarUrl(state.value.wisarUrl));
    const defaultFieldChannels = computed(() => state.value.defaultFieldChannels);
    const defaultMgmtChannels = computed(() => state.value.defaultMgmtChannels);
    const cadUtcOffset = computed(() => state.value.cadUtcOffset);
    const eventIconsSet = computed(() => state.value.eventIcons !== null);
    /** Types offered on Create: the agency's list, else the built-in one. */
    const incidentTypes = computed(() => effectiveIncidentTypes(state.value.incidentTypes));
    const incidentTypesCustom = computed(() => state.value.incidentTypes !== null);
    /** Inputs are locked: shared settings this user can't change. */
    const settingsLocked = computed(() => !!shared.value && !sharedEditable.value);

    function setSubjectProfiles(profiles: string[]): void {
        persist({ ...state.value, subjectProfiles: profiles });
    }

    function resetSubjectProfiles(): void {
        const staged = deploymentSubjectProfiles();
        setSubjectProfiles([...(staged ?? DEFAULT_SUBJECT_PROFILES)]);
    }

    function setLpbTable(table: AzlpbEntry[] | null): void {
        persist({ ...state.value, lpbTable: table });
    }

    function resetLpbTable(): void {
        setLpbTable(null);
    }

    function setYourAgency(name: string): void {
        persist({ ...state.value, yourAgency: name });
    }

    function setUseD4hAidingAgencies(enabled: boolean): void {
        persist({ ...state.value, useD4hAidingAgencies: enabled });
    }

    function setAidingAgencies(agencies: string[]): void {
        persist({ ...state.value, aidingAgencies: agencies });
    }

    function setUseD4hPersonnel(enabled: boolean): void {
        persist({ ...state.value, useD4hPersonnel: enabled });
    }

    function setPersonnel(members: D4HMember[]): void {
        persist({ ...state.value, personnel: members });
    }

    function setSearchOpTemplateId(id: string): void {
        persist({ ...state.value, searchOpTemplateId: id });
    }

    function setWisarUrl(url: string): void {
        persist({ ...state.value, wisarUrl: url });
    }

    function setDefaultFieldChannels(names: string[]): void {
        persist({ ...state.value, defaultFieldChannels: names });
    }

    function setDefaultMgmtChannels(names: string[]): void {
        persist({ ...state.value, defaultMgmtChannels: names });
    }

    /** Back to the config.local.ts channels (none when the deployment sets none). */
    function resetDefaultChannels(): void {
        const deployed = resolveDeployment();
        persist({
            ...state.value,
            defaultFieldChannels: [...(deployed.defaultFieldChannels ?? [])],
            defaultMgmtChannels: [...(deployed.defaultMgmtChannels ?? [])],
        });
    }

    function setCadUtcOffset(offset: string): void {
        persist({ ...state.value, cadUtcOffset: offset });
    }

    function setEventIcons(icons: unknown): void {
        persist({ ...state.value, eventIcons: icons });
    }

    /** Save the agency's types; null puts back the built-in list. */
    function setIncidentTypes(types: IncidentTypeDef[] | null): void {
        persist({ ...state.value, incidentTypes: types });
    }

    /** Link the agency to these template libraries; empty uses every visible library. */
    function setTemplateLibraryGuids(guids: string[]): void {
        persist({ ...state.value, templateLibraryGuids: guids });
    }

    /** How an incident of this slug behaves (search tools, subject profile, ICS 207/209). */
    function typeDef(slug: string | null | undefined): IncidentTypeDef {
        return incidentTypeDef(slug, state.value.incidentTypes);
    }

    function enumOptions(current = ''): string[] {
        return subjectProfileEnumOptions(subjectProfiles.value, current);
    }

    return {
        subjectProfiles,
        lpbTable,
        lpbIsCustom,
        lpbCategoryCount,
        yourAgency,
        useD4hAidingAgencies,
        aidingAgencies,
        useD4hPersonnel,
        personnel,
        searchOpTemplateId,
        wisarUrl,
        wisarBaseUrl,
        defaultFieldChannels,
        defaultMgmtChannels,
        setSubjectProfiles,
        resetSubjectProfiles,
        setLpbTable,
        resetLpbTable,
        setYourAgency,
        setUseD4hAidingAgencies,
        setAidingAgencies,
        setUseD4hPersonnel,
        setPersonnel,
        setSearchOpTemplateId,
        setWisarUrl,
        setDefaultFieldChannels,
        setDefaultMgmtChannels,
        resetDefaultChannels,
        cadUtcOffset,
        eventIconsSet,
        setCadUtcOffset,
        setEventIcons,
        incidentTypes,
        incidentTypesCustom,
        setIncidentTypes,
        templateLibraryGuids: computed(() => state.value.templateLibraryGuids),
        setTemplateLibraryGuids,
        typeDef,
        enumOptions,
        shared: computed(() => shared.value),
        sharedEditable: computed(() => sharedEditable.value),
        sharedFound: computed(() => sharedFound.value),
        sharedAmbiguous: computed(() => sharedAmbiguous.value),
        sharedBusy: computed(() => sharedBusy.value),
        sharedError: computed(() => sharedError.value),
        settingsLocked,
        refreshShared,
        createShared,
        createSharedForAgency,
    };
}
