/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Stand-in for @capacitor/preferences: the app's own plugin object. */
export const Preferences = {
    get(opts: { key: string }): Promise<{ value: string | null }> {
        return (globalThis as any).Capacitor.Plugins.Preferences.get(opts);
    },
};
