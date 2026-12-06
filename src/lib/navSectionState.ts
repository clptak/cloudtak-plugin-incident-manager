/**
 * Which left-nav sections are expanded (#48). Every incident starts with only
 * Initial Response open; the sections the user opens or closes by their header
 * are remembered for that incident, in localStorage. A section opened only
 * because the current screen is inside it is not remembered.
 */

export const NAV_SECTIONS_STORAGE_KEY = 'incident-manager:nav-sections-by-incident';

/** Oldest incidents are forgotten past this, so storage stays small. */
export const MAX_REMEMBERED_INCIDENTS = 100;

/** The user's header clicks for one incident: section key -> expanded. */
export type SectionChoices = Record<string, boolean>;

/** Layouts by incident id ('' while no incident is open), oldest first. */
type SavedLayouts = [string, SectionChoices][];

/** Initial Response open, then the user's choices, then the current screen's section. */
export function sectionExpandedState(
    sectionKeys: readonly string[],
    choices: SectionChoices,
    openedForScreen: readonly string[],
): Record<string, boolean> {
    return Object.fromEntries(sectionKeys.map((key) => [
        key,
        openedForScreen.includes(key) || (choices[key] ?? key === 'h-initial'),
    ]));
}

/** Saved layouts; anything malformed is dropped. */
export function parseLayouts(raw: string | null): SavedLayouts {
    if (!raw) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.flatMap((entry: unknown): SavedLayouts => {
            if (!Array.isArray(entry)) return [];
            const [id, saved] = entry as unknown[];
            if (typeof id !== 'string' || !saved || typeof saved !== 'object') return [];
            const choices = Object.fromEntries(
                Object.entries(saved).filter((pair): pair is [string, boolean] => typeof pair[1] === 'boolean'),
            );
            return [[id, choices]];
        });
    } catch {
        return [];
    }
}

export function choicesFor(layouts: SavedLayouts, incidentId: string): SectionChoices {
    return layouts.find(([id]) => id === incidentId)?.[1] ?? {};
}

/** The layouts with this incident's choices replaced and moved to newest. */
export function withChoices(layouts: SavedLayouts, incidentId: string, choices: SectionChoices): SavedLayouts {
    const others = layouts.filter(([id]) => id !== incidentId);
    return [...others, [incidentId, choices] as SavedLayouts[number]].slice(-MAX_REMEMBERED_INCIDENTS);
}

function readLayouts(): SavedLayouts {
    try {
        return parseLayouts(localStorage.getItem(NAV_SECTIONS_STORAGE_KEY));
    } catch {
        return [];
    }
}

export function loadSectionChoices(incidentId: string): SectionChoices {
    return choicesFor(readLayouts(), incidentId);
}

export function saveSectionChoices(incidentId: string, choices: SectionChoices): void {
    try {
        localStorage.setItem(NAV_SECTIONS_STORAGE_KEY, JSON.stringify(withChoices(readLayouts(), incidentId, choices)));
    } catch {
        // ignore quota / private-mode errors
    }
}
