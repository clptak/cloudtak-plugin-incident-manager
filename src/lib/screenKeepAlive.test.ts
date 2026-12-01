import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    LOGGER_SCREEN_COMPONENTS,
    TOP_SCREEN_COMPONENTS,
    loggerKeepAlive,
    topKeepAlive,
} from './screenKeepAlive.ts';

test('nothing edited: nothing kept', () => {
    assert.deepEqual(topKeepAlive([]), []);
    assert.deepEqual(loggerKeepAlive([]), []);
});

test('an edited logger screen keeps LoggerPane and that screen', () => {
    const edited = ['subject-info', 'incident-post'];
    assert.deepEqual(topKeepAlive(edited), ['LoggerPane']);
    assert.deepEqual(loggerKeepAlive(edited), ['IncidentPost', 'SubjectInformation']);
});

test('top screens map to their components, unknown keys are ignored', () => {
    assert.deepEqual(topKeepAlive(['logs', 'incident-summary', 'task', 'organization', 'nope']), ['DashboardTab', 'TaskTab']);
    assert.deepEqual(loggerKeepAlive(['task']), []);
});

test('every mapped component is a real .vue file', () => {
    const panes = join(dirname(fileURLToPath(import.meta.url)), '../components/panes');
    const files = new Set([
        ...readdirSync(panes),
        ...readdirSync(join(panes, 'logger')),
        ...readdirSync(join(panes, 'logger/consensus')),
    ].map((f) => f.replace(/\.vue$/, '')));
    for (const name of [...Object.values(LOGGER_SCREEN_COMPONENTS), ...Object.values(TOP_SCREEN_COMPONENTS), 'LoggerPane']) {
        assert.ok(files.has(name), `${name}.vue not found`);
    }
});
