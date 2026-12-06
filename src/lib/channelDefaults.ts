/** Pre-selecting the configured default channels on Create Mission. */

export interface ChannelLike {
    name: string;
    active: boolean;
    direction: string[];
}

/**
 * The defaults this user can pick in an IN, active-only GroupSelect, in the
 * configured order. A channel the user lacks would be invisible in the picker
 * yet still sent with the mission, so it is dropped.
 */
export function availableDefaults(defaults: readonly string[], channels: readonly ChannelLike[]): string[] {
    const usable = new Set(
        channels
            .filter((channel) => channel.active && channel.direction.includes('IN'))
            .map((channel) => channel.name),
    );
    return defaults.filter((name, index) => usable.has(name) && defaults.indexOf(name) === index);
}

/** One row of CloudTAK's /api/marti/group: a channel in a single direction. */
export interface GroupRow {
    name: string;
    active: boolean;
    direction: string;
}

/** The server's rows (one per direction) folded into one entry per channel. */
export function mergeGroups(rows: readonly GroupRow[]): ChannelLike[] {
    const byName = new Map<string, ChannelLike>();
    for (const row of rows) {
        const found = byName.get(row.name);
        if (!found) {
            byName.set(row.name, { name: row.name, active: row.active, direction: [row.direction] });
        } else if (!found.direction.includes(row.direction)) {
            found.direction.push(row.direction);
        }
    }
    return [...byName.values()];
}
