import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    checklistFilesIn,
    checklistLabel,
    checklistRef,
    collectLibraries,
    libraryChecklists,
    libraryDataSyncName,
    libraryDataSyncs,
    linkedLibraries,
    normalizeLibraryGuids,
    parseChecklistRef,
    resolveChecklistRef,
    resolveChecklistRefs,
    templateFileName,
    templateFilesIn,
    toggleChecklistRef,
    toggleLibraryLink,
    unresolvedChecklistRefs,
    type LibraryDataSync,
    type LibraryListing,
} from './templateLibrary.ts';

test('names and file names are safe', () => {
    assert.equal(libraryDataSyncName(' County SAR '), 'County SAR - Incident Manager Templates');
    assert.equal(libraryDataSyncName(''), 'Incident Manager Templates');
    assert.equal(templateFileName(' County Fair 2026! '), 'County_Fair_2026.iap-template.json');
    assert.equal(templateFileName('///'), 'template.iap-template.json');
});

test('only DataSyncs marked as template libraries are found, newest first', () => {
    const list = libraryDataSyncs([
        { guid: 'a', name: 'Old', keywords: ['im-templates'], createTime: '2026-01-01' },
        { guid: 'b', name: 'Other', keywords: ['im-settings'], createTime: '2026-03-01' },
        { guid: 'c', name: 'New', keywords: ['x', 'im-templates'], createTime: '2026-02-01', groups: ['A', 3] },
        { name: 'No guid', keywords: ['im-templates'] },
    ]);
    assert.deepEqual(list.map((l) => l.guid), ['c', 'a']);
    assert.deepEqual(list.map((l) => l.groups), [['A'], []]);
    assert.deepEqual(libraryDataSyncs(undefined), []);
});

const LIB_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const LIB_B = 'bbbbbbbb-0000-4000-8000-000000000002';
const LIB_GONE = 'cccccccc-0000-4000-8000-000000000003';

function visibleLib(guid: string, name: string): LibraryDataSync {
    return { guid, name, groups: [], createTime: '' };
}

test('library links: strings only, trimmed, lower case, each once', () => {
    assert.deepEqual(normalizeLibraryGuids([` ${LIB_A.toUpperCase()} `, LIB_A, 3, '', LIB_B]), [LIB_A, LIB_B]);
    assert.deepEqual(normalizeLibraryGuids('nope'), []);
    assert.deepEqual(normalizeLibraryGuids(undefined), []);
});

test('no links: every visible library is used, nothing is missing', () => {
    const visible = [visibleLib(LIB_B, 'B'), visibleLib(LIB_A, 'A')];
    assert.deepEqual(linkedLibraries(visible, []), { libraries: visible, missing: [] });
});

test('links: only linked libraries, in visible (newest first) order; unseen links are missing', () => {
    const visible = [visibleLib(LIB_B.toUpperCase(), 'B'), visibleLib(LIB_A, 'A'), visibleLib('dddddddd-0000-4000-8000-000000000004', 'Other')];
    const { libraries, missing } = linkedLibraries(visible, [LIB_A, LIB_GONE, LIB_B]);
    assert.deepEqual(libraries.map((l) => l.name), ['B', 'A']);
    assert.deepEqual(missing, [LIB_GONE]);
});

test('links: when every linked library is gone, none are shown and all are flagged', () => {
    const visible = [visibleLib(LIB_A, 'A')];
    assert.deepEqual(linkedLibraries(visible, [LIB_GONE]), { libraries: [], missing: [LIB_GONE] });
});

test('toggleLibraryLink adds once and removes in any case', () => {
    const on = toggleLibraryLink([LIB_A], LIB_B.toUpperCase(), true);
    assert.deepEqual(on, [LIB_A, LIB_B]);
    assert.deepEqual(toggleLibraryLink(on, LIB_B, true), [LIB_A, LIB_B]);
    assert.deepEqual(toggleLibraryLink(on, LIB_A.toUpperCase(), false), [LIB_B]);
    assert.deepEqual(toggleLibraryLink([LIB_A], LIB_A, false), []);
});

test('template files are listed once per name, newest first', () => {
    const files = templateFilesIn([
        { data: { name: 'Fair.iap-template.json', hash: 'h1', submissionTime: '2026-01-01' } },
        { data: { name: 'Fair.iap-template.json', hash: 'h2', submissionTime: '2026-02-01' } },
        { data: { name: 'Race_Day.iap-template.json', hash: 'h3', submissionTime: '2026-01-15' } },
        { data: { name: 'OP1_iap_template-iap-template.json', hash: 'h5', submissionTime: '2026-01-20' } },
        { data: { name: 'notes.txt', hash: 'h4', submissionTime: '2026-03-01' } },
        { data: { name: 'nohash.iap-template.json' } },
    ]);
    assert.deepEqual(files.map((f) => [f.title, f.hash]), [['Fair', 'h2'], ['OP1 iap template', 'h5'], ['Race Day', 'h3']]);
});

