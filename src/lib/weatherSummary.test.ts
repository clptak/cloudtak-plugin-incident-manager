import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveWeatherSummary } from './weatherSummary.ts';

const fail = async (): Promise<string> => { throw new Error('offline'); };

test('keeps saved weather without fetching', async () => {
    let calls = 0;
    const fetch = async (): Promise<string> => { calls += 1; return 'new forecast'; };
    assert.equal(await resolveWeatherSummary('saved weather', fetch), 'saved weather');
    assert.equal(calls, 0);
});

test('fills an empty field from the forecast', async () => {
    assert.equal(await resolveWeatherSummary('  ', async () => 'forecast'), 'forecast');
});

test('overwrites saved weather only when forced', async () => {
    assert.equal(await resolveWeatherSummary('saved', async () => 'forecast', true), 'forecast');
});

test('keeps existing text when the fetch fails', async () => {
    assert.equal(await resolveWeatherSummary('saved', fail, true), 'saved');
    assert.equal(await resolveWeatherSummary('', fail), '');
});

test('keeps existing text when the forecast is empty', async () => {
    assert.equal(await resolveWeatherSummary('saved', async () => '', true), 'saved');
});
