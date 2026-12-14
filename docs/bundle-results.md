# Incident Manager as a runtime bundle: results

Tested 2026-12-04 and 2026-12-05 on local CloudTAK 14.7.0 (plus local patches), port 8080,
in the app's browser pane, as one administrator. Experimental code: branch
`experiment/runtime-bundle` (uncommitted); `src/` unchanged; stand-ins for CloudTAK imports
are in `bundle/shims/`. Bundle size: about 5.6 MB of script, 5.5 MB archive (limit 25 MB).

## Recommendation

**Keep Incident Manager built in for now.** As a bundle it mostly runs, but largely by
reaching into CloudTAK's private internals, which any CloudTAK release can break without
notice. Ask the CloudTAK developer for these before the built-in method is removed:

1. **DataSync data with live updates** (logs, features, files, folders, role). About 15
   files depend on it.
2. **Load a DataSync on the map and make it active.**
3. **Add a map overlay and have it show at once.** A bundle can save the overlay to the
   server, but the open page usually does not notice; the experiment hands it to CloudTAK's
   private background sync worker. Whether a page reload alone shows it was not tested.
4. **Send features into DataSync folders**, with the folders showing without a manual refresh.
5. **The floating window inside the CloudTAK page** (position, size, custom title) and the
   menu frame. This is not the separate popout browser window, which works (user report).

**D4H is a server dependency, not a CloudTAK request.** Built in, the plugin reads the roster
the D4H Personnel plugin saved in browser storage; a bundle cannot read that storage. The
experiment asked the server instead (`/api/d4h/roster`), which worked. That route comes from
the D4H Personnel plugin's server files (`plugin-d4h.ts`, `d4h-sync.ts`), which must be built
into your CloudTAK API; no bundle can carry them. Keep them installed and this works. Changing the plugin to ask the server first is tracked in issue 57. Offline,
the experiment's version has no saved roster to fall back on (by code reading, not tested).

Agency-wide settings are no longer a blocker: CloudTAK 14.7.0 added `api.settings`. The
plugin does not use it yet, only System Administrators can write it, and the built-in copy
throws if it touches it, so the code has to check which way it was loaded.

Before relying on a bundle, still test a phone, a second non-admin user, session expiry and
the production web server (its security rules are off on localhost).

## Result categories

**Works**: Plugin API, browser feature or public server route. **Workaround**: only through
private internals, a copied component, a custom server route or a reduced form. **Lost**: no
way from a bundle was found. **Untested**: not run, reason given.

## Results