test('markdown files in the library are the checklists, newest of each name, by title', () => {
    const files = checklistFilesIn([
        { data: { name: 'Lost_Subject.md', hash: 'a', submissionTime: '2026-01-01' } },
        { data: { name: 'Lost_Subject.md', hash: 'b', submissionTime: '2026-02-01' } },
        { data: { name: 'Contain.MD', hash: 'c', submissionTime: '2026-01-01' } },
        { data: { name: 'Fair.iap-template.json', hash: 'd' } },
    ]);
    assert.deepEqual(files.map((f) => [f.title, f.hash]), [['Contain', 'c'], ['Lost Subject', 'b']]);
});

// ── several libraries ──

const GUID_A = '11111111-1111-4111-8111-111111111111';
const GUID_B = '22222222-2222-4222-8222-222222222222';

function lib(guid: string, name: string, createTime: string): LibraryDataSync {
    return { guid, name, groups: [], createTime };
}

function md(name: string, hash: string) {
    return { data: { name, hash, submissionTime: '2026-01-01' } };
}

test('every library is read, in order; one that fails is reported and the rest still listed', async () => {
    const libs = [lib(GUID_B, 'Comms', '2026-02-01'), lib('broken', 'Broken', '2026-01-15'), lib(GUID_A, 'County', '2026-01-01')];
    const contents: Record<string, unknown> = {
        [GUID_B]: [{ data: { name: 'Fair.iap-template.json', hash: 't1' } }, md('Contain.md', 'c1')],
        [GUID_A]: [md('Lost_Subject.md', 'l1')],
    };
    const { listings, errors } = await collectLibraries(libs, async (l) => {
        if (l.guid === 'broken') throw new Error('403');
        return { contents: contents[l.guid], editable: l.guid === GUID_A };
    });
    assert.deepEqual(listings.map((l) => [l.library.name, l.templates.length, l.checklists.length, l.editable]), [
        ['Comms', 1, 1, false],
        ['County', 0, 1, true],
    ]);
    assert.deepEqual(errors, ['Broken: 403']);
});

function listings(): LibraryListing[] {
    return [
        { library: lib(GUID_B, 'Comms', '2026-02-01'), templates: [], editable: false, checklists: checklistFilesIn([md('Contain.md', 'b1'), md('Shared.md', 'b2')]) },
        { library: lib(GUID_A, 'County', '2026-01-01'), templates: [], editable: true, checklists: checklistFilesIn([md('Lost_Subject.md', 'a1'), md('Shared.md', 'a2')]) },
    ];
}

test('checklist references: qualified by library, or a bare name from before', () => {
    assert.deepEqual(parseChecklistRef(`${GUID_A}/Lost_Subject.md`), { libraryGuid: GUID_A, file: 'Lost_Subject.md' });
    assert.deepEqual(parseChecklistRef(`${GUID_A.toUpperCase()}/x.md`), { libraryGuid: GUID_A, file: 'x.md' });
    assert.deepEqual(parseChecklistRef('Lost_Subject.md'), { file: 'Lost_Subject.md' });
    assert.deepEqual(parseChecklistRef('notes/Lost_Subject.md'), { file: 'notes/Lost_Subject.md' });
    assert.equal(checklistRef(GUID_A, 'a.md'), `${GUID_A}/a.md`);
});

test('bare names resolve in any visible library (newest first); qualified ones only in theirs', () => {
    const all = libraryChecklists(listings());
    assert.equal(resolveChecklistRef('Lost_Subject.md', all)?.library.name, 'County');
    assert.equal(resolveChecklistRef('Shared.md', all)?.file.hash, 'b2');
    assert.equal(resolveChecklistRef(`${GUID_A}/Shared.md`, all)?.file.hash, 'a2');
    assert.equal(resolveChecklistRef(`${GUID_A}/Contain.md`, all), undefined);
    assert.equal(resolveChecklistRef('Gone.md', all), undefined);
});

test('a type\'s references resolve once each, in order, and missing ones are named', () => {
    const all = libraryChecklists(listings());
    const refs = ['Contain.md', `${GUID_B}/Contain.md`, `${GUID_A}/Lost_Subject.md`, 'Gone.md'];
    assert.deepEqual(resolveChecklistRefs(refs, all).map((c) => c.file.title), ['Contain', 'Lost Subject']);
    assert.deepEqual(unresolvedChecklistRefs(refs, all), ['Gone.md']);
});

test('toggling a checklist drops bare or qualified references to it and adds a qualified one', () => {
    const all = libraryChecklists(listings());
    const contain = all.find((c) => c.file.file === 'Contain.md')!;
    const countyShared = all.find((c) => c.library.guid === GUID_A && c.file.file === 'Shared.md')!;
    assert.deepEqual(toggleChecklistRef(['Contain.md', 'Gone.md'], contain, false, all), ['Gone.md']);
    assert.deepEqual(toggleChecklistRef(['Gone.md'], contain, true, all), ['Gone.md', `${GUID_B}/Contain.md`]);
    // The bare "Shared.md" means Comms' copy, so the County one is added beside it.
    assert.deepEqual(toggleChecklistRef(['Shared.md'], countyShared, true, all), ['Shared.md', `${GUID_A}/Shared.md`]);
});

test('checklists name their library only when several libraries are visible', () => {
    const all = libraryChecklists(listings());
    assert.equal(checklistLabel(all[0], all), 'Contain (Comms)');
    const one = libraryChecklists(listings().slice(1));
    assert.equal(checklistLabel(one[0], one), 'Lost Subject');
});
