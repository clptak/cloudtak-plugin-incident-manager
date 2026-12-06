import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(src, '..');
const host = join(src, 'host');

/** Packages and aliases that only work as CloudTAK's own copy. */
const HOST_ONLY = /^(?:@\/|@tak-ps\/cloudtak$|@capacitor\/preferences$|pinia$)/;

function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sources(path);
        return /\.(?:ts|vue)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : [];
    });
}

/**
 * String literals in a file that name something outside the plugin. Every
 * literal is checked, so static, dynamic and multi-line imports all count.
 */
function escapes(file: string): string[] {
    return [...readFileSync(file, 'utf8').matchAll(/(['"])([^'"\n]+)\1/g)]
        .map((m) => m[2])
        .filter((value) => {
            if (HOST_ONLY.test(value)) return true;
            if (!value.startsWith('../')) return false;
            return relative(root, resolve(dirname(file), value)).split(sep)[0] === '..';
        });
}

test('only src/host reaches into CloudTAK', () => {
    const files = sources(src).filter((file) => !file.startsWith(host + sep));
    assert.ok(files.length > 0, 'no source files scanned');
    const found = files.flatMap((file) => escapes(file).map((value) => `${relative(root, file)}: ${value}`));
    assert.deepEqual(found, [], 'import CloudTAK through src/host/ instead');
});

test('the scan recognises the imports in src/host', () => {
    const files = sources(host);
    assert.ok(files.length > 0, 'no host files scanned');
    for (const file of files) assert.ok(escapes(file).length > 0, `${relative(root, file)} not detected`);
});
