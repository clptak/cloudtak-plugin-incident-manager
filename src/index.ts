import type { App } from 'vue';
import { defineAsyncComponent, defineComponent, h, markRaw, onMounted } from 'vue';
import type { PluginAPI, PluginInstance, PluginStatic } from './host/types.ts';
import { useAppStore } from './host/app-store.ts';
import { IconTarget } from '@tabler/icons-vue';
import MenuTemplate from './lib/MenuTemplate.vue';
import {
    bindFloatMinimize,
    cleanupFloatMinimize,
    openDesktopPane,
} from './lib/floatMinimize.ts';
import { bindPopout, closePopout } from './lib/popout.ts';
import { loadAgencySettings } from './lib/agencySettings.ts';

const IncidentManagerFloatShell = defineAsyncComponent(
    () => import('./components/IncidentManagerFloatShell.vue')
);
const IncidentManagerPane = defineAsyncComponent(
    () => import('./components/IncidentManagerPane.vue')
);

export const ROUTE_NAME = 'home-menu-incident-manager';

export default class IncidentManagerPlugin implements PluginInstance {
    constructor(private api: PluginAPI) {}

    static async install(_app: App, api: PluginAPI): Promise<PluginInstance> {
        return new IncidentManagerPlugin(api);
    }

    async enable(): Promise<void> {
        const api = this.api;

        bindPopout(api);
        await loadAgencySettings(api);

        bindFloatMinimize({
            api,
            shell: IncidentManagerFloatShell as unknown as HostFloatComponent,
        });

        this.api.routes.add({
            path: 'incident-manager',
            name: ROUTE_NAME,
            component: defineComponent({
                name: 'IncidentManagerEntry',
                setup() {
                    const appStore = useAppStore(api.pinia);
                    onMounted(() => {
                        if (!appStore.isMobileDetected) {
                            openDesktopPane();
                            void api.router.replace({ name: 'home' });
                        }
                    });
                    return () => {
                        if (appStore.isMobileDetected) {
                            return h(MenuTemplate, { name: 'Incident Manager' }, {
                                header: () => [
                                    h(IconTarget, { size: 22, stroke: '1.5', class: 'flex-shrink-0' }),
                                    h('span', { class: 'fw-semibold ms-2' }, 'Incident Manager'),
                                ],
                                default: () => h(IncidentManagerPane),
                            });
                        }
                        return null;
                    };
                },
            }),
        }, 'home-menu');

        this.api.menu.add({
            key: 'incident-manager',
            label: 'Incident Manager',
            route: ROUTE_NAME,
            tooltip: 'SAR Incident Manager',
            description: 'Create/open missions, logger, dashboard',
            icon: markRaw(IconTarget) as unknown as MenuItemIconType,
        } as MenuItemConfig);
    }

    async disable(): Promise<void> {
        this.api.menu.remove('incident-manager');
        closePopout();
        cleanupFloatMinimize();
        if (this.api.router.hasRoute(ROUTE_NAME)) {
            this.api.router.removeRoute(ROUTE_NAME);
        }
    }
}

type MenuItemIconType = NonNullable<Parameters<PluginAPI['menu']['add']>[0]['icon']>;
type MenuItemConfig = Parameters<PluginAPI['menu']['add']>[0];
type HostFloatComponent = Parameters<PluginAPI['float']['add']>[0]['component'];

export const _typecheck = IncidentManagerPlugin as unknown as PluginStatic;
