<template>
    <div
        class='modal modal-blur incident-modal show d-block'
        tabindex='-1'
        role='dialog'
        aria-label='What if scenario'
        @click.self='emit("cancel")'
        @keydown.esc='emit("cancel")'
    >
        <div
            class='modal-dialog modal-dialog-centered modal-dialog-scrollable'
            role='document'
        >
            <form
                class='modal-content'
                @submit.prevent='onAccept'
            >
                <div class='modal-header'>
                    <h5 class='modal-title'>
                        CASIE - What if?
                    </h5>
                    <button
                        type='button'
                        class='btn-close'
                        aria-label='Close'
                        @click='emit("cancel")'
                    />
                </div>
                <div class='modal-body'>
                    <table class='table table-sm table-bordered align-middle mb-2'>
                        <thead>
                            <tr>
                                <th colspan='2'>
                                    <input
                                        v-model='scenarioName'
                                        type='text'
                                        class='form-control form-control-sm'
                                        placeholder='Scenario name'
                                        aria-label='Scenario name'
                                    >
                                </th>
                            </tr>
                            <tr>
                                <th class='text-end'>
                                    Fork after
                                </th>
                                <th>
                                    <select
                                        v-model.number='fork'
                                        class='form-select form-select-sm'
                                        aria-label='Fork after'
                                    >
                                        <option :value='0'>
                                            Initial Consensus (OP-0)
                                        </option>
                                        <option
                                            v-for='n in opNumbers'
                                            :key='n'
                                            :value='n'
                                        >
                                            OP{{ n }}
                                        </option>
                                    </select>
                                </th>
                            </tr>
                            <tr>
                                <th class='text-end'>
                                    Segment
                                </th>
                                <th>POD % in OP{{ fork + 1 }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for='seg in segments'
                                :key='seg.uid'
                            >
                                <td class='text-end'>
                                    Seg. {{ seg.label }}
                                </td>
                                <td>
                                    <input
                                        v-model='pods[seg.uid]'
                                        type='number'
                                        min='0'
                                        max='100'
                                        step='any'
                                        class='form-control form-control-sm text-end'
                                        :aria-label='`POD for segment ${seg.label}`'
                                    >
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <div class='form-text'>
                        Leave a segment blank if it would not be searched.
                    </div>
                    <div
                        v-if='spansPeriods'
                        class='form-text text-warning'
                    >
                        This scenario has searches in more than one period. Accept puts them all in OP{{ fork + 1 }},
                        one per segment.
                    </div>
                </div>
                <div class='modal-footer justify-content-start'>
                    <button
                        type='submit'
                        class='btn btn-primary'
                        :disabled='!records.length'
                    >
                        Accept
                    </button>
                    <button
                        type='button'
                        class='btn btn-secondary'
                        @click='emit("cancel")'
                    >
                        Cancel
                    </button>
                </div>
            </form>
        </div>
    </div>
    <div class='modal-backdrop fade show' />
</template>

<script setup lang='ts'>
import { computed, reactive, ref } from 'vue';
import type { DebriefRecord } from '../../domain/entities.ts';
import type { Scenario } from '../../domain/history.ts';
import { hypotheticalsFromPods, podsFromHypotheticals } from '../../lib/whatIf.ts';

const props = defineProps<{
    scenario: Scenario;
    /** Operational periods with real debriefs, to fork after. */
    opNumbers: number[];
    segments: { uid: string; label: string }[];
}>();

const emit = defineEmits<{
    accept: [scenario: Scenario];
    cancel: [];
}>();

const scenarioName = ref(props.scenario.name);
// A new scenario looks at the period after the last debriefed one.
const fork = ref(props.scenario.hypotheticals.length ? props.scenario.throughOp : props.opNumbers.at(-1) ?? 0);
/** Saved with the old row form: Accept moves everything into one period. */
const spansPeriods = props.scenario.hypotheticals.some((r) => r.opNumber !== props.scenario.throughOp + 1);
const pods = reactive(podsFromHypotheticals(props.scenario.hypotheticals));

/** Only segments still in the search; a saved scenario may name others. */
const records = computed<DebriefRecord[]>(() => {
    const listed = new Set(props.segments.map((s) => s.uid));
    return hypotheticalsFromPods(pods, fork.value + 1).filter((r) => listed.has(r.segmentUid));
});

function onAccept(): void {
    if (!records.value.length) return;
    emit('accept', { name: scenarioName.value, throughOp: fork.value, hypotheticals: records.value });
}
</script>
