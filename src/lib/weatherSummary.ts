/**
 * Decide the Weather Summary text for a form (ICS 201, IR Briefing).
 *
 * The saved summary is the weather at the time of the incident, so opening or
 * refreshing a form must never replace it (#76). The forecast fills the field
 * only while it is empty; `force` (the user's explicit "Update weather") is the
 * one way to overwrite it. A failed fetch keeps whatever text is there.
 */
export async function resolveWeatherSummary(
    existing: string,
    fetchForecast: () => Promise<string>,
    force = false,
): Promise<string> {
    if (!force && existing.trim()) return existing;
    try {
        const fetched = await fetchForecast();
        return fetched.trim() ? fetched : existing;
    } catch {
        return existing;
    }
}
