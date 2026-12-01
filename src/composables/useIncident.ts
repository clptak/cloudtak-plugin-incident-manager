import { computed, ref, watch } from 'vue';
import { useMapStore } from '../../../../src/stores/map.ts';
import OverlayManager from '../../../../src/base/overlay.ts';
import Subscription from '../../../../src/base/subscription.ts';
import {
    parseIncidentTypeFromRecord,
    SEARCH_ONLY_NAV_KEYS,
} from '../lib/incidentType.ts';
import { incidentTypeFor } from './usePluginSettings.ts';
import { resolveIncidentTypeFromFamily } from '../lib/incidentTypeResolve.ts';

/**
 * Shared, app-wide state for the Incident Manager plugin.
 * Singleton (module-scope refs) plus sessionStorage so the active mission and
 * pane navigation survive closing the float pane (and page reloads in-tab).
 */

/** Reference to a DataSync mission (guid + name + owner/subscription token). */
export interface MissionRef {
    guid: string;
    name: string;
    /** Mission password/token for MissionAuthorization (DataSync writes). */
    missionToken?: string;
}

export interface ActiveMission {
    guid: string;
    name: string;
    /** Mission password/token for MissionAuthorization (DataSync writes). */
    missionToken?: string;
    /** @deprecated Use missionToken. Kept for older sessionStorage entries. */
    token?: string;
    /**
     * Sworn-only management DataSync holding mission_schema.json and planning
     * products (Phase 1, multi-op architecture). Absent on incidents created
     * before the dual-sync model — schema I/O then falls back to the main sync.
     */
    mgmt?: MissionRef;
    /** Canonical incident type slug from mission keywords (e.g. `search`, `rescue`). */
    incidentType?: string;
}

export interface PaneNavState {
    activeKey: string;
}

export const SESSION_MISSION_KEY = 'incident-manager:active-mission';
export const SESSION_NAV_KEY = 'incident-manager:pane-nav';

const VALID_NAV_KEYS = new Set([
    'create-open',
    'settings',
    'initial-information',
    'subject-info',
    'search-urgency',
    'ir-briefing',
    'resources',
    'ics-201',
    'search-scenarios',
    'physical-wisar',
    'lpb-distances',
    'search-area',
    'segmentation',
    'initial-consensus',
    'operational-periods',
    'incident-post',
    'generate-closing-package',
    // Former horizontal tabs, now left-nav items (#44).
    'dashboard',
    'incident-summary',
    'logs',
    'task',
    'organization',
    'clues',
    'casie',
    'risk-assessment',
]);

/** Where an old horizontal tab now lives in the left nav (#44). */
const LEGACY_HTAB_KEYS: Record<string, string> = {
    'dashboard': 'incident-summary',
    'task': 'task',
    'clues': 'clues',
    'casie': 'casie',
    'organization': 'organization',
    'assignments': 'organization',
    'risk-assessment': 'risk-assessment',
    'resources': 'resources',
    'work-assignments': 'resources',
    'lpb': 'lpb-distances',
};

function loadNavFromSession(): PaneNavState {
    const fallback: PaneNavState = { activeKey: 'create-open' };
    try {
        const raw = sessionStorage.getItem(SESSION_NAV_KEY);
        if (!raw) return fallback;
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return fallback;
        let key = String((parsed as Record<string, unknown>).activeKey ?? '');
        // Sessions saved while the horizontal tabs existed (#44).
        const htab = String((parsed as Record<string, unknown>).activeHTab ?? 'main');
        if (htab !== 'main' && LEGACY_HTAB_KEYS[htab]) key = LEGACY_HTAB_KEYS[htab];
        // Assignments merged into Resources & Assignments (#6).
        if (key === 'work-assignments') key = 'resources';
        // Wrap Up split into section header + Generate Closing Package sub-pane.
        if (key === 'wrapup') key = 'generate-closing-package';
        if (key === 'clue-log') key = 'clues';
        return { activeKey: VALID_NAV_KEYS.has(key) ? key : 'create-open' };
    } catch {
        return fallback;
    }
}

