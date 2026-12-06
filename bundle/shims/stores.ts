/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Stand-ins for the CloudTAK Pinia stores (private registry) and pinia itself. */
import { defineComponent, h, markRaw } from 'vue';
import { getApi, store } from './context.ts';
import PopoutPaneAction from '../../src/components/PopoutPaneAction.vue';
import MinimizePaneAction from '../../src/components/MinimizePaneAction.vue';

export const useMapStore = () => store('cloudtak');
export const useAppStore = () => store('cloudtak-app');
export const getActivePinia = () => getApi().pinia;

const PaneActions = markRaw(defineComponent({
    name: 'IncidentManagerPaneActions',
    setup: () => () => h('div', { class: 'd-flex align-items-center' }, [h(PopoutPaneAction), h(MinimizePaneAction)]),
}));

/**
 * Float panes go through api.float. Only reading a pane's position and size
 * still needs the private float store.
 */
export const useFloatStore = () => ({
    get panes(): Map<string, any> {
        try {
            return store('float').panes;
        } catch {
            return new Map();
        }
    },
    add(opts: { uid: string; name?: string; component: any; width?: number; height?: number; x?: number; y?: number }) {
        return getApi().float.add({
            ...opts,
            actions: opts.uid === 'incident-manager' ? PaneActions : undefined,
            props: { uid: opts.uid },
        });
    },
});
