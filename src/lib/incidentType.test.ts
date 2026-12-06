import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    incidentStemFromName,
    isSameIncidentFamily,
    parentIncidentCandidateNames,
    parseIncidentTypeFromKeywords,
    parseIncidentTypeFromRecord,
    SEARCH_ONLY_NAV_KEYS,
} from './incidentType.ts';

test('parseIncidentTypeFromKeywords reads incidentType slug', () => {
    assert.equal(parseIncidentTypeFromKeywords(['incidentType:search']), 'search');
    assert.equal(parseIncidentTypeFromKeywords(['activityNumber:1', 'incidentType:rescue']), 'rescue');
    assert.equal(parseIncidentTypeFromKeywords(['other:x']), '');
    assert.equal(parseIncidentTypeFromKeywords([]), '');
    assert.equal(parseIncidentTypeFromKeywords(undefined), '');
});

test('parseIncidentTypeFromRecord checks keywords and meta.keywords', () => {
    assert.equal(parseIncidentTypeFromRecord({ keywords: ['incidentType:search'] }), 'search');
    assert.equal(parseIncidentTypeFromRecord({ meta: { keywords: ['incidentType:disaster'] } }), 'disaster');
    assert.equal(parseIncidentTypeFromRecord({ keywords: ['noop'], meta: { keywords: ['incidentType:other'] } }), 'other');
    assert.equal(parseIncidentTypeFromRecord(null), '');
    assert.equal(parseIncidentTypeFromRecord({}), '');
});

test('incident stem treats OP DataSyncs as the same incident', () => {
    assert.equal(incidentStemFromName('2026-08-21_search_foo_OP-00'), '2026-08-21_search_foo');
    assert.equal(incidentStemFromName('2026-08-21_search_foo_OP-01'), '2026-08-21_search_foo');
    assert.equal(incidentStemFromName('Alpha Incident - OP2'), 'Alpha Incident');
    assert.equal(incidentStemFromName('Alpha Incident - MGMT'), 'Alpha Incident');
    assert.ok(isSameIncidentFamily('Alpha Incident', 'Alpha Incident - OP1'));
    assert.ok(isSameIncidentFamily('base_OP-00', 'base_OP-03'));
    assert.ok(!isSameIncidentFamily('Alpha', 'Bravo - OP1'));
    assert.deepEqual(parentIncidentCandidateNames('Alpha Incident - OP2'), [
        'Alpha Incident',
        'Alpha Incident_OP-00',
        'Alpha Incident - MGMT',
        'Alpha Incident_OP-00 - MGMT',
    ]);
});

test('search-only key sets cover the planned chrome', () => {
    for (const key of ['search-urgency', 'search-scenarios', 'physical-wisar', 'lpb-distances', 'search-area',
        'segmentation', 'initial-consensus', 'clues', 'casie']) {
        assert.ok(SEARCH_ONLY_NAV_KEYS.has(key), key);
    }
    // Tasks & Checklists runs with every incident type (#44).
    assert.ok(!SEARCH_ONLY_NAV_KEYS.has('task'));
});

test('operational periods are available to every incident type', () => {
    // Non-search incidents (rescue, wildland fire, disaster) run operational
    // periods too — OP DataSyncs, assignments, rosters, track logs, IAPs and
    // demob are all type-agnostic. Only POD and CASIE are search-specific, and
    // they are gated inside the pane, not by hiding it.
    assert.ok(!SEARCH_ONLY_NAV_KEYS.has('operational-periods'));
    assert.ok(SEARCH_ONLY_NAV_KEYS.has('casie'), 'the rollup itself stays search-only');
    assert.ok(SEARCH_ONLY_NAV_KEYS.has('lpb-distances'), 'LPB distances stays search-only');
});

test('checklist names on a type are kept, cleaned and capped', async () => {
    const { normalizeIncidentTypes } = await import('./incidentTypes.ts');
    const types = normalizeIncidentTypes([
        { slug: 'search', label: 'Search', checklists: [' Lost_Subject.md ', 'Lost_Subject.md', '', 5, 'Contain.md'] },
        { slug: 'other', label: 'Other', checklists: [] },
    ]);
    assert.deepEqual(types?.[0].checklists, ['Lost_Subject.md', 'Contain.md']);
    assert.equal(types?.[1].checklists, undefined);
});
