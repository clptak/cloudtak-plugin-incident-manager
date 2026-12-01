/**
 * Which screens to keep alive between visits (#54). A screen the user has
 * typed into stays in memory when they move to another screen, so unsaved
 * entries are still there when they come back. A screen they have not
 * touched is rebuilt on each visit, so it always shows fresh incident data.
 *
 * Vue's <KeepAlive> picks screens by component name, so this maps nav keys
 * to the names of the components that render them.
 */

/** Logger screens (rendered inside LoggerPane), by nav key. */
export const LOGGER_SCREEN_COMPONENTS: Readonly<Record<string, string>> = {
    'initial-information': 'InitialInformation',
    'subject-info': 'SubjectInformation',
    'search-area': 'SearchArea',
    segmentation: 'Segmentation',
    'initial-consensus': 'InitialConsensus',
    'search-urgency': 'SearchUrgency',
    'ir-briefing': 'IrBriefing',
    'ics-201': 'Ics201',
    'search-scenarios': 'SearchScenarios',
    'physical-wisar': 'PhysicalWisar',
    'lpb-distances': 'LpbTab',
    'risk-assessment': 'RiskAssessment',
    'incident-post': 'IncidentPost',
    'operational-periods': 'AreaSearch',
};

/** Screens rendered directly by IncidentManagerPane, by nav key. */
export const TOP_SCREEN_COMPONENTS: Readonly<Record<string, string>> = {
    'create-open': 'CreateOpenPane',
    settings: 'SettingsPane',
    'incident-summary': 'DashboardTab',
    logs: 'DashboardTab',
    task: 'TaskTab',
    clues: 'ClueLog',
    casie: 'CasiePane',
    resources: 'ResourcesTab',
    'generate-closing-package': 'WrapUpPane',
};

function unique(names: string[]): string[] {
    return [...new Set(names)].sort();
}

/** Component names IncidentManagerPane's <KeepAlive> keeps, given the edited nav keys. */
export function topKeepAlive(edited: Iterable<string>): string[] {
    const names: string[] = [];
    for (const key of edited) {
        if (TOP_SCREEN_COMPONENTS[key]) names.push(TOP_SCREEN_COMPONENTS[key]);
        // LoggerPane must stay alive for any edited logger screen inside it.
        else if (LOGGER_SCREEN_COMPONENTS[key]) names.push('LoggerPane');
    }
    return unique(names);
}

/** Component names LoggerPane's <KeepAlive> keeps, given the edited nav keys. */
export function loggerKeepAlive(edited: Iterable<string>): string[] {
    const names: string[] = [];
    for (const key of edited) {
        if (LOGGER_SCREEN_COMPONENTS[key]) names.push(LOGGER_SCREEN_COMPONENTS[key]);
    }
    return unique(names);
}
