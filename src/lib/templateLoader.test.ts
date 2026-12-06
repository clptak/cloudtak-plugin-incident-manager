import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { decodeDataUrl, loadTemplateBytes } from './templateLoader.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('a base64 data address decodes to its bytes', async () => {
    const bytes = Uint8Array.from([0, 1, 127, 128, 255, 37]);
    const url = `data:application/pdf;base64,${Buffer.from(bytes).toString('base64')}`;
    assert.deepEqual([...new Uint8Array(decodeDataUrl(url))], [...bytes]);
    globalThis.fetch = (() => { throw new Error('fetch must not be used'); }) as typeof fetch;
    assert.deepEqual([...new Uint8Array(await loadTemplateBytes(url, 'X'))], [...bytes]);
});

test('a percent-encoded data address decodes byte for byte', () => {
    assert.deepEqual([...new Uint8Array(decodeDataUrl('data:application/pdf,%FFab%00%25'))], [255, 97, 98, 0, 37]);
});

test('a malformed data address is reported with the form name', async () => {
    await assert.rejects(loadTemplateBytes('data:nocomma', 'ICS 201'), /Could not read ICS 201 template/);
    await assert.rejects(loadTemplateBytes('data:application/pdf;base64,@@@', 'ICS 201'), /Could not read ICS 201 template/);
});

test('a normal address is fetched with the given options', async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
        seen = { url, init };
        return new Response(new Uint8Array([1, 2, 3]));
    }) as unknown as typeof fetch;
    const out = await loadTemplateBytes('/t.pdf', 'X', { cache: 'no-store' });
    assert.deepEqual([...new Uint8Array(out)], [1, 2, 3]);
    assert.deepEqual(seen, { url: '/t.pdf', init: { cache: 'no-store' } });
});

test('a failed fetch names the form and the status', async () => {
    globalThis.fetch = (async () => new Response('no', { status: 404 })) as unknown as typeof fetch;
    await assert.rejects(loadTemplateBytes('/t.pdf', 'ICS 234'), /Could not load ICS 234 template \(404\)/);
});