| Item | Result | Evidence | What CloudTAK would need to expose |
|---|---|---|---|
| 1 Make Active Mission | workaround | New incident became active and survived reload, through the private map store | Load a mission on the map and make it active |
| 2 Incident overlays | workaround | Overlay created by server request was not seen within 8 s three times and needed the private sync worker; once it appeared unaided after 0.5 s | Overlay API that updates the current tab |
| 2 WiSAR Keep overlay | workaround | User reports the layer appears. No log line, so the route used is unconfirmed | Same overlay API |
| 3 Send areas and rings into folders | workaround | Rings arrived in their management folders through the private worker and live connection. A separate probe filed a point using only public routes (server confirmed, not checked on the map). In "REST mode" ring sends still used the private connection. Edit and delete not separately recorded; second client untested | Add features to a mission with a folder destination |
| 4 New folders appearing | workaround | Folders showed only after the user refreshed the DataSync. Not compared with the built-in copy | Create folders through an API that updates the app |
| 5 D4H roster | workaround | `/api/d4h/roster` (custom server file) returned 150 members. It returned 0 for a while on 12-04; cause not established. Offline and non-admin untested | Server-side plugin routes, or read access to the shared key-value store |
| 6 Fly to a DataSync item | workaround | User reports the map moves, using the private worker; item type not recorded. The public `api.map` alternative was not built | Look up a mission item by id |
| 7a DataSync data, CloudTAK's own class | workaround | Data survived reload (private class) | Mission subscription API |
| 7b DataSync data, public server routes | works online only | Reading data and adding a log entry worked. Changes from a second client untested; writing with the server off untested | Mission subscription API with cache and live updates |
| 7 Reading with the server off | not available either way | Server stopped, page not reloaded. Server routes: "Failed to load mission". CloudTAK's class: "Failed to fetch mission log", although the browser still held the logs (2 and 7 entries). The plugin screens call `log.list({ refresh: true })`, which needs the server. By code reading the built-in copy does the same (not tested), so this is a plugin matter, not a bundle loss | Nothing; the plugin could fall back to the cached copy |
| 8 Channel picker | workaround | Copied picker listed 4 channels through the private worker; selection works on Create Mission and Settings. The public `/api/marti/group` route was not tried | Channel picker component |
| 9 `deployment/` and `config.local.ts` | workaround | Example files are compiled into the script: one bundle per agency, rebuilt for each change, readable by signed-in users | Use `api.settings` instead |
| 10a Shared Settings DataSync | workaround | Create, join and save worked after replacing CloudTAK's request and token helpers. Single admin user only | Server address and authenticated request helper |
| 10b `api.settings` | works (admin) | List, set, get, delete worked; a 1.5 MB value was refused at 1,048,576 bytes. Non-admin refusal untested. Source also sets 5 MB and 1,000 keys per plugin, and says values survive new versions (not tested) | Delivered in 14.7.0 |
| 11 Session token | workaround; expiry untested | Normal use works by reading CloudTAK's stored token. The stand-in cannot refresh it. Expiry not run | Authenticated request helper with refresh |
| 12a Floating window inside the page, minimize | workaround | Opens through `api.float`; position and size come from the private store; custom title icon lost | Header, actions and geometry on the float API |
| 12a Popout (separate browser window) | works | User report: works in a browser outside the app's pane. Uses browser features and the Plugin API's `pinia` | Nothing |
| 12b Chip bar | workaround | Appears on the map, attached by hand using CloudTAK class names | A place to dock a plugin bar |
| 12c Narrow window and menu frame | workaround | The only failure reported in this group was WiSAR (below). Uses the private app store and a copied menu frame. Real phone untested | Menu frame and mobile-layout flag |
| WiSAR run to DataSync | works after setting its address | The test build had no WiSAR address and used the default; with a local address the run worked | Nothing new |
| 13 Live-change notices, fly to coordinates | untested | No second client; fly to coordinates not recorded | A documented event for mission changes |
| 14 CalTopo and preplans hooks | untested | Partner plugins not exercised | Plugin-to-plugin service registry |
| 15a PDF forms | workaround | ICS 201 was correct, decoding the template stored inside the script. IAP, ICS 234 and SAR forms not separately recorded. Production security rules (`connect-src` has no `data:`) never exercised | Ship asset files with a bundle |
| 15b Help pages | works | No failure reported; not every button and tab recorded | Nothing |
| 16a Popout on phone | untested | Phone testing skipped by the user | Native window support |
| 16b Exports on phone | untested | Same. Expected from the code to fail | File save that works on iOS and Android |
| 16c Folder picker on phone | untested | Same. Expected from the code to be unavailable | Native folder access |
| 17 Upload, unload, load | works | Upload succeeded once the local server had file storage (a local setup fault). Unload and load again worked (user report); the loaded bundle stayed after page reloads | Nothing |
| 17 Disable, new version, reload with server off | untested | Not run | |

## Checks

- The bundle skill's build and check scripts passed; the plugin's 533 unit tests passed.
- CloudTAK eslint and vue-tsc were **not** run. `src/` is unchanged and nothing was pushed.
- The check script proves only that the bundle loads.

## Follow-up outside this task

The bundle skill's `build.mjs` still replaces `maplibre-gl` with an empty module, although
CloudTAK 14.7.0 now shares it with bundles.
