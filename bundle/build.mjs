/**
 * Experimental runtime bundle of Incident Manager (#59):
 * dist/bundle/incident-manager-<version>.tar.gz holding manifest.json and index.js.
 *
 *   npm run bundle
 *
 * Environment: CLOUDTAK_DIR (default ~/CloudTAK, with app dependencies installed),
 * BUNDLE_VERSION (default: the version in package.json).
 *
 * Only files git would commit are built, so gitignored agency files (deployment/,
 * config.local.ts) never end up in an archive. Each src/host/ file is swapped for
 * its stand-in as listed in hosts.json.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const repo = realpathSync(path.join(import.meta.dirname, '..'));
const app = realpathSync(path.join(process.env.CLOUDTAK_DIR || path.join(homedir(), 'CloudTAK'), 'app'));
const pkg = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8'));
const version = process.env.BUNDLE_VERSION || pkg.version;
const slug = 'incident-manager';
if (!version) throw new Error('No version: set BUNDLE_VERSION');

// A clean copy of the release source
const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'im-bundle-')));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' });
for (const file of tracked.split('\0')) {
    const wanted = file.startsWith('src/') || file.startsWith('bundle/') || file === 'package.json';
    if (!wanted || !existsSync(path.join(repo, file))) continue;
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    copyFileSync(path.join(repo, file), path.join(root, file));
}

const entry = path.join(root, 'bundle', 'entry.ts');
const shim = (file) => path.join(root, 'bundle', 'shims', file);
const hosts = JSON.parse(readFileSync(path.join(root, 'bundle', 'hosts.json'), 'utf8'));
const hostDir = path.join(root, 'src', 'host');
const require = createRequire(path.join(app, 'package.json'));
const load = (id) => import(pathToFileURL(require.resolve(id)).href);
const { build } = await load('vite');
const { default: vue } = await load('@vitejs/plugin-vue');

// Modules CloudTAK hands to plugins at runtime (app/src/plugin-loader.ts)
const HOST = ['vue', 'vue-router', '@tak-ps/vue-tabler', 'maplibre-gl'];

const work = path.join(repo, 'dist', 'bundle');
const out = path.join(work, 'build');
rmSync(work, { recursive: true, force: true });

await build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [
        {
            name: 'cloudtak-stand-ins',
            enforce: 'pre',
            resolveId(source, importer) {
                if (!importer || !source.startsWith('.')) return null;
                const target = path.resolve(path.dirname(importer.split('?')[0]), source);
                if (path.dirname(target) !== hostDir) return null;
                const name = path.basename(target, '.ts');
                if (hosts.shims[name]) return shim(hosts.shims[name]);
                if (hosts.pure[name]) return path.join(app, 'src', hosts.pure[name]);
                this.error(`src/host/${name}.ts has no stand-in: add it to bundle/hosts.json`);
            },
            transform(code, id) {
                if (!/\/src\/lib\/\w*Pdf\.ts$/.test(id) || !code.includes('.pdf?url')) return null;
                const out = code.replace(/\bfetch\((?=templateUrl|TEMPLATE_URLS)/g, '__assetFetch(');
                if (out === code) this.error(`No template fetch found in ${id}`);
                return { code: `import { assetFetch as __assetFetch } from ${JSON.stringify(shim('asset-fetch.ts'))};\n${out}`, map: null };
            }
        },
        {
            // CloudTAK source, and packages that only work as the host's own copy
            name: 'refuse-host-code',
            enforce: 'pre',
            resolveId(source, importer) {
                if (!importer || importer.startsWith(app)) return null;
                const bare = source.split('?')[0];
                const outside = bare.startsWith('.') && !importer.includes('node_modules')
                    && path.relative(root, path.resolve(path.dirname(importer), bare)).startsWith('..');
                if (outside || bare.startsWith('@/') || bare === '@tak-ps/cloudtak') {
                    this.error(`CloudTAK source imported by ${path.relative(root, importer)}: ${source} (use "import type", or replace it)`);
                }
                if (bare === 'pinia' || bare === '@capacitor/preferences') {
                    this.error(`${bare} imported by ${path.relative(root, importer)}: a bundled copy is not the app's. Use lib/host.ts`);
                }
                return null;
            }
        },
        {
            // The plugin may have no node_modules of its own: resolve packages from the app
            name: 'resolve-from-cloudtak',
            enforce: 'pre',
            async resolveId(source, importer) {
                if (!importer || /^[./\0]/.test(source) || source.includes(':')) return null;
                if (HOST.includes(source) || importer.startsWith(app)) return null;
                return this.resolve(source, path.join(app, 'src', 'main.ts'), { skipSelf: true });
            }
        },
        vue()
    ],
    build: {
        outDir: out,
        emptyOutDir: true,
        target: 'esnext',
        lib: { entry, formats: ['iife'], name: '__plugin', fileName: () => 'index.js' },
        rolldownOptions: {
            external: HOST,
            output: {
                // CloudTAK takes the default export; entries may export other things too
                exports: 'named',
                globals: Object.fromEntries(HOST.map((id) => [id, `globalThis.__CLOUDTAK__[${JSON.stringify(id)}]`]))
            }
        }
    }
});

const css = readdirSync(out)
    .filter((file) => file.endsWith('.css'))
    .map((file) => readFileSync(path.join(out, file), 'utf8'))
    .join('\n');

const style = css && `{
const style = document.createElement('style');
style.dataset.plugin = ${JSON.stringify(slug)};
style.textContent = ${JSON.stringify(css)};
document.head.appendChild(style);
}
`;

const index = `${style}${readFileSync(path.join(out, 'index.js'), 'utf8')}\nexport default __plugin.default;\n`;

const name = 'Incident Manager (experimental)';
const manifest = {
    name,
    version,
    description: pkg.description?.slice(0, 1024),
    author: pkg.author?.name || pkg.author || undefined,
    license: pkg.license,
    homepage: 'https://github.com/clptak/cloudtak-plugin-incident-manager',
    cloudtak: '>=14.7.0',
    sha256: createHash('sha256').update(index).digest('hex'),
    api_version: 1
};

writeFileSync(path.join(work, 'index.js'), index);
writeFileSync(path.join(work, 'manifest.json'), JSON.stringify(manifest, null, 4));
rmSync(out, { recursive: true });

const archive = path.join(work, `${slug}-${version}.tar.gz`);
execFileSync('tar', ['--no-xattrs', '-czf', archive, '-C', work, 'manifest.json', 'index.js'], {
    env: { ...process.env, COPYFILE_DISABLE: '1' }
});
// Leave only the archive: CloudTAK's lint walks symlinked plugin directories
rmSync(path.join(work, 'index.js'));
rmSync(path.join(work, 'manifest.json'));

console.log(`ok - ${manifest.name} ${manifest.version}: ${archive} (${Math.round(index.length / 1024)} KiB)`);

