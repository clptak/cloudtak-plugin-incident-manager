import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followSignature, typedSignature } from './signature.ts';

test('a typed signature is the name after /S/, once (#70)', () => {
    assert.equal(typedSignature(' Pat Doe '), '/S/ Pat Doe');
    assert.equal(typedSignature('/s/ Pat Doe'), '/s/ Pat Doe');
    assert.equal(typedSignature('  '), '');
});

test('the signature follows Prepared by until it is changed or cleared', () => {
    assert.equal(followSignature('', '', 'P'), '/S/ P');
    assert.equal(followSignature('/S/ P', 'P', 'Pa'), '/S/ Pa');
    assert.equal(followSignature('', 'Pat', 'Pat D'), '');
    assert.equal(followSignature('/S/ Someone', 'Pat', 'Pat D'), '/S/ Someone');
});
