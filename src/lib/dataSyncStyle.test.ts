import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DATASYNC_LABEL, dataSyncBadge, dataSyncBtn } from './dataSyncStyle.ts';

test('FIELD is azure and MGMT is orange, solid or outline', () => {
    assert.equal(dataSyncBtn('field'), 'btn-azure');
    assert.equal(dataSyncBtn('mgmt'), 'btn-orange');
    assert.equal(dataSyncBtn('field', true), 'btn-outline btn-azure');
    assert.equal(dataSyncBtn('mgmt', true), 'btn-outline btn-orange');
});

test('badges and labels match the buttons', () => {
    assert.equal(dataSyncBadge('field'), 'bg-azure-lt');
    assert.equal(dataSyncBadge('mgmt'), 'bg-orange-lt');
    assert.deepEqual(DATASYNC_LABEL, { field: 'FIELD', mgmt: 'MGMT' });
});
