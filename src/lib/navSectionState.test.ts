import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    MAX_REMEMBERED_INCIDENTS,
    choicesFor,
    parseLayouts,
    sectionExpandedState,
    withChoices,
} from './navSectionState.ts';

const KEYS = ['h-initial', 'h-search-transition', 'h-area', 'h-risk', 'h-wrapup'];

const DEFAULT = {
    'h-initial': true,
    'h-search-transition': false,
    'h-area': false,
    'h-risk': false,
    'h-wrapup': false,
};

test('an incident with nothing saved shows only Initial Response (#48)', () => {
    const layouts = withChoices([], 'old', { 'h-area': true });
    assert.deepEqual(sectionExpandedState(KEYS, choicesFor(layouts, 'new'), []), DEFAULT);
});

test('header clicks are remembered per incident (#48)', () => {
    let layouts = withChoices([], 'a', { 'h-initial': false, 'h-area': true });
    layouts = withChoices(layouts, 'b', { 'h-risk': true });
    const saved = parseLayouts(JSON.stringify(layouts));
    assert.deepEqual(sectionExpandedState(KEYS, choicesFor(saved, 'a'), []), { ...DEFAULT, 'h-initial': false, 'h-area': true });
    assert.deepEqual(sectionExpandedState(KEYS, choicesFor(saved, 'b'), []), { ...DEFAULT, 'h-risk': true });
});

test('the current screen opens its section without changing the saved choices', () => {
    const choices = { 'h-area': false };
    assert.equal(sectionExpandedState(KEYS, choices, ['h-area'])['h-area'], true);
    assert.deepEqual(choices, { 'h-area': false });
});

test('only the most recently changed incidents are kept', () => {
    let layouts = withChoices([], 'first', {});
    for (let i = 0; i < MAX_REMEMBERED_INCIDENTS; i++) layouts = withChoices(layouts, `i${i}`, {});
    assert.equal(layouts.length, MAX_REMEMBERED_INCIDENTS);
    assert.ok(!layouts.some(([id]) => id === 'first'));
});

test('corrupt or odd saved data is ignored', () => {
    assert.deepEqual(parseLayouts(null), []);
    assert.deepEqual(parseLayouts('{not json'), []);
    assert.deepEqual(parseLayouts('{"a":true}'), []);
    assert.deepEqual(parseLayouts('[1,["a",null],["b",{"h-area":"yes","h-risk":true}]]'), [['b', { 'h-risk': true }]]);
});
