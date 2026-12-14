# Runtime bundle test plan (draft, awaiting go-ahead)

Written 2026-12-04 from reading code only (plugin `multi-op` at 49eea7f4, CloudTAK 14.7.0
plus local patches). No bundle has been built.

## Terms

- **Built in**: the plugin is compiled into the CloudTAK web app. It can use any CloudTAK code.
- **Runtime bundle**: one `index.js` that an admin uploads. CloudTAK hands it only `vue`,
  `vue-router`, `@tak-ps/vue-tabler`, `maplibre-gl` and the Plugin API.
- **Host store**: CloudTAK's live in-memory state. A bundle can reach it through a private
  registry. It works, but CloudTAK can break it in any release.

## Result categories

| Result | Meaning |
|---|---|
| works | Plugin API, browser feature or public REST route |
| workaround | Works only through a private store, copied component, custom server route or reduced form |
| lost | No way from a bundle |
| untested | Not run, with the reason |

## How the experiment is built

1. Branch `experiment/runtime-bundle` in a **separate git worktree**
   (`~/dev/cloudtak-plugin-incident-manager-bundle`). This folder is what port 8080 serves, so
   it is never switched.
2. `src/` stays the same where possible. A repo `bundle/build.mjs` (based on the skill's)
   swaps each CloudTAK import for a small stand-in file in `bundle/shims/`. The list of
   stand-ins is the list of what CloudTAK would need to expose.
3. For items with more than one possible route, a stand-in tries the supported route first
   and the private one second, and logs which one worked.
4. The bundle is named "Incident Manager (experiment)", version 0.0.x.
5. Checks: build, the skill's `check.mjs`, plugin unit tests, then CloudTAK eslint and vue-tsc.
   `check.mjs` only proves the bundle loads, not that screens work.

Deviation from the skill: its own `build.mjs` refuses any CloudTAK import, so the repo build
script is used instead.

## Needed from you before testing

1. **Remove the built-in copy while testing.** With both present, routes, menu and float pane
   collide and failures look like partial success. I would move the
   `CloudTAK/app/plugins/incident-manager` symlink aside (restart the web server if needed)
   and put it back afterwards.
2. **Upload and load** the archive yourself: admin Plugins page, then Enabled.
3. **Test data**: local TAK Server only, with a test incident, two channels, and a second
   non-admin user if available.
4. **Phone**: local CloudTAK is not reachable from a phone (web listens on this Mac only).
   Options: a staging server running 14.7.0 or later; your production server (every user would
   see the experimental plugin listed); or leave phone items untested.

## Tests

"Expect" is a prediction from the code, to be confirmed or disproved.

| # | Item | Routes to try | Manual test (pass when) | Expect |
|---|---|---|---|---|
| 1 | Make Active Mission on open/create | `loadMission` + `makeActiveMission` on the host map store (fails unless the overlay is loaded first) | Create and open an incident; the DataSync chip shows it and a drawn marker lands in it. Repeat after page reload | workaround |
| 2 | Incident and WiSAR keep overlays | a) REST `POST /api/profile/overlay` alone (the server does not echo the change back to the same session). b) then push it into the host's sync worker and `reconcileOverlays` | Overlay appears without reload, in Overlays list, survives reload. WiSAR Keep adds a raster overlay | a likely fails; b workaround |
| 3 | Send areas, segments, rings into folders | a) host `worker.db.add` with mission origin. b) host `worker.conn.sendCOT`. c) REST `PUT /api/marti/missions/:guid/cot` (upstream, confirmed by TAK) | Shape appears on map here and on a second client, in the right folder; edit replaces it; delete removes it. Also with the live connection dropped | c works for sending; map refresh and folder placement unknown |
| 4 | New folders appearing | REST create; no local database write. Then `loadMission(reload)` or wait for the server's change notice | New folder visible in Mission > Layers without reload | workaround or delayed |
| 5 | D4H roster | a) host key-value store is unreachable. b) call `/api/d4h/roster` (custom server file, not in upstream CloudTAK) | Roster and aiding agencies fill in; non-admin sees the filtered list; behavior when offline | workaround (custom route) |
| 6 | Fly to a DataSync item | a) `api.map` using geometry the plugin already has. b) host `worker.db.get`. Confirm `api.feature` misses mission items | Segment, clue and IPP rows recenter the map, including with the overlay hidden | works (a) |
| 7 | DataSync data without `base/subscription.ts` (about 15 files) | a) real host Subscription objects obtained through `loadMission` (keeps cache and live updates, private). b) REST replacement | For each of a/b: logs, features, folders, files, keywords, role. Change from a second client appears (time it). Go offline and reopen the pane. Write while offline | a workaround; b loses offline |
| 8 | Channel picker | copied/rewritten `GroupSelect`; list from `/api/marti/group` or host `loadChannels` | Create Mission and Settings show channels, defaults pre-selected, active-only respected | workaround |
| 9 | `deployment/` and `config.local.ts` | build with example files (this checkout has none, so nothing is baked in today) | Defaults appear on a fresh browser profile. Record: one bundle per agency, rebuild and re-upload for each change, contents readable by any signed-in user | works with limits |
| 10a | Shared Settings DataSync | swap `server`, session token and `std` for stand-ins (the "carries over unchanged" file comment is wrong) | Owner saves, second user receives; non-owner cannot edit; file and property storage both | works after swap |
| 10b | `api.settings` (14.7.0) | small probe: set, get, list, delete | Admin writes, other user reads, non-admin write refused, 1 MB limit error, survives version upload. Built-in path must not touch the property (it throws) | works; admin-write only |
| 11 | Session token | read the app's stored token on each request; no refresh of its own | Normal use works. Expired or invalidated token: does the app refresh and the bundle recover, or does the user see errors | works until expiry; recovery unknown |
| 12a | Float, minimize, WiSAR Tools | `api.float.add` with actions; host float store for position/size | Open, minimize, restore at same place, popout button, WiSAR pane; custom title icon | workaround |
| 12b | Chip bar placement | unchanged: attached by hand to the map using CloudTAK class names | Chips dock beside the DataSync control, drag, hide, navigation banner | workaround |
| 12c | Mobile detection and menu frame | host app store; copied `MenuTemplate` | Narrow window opens as a sheet; wide opens as a float | workaround |
| 13 | Live-change notices; fly to coordinates | browser `BroadcastChannel('cloudtak')` with message names written as text; for logs, check whether any notice arrives | Edit from a second client shows the "updated" banner; coordinate links fly | works |
| 14 | CalTopo and preplans hooks | `window` objects, checked at the moment of use | Test with each partner built in and as a bundle, loaded before and after Incident Manager, and disabled | works, no contract |
| 15a | PDF templates (IAP, ICS 201/234, SAR) | bundler inlines them as `data:` text | Generate each form. Then check the production security rule: `connect-src` does not allow fetching `data:`, and localhost has that rule off, so I would also decode the data directly | local pass; production fetch likely blocked without the fix |
| 15b | Help pages and delayed-load screens | inlined text; single-file build | Every help button opens; every tab and popout loads; record bundle size (limit 25 MB) | works |
| 16a | Phone: popout window | `window.open('')` | Button behavior on phone | lost or hidden |
| 16b | Phone: exports (`<a download>`) | a) unchanged. b) native Filesystem write | PDF, markdown, CSV exports can be found in the Files app | unchanged fails; b workaround |
| 16c | Phone: folder picker | not available on phones | Setting hidden or explains fallback | lost |
| 17 | General | | Plugin disable and re-enable, new version upload, reload with server unreachable (stored bundle loads) | untested |

## Limits of local testing

- Localhost turns off the browser security rules (CSP), so a local pass proves nothing about
  a production web server for network or inline-data access.
- Running offline with DevTools is not the same as a phone losing signal.
- Behavior needing a second TAK client is untested if only one is available.

## Deliverables after testing

- `docs/bundle-results.md`: result per item, evidence, and what CloudTAK would need to expose.
- SDK report: correct the stale "Agency-wide settings: lost" row, record test status, mark as
  delivered in 14.7.0 only the admin-writable settings store and the shared `maplibre-gl`
  module. Not delivered: server-side secrets, user-writable storage. Stays on this Mac.
- A plain-language recommendation on what blocks the transition.
- Follow-up outside this task: the skill's `build.mjs` still blanks `maplibre-gl`.

Nothing is committed or pushed without your approval; `multi-op` and `ccso` are not touched.
