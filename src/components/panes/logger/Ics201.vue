<template>
    <div>
        <p class='text-muted small mb-3'>
            ICS 201 Incident Briefing — auto-filled from Initial Information, mission logs
            (201 / #201 / planned / current / RESOURCES), Risk Assessment strategies/tactics, and IPP weather.
            Add it to the MGMT DataSync Log to keep it; generate the PDF when ready. Field teams don't see the MGMT DataSync.
        </p>

        <div
            v-if='loading'
            class='text-muted small mb-2'
        >
            Loading mission data…
        </div>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Header
                </p>
            </template>

            <div class='row g-2'>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.incidentName'
                        label='Incident Name'
                        :disabled='true'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.incidentNumber'
                        label='Incident Number'
                        :disabled='true'
                    />
                </div>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.date'
                        label='Date'
                        placeholder='MM/DD/YY'
                    />
                </div>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.time'
                        label='Time'
                        placeholder='HH:MM'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        :model-value='form.initialPlanningPoint'
                        label='Initial Planning Point'
                        @update:model-value='onIppInput'
                    />
                    <div
                        v-if='sources.ippSource'
                        class='form-text'
                    >
                        Default from {{ sources.ippSource }}
                        <button
                            type='button'
                            class='btn btn-link btn-sm p-0 align-baseline'
                            @click='useDefaultIpp'
                        >
                            Use {{ sources.ippSource }}
                        </button>
                    </div>
                </div>
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Map / Sketch (TAK Mission, IPP, Weather, Comms)
                </p>
            </template>

            <div class='mb-2'>
                <TablerInput
                    v-model='form.weatherSummary'
                    label='Weather Summary'
                    :rows='4'
                    description='Filled from the forecast only when empty. Saved text is kept; use Update weather to replace it.'
                />
                <button
                    type='button'
                    class='btn btn-outline-light btn-sm mt-1'
                    :disabled='loading || updatingWeather'
                    @click='onUpdateWeather'
                >
                    {{ updatingWeather ? 'Updating…' : 'Update weather' }}
                </button>
            </div>
            <div class='row g-2'>
                <div class='col-md-4'>
                    <TablerInput
                        v-model='form.adamRepeatedChannel'
                        label='Repeated Channel'
                    />
                </div>
                <div class='col-md-4'>
                    <TablerInput
                        v-model='form.carToCarChannel'
                        label='Car to Car Channel'
                    />
                </div>
                <div class='col-md-4'>
                    <TablerInput
                        v-model='form.alternateChannel'
                        label='Alternate Channel'
                    />
                </div>
            </div>
            <div class='form-text mt-1'>
                Written into Map/Sketch with TAK MISSION name/guid and IPP.
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Situation Summary &amp; Safety
                </p>
            </template>

            <TablerInput
                v-model='form.situationSummary'
                :rows='4'
            />
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Prepared By
                </p>
            </template>

            <div class='row g-2'>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.preparedByName'
                        label='Name'
                    />
                </div>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.positionTitle'
                        label='Position / Title'
                    />
                </div>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.signature'
                        label='Signature'
                    />
                </div>
                <div class='col-md-3'>
                    <TablerInput
                        v-model='form.preparedDateTime'
                        label='Date/Time'
                    />
                </div>
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Current and Planned Objectives
                </p>
            </template>

            <div class='mb-3'>
                <p class='text-uppercase text-white-50 small mb-1'>
                    Current Objectives
                </p>
                <div
                    v-for='(text, i) in form.currentObjectives'
                    :key='`current-obj-${i}`'
                    class='d-flex align-items-start gap-2 mb-2'
                >
                    <span
                        class='text-white-50 small pt-2'
                        style='min-width: 1.5rem;'
                    >
                        {{ i + 1 }}
                    </span>
                    <div class='flex-grow-1'>
                        <TablerInput
                            v-model='form.currentObjectives[i]'
                            :placeholder='`Current objective ${i + 1}`'
                        />
                    </div>
                    <button
                        v-if='form.currentObjectives.length > 1'
                        type='button'
                        class='btn btn-outline-danger btn-sm mt-1'
                        :aria-label='`Remove current objective ${i + 1}`'
                        @click='removeCurrentObjective(i)'
                    >
                        <IconX
                            :size='16'
                            stroke='1.5'
                        />
                    </button>
                </div>
                <button
                    type='button'
                    class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                    @click='addCurrentObjective'
                >
                    <IconPlus
                        :size='16'
                        stroke='1.5'
                    />
                    Add current objective
                </button>
            </div>

            <div>
                <p class='text-uppercase text-white-50 small mb-1'>
                    Planned Objectives
                </p>
                <div
                    v-for='(row, i) in form.plannedObjectives'
                    :key='`planned-obj-${i}`'
                    class='row g-2 mb-2 align-items-start'
                >
                    <div class='col d-flex align-items-start gap-2'>
                        <span
                            class='text-white-50 small pt-2'
                            style='min-width: 1.5rem;'
                        >
                            {{ i + 1 }}
                        </span>
                        <div class='flex-grow-1'>
                            <TablerInput
                                v-model='row.text'
                                :placeholder='`Planned objective ${i + 1}`'
                            />
                        </div>
                    </div>
                    <div class='col-auto'>
                        <TablerInput
                            v-model='row.date'
                            type='date'
                        />
                    </div>
                    <div class='col-auto'>
                        <button
                            v-if='form.plannedObjectives.length > 1'
                            type='button'
                            class='btn btn-outline-danger btn-sm mt-1'
                            :aria-label='`Remove planned objective ${i + 1}`'
                            @click='removePlannedObjective(i)'
                        >
                            <IconX
                                :size='16'
                                stroke='1.5'
                            />
                        </button>
                    </div>
                </div>
                <button
                    type='button'
                    class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                    @click='addPlannedObjective'
                >
                    <IconPlus
                        :size='16'
                        stroke='1.5'
                    />
                    Add planned objective
                </button>
            </div>
            <div class='form-text mt-2'>
                Prefills from Obj | Strategy | Tactics objectives tagged Current / Planned.
                PDF groups planned rows by date (e.g. “Planned Objectives for 7/5/12:”).
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Current / Planned Actions
                </p>
            </template>

            <div class='table-responsive'>
                <table class='table table-sm table-bordered mb-0 small'>
                    <thead>
                        <tr>
                            <th style='width:5rem;'>
                                #
                            </th>
                            <th style='width:6rem;'>
                                Time
                            </th>
                            <th>Actions / Strategies / Tactics</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for='(row, i) in visibleActions'
                            :key='`action-${i}`'
                        >
                            <td class='text-muted'>
                                {{ i + 1 }}
                            </td>
                            <td>
                                <TablerInput v-model='row.time' />
                            </td>
                            <td>
                                <TablerInput
                                    v-model='row.actions'
                                    :rows='2'
                                />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class='d-flex flex-wrap align-items-center gap-2 mt-2 mb-1'>
                <button
                    type='button'
                    class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                    :disabled='form.actionContinuationPages >= MAX_ACTION_CONTINUATION_PAGES'
                    @click='addActionContinuationPage'
                >
                    <IconPlus
                        :size='16'
                        stroke='1.5'
                    />
                    Add §8 continuation page
                </button>
                <button
                    v-if='form.actionContinuationPages > 0'
                    type='button'
                    class='btn btn-sm btn-outline-secondary'
                    @click='removeActionContinuationPage'
                >
                    Remove continuation page
                </button>
                <span class='form-text mb-0'>
                    {{ form.actionContinuationPages }} continuation page{{ form.actionContinuationPages === 1 ? '' : 's' }}
                    · {{ actionCapacity }} action rows ({{ MAX_ACTION_ROWS }} per page)
                </span>
            </div>
            <button
                type='button'
                class='btn btn-outline-light btn-sm mt-1'
                :disabled='loading || updatingActions'
                title='Rebuild §8 from 201-tagged logs, planned / current logs and Obj | Strategy | Tactics'
                @click='onUpdateActions'
            >
                {{ updatingActions ? 'Updating…' : 'Update actions' }}
            </button>
            <div class='form-text mt-1'>
                Filled only while §8 is empty; saved rows are kept. Use Update actions to
                rebuild them. Prefills from mission logs tagged <code>201</code> or <code>#201</code>
                (time = log date/timestamp, actions = remarks with line breaks collapsed), then
                <code>planned</code> / <code>current</code>, then Obj | Strategy | Tactics as one row
                per tactic, led by its strategy (<code>1. Strategy - 1.1 Tactic</code>); objectives
                are listed in §7, not here.
                Overflow spills onto §8 continuation pages (header + Time/Actions, no §7).
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Current Organization
                </p>
            </template>

            <div class='row g-2'>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.incidentCommanders'
                        label='Incident Commander(s)'
                        :rows='2'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.liaisonOfficer'
                        label='Liaison Officer'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.safetyOfficer'
                        label='Safety Officer'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.publicInformationOfficer'
                        label='Public Information Officer'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.planningSectionChief'
                        label='Planning Section Chief'
                    />
                    <TablerInput
                        v-model='form.planningSectionUnits'
                        class='mt-1'
                        :rows='3'
                        placeholder='Planning Section teams/personnel (one per line)'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.operationsSectionChief'
                        label='Operations Section Chief'
                    />
                    <TablerInput
                        v-model='form.operationsSectionUnits'
                        class='mt-1'
                        :rows='3'
                        placeholder='Operations Section teams/personnel (one per line)'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.financeSectionChief'
                        label='Finance/Admin Section Chief'
                    />
                    <TablerInput
                        v-model='form.financeSectionUnits'
                        class='mt-1'
                        :rows='3'
                        placeholder='Finance/Admin Section teams/personnel (one per line)'
                    />
                </div>
                <div class='col-md-6'>
                    <TablerInput
                        v-model='form.logisticsSectionChief'
                        label='Logistics Section Chief'
                    />
                    <TablerInput
                        v-model='form.logisticsSectionUnits'
                        class='mt-1'
                        :rows='3'
                        placeholder='Logistics Section teams/personnel (one per line)'
                    />
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='form.organizationNotes'
                        label='Organization Notes'
                        :rows='2'
                    />
                </div>
            </div>
            <div class='form-text mt-1'>
                Prefills from the Personnel chart: positions fill the officer/chief
                boxes and each section&apos;s teams appear under its Section Chief on the PDF.
                Anything not under a Section Chief goes to Organization Notes.
            </div>
        </TablerBorder>

        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Resource Summary
                </p>
            </template>

            <div class='table-responsive'>
                <table class='table table-sm table-bordered mb-0 small ics201-resources'>
                    <!-- Narrow ETA / Arrived, wide wrapping Notes (#38). -->
                    <colgroup>
                        <col style='width: 15%'>
                        <col style='width: 15%'>
                        <col style='width: 14%'>
                        <col style='width: 4.5rem'>
                        <col style='width: 5rem'>
                        <col>
                    </colgroup>
                    <thead>
                        <tr>
                            <th>Resource</th>
                            <th>Identifier</th>
                            <th>Ordered</th>
                            <th>ETA</th>
                            <th>Arrived</th>
                            <th>Notes</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for='(row, i) in visibleResources'
                            :key='`resource-${i}`'
                        >
                            <td>
                                <TablerInput v-model='row.resource' />
                            </td>
                            <td>
                                <TablerInput v-model='row.identifier' />
                            </td>
                            <td>
                                <TablerInput v-model='row.dateTimeOrdered' />
                            </td>
                            <td>
                                <TablerInput v-model='row.eta' />
                            </td>
                            <td class='text-center align-middle'>
                                <input
                                    v-model='row.arrived'
                                    type='checkbox'
                                    class='form-check-input'
                                >
                            </td>
                            <td>
                                <textarea
                                    v-model='row.notes'
                                    class='form-control form-control-sm ics201-notes'
                                    :rows='noteRows(row.notes)'
                                    :aria-label='`Notes for ${row.identifier || `resource ${i + 1}`}`'
                                />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class='form-text mt-1'>
                Prefills from Mission Resource assignments (Resources screen)
                and mission logs tagged <code>RESOURCES</code>
                (one resource per log: Agency, Resource Identifier, Date / Time Ordered, ETA, Arrived, Notes).
            </div>
        </TablerBorder>

        <div class='d-flex flex-wrap align-items-center gap-2 mb-3'>
            <button
                type='button'
                class='btn btn-outline-secondary btn-sm'
                :disabled='loading || refreshing'
                @click='onRefreshSources'
            >
                {{ refreshing ? 'Refreshing…' : 'Refresh from mission' }}
            </button>
            <button
                type='button'
                class='btn btn-sm'
                :class='dataSyncBtn("mgmt", true)'
                :disabled='saving'
                @click='onSaveToMission'
            >
                {{ saving ? 'Adding…' : 'Add to MGMT DataSync Log' }}
            </button>
        </div>

        <TablerInlineAlert
            v-if='!activeMission'
            class='mb-2'
            severity='warning'
            title='No active mission'
            description='Select one in Open Incident first.'
        />
        <DataSyncDestination
            v-else
            :mission='activeMission'
            target='mgmt'
        />
        <TablerInlineAlert
            v-if='status'
            class='mt-2'
            :severity='statusError ? "danger" : "success"'
            :title='statusError ? "Error" : "Success"'
            :description='status'
        />

        <div
            v-if='!pdfExpanded'
            class='cloudtak-accent border rounded-3 text-white mt-3 px-3 py-2 d-flex align-items-center cursor-pointer user-select-none'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='pdfExpanded = true'
            @keydown.enter.prevent='pdfExpanded = true'
            @keydown.space.prevent='pdfExpanded = true'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Generate ICS 201 PDF
            </p>
            <IconChevronDown
                class='ms-auto transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mt-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='pdfExpanded = false'
                    @keydown.enter.prevent='pdfExpanded = false'
                    @keydown.space.prevent='pdfExpanded = false'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Generate ICS 201 PDF
                    </p>
                    <IconChevronDown
                        class='ms-auto transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <label class='form-check mb-2'>
                <input
                    v-model='includeMap'
                    type='checkbox'
                    class='form-check-input'
                >
                <span class='form-check-label small'>
                    Map in item 4, north up
                </span>
            </label>
            <div
                v-if='includeMap'
                class='d-flex flex-wrap align-items-center gap-2 mb-2 ms-4 small'
            >
                <button
                    type='button'
                    class='btn btn-outline-secondary btn-sm'
                    title='Put a frame the shape of item 4 over the map. Pan and zoom until what you want is inside it.'
                    @click='frameMap'
                >
                    {{ mapFrame ? 'Reframe the map' : 'Frame the map' }}
                </button>
                <template v-if='mapFrame'>
                    <span class='badge bg-azure-lt'>
                        Framed {{ paperScaleLabel(mapFrame.scale) }}, {{ localDateTimeLabel(new Date(mapFrame.at).toISOString()) }}
                    </span>
                    <button
                        type='button'
                        class='btn btn-link btn-sm p-0'
                        @click='clearFrame(frameKey)'
                    >
                        Use the screen view instead
                    </button>
                </template>
                <span
                    v-else
                    class='text-secondary'
                >Otherwise the map as it is on screen when you generate.</span>
            </div>
            <label
                class='form-check mb-2'
                title='Untick for a locked PDF that prints the same everywhere.'
            >
                <input
                    v-model='editableFields'
                    type='checkbox'
                    class='form-check-input'
                >
                <span class='form-check-label small'>
                    Editable fields (correct the PDF in any PDF reader, blank rows included)
                </span>
            </label>
            <div class='d-flex flex-wrap gap-2'>
                <button
                    type='button'
                    class='btn btn-outline-primary btn-sm'
                    :disabled='exporting'
                    @click='downloadPdf'
                >
                    {{ exporting ? 'Generating PDF…' : 'Download ICS 201 PDF' }}
                </button>
                <button
                    type='button'
                    class='btn btn-sm'
                    :class='dataSyncBtn("mgmt", true)'
                    :disabled='uploading'
                    @click='onAddPdfToDataSync'
                >
                    {{ uploading ? 'Uploading…' : 'Add ICS-201.pdf to MGMT DataSync' }}
                </button>
            </div>
        </TablerBorder>
    </div>
</template>

<script setup lang='ts'>
import { dataSyncBtn } from '../../../lib/dataSyncStyle.ts';
import DataSyncDestination from '../../DataSyncDestination.vue';
import { useStoredFlag } from '../../../composables/useStoredFlag.ts';
import { clearFrame, savedFrame, startMapFraming } from '../../../lib/mapFrame.ts';
import { paperScaleLabel } from '../../../lib/printMapFrame.ts';
import { localDateTimeLabel } from '../../../lib/localTime.ts';
import { isMinimized, minimizeDesktopPane, restoreDesktopPane } from '../../../lib/floatMinimize.ts';
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { IconChevronDown, IconPlus, IconX } from '@tabler/icons-vue';
import { TablerBorder, TablerInput, TablerInlineAlert } from '@tak-ps/vue-tabler';
import { loadSchemaSubscription, schemaMission } from '../../../lib/incidentSubscription.ts';
import { useIncident } from '../../../composables/useIncident.ts';
import {
    actionRowCapacity,
    blankIcs201Form,
    blankPlannedObjective,
    ensureActionRowCapacity,
    loadIcs201FromMission,
    MAX_ACTION_CONTINUATION_PAGES,
    MAX_ACTION_ROWS,
    mergeIcs201Sources,
    normalizeActionContinuationPages,
    saveIcs201ToMission,
    syncObjectivesSnapshot,
    type Ics201Form,
    type Ics201Sources,
} from '../../../lib/ics201.ts';
import { parseCoordinates } from '../../../lib/coords.ts';
import { fetchWeatherSummary } from '../../../lib/irBriefingWeather.ts';
import { resolveWeatherSummary } from '../../../lib/weatherSummary.ts';
import {
    buildIcs201Pdf,
    defaultIcs201Filename,
    ICS201_MAP_IMAGE_PT,
    ICS201_MISSION_FILENAME,
} from '../../../lib/ics201Pdf.ts';
import { currentPrintView, renderPrintMap, type PrintMapImage } from '../../../lib/printMap.ts';
import { downloadPdfBytes, uploadMissionFile } from '../../../lib/missionUpload.ts';

/** Notes wrap; rows grow with the text so it can be read and edited in place (#38). */
function noteRows(text: string): number {
    return Math.min(6, Math.max(1, Math.ceil(text.trim().length / 45)));
}

const { activeMission, requireActiveMission } = useIncident();

const form = reactive<Ics201Form>(blankIcs201Form());
const sources = reactive<Ics201Sources>({
    ippLatLng: null,
    ippSource: '',
    ippText: '',
    missionName: '',
    missionGuid: '',
});
const ippDefaultText = ref('');
const ippEdited = ref(false);

function onIppInput(value: string): void {
    form.initialPlanningPoint = value;
    ippEdited.value = true;
}

function useDefaultIpp(): void {
    form.initialPlanningPoint = ippDefaultText.value;
    ippEdited.value = false;
}

function weatherLatLng(): { lat: number; lng: number } | null {
    if (!ippEdited.value) return sources.ippLatLng;
    return parseCoordinates(form.initialPlanningPoint) ?? sources.ippLatLng;
}
const loading = ref(false);
const refreshing = ref(false);
const saving = ref(false);
const exporting = ref(false);
const uploading = ref(false);
const pdfExpanded = ref(true);
const status = ref('');
const statusError = ref(false);

function ensureObjectiveEditors(): void {
    if (!form.currentObjectives.length) form.currentObjectives.push('');
    if (!form.plannedObjectives.length) form.plannedObjectives.push(blankPlannedObjective());
}

function addCurrentObjective(): void {
    form.currentObjectives.push('');
}

function removeCurrentObjective(index: number): void {
    form.currentObjectives.splice(index, 1);
    ensureObjectiveEditors();
}

function addPlannedObjective(): void {
    form.plannedObjectives.push(blankPlannedObjective());
}

function removePlannedObjective(index: number): void {
    form.plannedObjectives.splice(index, 1);
    ensureObjectiveEditors();
}

ensureObjectiveEditors();

function addActionContinuationPage(): void {
    if (form.actionContinuationPages >= MAX_ACTION_CONTINUATION_PAGES) return;
    form.actionContinuationPages += 1;
    ensureActionRowCapacity(form);
}

function removeActionContinuationPage(): void {
    if (form.actionContinuationPages <= 0) return;
    form.actionContinuationPages -= 1;
    ensureActionRowCapacity(form);
}

const actionCapacity = computed(() => actionRowCapacity(form.actionContinuationPages));

function lastFilledIndex(hasContent: (i: number) => boolean, length: number): number {
    for (let i = length - 1; i >= 0; i--) {
        if (hasContent(i)) return i;
    }
    return -1;
}

const visibleActions = computed(() => {
    const last = lastFilledIndex(
        (i) => !!(form.actions[i]?.time.trim() || form.actions[i]?.actions.trim()),
        form.actions.length,
    );
    const minVisible = Math.min(form.actions.length, Math.max(last + 2, 4));
    return form.actions.slice(0, minVisible);
});

const visibleResources = computed(() => {
    const last = lastFilledIndex((i) => {
        const r = form.resources[i];
        return !!(
            r.resource.trim()
            || r.identifier.trim()
            || r.dateTimeOrdered.trim()
            || r.eta.trim()
            || r.arrived
            || r.notes.trim()
        );
    }, form.resources.length);
    return form.resources.slice(0, Math.max(last + 2, 4));
});

/** Fill an empty Weather Summary; `force` replaces saved text (#76). */
async function loadWeather(force = false): Promise<boolean> {
    const coords = weatherLatLng();
    if (!coords) return false;
    const before = form.weatherSummary;
    form.weatherSummary = await resolveWeatherSummary(
        before,
        () => fetchWeatherSummary(coords.lng, coords.lat),
        force,
    );
    return form.weatherSummary !== before;
}

const updatingWeather = ref(false);

async function onUpdateWeather(): Promise<void> {
    if (!weatherLatLng()) {
        statusError.value = true;
        status.value = 'No IPP location to fetch weather for.';
        return;
    }
    if (form.weatherSummary.trim() && !window.confirm(
        'Replace the saved Weather Summary with the current forecast? '
        + 'The saved text is the weather recorded for this incident.',
    )) return;
    updatingWeather.value = true;
    try {
        const changed = await loadWeather(true);
        statusError.value = !changed;
        status.value = changed
            ? 'Weather Summary updated from the current forecast. Save to keep it.'
            : 'Could not fetch the current forecast; Weather Summary unchanged.';
    } finally {
        updatingWeather.value = false;
    }
}

const updatingActions = ref(false);

/** Rebuild §8 from logs and Obj | Strategy | Tactics, replacing the rows (#84). */
async function onUpdateActions(): Promise<void> {
    const mission = activeMission.value;
    if (!mission) return;
    if (form.actions.some((r) => r.time.trim() || r.actions.trim()) && !window.confirm(
        'Replace the §8 Current / Planned Actions rows with ones rebuilt from 201-tagged logs '
        + 'and Obj | Strategy | Tactics? Rows typed here are replaced.',
    )) return;
    updatingActions.value = true;
    try {
        const { autoActions } = await loadIcs201FromMission(mission.guid, mission.token, mission.name, mission);
        if (!autoActions.length) {
            statusError.value = true;
            status.value = 'No 201-tagged logs or Obj | Strategy | Tactics to rebuild §8 from; rows unchanged.';
            return;
        }
        const pagesNeeded = Math.ceil(autoActions.length / MAX_ACTION_ROWS) - 1;
        form.actionContinuationPages = normalizeActionContinuationPages(
            Math.max(form.actionContinuationPages, pagesNeeded),
        );
        const capacity = actionRowCapacity(form.actionContinuationPages);
        form.actions = Array.from({ length: capacity }, (_, i) => (
            autoActions[i] ? { ...autoActions[i] } : { time: '', actions: '' }
        ));
        statusError.value = false;
        status.value = `§8 rebuilt: ${autoActions.length} row${autoActions.length === 1 ? '' : 's'}. Save to keep them.`;
    } catch (err) {
        statusError.value = true;
        status.value = `Could not rebuild §8: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
        updatingActions.value = false;
    }
}

async function loadAll(preserveUserFields = false): Promise<void> {
    if (!activeMission.value) {
        Object.assign(form, blankIcs201Form());
        ensureObjectiveEditors();
        sources.ippLatLng = null;
        sources.ippSource = '';
        sources.ippText = '';
        sources.missionName = '';
        sources.missionGuid = '';
        ippDefaultText.value = '';
        ippEdited.value = false;
        return;
    }

    loading.value = true;
    status.value = '';
    statusError.value = false;

    try {
        const preserved = preserveUserFields ? {
            date: form.date,
            time: form.time,
            weatherSummary: form.weatherSummary,
            adamRepeatedChannel: form.adamRepeatedChannel,
            carToCarChannel: form.carToCarChannel,
            alternateChannel: form.alternateChannel,
            situationSummary: form.situationSummary,
            preparedByName: form.preparedByName,
            positionTitle: form.positionTitle,
            signature: form.signature,
            preparedDateTime: form.preparedDateTime,
            objectives: form.objectives,
            currentObjectives: [...form.currentObjectives],
            plannedObjectives: form.plannedObjectives.map((r) => ({ ...r })),
            actions: form.actions.map((r) => ({ ...r })),
            actionContinuationPages: form.actionContinuationPages,
            incidentCommanders: form.incidentCommanders,
            liaisonOfficer: form.liaisonOfficer,
            safetyOfficer: form.safetyOfficer,
            publicInformationOfficer: form.publicInformationOfficer,
            planningSectionChief: form.planningSectionChief,
            operationsSectionChief: form.operationsSectionChief,
            financeSectionChief: form.financeSectionChief,
            logisticsSectionChief: form.logisticsSectionChief,
            organizationNotes: form.organizationNotes,
            resources: form.resources.map((r) => ({ ...r })),
            logId: form.logId,
        } : null;

        const loaded = await loadIcs201FromMission(
            activeMission.value.guid,
            activeMission.value.token,
            activeMission.value.name,
            activeMission.value,
        );
        sources.ippLatLng = loaded.sources.ippLatLng;
        sources.ippSource = loaded.sources.ippSource;
        sources.ippText = loaded.sources.ippText;
        sources.missionName = loaded.sources.missionName;
        sources.missionGuid = loaded.sources.missionGuid;
        ippDefaultText.value = loaded.sources.ippText;

        if (preserveUserFields && preserved) {
            Object.assign(form, mergeIcs201Sources(form, loaded.form, ippEdited.value));
            form.date = preserved.date;
            form.time = preserved.time;
            form.weatherSummary = preserved.weatherSummary;
            form.adamRepeatedChannel = preserved.adamRepeatedChannel;
            form.carToCarChannel = preserved.carToCarChannel;
            form.alternateChannel = preserved.alternateChannel;
            form.situationSummary = preserved.situationSummary;
            form.preparedByName = preserved.preparedByName;
            form.positionTitle = preserved.positionTitle;
            form.signature = preserved.signature;
            form.preparedDateTime = preserved.preparedDateTime;
            form.objectives = preserved.objectives;
            form.currentObjectives = preserved.currentObjectives;
            form.plannedObjectives = preserved.plannedObjectives;
            form.actionContinuationPages = normalizeActionContinuationPages(
                preserved.actionContinuationPages,
            );
            form.actions = preserved.actions;
            ensureActionRowCapacity(form);
            form.incidentCommanders = preserved.incidentCommanders;
            form.liaisonOfficer = preserved.liaisonOfficer;
            form.safetyOfficer = preserved.safetyOfficer;
            form.publicInformationOfficer = preserved.publicInformationOfficer;
            form.planningSectionChief = preserved.planningSectionChief;
            form.operationsSectionChief = preserved.operationsSectionChief;
            form.financeSectionChief = preserved.financeSectionChief;
            form.logisticsSectionChief = preserved.logisticsSectionChief;
            form.organizationNotes = preserved.organizationNotes;
            form.resources = preserved.resources;
            form.logId = preserved.logId ?? loaded.form.logId;
        } else {
            ippEdited.value = false;
            Object.assign(form, loaded.form);
        }

        ensureObjectiveEditors();
        ensureActionRowCapacity(form);
        syncObjectivesSnapshot(form);

        await loadWeather();
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        loading.value = false;
    }
}

async function onRefreshSources(): Promise<void> {
    if (!requireActiveMission()) return;
    await refreshSources();
}

async function refreshSources(): Promise<void> {
    refreshing.value = true;
    try {
        await loadAll(true);
        status.value = 'Refreshed auto-filled fields from mission.';
        statusError.value = false;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        refreshing.value = false;
    }
}

async function onSaveToMission(): Promise<void> {
    if (!requireActiveMission()) return;
    await saveToMission();
}

async function saveToMission(): Promise<void> {
    if (!activeMission.value) return;
    saving.value = true;
    status.value = '';
    statusError.value = false;
    try {
        const planningTarget = schemaMission(activeMission.value);
        const logId = await saveIcs201ToMission(
            planningTarget.guid,
            form,
            planningTarget.missionToken,
        );
        form.logId = logId;
        status.value = `Added ICS 201 to the MGMT DataSync Log (${planningTarget.name}).`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        saving.value = false;
    }
}

const includeMap = useStoredFlag('incident-manager:ics201-map');
/** Item 4's framed view for this incident, if one was chosen. */
const frameKey = computed(() => `ics201:${activeMission.value?.guid ?? 'none'}`);
const mapFrame = computed(() => savedFrame(frameKey.value));

function frameMap(): void {
    mapNote = '';
    const hide = !isMinimized();
    try {
        // The frame goes on the map; get the pane out of the way meanwhile.
        if (hide) minimizeDesktopPane();
        const { width, height } = ICS201_MAP_IMAGE_PT;
        startMapFraming({
            key: frameKey.value,
            widthPt: width,
            heightPt: height,
            title: 'ICS 201 item 4',
            onClose: () => { if (hide) restoreDesktopPane(); },
        });
    } catch (err) {
        if (hide) restoreDesktopPane();
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    }
}

/** Keep the boxes live for edits in a PDF reader (#33). */
const editableFields = useStoredFlag('incident-manager:ics201-editable');
/** Appended to the status line when the map couldn't be drawn. */
let mapNote = '';

/** Item 4's map from the current view, or undefined (the text stays in the box). */
async function mapSketchImage(): Promise<PrintMapImage | undefined> {
    mapNote = '';
    if (!includeMap.value) return undefined;
    try {
        const { width, height } = ICS201_MAP_IMAGE_PT;
        const view = mapFrame.value?.view ?? currentPrintView(width, height);
        return await renderPrintMap({ widthPt: width, heightPt: height, view });
    } catch (err) {
        mapNote = ` No map in item 4: ${err instanceof Error ? err.message : String(err)}`;
        return undefined;
    }
}

async function generatePdfBytes(): Promise<Uint8Array> {
    syncObjectivesSnapshot(form);
    ensureActionRowCapacity(form);
    const map = await mapSketchImage();
    return buildIcs201Pdf(
        {
            ...form,
            currentObjectives: [...form.currentObjectives],
            plannedObjectives: form.plannedObjectives.map((r) => ({ ...r })),
            actions: form.actions.map((r) => ({ ...r })),
            resources: form.resources.map((r) => ({ ...r })),
        },
        {
            missionName: sources.missionName || activeMission.value?.name || '',
            missionGuid: sources.missionGuid || activeMission.value?.guid || '',
        },
        { map, editable: editableFields.value },
    );
}

async function downloadPdf(): Promise<void> {
    exporting.value = true;
    status.value = '';
    statusError.value = false;
    try {
        const bytes = await generatePdfBytes();
        const filename = defaultIcs201Filename(
            form.incidentName || activeMission.value?.name || 'incident',
        );
        downloadPdfBytes(bytes, filename);
        status.value = `PDF downloaded.${mapNote}`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        exporting.value = false;
    }
}

async function onAddPdfToDataSync(): Promise<void> {
    if (!requireActiveMission()) return;
    await addPdfToDataSync();
}

async function addPdfToDataSync(): Promise<void> {
    if (!activeMission.value) return;
    uploading.value = true;
    status.value = '';
    statusError.value = false;
    try {
        const bytes = await generatePdfBytes();
        const planningTarget = schemaMission(activeMission.value);
        await uploadMissionFile(
            planningTarget.guid,
            ICS201_MISSION_FILENAME,
            bytes,
            { missionToken: planningTarget.missionToken },
        );
        const sub = await loadSchemaSubscription(activeMission.value);
        await sub.fetch();
        status.value = `Added ${ICS201_MISSION_FILENAME} to ${schemaMission(activeMission.value).name}.${mapNote}`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        uploading.value = false;
    }
}

onMounted(() => { void loadAll(false); });
watch(() => activeMission.value?.guid, () => { void loadAll(false); });
</script>

<style scoped>
.ics201-resources {
    table-layout: fixed;
    min-width: 760px;
}
.ics201-notes {
    resize: vertical;
    min-height: 2.25rem;
}
.rotate-180 {
    transform: rotate(-180deg);
}

.transition-transform {
    transition: transform 0.2s ease-out;
}
</style>
