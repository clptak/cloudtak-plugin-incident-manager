<template>
    <div>
        <div
            v-if='!loading && numberingWarning'
            class='alert alert-warning mb-2'
            role='alert'
        >
            Segment numbers are out of order. {{ numberingWarning }}
            Fix this in Segmentation (Put in order) before running the consensus.
        </div>

        <ConsensusTable
            v-if='view === "table" && consensus'
            :respondents='consensus.respondents'
            :segments='segments'
            :incident-name='consensus.incident_name || incidentName'
            :saving='saving'
            :status='status'
            :status-error='statusError'
            @update-respondent='onUpdateRespondent'
            @accept='onTableAccept'
            @back='openSetup'
            @cancel='onTableCancel'
        />

        <TablerBorder
            v-else
            class='cloudtak-accent text-white'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Initial Consensus
                </p>
            </template>
            <template #header>
                <div class='d-flex align-items-center gap-2'>
                    <NavHelpButton help-key='initial-consensus' />
                    <button
                        v-if='consensus && consensus.accepted'
                        type='button'
                        class='btn btn-outline-primary btn-sm'
                        :disabled='!segments.length'
                        @click='onGenerateWc3'
                    >
                        Generate WC3 Files
                    </button>
                    <button
                        type='button'
                        class='btn btn-primary btn-sm'
                        @click='openSetup'
                    >
                        {{ consensus && consensus.accepted ? 'Edit Consensus' : 'Create Consensus' }}
                    </button>
                </div>
            </template>

            <div>
                <div
                    v-if='loading'
                    class='text-muted small'
                >
                    Loading…
                </div>
                <template v-else-if='consensus && consensus.accepted'>
                    <div class='table-responsive'>
                        <table class='table table-sm table-vcenter mb-0'>
                            <thead>
                                <tr>
                                    <th>
                                        <button
                                            type='button'
                                            class='btn btn-link p-0 border-0 align-baseline text-body'
                                            title='Sort by area'
                                            @click='toggleSort("area")'
                                        >
                                            Area{{ sortCaret('area') }}
                                        </button>
                                    </th>
                                    <th
                                        v-for='(resp, idx) in consensus.respondents'
                                        :key='idx'
                                        class='text-end'
                                    >
                                        <button
                                            type='button'
                                            class='btn btn-link p-0 border-0 align-baseline text-body'
                                            :title='`Sort by ${resp.name}`'
                                            @click='toggleSort(idx)'
                                        >
                                            {{ resp.name }}{{ sortCaret(idx) }}
                                        </button>
                                    </th>
                                    <th class='text-end'>
                                        <button
                                            type='button'
                                            class='btn btn-link p-0 border-0 align-baseline text-body'
                                            title='Sort by consensus'
                                            @click='toggleSort("consensus")'
                                        >
                                            Consensus{{ sortCaret('consensus') }}
                                        </button>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td class='text-success'>
                                        R.O.W.
                                    </td>
                                    <td
                                        v-for='(resp, idx) in consensus.respondents'
                                        :key='idx'
                                        class='text-end text-primary'
                                    >
                                        {{ formatPoa(resp.row) }}
                                    </td>
                                    <td class='text-end text-success'>
                                        {{ formatPoa(consensusRow(consensus.respondents)) }}
                                    </td>
                                </tr>
                                <tr
                                    v-for='seg in sortedSegments'
                                    :key='seg.uid'
                                >
                                    <td>
                                        <span v-if='seg.undrawn'>
                                            Seg. {{ seg.callsign }}
                                            <span
                                                class='badge bg-yellow-lt ms-1'
                                                :title='UNDRAWN_EXPLAINER'
                                            >Not drawn</span>
                                        </span>
                                        <button
                                            v-else
                                            type='button'
                                            class='btn btn-link p-0 border-0 align-baseline text-start'
                                            title='Center the map on this segment'
                                            @click='onFlyTo(seg.uid)'
                                        >
                                            Seg. {{ seg.callsign }}
                                        </button>
                                    </td>
                                    <td
                                        v-for='(resp, idx) in consensus.respondents'
                                        :key='idx'
                                        class='text-end text-primary'
                                    >
                                        <span
                                            v-if='resp.method === "oconnor" && resp.letters[seg.uid]'
                                            class='text-secondary me-1'
                                        >({{ resp.letters[seg.uid] }})</span><span
                                            v-else-if='resp.method === "proportional" && resp.ratings?.[seg.uid]'
                                            class='text-secondary me-1'
                                        >({{ resp.ratings[seg.uid] }})</span>{{ formatPoa(resp.values[seg.uid] ?? 0) }}
                                    </td>
                                    <td class='text-end text-success'>
                                        {{ formatPoa(consensusForSegment(consensus.respondents, seg.uid)) }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </template>
                <p
                    v-else
                    class='text-muted mb-0'
                >
                    No consensus yet. Click "Create Consensus" to begin. No segments drawn yet?
                    Enter how many the group sketched and they are declared for you.
                </p>
                <p
                    v-if='!loading && undrawnCount'
                    class='form-text mb-0 mt-2'
                >
                    {{ undrawnCount }} segment{{ undrawnCount === 1 ? ' is' : 's are' }} not drawn yet.
                    {{ UNDRAWN_EXPLAINER }}
                </p>
                <TablerInlineAlert
                    v-if='status && view !== "table"'
                    class='mt-2'
                    :severity='statusError ? "danger" : "success"'
                    :title='statusError ? "Error" : "Status"'
                    :description='status'
                />
            </div>
        </TablerBorder>

        <ConsensusSetupModal
            v-if='showSetup'
            :initial-incident-name='setupIncidentName'
            :initial-filename='setupFilename'
            :initial-use-my-documents='setupUseMyDocuments'
            :initial-respondent-count='setupRespondentCount'
            :segment-count='segments.length'
            :saving='saving'
            @accept='onSetupAccept'
            @cancel='onSetupCancel'
        />
    </div>
</template>

<script setup lang='ts'>
import { computed, onMounted, ref, watch } from 'vue';
import { TablerBorder, TablerInlineAlert } from '@tak-ps/vue-tabler';
import NavHelpButton from '../../../NavHelpButton.vue';
import ConsensusSetupModal from './ConsensusSetupModal.vue';
import type { SetupResult } from './ConsensusSetupModal.vue';
import ConsensusTable from './ConsensusTable.vue';
import type { SegmentRef } from './ResponderEntryModal.vue';
import { useIncident } from '../../../../composables/useIncident.ts';
import {
    loadCasieFromMission,
    saveCasieToMission,
} from '../../../../lib/casiePersistence.ts';
import {
    alignRespondentToSegments,
    consensusForSegment,
    consensusRow,
    defaultConsensusState,
    formatPoa,
    resizeRespondents,
    type ConsensusRespondent,
    type InitialConsensusState,
} from '../../../../lib/consensus.ts';
import { flyToFeature } from '../../../../lib/flyToFeature.ts';
import { declareSegments, isUndrawn, UNDRAWN_EXPLAINER } from '../../../../lib/declaredSegments.ts';
import { freeSegmentNames, numberingProblem } from '../../../../lib/segmentCandidates.ts';
import { loadRowSegmentsFromMission } from '../../../../lib/rowSegmentsPersistence.ts';
import { saveSegmentsToMission, type SegmentMap } from '../../../../lib/segmentsPersistence.ts';
import { downloadWc3Zip } from '../../../../lib/wc3Export.ts';

/** ICS segment labels are numeric; sort them numerically for display. */
function compareCallsign(a: string, b: string): number {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
}

const { activeMission, requireActiveMission } = useIncident();

const loading = ref(false);
const saving = ref(false);
const status = ref('');
const statusError = ref(false);

const consensus = ref<InitialConsensusState | null>(null);
const incidentName = ref('');
const segments = ref<SegmentRef[]>([]);
const segmentMap = ref<SegmentMap>({});
/** R.O.W. segments hold numbers too, so those are not gaps. */
const rowNumbers = ref<string[]>([]);
const numberingWarning = computed(() => numberingProblem(segments.value.map((s) => s.callsign), rowNumbers.value));
const undrawnCount = computed(() => segments.value.filter((s) => s.undrawn).length);
const contentHash = ref<string | undefined>();

const view = ref<'card' | 'table'>('card');
const showSetup = ref(false);

const setupIncidentName = ref('');
const setupFilename = ref('');
const setupUseMyDocuments = ref(false);
const setupRespondentCount = ref(3);

type SortKey = 'area' | 'consensus' | number;
type SortDir = 'asc' | 'desc';

const sortKey = ref<SortKey>('area');
const sortDir = ref<SortDir>('asc');

const segmentUids = computed(() => segments.value.map((s) => s.uid));

const sortedSegments = computed<SegmentRef[]>(() => {
    const list = [...segments.value];
    const dir = sortDir.value === 'asc' ? 1 : -1;
    const key = sortKey.value;
    const respondents = consensus.value?.respondents ?? [];

    list.sort((a, b) => {
        if (key === 'area') {
            return compareCallsign(a.callsign, b.callsign) * dir;
        }
        const av = key === 'consensus'
            ? consensusForSegment(respondents, a.uid)
            : (respondents[key]?.values[a.uid] ?? 0);
        const bv = key === 'consensus'
            ? consensusForSegment(respondents, b.uid)
            : (respondents[key]?.values[b.uid] ?? 0);
        if (av === bv) return compareCallsign(a.callsign, b.callsign);
        return (av - bv) * dir;
    });
    return list;
});

function toggleSort(key: SortKey): void {
    if (sortKey.value === key) {
        sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
    } else {
        sortKey.value = key;
        sortDir.value = 'asc';
    }
}

function sortCaret(key: SortKey): string {
    if (sortKey.value !== key) return '';
    return sortDir.value === 'asc' ? ' ▲' : ' ▼';
}

async function onFlyTo(uid: string): Promise<void> {
    status.value = '';
    statusError.value = false;
    const found = await flyToFeature(uid);
    if (!found) {
        statusError.value = true;
        status.value = 'Feature is not on the map yet — try Refresh map objects in Segmentation.';
    }
}

function setSegments(map: SegmentMap): void {
    segmentMap.value = map;
    segments.value = Object.entries(map)
        .map(([uid, rec]) => ({ uid, callsign: rec.callsign || uid, undrawn: isUndrawn(rec) }))
        .sort((a, b) => compareCallsign(a.callsign, b.callsign));
}

async function loadAll(): Promise<void> {
    if (!activeMission.value) {
        consensus.value = null;
        segments.value = [];
        return;
    }
    loading.value = true;
    status.value = '';
    statusError.value = false;
    try {
        const loaded = await loadCasieFromMission(activeMission.value);
        incidentName.value = loaded.incidentName;
        contentHash.value = loaded.contentHash;
        setSegments(loaded.segments);
        try {
            const row = await loadRowSegmentsFromMission(activeMission.value);
            rowNumbers.value = Object.values(row.segments).map((r) => r.callsign);
        } catch {
            rowNumbers.value = [];
        }

        if (loaded.consensus) {
            for (const resp of loaded.consensus.respondents) {
                alignRespondentToSegments(resp, segmentUids.value);
            }
            consensus.value = loaded.consensus;
        } else {
            consensus.value = null;
        }
    } catch (err) {
        statusError.value = true;
        status.value = `Could not load consensus: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
        loading.value = false;
    }
}

function openSetup(): void {
    if (!requireActiveMission()) return;
    setupIncidentName.value = consensus.value?.incident_name || incidentName.value;
    setupFilename.value = consensus.value?.filename || incidentName.value;
    setupUseMyDocuments.value = consensus.value?.use_my_documents ?? false;
    setupRespondentCount.value = consensus.value?.respondents.length || 3;
    showSetup.value = true;
}

async function persist(next: InitialConsensusState, incidentNameOverride?: string): Promise<void> {
    if (!activeMission.value) return;
    saving.value = true;
    status.value = '';
    statusError.value = false;
    try {
        contentHash.value = await saveCasieToMission(activeMission.value, next, {
            incidentName: incidentNameOverride,
            contentHash: contentHash.value,
        });
        if (incidentNameOverride && incidentNameOverride.trim()) {
            incidentName.value = incidentNameOverride.trim();
        }
        consensus.value = next;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
        throw err;
    } finally {
        saving.value = false;
    }
}

/** Declare the segments the setup asked for (#29) before the consensus uses them. */
async function declareFromSetup(count: number): Promise<void> {
    if (count <= 0 || !activeMission.value) return;
    const names = freeSegmentNames([...Object.values(segmentMap.value).map((s) => s.callsign), ...rowNumbers.value], count);
    const { segments: next } = declareSegments(segmentMap.value, names);
    saving.value = true;
    try {
        contentHash.value = await saveSegmentsToMission(activeMission.value, next, contentHash.value);
        setSegments(next);
    } finally {
        saving.value = false;
    }
}

async function onSetupAccept(result: SetupResult): Promise<void> {
    try {
        await declareFromSetup(result.declareCount);
    } catch (err) {
        statusError.value = true;
        status.value = `Could not declare segments: ${err instanceof Error ? err.message : String(err)}`;
        return;
    }
    const existing = consensus.value;
    let next: InitialConsensusState;
    if (existing) {
        next = {
            ...existing,
            incident_name: result.incidentName,
            filename: result.filename,
            use_my_documents: result.useMyDocuments,
            respondents: resizeRespondents(
                existing.respondents,
                result.respondentCount,
                segmentUids.value,
            ),
        };
        for (const resp of next.respondents) alignRespondentToSegments(resp, segmentUids.value);
    } else {
        next = defaultConsensusState(
            result.incidentName,
            segmentUids.value,
            result.respondentCount,
        );
        next.filename = result.filename;
        next.use_my_documents = result.useMyDocuments;
    }
    try {
        await persist(next, result.incidentName);
        showSetup.value = false;
        view.value = 'table';
    } catch {
        // status already reflects the error; keep the modal open.
    }
}

function onSetupCancel(): void {
    showSetup.value = false;
    if (view.value !== 'table') view.value = 'card';
}

async function onUpdateRespondent(index: number, respondent: ConsensusRespondent): Promise<void> {
    if (!consensus.value) return;
    const respondents = consensus.value.respondents.slice();
    respondents[index] = respondent;
    const next: InitialConsensusState = { ...consensus.value, respondents };
    try {
        await persist(next);
    } catch {
        // status already reflects the error.
    }
}

async function onTableAccept(): Promise<void> {
    if (!consensus.value) return;
    const next: InitialConsensusState = { ...consensus.value, accepted: true };
    try {
        await persist(next);
        status.value = 'Consensus saved.';
        statusError.value = false;
        view.value = 'card';
    } catch {
        // status already reflects the error.
    }
}

function onTableCancel(): void {
    view.value = 'card';
    void loadAll();
}

function onGenerateWc3(): void {
    if (!consensus.value?.accepted || !segments.value.length) return;
    status.value = '';
    statusError.value = false;
    try {
        const ordered = [...segments.value].sort((a, b) =>
            compareCallsign(a.callsign, b.callsign),
        );
        const zipName = downloadWc3Zip(consensus.value, ordered);
        status.value = `Downloaded ${zipName}.`;
    } catch (err) {
        statusError.value = true;
        status.value = `Could not generate WC3 files: ${err instanceof Error ? err.message : String(err)}`;
    }
}

watch(activeMission, () => {
    view.value = 'card';
    showSetup.value = false;
    void loadAll();
});

onMounted(() => {
    void loadAll();
});
</script>
