/** Stand-in for CloudTAK database.ts: a bundle cannot write the app's database. */
export const db = {
    subscription_layer: {
        /** Skipped: a new folder shows after the DataSync is refreshed. */
        async put(): Promise<void> {},
    },
};
