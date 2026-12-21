import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    freeMissionName,
    isNameConflict,
    missionNameProblem,
    missionNameTaken,
    missionNames,
    nameTakenMessage,
} from './dataSyncNames.ts';

test('names are read from a mission list, skipping entries without one', () => {
    assert.deepEqual(missionNames([{ name: 'A' }, { guid: 'x' }, null, { name: 5 }, { name: 'B' }]), ['A', 'B']);
    assert.deepEqual(missionNames(undefined), []);
});

test('a name is taken when a visible DataSync has it, ignoring case and spaces', () => {
    const taken = ['County SAR - Incident Manager Templates', 'Other'];
    assert.equal(missionNameTaken(' county sar - incident manager templates ', taken), true);
    assert.equal(missionNameTaken('County SAR - Comms', taken), false);
    assert.equal(missionNameTaken('   ', taken), false);
});

test('the first free name is suggested', () => {
    const taken = ['Templates', 'Templates (2)'];
    assert.equal(freeMissionName(' Templates ', taken), 'Templates (3)');
    assert.equal(freeMissionName('Comms', taken), 'Comms');
});

test('names TAK would refuse are caught before creating', () => {
    assert.equal(missionNameProblem('  '), 'Enter a name.');
    assert.match(missionNameProblem('a/b') ?? '', /forward slash/);
    assert.match(missionNameProblem('x'.repeat(1025)) ?? '', /1024/);
    assert.equal(missionNameProblem('County SAR - Comms'), null);
});

test('a server refusal for a name in use is recognised', () => {
    assert.equal(isNameConflict(409, ''), true);
    assert.equal(isNameConflict(400, 'Mission already exists'), true);
    assert.equal(isNameConflict(500, 'Internal error'), false);
    assert.match(nameTakenMessage(' X '), /"X" already exists.*different name/);
});
