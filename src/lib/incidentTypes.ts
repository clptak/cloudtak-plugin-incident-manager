/**
 * Incident types an agency can configure (#53 part 1). Each type is a slug
 * (saved on the DataSync as `incidentType:<slug>`, so it never changes once
 * used), a label, an icon, and three switches for what the incident gets.
 * Pure module: kept apart from Vue so it can be tested.
 */

export const INCIDENT_TYPE_ICONS = [
    'search', 'lifebuoy', 'flag', 'fingerprint', 'flame', 'alert', 'dots',
    'shield', 'door', 'car', 'droplet', 'building', 'users', 'target',
] as const;

export type IncidentTypeIcon = typeof INCIDENT_TYPE_ICONS[number];

export interface IncidentTypeDef {
    /** Saved on DataSyncs; letters, digits and dashes. */
    slug: string;
    label: string;
    icon: IncidentTypeIcon;
    /** Search tools: urgency, scenarios, LPB, segmentation, consensus, CASIE, clues. */
    searchTools: boolean;
    /** Ask for a Subject Profile on Create. */
    subjectProfile: boolean;
    /** Add ICS 207 and 209 to the IAP. */
    extendedIcs: boolean;
    /**
     * Template library checklists offered on this type's incidents (#18):
     * "<library guid>/<file name>", or a bare file name, found in any library.
     */
    checklists?: string[];
}

export const MAX_TYPE_CHECKLISTS = 12;

/** Checklist references, trimmed, without repeats, capped. Room for a library guid before the file name. */
export function normalizeChecklistRefs(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const item of raw) {
        const name = typeof item === 'string' ? item.trim().slice(0, 200) : '';
        if (name && !out.includes(name)) out.push(name);
        if (out.length >= MAX_TYPE_CHECKLISTS) break;
    }
    return out;
}

export const MAX_INCIDENT_TYPES = 20;

/** The list shipped with the plugin, and the behaviour old incidents had. */
export const BUILTIN_INCIDENT_TYPES: readonly IncidentTypeDef[] = [
    { slug: 'search', label: 'Search', icon: 'search', searchTools: true, subjectProfile: true, extendedIcs: false },
    { slug: 'rescue', label: 'Rescue', icon: 'lifebuoy', searchTools: false, subjectProfile: true, extendedIcs: false },
    { slug: 'recovery', label: 'Recovery', icon: 'flag', searchTools: false, subjectProfile: true, extendedIcs: false },
    { slug: 'evidence', label: 'Evidence', icon: 'fingerprint', searchTools: false, subjectProfile: false, extendedIcs: false },
    { slug: 'wildland-fire', label: 'Wildland Fire', icon: 'flame', searchTools: false, subjectProfile: false, extendedIcs: true },
    { slug: 'disaster', label: 'Disaster', icon: 'alert', searchTools: false, subjectProfile: false, extendedIcs: true },
    { slug: 'other', label: 'Other', icon: 'dots', searchTools: false, subjectProfile: true, extendedIcs: false },
];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "wildland-fire" -> "Wildland Fire". */
export function labelFromSlug(slug: string): string {
    return slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

/** A new slug from a label, made unique against `taken`. */
export function slugForLabel(label: string, taken: Iterable<string>): string {
    const base = label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'type';
    const used = new Set(taken);
    if (!used.has(base)) return base;
    for (let n = 2; ; n++) {
        if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
    }
}

function isIcon(value: unknown): value is IncidentTypeIcon {
    return typeof value === 'string' && (INCIDENT_TYPE_ICONS as readonly string[]).includes(value);
}

/**
 * A clean list: valid slugs, labels trimmed, duplicate slugs dropped, capped.
 * Null when nothing usable is left (the built-in list applies).
 */
export function normalizeIncidentTypes(raw: unknown): IncidentTypeDef[] | null {
    if (!Array.isArray(raw)) return null;
    const out: IncidentTypeDef[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const slug = typeof rec.slug === 'string' ? rec.slug.trim().toLowerCase() : '';
        if (!SLUG_PATTERN.test(slug) || seen.has(slug)) continue;
        const label = typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim() : labelFromSlug(slug);
        seen.add(slug);
        const checklists = normalizeChecklistRefs(rec.checklists);
        out.push({
            slug,
            label,
            icon: isIcon(rec.icon) ? rec.icon : 'dots',
            searchTools: rec.searchTools === true,
            subjectProfile: rec.subjectProfile === true,
            extendedIcs: rec.extendedIcs === true,
            ...(checklists.length ? { checklists } : {}),
        });
        if (out.length >= MAX_INCIDENT_TYPES) break;
    }
    return out.length ? out : null;
}

/** The types offered on Create: the agency's list, else the built-in one. */
export function effectiveIncidentTypes(types: IncidentTypeDef[] | null | undefined): IncidentTypeDef[] {
    return types?.length ? types : BUILTIN_INCIDENT_TYPES.map((t) => ({ ...t }));
}

/**
 * How an incident of this slug behaves. A slug no longer in the list (an
 * older incident, or a type an agency removed) keeps its built-in behaviour,
 * or none of the extras when it was never built in.
 */
export function incidentTypeDef(slug: string | null | undefined, types: IncidentTypeDef[] | null | undefined): IncidentTypeDef {
    const key = (slug ?? '').trim().toLowerCase();
    const found = effectiveIncidentTypes(types).find((t) => t.slug === key)
        ?? BUILTIN_INCIDENT_TYPES.find((t) => t.slug === key);
    if (found) return { ...found };
    return { slug: key, label: key ? labelFromSlug(key) : '', icon: 'dots', searchTools: false, subjectProfile: false, extendedIcs: false };
}
