<template>
    <div
        v-if='state.showing'
        class='alert alert-warning d-flex align-items-center gap-2 py-2 px-3 mb-1 small'
        role='status'
    >
        <span class='flex-fill'>
            <strong>Showing saved data</strong><template v-if='savedAt'> from {{ savedAt }}</template>.
            The server could not be reached, so it may be out of date. Saving is off until you reload.
        </span>
        <button
            type='button'
            class='btn btn-sm btn-warning'
            @click='emit("reload")'
        >
            Reload
        </button>
    </div>
</template>

<script setup lang='ts'>
/** The "not up to date" notice while saved copies are on screen (#61). */
import { computed, onBeforeUnmount, shallowRef } from 'vue';
import { onSavedState, savedState } from '../lib/savedData.ts';

const emit = defineEmits<{ (e: 'reload'): void }>();

const state = shallowRef(savedState());
onBeforeUnmount(onSavedState((next) => { state.value = next; }));

const savedAt = computed(() => (state.value.savedAt ? new Date(state.value.savedAt).toLocaleString() : ''));
</script>
