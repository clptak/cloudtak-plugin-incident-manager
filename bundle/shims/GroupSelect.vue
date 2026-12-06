<!-- Copy of CloudTAK components/CloudTAK/util/GroupSelect.vue (AGPL-3.0), reduced to the props used here. -->
<template>
    <div>
        <div class='py-2'>
            <TablerInput
                v-model='filter'
                icon='search'
                placeholder='Filter Channels...'
            />
        </div>
        <TablerLoading
            v-if='loading'
            desc='Loading Channels'
        />
        <TablerNone
            v-else-if='!filtered.length'
            :compact='true'
            label='No Groups'
            :create='false'
        />
        <div
            v-else
            style='max-height: 20vh;'
            class='my-2 mx-2 overflow-auto'
        >
            <div
                v-for='group in filtered'
                :key='`${group.name}-${group.direction}`'
                class='col-12 cursor-pointer'
                @click='toggle(group.name)'
            >
                <IconCircleFilled
                    v-if='selected.has(group.name)'
                    :size='32'
                    stroke='1'
                />
                <IconCircle
                    v-else
                    :size='32'
                    stroke='1'
                />
                <span
                    class='mx-2'
                    v-text='group.name'
                />
            </div>
        </div>
    </div>
</template>

<script setup lang='ts'>
/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
import { computed, onMounted, ref } from 'vue';
import { TablerInput, TablerLoading, TablerNone } from '@tak-ps/vue-tabler';
import { IconCircle, IconCircleFilled } from '@tabler/icons-vue';
import { useMapStore } from './stores.ts';

const props = defineProps<{ active?: boolean; direction?: string; modelValue: string[] }>();
const emit = defineEmits(['update:modelValue']);

const filter = ref('');
const loading = ref(true);
const selected = ref(new Set<string>(props.modelValue));
const groups = ref<any[]>([]);
const filtered = computed(() => groups.value.filter((g) => g.name.toLowerCase().includes(filter.value.toLowerCase())));

onMounted(async () => {
    try {
        groups.value = (await useMapStore().worker.profile.loadChannels())
            .filter((g: any) => (props.active ? g.active : true))
            .filter((g: any) => (props.direction ? g.direction.includes(props.direction) : true));
    } finally {
        loading.value = false;
    }
});

function toggle(name: string): void {
    if (!selected.value.delete(name)) selected.value.add(name);
    emit('update:modelValue', Array.from(selected.value));
}
</script>
