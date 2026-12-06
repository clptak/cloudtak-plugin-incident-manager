/**
 * Entry of the experimental runtime bundle (#59). The web build keeps using ../index.ts.
 */
import type { App } from 'vue';
import type { PluginAPI, PluginInstance } from '../../../plugin.ts';
import IncidentManagerPlugin, { ROUTE_NAME } from '../src/index.ts';
import { initContext } from './shims/context.ts';
import { refreshOverlays } from './shims/overlay.ts';

export default class IncidentManagerBundle {
    static async install(app: App, api: PluginAPI): Promise<PluginInstance> {
        // A web build with the plugin compiled in must not register it a second time.
        if (api.router.hasRoute(ROUTE_NAME)) {
            console.warn('Incident Manager is already built into this CloudTAK; the bundle does nothing.');
            return { async enable() {}, async disable() {} };
        }
        await initContext(api);
        const inner = await IncidentManagerPlugin.install(app, api);
        return {
            async enable() {
                await refreshOverlays();
                await inner.enable();
            },
            async disable() {
                await inner.disable();
            },
        };
    }
}
