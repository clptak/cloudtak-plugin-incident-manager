import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    applyDeploymentDefaults,
    defaultPluginSettings,
    parseSharedSettingsCache,
    type ResolvedDeployment,
} from './pluginSettings.ts';
import {
    LOCAL_SETTINGS_PICK,
    SHARED_SETTINGS_VERSION_KEY,
    changedProperties,
    chooseSettingsDataSync,
    duplicateAgencyMessage,
    decodeSharedFile,
    decodeSharedProperties,
    encodeSharedFile,
    encodeSharedProperties,
    settingsDataSyncName,
    settingsDataSyncs,
    sharedRecordFromSettings,
    type SettingsDataSync,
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

test('linked template libraries are one Mission Property and read back normalized', () => {
    const s = defaultPluginSettings();
    const guid = 'aaaaaaaa-0000-4000-8000-000000000001';
    s.templateLibraryGuids = [guid.toUpperCase(), guid, ' '];
    const props = encodeSharedProperties(sharedRecordFromSettings(s));
    assert.equal(props.get('im.settings.templateLibraryGuids'), JSON.stringify([guid]));
    const back = decodeSharedProperties([...props].map(([key, value]) => ({ key, value })));
    assert.deepEqual(applyDeploymentDefaults(back.record, NO_DEPLOYMENT).templateLibraryGuids, [guid]);
    assert.deepEqual(applyDeploymentDefaults({}, NO_DEPLOYMENT).templateLibraryGuids, []);
    assert.deepEqual(decodeSharedFile(encodeSharedFile(back.record)).templateLibraryGuids, [guid]);
});

test('linking a library changes only that property', () => {
    const before = encodeSharedProperties(sharedRecordFromSettings(defaultPluginSettings()));
    const next = defaultPluginSettings();
    next.templateLibraryGuids = ['aaaaaaaa-0000-4000-8000-000000000001'];
    const after = encodeSharedProperties(sharedRecordFromSettings(next));
    assert.deepEqual(changedProperties(before, after).map(([key]) => key), ['im.settings.templateLibraryGuids']);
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

test('settingsDataSyncs: keyword only, newest first', () => {
    const found = settingsDataSyncs([
        { guid: 'a', name: 'Old', keywords: ['im-settings'], groups: 'IMT', createTime: '2026-01-01' },
        { guid: 'b', name: 'Incident', keywords: ['incidentType:search'], createTime: '2026-06-01' },
        { guid: 'c', name: 'New', keywords: ['im-settings'], groups: ['IMT', 'SAR'], createTime: '2026-05-01' },
    ]);
    assert.deepEqual(found.map((d) => d.guid), ['c', 'a']);
    assert.deepEqual(found[1].groups, ['IMT']);
    assert.deepEqual(settingsDataSyncs(undefined), []);
});

function ds(guid: string, groups: string[]): SettingsDataSync {
    return { guid, name: guid, groups, createTime: '' };
}

test('choose: none, one, or the one picked by hand', () => {
    assert.deepEqual(chooseSettingsDataSync([]), { chosen: null, ambiguous: false });
    const only = ds('a', ['A']);
    assert.deepEqual(chooseSettingsDataSync([only]), { chosen: only, ambiguous: false });
    const found = [ds('state', ['STATE']), ds('a', ['A'])];
    assert.deepEqual(chooseSettingsDataSync(found, 'state'), { chosen: found[0], ambiguous: false });
    assert.equal(chooseSettingsDataSync(found, 'gone').ambiguous, true);
});

test('choose: an agency inside a statewide one wins without asking', () => {
    const found = [ds('state', ['STATE', 'A Mgmt']), ds('a', ['A Mgmt'])];
    assert.deepEqual(chooseSettingsDataSync(found, undefined, 'state'), { chosen: found[1], ambiguous: false });
});

test('choose: unrelated channels are ambiguous, never decided by channel count', () => {
    // The real case seen on TAK 5.9 (#86).
    const ccso = ds('ccso', ['CCSO SAR Coordinators', 'CCSO Sworn']);
    const bundle = ds('bundle', ['CCSO Main']);
    assert.deepEqual(chooseSettingsDataSync([ccso, bundle]), { chosen: ccso, ambiguous: true });
    assert.deepEqual(chooseSettingsDataSync([ccso, bundle], undefined, 'bundle'), { chosen: bundle, ambiguous: true });
    // Same channels twice, or unknown channels: still ask.
    assert.equal(chooseSettingsDataSync([ds('x', ['A']), ds('y', ['A'])]).ambiguous, true);
    assert.equal(chooseSettingsDataSync([ds('x', []), ds('y', ['A'])]).ambiguous, true);
});

test('choose: the in-use one is kept only while it is a candidate', () => {
    const found = [ds('state', ['STATE', 'A']), ds('a', ['A']), ds('b', ['B'])];
    // a and b are candidates; state is wider than a, so it is dropped even if in use.
    assert.deepEqual(chooseSettingsDataSync(found, undefined, 'state'), { chosen: found[1], ambiguous: true });
    assert.deepEqual(chooseSettingsDataSync(found, undefined, 'b'), { chosen: found[2], ambiguous: true });
});

test('choose: keeping this browser\'s own settings wins over any DataSync on the channels', () => {
    const found = [ds('a', ['A']), ds('b', ['B'])];
    assert.deepEqual(chooseSettingsDataSync(found, LOCAL_SETTINGS_PICK), { chosen: null, ambiguous: false });
    assert.deepEqual(chooseSettingsDataSync([ds('a', ['A'])], LOCAL_SETTINGS_PICK, 'a'), { chosen: null, ambiguous: false });
});

test('one settings set per agency: a second one is explained by name', () => {
    const message = duplicateAgencyMessage(' Example SO ');
    assert.match(message, /Settings for "Example SO" already exist/);
    assert.match(message, /\(Example SO - Incident Manager Settings\)/);
    assert.match(message, /different agency name/);
    assert.match(duplicateAgencyMessage(''), /an unnamed agency.*\(Incident Manager Settings\)/);
});

test('settingsDataSyncName and cache parsing', () => {
    assert.equal(settingsDataSyncName(' Example SO '), 'Example SO - Incident Manager Settings');
    assert.equal(settingsDataSyncName(''), 'Incident Manager Settings');
    assert.equal(parseSharedSettingsCache({ name: 'x' }), null);
    assert.deepEqual(parseSharedSettingsCache({ guid: 'g', record: [], storage: 'file', ownerToken: '' }), {
        guid: 'g', name: 'g', record: {}, storage: 'file', ownerToken: undefined, syncedAt: undefined,
    });
});
