import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

interface Hosts {
    shims: Record<string, string>;
    pure: Record<string, string>;
    typeOnly: string[];
}

test('the runtime bundle covers every src/host file', () => {
    const hosts = JSON.parse(readFileSync(join(root, 'bundle/hosts.json'), 'utf8')) as Hosts;
    const files = readdirSync(join(root, 'src/host')).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3));
    const listed = [...Object.keys(hosts.shims), ...Object.keys(hosts.pure), ...hosts.typeOnly];
    assert.deepEqual(listed.sort(), files.sort(), 'bundle/hosts.json and src/host differ');
    for (const stand of Object.values(hosts.shims)) {
        assert.ok(existsSync(join(root, 'bundle/shims', stand)), `bundle/shims/${stand} not found`);
    }
});
