<template>
    <div
        class='btn-group btn-group-sm'
        role='group'
        :aria-label='label'
    >
        <button
            v-for='side in SIDES'
            :key='side'
            type='button'
            class='btn'
            :class='dataSyncBtn(side, modelValue !== side)'
            :aria-pressed='modelValue === side'
            :disabled='disabled || (side === "mgmt" && !mgmtAvailable)'
            :title='titleFor(side)'
            @click='emit("update:modelValue", side)'
        >
            {{ DATASYNC_LABEL[side] }}
        </button>
    </div>
</template>

<script setup lang='ts'>
/**
 * FIELD | MGMT destination choice (#77), styled like the Lost Person
 * Behavior ring buttons: the chosen side is solid, the other outlined.
 */
import { DATASYNC_LABEL, dataSyncBtn, type DataSyncSide } from '../lib/dataSyncStyle.ts';

const SIDES: DataSyncSide[] = ['field', 'mgmt'];

const props = withDefaults(defineProps<{
    modelValue: DataSyncSide;
    mgmtAvailable: boolean;
    disabled?: boolean;
    label?: string;
}>(), {
    disabled: false,
    label: 'Send to',
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: DataSyncSide): void;
}>();

function titleFor(side: DataSyncSide): string {
    if (side === 'field') return 'The incident DataSync field teams see';
    return props.mgmtAvailable
        ? 'The sworn-only planning DataSync'
        : 'This incident has no MGMT DataSync';
}
</script>
