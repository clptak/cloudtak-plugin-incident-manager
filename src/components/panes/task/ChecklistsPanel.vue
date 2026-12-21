<template>
    <TablerBorder
        class='cloudtak-accent text-white mb-3'
        :fill-height='false'
        :shadow='false'
        gap='sm'
    >
        <template #label>
            <p class='text-uppercase text-white-50 small mb-0'>
                Checklists
            </p>
        </template>

        <p
            v-if='!activeMission'
            class='text-muted small mb-0'
        >
            Open an incident to use its checklists.
        </p>

        <template v-else-if='!open'>
            <p class='small mb-2'>
                Each question has a checkbox, the time it was checked and an answer box.
                Runs are saved on the incident, so anyone on it can see them.
            </p>

            <div class='d-flex align-items-center gap-2 mb-1'>
                <span class='fw-bold small'>Start a checklist</span>
                <button
                    class='btn btn-link btn-sm p-0 small'
                    :disabled='loading'
                    title='Look again for checklists in the template library and for saved runs'
                    @click='refresh'
                >
                    Refresh
                </button>
            </div>
            <div
                v-if='loading'
                class='small text-muted mb-2'
            >
                <span class='spinner-border spinner-border-sm me-1' />
                Looking for checklists…
            </div>
            <div
                v-else-if='available.length'
                class='mb-2'
            >
                <div
                    v-for='group in availableGroups'
                    :key='group.category'
                >
                    <div
                        v-if='showAvailableHeadings'
                        class='text-uppercase text-white-50 small mt-2 mb-1'
                    >
                        {{ group.category }}
                    </div>
                    <ul class='list-unstyled small mb-1'>
                        <li
                            v-for='f in group.items'
                            :key='f.ref'
                            class='mb-1'
                        >
                            {{ checklistLabel(f, allChecklists) }}
                            <button
                                class='btn btn-outline-primary btn-sm ms-2 py-0'
                                :disabled='busy'
                                @click='onStartFromLibrary(f)'
                            >
                                Start
                            </button>
                        </li>
                    </ul>
                </div>
            </div>
            <p
                v-else
                class='small text-muted mb-2'
            >
                No checklists are set for this incident type. Add Markdown files to the template
                library, then pick which ones each incident type offers under
                Settings → Incident Types.
            </p>
            <button
                class='btn btn-outline-secondary btn-sm mb-3'
                :disabled='busy'
                @click='fileInput?.click()'
            >
                Start from a file…
            </button>
            <input
                ref='fileInput'
                type='file'
                accept='.md,text/markdown,text/plain'
                class='d-none'
                @change='onFileChosen'
            >

            <div class='fw-bold small mb-1'>
                Saved on this incident
            </div>
            <p
                v-if='!runs.length'
                class='small text-muted mb-0'
            >
                None yet.
            </p>
            <div v-else>
                <div
                    v-for='group in runGroups'
                    :key='group.category'
                >
                    <div
                        v-if='showRunHeadings'
                        class='text-uppercase text-white-50 small mt-2 mb-1'
                    >
                        {{ group.category }}
                    </div>
                    <ul class='list-unstyled small mb-1'>
                        <li
                            v-for='r in group.items'
                            :key='r.id'
                            class='mb-1'
                        >
                            <button
                                class='btn btn-link btn-sm p-0'
                                @click='open = r'
                            >
                                {{ r.title }}{{ r.label ? ` — ${r.label}` : '' }}
                            </button>
                            <span class='text-muted ms-2'>
                                {{ r.kind === 'action' ? 'Action' : 'Investigative' }}{{ r.role ? `, ${r.role}` : '' }} ·
                                {{ progressText(r) }}, started {{ when(r.startedAt) }}
                            </span>
                        </li>
                    </ul>
                </div>
            </div>
        </template>

        <template v-else>
            <div class='d-flex flex-wrap align-items-center gap-2 mb-2'>
                <TablerIconButton
                    title='Back'
                    @click='onBack'
                >
                    <IconCircleArrowLeft
                        :size='28'
                        stroke='1'
                    />
                </TablerIconButton>
                <h5 class='mb-0'>
                    {{ open.title }}
                </h5>
                <span
                    class='badge'
                    :class='open.kind === "action" ? "bg-primary-lt text-primary" : "bg-secondary-lt"'
                >{{ open.kind === 'action' ? 'Action' : 'Investigative' }}</span>
                <span
                    v-if='open.role'
                    class='badge bg-secondary-lt'
                >{{ open.role }}</span>
                <span
                    v-if='open.category'
                    class='badge bg-secondary-lt'
                >{{ open.category }}</span>
                <span class='text-muted small'>{{ progressText(open) }}</span>
                <input
                    v-model='open.label'
                    type='text'
                    class='form-control form-control-sm w-auto'
                    placeholder='Label, e.g. the caller'
                    aria-label='Label for this run'
                    maxlength='80'
                    @input='dirty = true'
                >
                <div class='ms-auto d-flex gap-2'>
                    <button
                        class='btn btn-sm'
                        :class='dataSyncBtn("mgmt")'
                        :disabled='busy || !dirty'
                        @click='onSave'
                    >
                        {{ busy ? 'Saving…' : dirty ? 'Save to MGMT DataSync' : 'Saved' }}
                    </button>
                </div>
            </div>

            <div
                v-for='section in open.sections'
                :key='section.title'
                class='mb-3'
            >
                <div class='text-uppercase text-white-50 small mb-1'>
                    {{ section.title }}
                </div>
                <!--
                    One line per item; the time sits beside the question, and the
                    answer box appears only once the item is ticked (#67).
                -->
                <div
                    v-for='item in section.items'
                    :key='item.id'
                    class='checklist-item py-1'
                >
                    <div class='d-flex flex-wrap align-items-center gap-2'>
                        <label class='form-check mb-0 flex-grow-1'>
                            <input
                                type='checkbox'
                                class='form-check-input'
                                :checked='item.checked'
                                @change='onTick(item.id, ($event.target as HTMLInputElement).checked)'
                            >
                            <span class='form-check-label'>{{ item.text }}</span>
                        </label>
                        <template v-if='item.checked'>
                            <input
                                type='datetime-local'
                                class='form-control form-control-sm w-auto'
                                :value='toLocalInput(item.checkedAt)'
                                :aria-label='`Time checked: ${item.text}`'
                                @change='onTime(item.id, ($event.target as HTMLInputElement).value)'
                            >
                            <span
                                v-if='item.checkedBy'
                                class='text-muted small'
                            >{{ item.checkedBy }}</span>
                        </template>
                    </div>
                    <div
                        v-if='item.checked'
                        class='mt-1 ms-4'
                    >
                        <select
                            v-if='item.kind === "choice"'
                            class='form-select form-select-sm w-auto'
                            :value='item.answer'
                            :aria-label='`Answer: ${item.text}`'
                            @change='onAnswer(item.id, ($event.target as HTMLSelectElement).value)'
                        >
                            <option value='' />
                            <option
                                v-for='c in item.choices'
                                :key='c'
                                :value='c'
                            >
                                {{ c }}
                            </option>
                        </select>
                        <input
                            v-else
                            :type='item.kind === "number" ? "number" : "text"'
                            class='form-control form-control-sm'
                            :value='item.answer'
                            :placeholder='open.kind === "action" ? "Result / notes" : "Answer / notes"'
                            :aria-label='`Answer: ${item.text}`'
                            @input='onAnswer(item.id, ($event.target as HTMLInputElement).value)'
                        >
                    </div>
                </div>
            </div>

            <!-- Same controls again, so a long checklist needs no scrolling back up. -->
            <div class='d-flex align-items-center gap-2 mt-2'>
                <TablerIconButton
                    title='Back'
                    @click='onBack'
                >
                    <IconCircleArrowLeft
                        :size='28'
                        stroke='1'
                    />
                </TablerIconButton>
                <button
                    class='btn btn-sm ms-auto'
                    :class='dataSyncBtn("mgmt")'
                    :disabled='busy || !dirty'
                    @click='onSave'
                >
                    {{ busy ? 'Saving…' : dirty ? 'Save to MGMT DataSync' : 'Saved' }}
                </button>
            </div>
        </template>

        <p
            v-if='notice'
            class='small text-success mt-2 mb-0'
        >
            {{ notice }}
        </p>
        <p
            v-if='error'
            class='small text-danger mt-2 mb-0'
        >
            {{ error }}
        </p>
        <ul
            v-if='warnings.length'
            class='small text-warning mt-2 mb-0'
        >
            <li
                v-for='w in warnings'
                :key='w'
            >
                {{ w }}
            </li>
        </ul>
    </TablerBorder>
</template>

<script setup lang='ts'>
import { dataSyncBtn } from '../../../lib/dataSyncStyle.ts';
import { computed, onActivated, onMounted, ref, watch } from 'vue';
import { TablerBorder, TablerIconButton } from '@tak-ps/vue-tabler';
import { IconCircleArrowLeft } from '@tabler/icons-vue';
import { useIncident } from '../../../composables/useIncident.ts';
import { incidentTypeFor } from '../../../composables/usePluginSettings.ts';
import { useMapStore } from '../../../host/map-store.ts';
import { groupByCategory, parseChecklist, type Checklist } from '../../../lib/checklistMarkdown.ts';
import {
    runProgress,
    markLogged,
    setAnswer,
    setChecked,
    setCheckedAt,
    startRun,
    type ChecklistRun,
} from '../../../lib/checklistRun.ts';
import { buildChecklistLog, pendingLogItems } from '../../../lib/checklistLog.ts';
import { loadChecklistRuns, logChecklistItems, saveChecklistRun } from '../../../lib/checklistRunStore.ts';
import { fromLocalInput, toLocalInput } from '../../../lib/ics204a.ts';
import {
    checklistLabel,
    libraryChecklists,
    resolveChecklistRefs,
    type LibraryChecklist,
} from '../../../lib/templateLibrary.ts';
import { loadTemplateLibraries, readLibraryTemplate } from '../../../lib/templateLibraryStore.ts';

const { activeMission } = useIncident();
const mapStore = useMapStore();

const loading = ref(false);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const warnings = ref<string[]>([]);
const dirty = ref(false);
const runs = ref<ChecklistRun[]>([]);
const open = ref<ChecklistRun | null>(null);
/** Checklists in every template library on the user's channels. */
const allChecklists = ref<LibraryChecklist[]>([]);
const fileInput = ref<HTMLInputElement | null>(null);
/** Category of each library checklist, read from its header (#66). Checklist ref -> category. */
const fileCategories = ref<Record<string, string>>({});

/** The library checklists this incident's type offers (set in Settings), from whichever library holds them. */
const available = computed(() => resolveChecklistRefs(
    incidentTypeFor(activeMission.value?.incidentType).checklists ?? [],
    allChecklists.value,
));

/*
 * Grouped under category headings (#66). Headings show only when at least one
 * checklist has a category, so a library without any looks as before.
 */
const availableGroups = computed(() => groupByCategory(available.value, (f) => fileCategories.value[f.ref] ?? ''));
const showAvailableHeadings = computed(() => available.value.some((f) => fileCategories.value[f.ref]));
const runGroups = computed(() => groupByCategory(runs.value, (r) => r.category));
const showRunHeadings = computed(() => runs.value.some((r) => r.category));

/** Read the offered checklists' headers for their categories. A file that fails is listed under Other. */
async function loadCategories(): Promise<void> {
    const found: Record<string, string> = {};
    await Promise.all(available.value.map(async (f) => {
        try {
            const parsed = parseChecklist(await readLibraryTemplate(f.file), f.file.title);
            found[f.ref] = 'checklist' in parsed ? parsed.checklist.category : '';
        } catch {
            found[f.ref] = '';
        }
    }));
    fileCategories.value = found;
}

function when(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function progressText(run: ChecklistRun): string {
    const { done, total } = runProgress(run);
    return `${done} of ${total} checked`;
}

function newId(): string {
    return globalThis.crypto?.randomUUID?.() ?? `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function whoAmI(): Promise<string> {
    try {
        return String(await mapStore.worker.username ?? '');
    } catch {
        return '';
    }
}

/** Reload the saved runs and the libraries' checklists. Never touches an open run. */
async function refresh(): Promise<void> {
    const mission = activeMission.value;
    if (loading.value) return;
    error.value = '';
    if (!mission) {
        runs.value = [];
        allChecklists.value = [];
        fileCategories.value = {};
        return;
    }
    loading.value = true;
    try {
        runs.value = await loadChecklistRuns(mission);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
    try {
        const { listings, errors } = await loadTemplateLibraries();
        allChecklists.value = libraryChecklists(listings);
        await loadCategories();
        if (errors.length) error.value ||= `Could not read a template library: ${errors.join('; ')}`;
    } catch (err) {
        // Keep what was listed before; "Start from a file" still works.
        error.value ||= `Could not read the template libraries: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
        loading.value = false;
    }
}

async function begin(checklist: Checklist, warn: string[]): Promise<void> {
    warnings.value = warn;
    const label = window.prompt('Label for this run (optional), for example the caller', '') ?? '';
    open.value = startRun(checklist, { id: newId(), now: new Date().toISOString(), by: await whoAmI(), label });
    dirty.value = true;
    notice.value = '';
}

async function onStartFromLibrary(item: LibraryChecklist): Promise<void> {
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const parsed = parseChecklist(await readLibraryTemplate(item.file), item.file.title);
        if ('error' in parsed) {
            error.value = parsed.error;
            return;
        }
        await begin(parsed.checklist, parsed.warnings);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

async function onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    error.value = ''; notice.value = '';
    const parsed = parseChecklist(await file.text(), file.name.replace(/\.md$/i, '').replace(/_/g, ' '));
    if ('error' in parsed) {
        error.value = parsed.error;
        return;
    }
    await begin(parsed.checklist, parsed.warnings);
}

function change(next: ChecklistRun): void {
    open.value = next;
    dirty.value = true;
}

async function onTick(itemId: string, checked: boolean): Promise<void> {
    if (!open.value) return;
    change(setChecked(open.value, itemId, checked, new Date().toISOString(), await whoAmI()));
}

function onAnswer(itemId: string, value: string): void {
    if (open.value) change(setAnswer(open.value, itemId, value, new Date().toISOString()));
}

function onTime(itemId: string, local: string): void {
    const iso = fromLocalInput(local);
    if (open.value && iso) change(setCheckedAt(open.value, itemId, iso, new Date().toISOString()));
}

async function onSave(): Promise<void> {
    const mission = activeMission.value;
    if (!mission || !open.value) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        let run = open.value;
        // One log entry per save, listing items checked since the last one,
        // so they show on the Dashboard. Logged before saving: a failed save
        // can repeat an entry, but an item is never left out.
        const pending = pendingLogItems(run);
        const log = buildChecklistLog(run, pending, (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (log) {
            await logChecklistItems(mission, log);
            run = markLogged(run, pending.map((i) => i.id), new Date().toISOString());
        }
        await saveChecklistRun(mission, run);
        open.value = run;
        dirty.value = false;
        notice.value = log
            ? `Saved to the MGMT DataSync, and ${pending.length} checked item${pending.length === 1 ? '' : 's'} added to its log.`
            : 'Saved to the MGMT DataSync.';
        runs.value = await loadChecklistRuns(mission);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

function onBack(): void {
    if (dirty.value && !window.confirm('Leave without saving? Unsaved answers are lost.')) return;
    open.value = null;
    dirty.value = false;
    warnings.value = [];
    notice.value = '';
}

watch(() => activeMission.value?.guid, () => {
    open.value = null;
    dirty.value = false;
    runs.value = [];
    allChecklists.value = [];
    void refresh();
});
// Look again each time the Tasks screen is shown, including when it was kept
// alive while the user was elsewhere (Settings, adding a file to the library).
onMounted(refresh);
onActivated(refresh);
</script>

<style scoped>
.checklist-item + .checklist-item {
    border-top: 1px solid var(--cloudtak-inset-border, rgba(255, 255, 255, 0.1));
}
</style>
