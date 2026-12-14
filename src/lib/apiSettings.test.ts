import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    agencyDefaultsFromText,
    agencyDefaultsToText,
    deploymentFromAgencyDefaults,
    parseAgencyDefaults,
} from './apiSettings.ts';

test('a stored value becomes agency defaults', () => {
    const defaults = parseAgencyDefaults({
        config: { yourAgency: 'Test SAR', personnelFile: 'p.json' },
        files: { 'p.json': '[{"name":"A"}]', bad: 5 },
    });
    assert.ok(defaults);
    assert.deepEqual(defaults.files, { 'p.json': '[{"name":"A"}]' });
    assert.equal(deploymentFromAgencyDefaults(defaults).yourAgency, 'Test SAR');
});

test('values that are not agency defaults are ignored', () => {
    for (const bad of [undefined, null, 'x', 4, [], {}, { config: 'x' }, { config: [] }]) {
        assert.equal(parseAgencyDefaults(bad), undefined);
    }
});

test('the editor text round-trips and bad text is explained', () => {
    const result = agencyDefaultsFromText('{"config":{"yourAgency":"X"}}');
    assert.ok('value' in result);
    assert.equal(result.value.config.yourAgency, 'X');
    assert.ok('error' in agencyDefaultsFromText('{nope'));
    assert.ok('error' in agencyDefaultsFromText('[]'));
    assert.ok('error' in agencyDefaultsFromText(' '.repeat(1_000_000)));
    assert.ok(agencyDefaultsToText(undefined).includes('yourAgency'));
});
