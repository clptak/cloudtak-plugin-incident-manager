/** Stand-in for CloudTAK base/cot.ts: only carries the feature to the Subscription stand-in. */
export const OriginMode = { MISSION: 'Mission' } as const;

export default class COT {
    static async load(feature: unknown): Promise<{ feature: unknown }> {
        return { feature };
    }
}
