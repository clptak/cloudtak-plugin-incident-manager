/**
 * Check a built bundle without a server or a phone.
 *
 *   npm run bundle:check                      (the archive in dist/bundle)
 *   node bundle/check.mjs <bundle.tar.gz> [settings.json]
 *
 * 1. CloudTAK's own upload validator
 * 2. install / enable / disable in jsdom with a fake map, as the native app sees it
 *    (a server URL in Preferences, so relative requests show up as broken)
 *
 * CHECK_NO_CONTROLS=1: leave out api.controls, as CloudTAK older than 14.5.1 does.
 *
 * settings.json: { "<localStorage key>": <value> } to switch features on before enable().
 * This cannot show that the UI or map layers look right.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

function built() {
    const dir = path.join(import.meta.dirname, '..', 'dist', 'bundle');
    const found = readdirSync(dir).find((file) => file.endsWith('.tar.gz'));
    if (!found) throw new Error('No archive in dist/bundle: run npm run bundle first');
    return path.join(dir, found);
}

const archive = path.resolve(process.argv[2] || built());
const settings = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : {};
const cloudtak = process.env.CLOUDTAK_DIR || path.join(homedir(), 'CloudTAK');
const work = mkdtempSync(path.join(tmpdir(), 'plugin-check-'));
process.on('exit', () => rmSync(work, { recursive: true, force: true }));

const validator = path.join(work, 'validate.mts');
writeFileSync(validator, `
import { readFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { readUpload } from ${JSON.stringify(path.join(cloudtak, 'api/stateless/lib/plugin-bundle.ts'))};
const req = new PassThrough() as any;
req.headers = { 'content-type': 'multipart/form-data; boundary=X' };
setImmediate(() => req.end(Buffer.concat([
    Buffer.from('--X\\r\\nContent-Disposition: form-data; name="file"; filename="a.tar.gz"\\r\\n\\r\\n'),
    readFileSync(process.argv[2]), Buffer.from('\\r\\n--X--\\r\\n')])));
readUpload(req).then((b) => console.log('ok - validator:', b.manifest.name, b.manifest.version))
    .catch((e) => { console.error('not ok - validator:', e.safe ?? e.message); process.exit(1); });
`);
execFileSync('npx', ['tsx', validator, archive], { cwd: path.join(cloudtak, 'api'), stdio: 'inherit' });

const require = createRequire(path.join(cloudtak, 'app', 'package.json'));
const load = (id) => import(pathToFileURL(require.resolve(id)).href);
const { JSDOM } = await load('jsdom');
const dom = new JSDOM('<!doctype html><div id="map"></div>', { url: 'http://localhost/' });
for (const key of ['window', 'document', 'localStorage', 'navigator', 'location', 'Node', 'Element', 'SVGElement', 'HTMLElement', 'MutationObserver', 'KeyboardEvent', 'MouseEvent', 'Event']) {
    Object.defineProperty(globalThis, key, { value: key === 'window' ? dom.window : dom.window[key], configurable: true, writable: true });
}
// jsdom has no layout, so these never fire
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.cancelAnimationFrame = clearTimeout;
for (const [key, value] of Object.entries(settings)) localStorage.setItem(key, JSON.stringify(value));

const server = 'https://tak.example.test';
const prefs = { token: 'TEST', serverUrl: server };
globalThis.Capacitor = { Plugins: { Preferences: { get: async ({ key }) => ({ value: prefs[key] ?? null }) } } };
const requests = [];
globalThis.fetch = async (url) => {
    requests.push(String(url?.url ?? url).split('?')[0]);
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
};

globalThis.__CLOUDTAK__ = {
    'vue': await load('vue'),
    'vue-router': await load('vue-router'),
    '@tak-ps/vue-tabler': new Proxy({}, { get: (_, name) => ({ name: String(name) }) }),
    'maplibre-gl': {}
};

const index = path.join(work, 'index.mjs');
writeFileSync(index, execFileSync('tar', ['-xzf', archive, '-O', 'index.js'], { maxBuffer: 1e8 }));
const plugin = (await import(pathToFileURL(index).href)).default;

// Anything the fake does not define is a function returning undefined
const fake = (known) => new Proxy(known, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : () => undefined });
const sources = new Map();
const layers = new Map();
const container = document.getElementById('map');
const canvas = container.appendChild(document.createElement('canvas'));
// Gesture handlers drawing libraries toggle
const handler = () => fake({ isEnabled: () => true, isActive: () => false });
const map = fake({
    version: JSON.parse(readFileSync(require.resolve('maplibre-gl/package.json'), 'utf8')).version,
    dragPan: handler(), dragRotate: handler(), doubleClickZoom: handler(), touchZoomRotate: handler(),
    getBounds: () => ({ getWest: () => -112, getEast: () => -110, getSouth: () => 34, getNorth: () => 36, toArray: () => [[-112, 34], [-110, 36]] }),
    unproject: () => ({ lng: -111, lat: 35 }),
    addSource: (id, s) => sources.set(id, s), getSource: (id) => sources.has(id) ? fake(sources.get(id)) : undefined, removeSource: (id) => sources.delete(id),
    addLayer: (l) => layers.set(l.id, l), getLayer: (id) => layers.get(id), removeLayer: (id) => layers.delete(id),
    getStyle: () => ({ layers: [...layers.values()], sources: Object.fromEntries(sources) }),
    isStyleLoaded: () => true, loaded: () => true, getZoom: () => 7, getCenter: () => ({ lat: 35, lng: -111 }),
    getContainer: () => container, getCanvasContainer: () => container, getCanvas: () => canvas,
    project: () => ({ x: 1, y: 1 }), hasImage: () => true, queryRenderedFeatures: () => []
});
const menu = [];
const controls = [];
const stores = new Map([['cloudtak', fake({ map })]]);
const api = {
    map,
    pinia: { _s: stores },
    router: fake({}),
    routes: { add: () => {} },
    menu: { add: (item) => menu.push(item.key), remove: () => {} },
    // CHECK_NO_CONTROLS=1 imitates CloudTAK older than 14.5.1
    controls: process.env.CHECK_NO_CONTROLS ? undefined
        : { add: (control) => controls.push(control.key), remove: () => {} },
    float: fake({ has: () => false }),
    bottomBar: fake({}), feature: fake({}), profile: fake({}), breadcrumb: fake({}), cot: fake({})
};

const errors = [];
process.on('unhandledRejection', (err) => errors.push(err));
// Plugins tend to catch their own start-up failures and log them
const logError = console.error;
console.error = (...args) => { errors.push(args.join(' ')); };
const instance = await plugin.install({ component: () => {}, use: () => {} }, api);
await instance.enable();
await new Promise((resolve) => setTimeout(resolve, 2000));
console.log(`ok - enabled: menu [${menu}], controls [${controls}], ${sources.size} map sources, ${layers.size} layers`);
await instance.disable();

// With the plugin already compiled into the web build, the bundle must add nothing
const before = menu.length;
const second = await plugin.install({ component: () => {}, use: () => {} }, { ...api, router: fake({ hasRoute: () => true }) });
await second.enable();
await second.disable();
if (menu.length !== before) errors.push('registered again next to the compiled-in plugin');
else console.log('ok - does nothing when the plugin is already built in');

const urls = [...requests, ...[...sources.values()].flatMap((s) => s.tiles ?? [])];
console.log('requests and tiles:', [...new Set(urls.map((u) => u.split('?')[0]))]);
const relative = urls.filter((u) => !/^[a-z][a-z0-9+.-]*:/i.test(u));
if (relative.length) console.error('not ok - relative URLs break on mobile:', [...new Set(relative)]);
console.error = logError;
for (const err of errors) console.error('not ok - error:', err);
console.log(relative.length || errors.length ? 'not ok' : 'ok - disabled cleanly');
process.exit(relative.length || errors.length ? 1 : 0);
