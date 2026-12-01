import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    applyDeploymentDefaults,
    defaultPluginSettings,
    parseSharedSettingsCache,
    type ResolvedDeployment,
} from './pluginSettings.ts';
import {
    SHARED_SETTINGS_VERSION_KEY,
    changedProperties,
    chooseSettingsDataSync,
    decodeSharedFile,
    decodeSharedProperties,
    encodeSharedFile,
    encodeSharedProperties,
    settingsDataSyncName,
    settingsDataSyncs,
    sharedRecordFromSettings,
} from './sharedSettings.ts';

const NO_DEPLOYMENT: ResolvedDeployment = { yourAgency: '', searchOpTemplateId: '', wisarUrl: '' };

function sample() {
    const s = defaultPluginSettings();
    s.yourAgency = ' Example SO ';
    s.subjectProfiles = ['Hiker', 'hiker', 'Hunter'];
    s.defaultMgmtChannels = ['IMT', 'IMT'];
    s.cadUtcOffset = '-06:00';
    s.eventIcons = { default: { type: 'a-f-G' } };
    return s;
}

test('properties round trip back to the same settings', () => {
    const record = sharedRecordFromSettings(sample());
    const props = encodeSharedProperties(record);
    assert.equal(props.get(SHARED_SETTINGS_VERSION_KEY), '1');
    assert.equal(props.get('im.settings.yourAgency'), '"Example SO"');
    const back = decodeSharedProperties([...props].map(([key, value]) => ({ key, value })));
    assert.deepEqual(back.invalid, []);
    assert.deepEqual(back.record, record);
    const settings = applyDeploymentDefaults(back.record, NO_DEPLOYMENT);
    assert.equal(settings.yourAgency, 'Example SO');
    assert.deepEqual(settings.subjectProfiles, ['Hiker', 'Hunter']);
    assert.deepEqual(settings.defaultMgmtChannels, ['IMT']);
    assert.equal(settings.cadUtcOffset, '-06:00');
    assert.deepEqual(settings.eventIcons, { default: { type: 'a-f-G' } });
});

test('decode skips other keys and reports unreadable values', () => {
    const back = decodeSharedProperties([
        { key: 'meta.schema', value: '1' },
        { key: 'im.settings.nope', value: '1' },
        { key: 'im.settings.wisarUrl', value: '{bad' },
        { key: 'im.settings.yourAgency', value: '"A"' },
    ]);
    assert.deepEqual(back.record, { yourAgency: 'A' });
    assert.deepEqual(back.invalid, ['im.settings.wisarUrl']);
});

test('changedProperties sends only what changed', () => {
    const before = encodeSharedProperties(sharedRecordFromSettings(defaultPluginSettings()));
    const next = defaultPluginSettings();
    next.yourAgency = 'B';
    const after = encodeSharedProperties(sharedRecordFromSettings(next));
    assert.deepEqual(changedProperties(before, after), [['im.settings.yourAgency', '"B"']]);
    assert.deepEqual(changedProperties(after, after), []);
});

test('file round trip keeps only known settings', () => {
    const record = sharedRecordFromSettings(sample());
    assert.deepEqual(decodeSharedFile(encodeSharedFile({ ...record, junk: 1 })), record);
    assert.deepEqual(decodeSharedFile('[]'), {});
});

test('shared values win over deployment; missing ones fall back to it', () => {
    const deployed: ResolvedDeployment = { ...NO_DEPLOYMENT, yourAgency: 'Built', wisarUrl: 'https://wisar.example' };
    const settings = applyDeploymentDefaults({ yourAgency: 'Shared' }, deployed);
    assert.equal(settings.yourAgency, 'Shared');
    assert.equal(settings.wisarUrl, 'https://wisar.example');
});

test('settingsDataSyncs: keyword only, newest first; choose remembered else newest', () => {
    const found = settingsDataSyncs([
        { guid: 'a', name: 'Old', keywords: ['im-settings'], groups: 'IMT', createTime: '2026-01-01' },
        { guid: 'b', name: 'Incident', keywords: ['incidentType:search'], createTime: '2026-06-01' },
        { guid: 'c', name: 'New', keywords: ['im-settings'], groups: ['IMT', 'SAR'], createTime: '2026-05-01' },
    ]);
    assert.deepEqual(found.map((d) => d.guid), ['c', 'a']);
    assert.deepEqual(found[1].groups, ['IMT']);
    assert.equal(chooseSettingsDataSync(found)?.guid, 'c');
    assert.equal(chooseSettingsDataSync(found, 'a')?.guid, 'a');
    assert.equal(chooseSettingsDataSync(found, 'gone')?.guid, 'c');
    assert.equal(chooseSettingsDataSync([]), null);
    assert.deepEqual(settingsDataSyncs(undefined), []);
});

test('settingsDataSyncName and cache parsing', () => {
    assert.equal(settingsDataSyncName(' Example SO '), 'Example SO - Incident Manager Settings');
    assert.equal(settingsDataSyncName(''), 'Incident Manager Settings');
    assert.equal(parseSharedSettingsCache({ name: 'x' }), null);
    assert.deepEqual(parseSharedSettingsCache({ guid: 'g', record: [], storage: 'file', ownerToken: '' }), {
        guid: 'g', name: 'g', record: {}, storage: 'file', ownerToken: undefined, syncedAt: undefined,
    });
});
