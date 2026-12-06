import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checklistFilesIn, libraryDataSyncName, libraryDataSyncs, templateFileName, templateFilesIn } from './templateLibrary.ts';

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
        { guid: 'c', name: 'New', keywords: ['x', 'im-templates'], createTime: '2026-02-01' },
        { name: 'No guid', keywords: ['im-templates'] },
    ]);
    assert.deepEqual(list.map((l) => l.guid), ['c', 'a']);
    assert.deepEqual(libraryDataSyncs(undefined), []);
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
