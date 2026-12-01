import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BUILTIN_INCIDENT_TYPES,
    effectiveIncidentTypes,
    incidentTypeDef,
    labelFromSlug,
    normalizeIncidentTypes,
    slugForLabel,
} from './incidentTypes.ts';

test('built-in list keeps the old behaviour', () => {
    assert.equal(incidentTypeDef('search', null).searchTools, true);
    assert.equal(incidentTypeDef('wildland-fire', null).extendedIcs, true);
    assert.equal(incidentTypeDef('rescue', null).subjectProfile, true);
    assert.equal(incidentTypeDef('evidence', null).subjectProfile, false);
    assert.equal(effectiveIncidentTypes(null).length, BUILTIN_INCIDENT_TYPES.length);
});

test('agency list wins; removed built-ins keep their behaviour; unknown slugs get none', () => {
    const types = normalizeIncidentTypes([
        { slug: 'warrant-service', label: 'Warrant Service', icon: 'shield', searchTools: false, subjectProfile: false, extendedIcs: true },
        { slug: 'search', label: 'Missing Person', icon: 'search', searchTools: true },
    ]);
    assert.equal(effectiveIncidentTypes(types).length, 2);
    assert.equal(incidentTypeDef('search', types).label, 'Missing Person');
    assert.equal(incidentTypeDef('search', types).subjectProfile, false);
    assert.equal(incidentTypeDef('warrant-service', types).extendedIcs, true);
    assert.equal(incidentTypeDef('disaster', types).extendedIcs, true);
    assert.deepEqual(incidentTypeDef('barricade', types), {
        slug: 'barricade', label: 'Barricade', icon: 'dots', searchTools: false, subjectProfile: false, extendedIcs: false,
    });
    assert.equal(incidentTypeDef('', types).label, '');
});

test('normalizeIncidentTypes drops bad slugs and duplicates; empty means built-in', () => {
    const types = normalizeIncidentTypes([
        { slug: 'Bad Slug' },
        { slug: 'dive', label: ' ', icon: 'nope' },
        { slug: 'dive', label: 'Again' },
        'x',
    ]);
    assert.deepEqual(types, [{ slug: 'dive', label: 'Dive', icon: 'dots', searchTools: false, subjectProfile: false, extendedIcs: false }]);
    assert.equal(normalizeIncidentTypes([]), null);
    assert.equal(normalizeIncidentTypes('x'), null);
});

test('slugForLabel and labelFromSlug', () => {
    assert.equal(slugForLabel('High-Risk Arrest!', []), 'high-risk-arrest');
    assert.equal(slugForLabel('Search', ['search', 'search-2']), 'search-3');
    assert.equal(slugForLabel('***', []), 'type');
    assert.equal(labelFromSlug('wildland-fire'), 'Wildland Fire');
});
