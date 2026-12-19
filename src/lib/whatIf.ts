/** The What If popup's one POD box per segment, and the scenario records behind it (#74). */
import type { DebriefRecord } from '../domain/entities.ts';

/** Boxes left blank (or zero) mean "not searched". PODs are capped at 100. */
export function hypotheticalsFromPods(pods: Readonly<Record<string, number | string>>, opNumber: number): DebriefRecord[] {
    return Object.entries(pods).flatMap(([segmentUid, value]) => {
        const pod = Number(value);
        return value !== '' && Number.isFinite(pod) && pod > 0
            ? [{ opNumber, segmentUid, pod: Math.min(100, pod) }]
            : [];
    });
}

export function podsFromHypotheticals(records: readonly DebriefRecord[]): Record<string, number | string> {
    return Object.fromEntries(records.flatMap((r) => (r.pod === undefined ? [] : [[r.segmentUid, r.pod]])));
}
