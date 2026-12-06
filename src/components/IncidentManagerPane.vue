<template>
    <div class='incident-manager-pane d-flex flex-column gap-2 px-3 py-3 h-100 w-100 overflow-hidden min-height-0'>
        <!--
            Narrow width: slide-out nav (#51). Opened and closed by Vue, not
            Bootstrap's JS - CloudTAK doesn't load it, so data-bs-toggle did nothing.
        -->
        <div
            v-if='navOpen'
            class='offcanvas-backdrop fade show d-md-none'
            @click='navOpen = false'
        />
        <div
            id='incident-manager-nav'
            class='offcanvas offcanvas-start d-md-none'
            :class='{ show: navOpen }'
            tabindex='-1'
            role='dialog'
            :aria-modal='navOpen ? "true" : undefined'
            :aria-hidden='navOpen ? undefined : "true"'
            aria-labelledby='incident-manager-nav-label'
            @keydown.esc='navOpen = false'
        >
            <div class='offcanvas-header'>
                <h5
                    id='incident-manager-nav-label'
                    class='offcanvas-title'
                >
                    Sections
                </h5>
                <button
                    type='button'
                    class='btn-close'
                    aria-label='Close navigation'
                    @click='navOpen = false'
                />
            </div>
            <div class='offcanvas-body p-2 incident-side-nav'>
                <IncidentNavList
                    :section-expanded='sectionExpanded'
                    :active-key='activeKey'
                    @toggle-section='toggleSection'
                    @picked='navOpen = false'
                />
            </div>
        </div>

        <div class='incident-manager-body d-flex gap-2 gap-md-3 flex-grow-1 min-height-0 overflow-hidden'>
            <!-- Desktop: vertical nav -->
            <div
                class='incident-side-nav incident-side-nav--desktop flex-shrink-0 d-none d-md-flex'
                style='min-width: 160px;'
            >
                <IncidentNavList
                    :section-expanded='sectionExpanded'
                    :active-key='activeKey'
                    @toggle-section='toggleSection'
                />
            </div>

            <!-- Content column -->
            <div
                class='flex-fill d-flex flex-column min-height-0 overflow-hidden'
                style='min-width: 0;'
            >
                <div class='d-md-none d-flex align-items-center mb-1'>
                    <TablerIconButton
                        title='Open navigation'
                        :aria-expanded='navOpen ? "true" : "false"'
                        aria-controls='incident-manager-nav'
                        @click='navOpen = true'
                    >
                        <IconMenu2
                            :size='24'
                            stroke='1'
                        />
                    </TablerIconButton>
                    <span class='incident-mobile-nav-label small ms-2 text-truncate'>
                        {{ activeNavLabel }}
                    </span>
                </div>

                <SavedDataBanner
                    class='flex-shrink-0'
                    @reload='reloadScreens'
                />

                <IncidentChangedBanner
                    class='flex-shrink-0'
                    @reload='reloadScreens'
                />

                <div
                    :key='screenNonce'
                    class='tab-content flex-grow-1 min-height-0'
                    :class='activeKey === "organization"
                        ? "overflow-hidden d-flex flex-column"
                        : "overflow-auto"'
                >
                    <!-- The active left-nav view (#44: no horizontal tabs). -->
                    <OrganizationTab
                        v-if='activeKey === "organization"'
                        class='h-100 min-height-0'
                    />
                    <!--
                        v-show, not v-else, so the KeepAlive (and the screens with
                        unsaved typing it holds, #54) outlives a visit to Personnel.
                    -->
                    <div
                        v-show='activeKey !== "organization"'
                        @input.capture='markEdited'
                        @change.capture='markEdited'
                    >
                        <KeepAlive :include='topKeepAliveNames'>
                            <CreateOpenPane v-if='activeKey === "create-open"' />
                            <SettingsPane v-else-if='activeKey === "settings"' />
                            <div v-else-if='activeKey === "dashboard"'>
                                <h3 class='mb-2'>
                                    Dashboard
                                </h3>
                                <p class='text-muted mb-0'>
                                    Coming soon.
                                </p>
                            </div>
                            <DashboardTab
                                v-else-if='activeKey === "incident-summary"'
                                key='summary'
                                view='summary'
                            />
                            <DashboardTab
                                v-else-if='activeKey === "logs"'
                                key='logs'
                                view='logs'
                            />
                            <TaskTab v-else-if='activeKey === "task"' />
                            <ClueLog v-else-if='activeKey === "clues"' />
                            <CasiePane v-else-if='activeKey === "casie"' />
                            <ResourcesTab v-else-if='activeKey === "resources"' />
                            <WrapUpPane v-else-if='activeKey === "generate-closing-package"' />
                            <LoggerPane
                                v-else-if='activeKey !== "organization"'
                                :sub='activeKey'
                                :keep-alive='loggerKeepAliveNames'
                            />
                        </KeepAlive>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <MissionRequiredModal />
</template>

<script setup lang='ts'>
import { onMounted, defineAsyncComponent, computed, ref, watch } from 'vue';
import { TablerIconButton } from '@tak-ps/vue-tabler';
import { IconMenu2 } from '@tabler/icons-vue';
import IncidentNavList from './IncidentNavList.vue';
import MissionRequiredModal from './MissionRequiredModal.vue';
import IncidentChangedBanner from './IncidentChangedBanner.vue';
import SavedDataBanner from './SavedDataBanner.vue';
import './incidentSideNav.css';
import './incidentModal.css';
import {
    ALL_NAV_ITEMS,
    NAV_SECTIONS,
    sectionKeyForNavItem,
} from '../lib/incidentNav.ts';
import { loadSectionChoices, saveSectionChoices, sectionExpandedState } from '../lib/navSectionState.ts';
import { useIncident } from '../composables/useIncident.ts';
import { clearSaved } from '../lib/savedData.ts';
import { loggerKeepAlive, topKeepAlive } from '../lib/screenKeepAlive.ts';

const CreateOpenPane = defineAsyncComponent(() => import('./panes/CreateOpenPane.vue'));
const SettingsPane = defineAsyncComponent(() => import('./panes/SettingsPane.vue'));
const LoggerPane = defineAsyncComponent(() => import('./panes/LoggerPane.vue'));
const CasiePane = defineAsyncComponent(() => import('./panes/CasiePane.vue'));
const WrapUpPane = defineAsyncComponent(() => import('./panes/WrapUpPane.vue'));
const DashboardTab = defineAsyncComponent(() => import('./panes/DashboardTab.vue'));
const TaskTab = defineAsyncComponent(() => import('./panes/TaskTab.vue'));
const ClueLog = defineAsyncComponent(() => import('./panes/logger/ClueLog.vue'));
const OrganizationTab = defineAsyncComponent(() => import('./panes/OrganizationTab.vue'));
const ResourcesTab = defineAsyncComponent(() => import('./panes/ResourcesTab.vue'));

/** Bumped by the banner's Reload to remount the open screen with fresh data. */
const screenNonce = ref(0);

/**
 * Nav keys of the screens the user has typed into (#54). Those stay alive
 * when the user moves to another screen, so the typing is still there when
 * they come back; untouched screens are rebuilt with fresh data each visit.
 * Cleared when the incident changes or the banner reloads the screens.
 */
const editedScreens = ref<Set<string>>(new Set());
const topKeepAliveNames = computed(() => topKeepAlive(editedScreens.value));
const loggerKeepAliveNames = computed(() => loggerKeepAlive(editedScreens.value));

function markEdited(): void {
    const key = activeKey.value;
    if (editedScreens.value.has(key)) return;
    editedScreens.value = new Set([...editedScreens.value, key]);
}

function reloadScreens(): void {
    // Every screen loads again, so saving is allowed again until one falls back.
    clearSaved();
    editedScreens.value = new Set();
    screenNonce.value++;
}

const SECTION_KEYS = NAV_SECTIONS.map((section) => section.key);

const {
    activeKey,
    activeMission,
    openNoMissionModal,
    isMissionRequiredView,
    restoreActiveMissionOnMap,
} = useIncident();

/** Left-nav sections (#48): the user's header clicks, remembered per incident. */
const incidentId = computed(() => activeMission.value?.guid ?? '');
const sectionChoices = ref(loadSectionChoices(incidentId.value));
/** Sections open only because the user went to a screen inside them; not saved. */
const openedForScreen = ref<string[]>([]);
const sectionExpanded = computed(
    () => sectionExpandedState(SECTION_KEYS, sectionChoices.value, openedForScreen.value),
);

/** The narrow-width slide-out nav (#51). */
const navOpen = ref(false);

function toggleSection(key: string): void {
    const expanded = !sectionExpanded.value[key];
    openedForScreen.value = openedForScreen.value.filter((entry) => entry !== key);
    sectionChoices.value = { ...sectionChoices.value, [key]: expanded };
    saveSectionChoices(incidentId.value, sectionChoices.value);
}

function expandSectionForActiveKey(key: string): void {
    const sectionKey = sectionKeyForNavItem(key);
    if (!sectionKey || sectionExpanded.value[sectionKey]) return;
    openedForScreen.value = [...openedForScreen.value, sectionKey];
}

const activeNavLabel = computed(() => {
    const item = ALL_NAV_ITEMS.find((entry) => entry.key === activeKey.value);
    return item?.label ?? 'Open Incident';
});

watch(incidentId, (id) => {
    sectionChoices.value = loadSectionChoices(id);
    openedForScreen.value = [];
    expandSectionForActiveKey(activeKey.value);
});

watch(() => activeMission.value?.guid, () => {
    editedScreens.value = new Set();
});

watch(activeKey, (key) => {
    expandSectionForActiveKey(key);
}, { immediate: true });

watch(activeKey, () => {
    if (activeMission.value) return;
    if (!isMissionRequiredView(activeKey.value)) return;
    openNoMissionModal();
});

onMounted(() => {
    // Floating promise: a restore failure must never stop the pane mounting,
    // but it also must not vanish silently — surface it in the console.
    restoreActiveMissionOnMap().catch((err) => {
        console.warn('Incident Manager: restoring the last incident failed.', err);
    });
});
</script>

<style scoped>
.incident-manager-pane {
    /* Keep raised children (chip bar, popovers) inside the
     * pane so CloudTAK floating windows (video, attachments) sit on top (#43). */
    isolation: isolate;
    position: relative;
    /* Match Mission Info insets; Tabler form surfaces are primary-tinted */
    --tabler-input-bg: var(--cloudtak-inset-bg);
    --tblr-bg-forms: var(--cloudtak-inset-bg);
    --tblr-card-bg: var(--cloudtak-inset-bg);
    --bs-card-bg: var(--cloudtak-inset-bg);
}

/*
 * The narrow-width slide-out stays inside the pane (#51). Bootstrap fixes it
 * to the window, where CloudTAK's own panels draw over its top and bottom.
 */
.incident-manager-pane > .offcanvas {
    position: absolute;
    max-width: 85%;
}

.incident-manager-pane > .offcanvas-backdrop {
    position: absolute;
    width: 100%;
    height: 100%;
}

/*
 * FloatingPane does not get MainMenu's `.cloudtak-bg → panel-bg` remap.
 * Solid dark `.cloudtak-bg` (#283547) and Bootstrap `.card` read as blue-grey
 * slabs. Paint them with inset tokens so sections match Mission Logs tone.
 * Note: `bg-opacity-*` does nothing on `.cloudtak-bg` (solid !important hex).
 */
.incident-manager-pane :deep(.cloudtak-bg) {
    background-color: var(--cloudtak-inset-bg) !important;
    border-color: var(--cloudtak-inset-border);
}

.incident-manager-pane :deep(.card) {
    background-color: var(--cloudtak-inset-bg) !important;
    border-color: var(--cloudtak-inset-border);
}

.incident-manager-pane :deep(.card-header) {
    background-color: transparent !important;
}

.incident-manager-pane :deep(.list-group-item) {
    background-color: var(--cloudtak-inset-bg) !important;
    border-color: var(--cloudtak-inset-border);
}

.incident-manager-pane :deep(.alert-info) {
    --tblr-alert-color: var(--tblr-body-color);
    background-color: var(--cloudtak-inset-bg) !important;
    border-color: var(--cloudtak-inset-border) !important;
    color: var(--tblr-body-color) !important;
}
</style>