function saveNavToSession(activeKey: string): void {
    try {
        sessionStorage.setItem(SESSION_NAV_KEY, JSON.stringify({ activeKey }));
    } catch {
        // ignore quota / private-mode errors
    }
}

function loadMissionFromSession(): ActiveMission | null {
    try {
        const raw = sessionStorage.getItem(SESSION_MISSION_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (
            parsed
            && typeof parsed === 'object'
            && typeof (parsed as ActiveMission).guid === 'string'
            && typeof (parsed as ActiveMission).name === 'string'
        ) {
            const m = parsed as ActiveMission & { missionToken?: string };
            const mgmt = m.mgmt
                && typeof m.mgmt === 'object'
                && typeof m.mgmt.guid === 'string'
                && typeof m.mgmt.name === 'string'
                ? {
                    guid: m.mgmt.guid,
                    name: m.mgmt.name,
                    missionToken: typeof m.mgmt.missionToken === 'string' ? m.mgmt.missionToken : undefined,
                }
                : undefined;
            return {
                guid: m.guid,
                name: m.name,
                missionToken: typeof m.missionToken === 'string'
                    ? m.missionToken
                    : (typeof m.token === 'string' ? m.token : undefined),
                token: typeof m.token === 'string' ? m.token : undefined,
                mgmt,
                incidentType: typeof m.incidentType === 'string' ? m.incidentType : undefined,
            };
        }
    } catch {
        // ignore corrupt session data
    }
    return null;
}

function saveMissionToSession(m: ActiveMission | null): void {
    try {
        if (m) {
            sessionStorage.setItem(SESSION_MISSION_KEY, JSON.stringify(m));
        } else {
            sessionStorage.removeItem(SESSION_MISSION_KEY);
        }
    } catch {
        // ignore quota / private-mode errors
    }
}

const activeMission = ref<ActiveMission | null>(loadMissionFromSession());
const savedNav = loadNavFromSession();
const activeKey = ref(savedNav.activeKey);
/** Create Mission dropdown while no mission is active. */
const draftIncidentType = ref('');

const effectiveIncidentType = computed(() => {
    if (activeMission.value) return activeMission.value.incidentType ?? '';
    return draftIncidentType.value;
});
// The type's Search tools switch decides (#53); built-in: only Search.
const isSearchIncident = computed(() => incidentTypeFor(effectiveIncidentType.value).searchTools);
/** Selected DataSync is `search` — ignores Create-form draft type. */
const isSearchMission = computed(() => incidentTypeFor(activeMission.value?.incidentType).searchTools);

/** Views that open without an active incident. */
const MISSION_EXEMPT_NAV_KEYS = new Set(['create-open', 'settings', 'dashboard', 'task', 'casie']);

const noMissionModalOpen = ref(false);

/** One-shot signal: open CASIE with the Expand Search Area form open. */
const casieExpandRequested = ref(false);

export function isMissionRequiredView(key: string): boolean {
    return !MISSION_EXEMPT_NAV_KEYS.has(key);
}

function selectKey(key: string): void {
    // Assignments merged into Resources & Assignments (#6).
    activeKey.value = key === 'work-assignments' ? 'resources' : key;
}

function openNoMissionModal(): void {
    noMissionModalOpen.value = true;
}

function closeNoMissionModal(): void {
    noMissionModalOpen.value = false;
}

function requireActiveMission(): boolean {
    if (activeMission.value) return true;
    openNoMissionModal();
    return false;
}

function bounceHiddenSearchViews(): void {
    if (!isSearchIncident.value && SEARCH_ONLY_NAV_KEYS.has(activeKey.value)) {
        activeKey.value = 'create-open';
    }
}

function selectKeyGuarded(key: string): void {
    if (!isSearchIncident.value && SEARCH_ONLY_NAV_KEYS.has(key)) {
        selectKey('create-open');
        return;
    }
    if (activeMission.value || !isMissionRequiredView(key)) {
        selectKey(key);
        return;
    }
    openNoMissionModal();
}

function goToCreateOpen(): void {
    closeNoMissionModal();
    selectKey('create-open');
}

watch(activeKey, (key) => {
    saveNavToSession(key);
});

watch(activeMission, (m) => {
    if (m) closeNoMissionModal();
});

watch([isSearchIncident, isSearchMission], () => {
    bounceHiddenSearchViews();
}, { immediate: true });

export function useIncident() {
    function setActiveMission(m: ActiveMission | null): void {
        activeMission.value = m;
        saveMissionToSession(m);
        bounceHiddenSearchViews();
    }

    function setDraftIncidentType(type: string): void {
        draftIncidentType.value = type;
    }

    /** Re-attach map overlay + active mission after pane reopen or page reload. */
    async function restoreActiveMissionOnMap(): Promise<void> {
        const m = activeMission.value;
        if (!m) return;

        if (!OverlayManager.loadedByMode('mission', m.guid)) {
            try {
                await OverlayManager.createLoaded({
                    name: m.name,
                    url: `/mission/${encodeURIComponent(m.name)}`,
                    type: 'geojson',
                    mode: 'mission',
                    mode_id: m.guid,
                    token: m.missionToken ?? m.token,
                });
            } catch (err) {
                // `POST /api/profile/overlay` proxies a TAK mission subscribe,
                // so it fails two quite different ways and the distinction
                // matters when reading the console:
                //  - timeout (core aborts every request at 20s, std.ts): the
                //    API reached TAK but the subscribe was too slow. Usually
                //    means the API is far from the TAK server (e.g. running
                //    locally against a remote TAK) or the mission is large.
                //  - 404: the remembered incident is genuinely gone.
                // Either way this must NOT abort the restore — letting it throw
                // leaves the pane mounted with no active mission and no
                // explanation ("no missions get pulled up"). The overlay may
                // also already exist server-side, in which case the mission
                // load below still succeeds.
                const detail = String(err instanceof Error ? err.message : err);
                const cause = /timed out/i.test(detail)
                    ? 'the request timed out — the API took too long to subscribe to the mission on TAK Server'
                    : 'the remembered incident may no longer exist on this server';
                console.warn(
                    `Incident Manager: could not add the map overlay for "${m.name}" — ${cause}. `
                    + 'Continuing to restore it.',
                    err,
                );
            }
        }

        const mapStore = useMapStore();
        let sub;
        try {
            sub = await mapStore.loadMission(m.guid);
        } catch (err) {
            console.warn(`Incident Manager: could not load mission "${m.name}".`, err);
        }
        if (sub) await mapStore.makeActiveMission(sub);

        const nextToken = sub?.missiontoken && sub.missiontoken !== m.missionToken
            ? sub.missiontoken
            : m.missionToken;
        let parsedType = m.incidentType;
        if (!parsedType) {
            parsedType = parseIncidentTypeFromRecord(sub);
            if (!parsedType) {
                try {
                    const loaded = await Subscription.load(m.guid, {
                        missiontoken: (nextToken ?? m.token) || undefined,
                        reload: false,
                    });
                    parsedType = parseIncidentTypeFromRecord(loaded);
                } catch {
                    parsedType = '';
                }
            }
            if (!parsedType) {
                parsedType = await resolveIncidentTypeFromFamily(m.name);
            }
        }
        if (nextToken !== m.missionToken || parsedType !== m.incidentType) {
            setActiveMission({
                ...m,
                missionToken: nextToken,
                incidentType: parsedType,
            });
        }
    }

    return {
        activeMission,
        activeKey,
        casieExpandRequested,
        noMissionModalOpen,
        isSearchIncident,
        isSearchMission,
        effectiveIncidentType,
        setActiveMission,
        setDraftIncidentType,
        selectKey,
        selectKeyGuarded,
        requireActiveMission,
        openNoMissionModal,
        closeNoMissionModal,
        goToCreateOpen,
        isMissionRequiredView,
        restoreActiveMissionOnMap,
    };
}
