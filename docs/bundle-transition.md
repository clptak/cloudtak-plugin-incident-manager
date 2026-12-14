# Moving Incident Manager to a runtime bundle: who does what

Written 2026-12-05 from the tests in `bundle-results.md` (CloudTAK 14.7.0).

A **runtime bundle** is a plugin an admin uploads, instead of one compiled into CloudTAK.
It may only use what CloudTAK deliberately offers it (the Plugin API).

## Part 1: what we can do in the plugin now

None of this needs the CloudTAK developer, and the built-in copy keeps working.

| # | Work | Why | Confidence |
|---|---|---|---|
| 1 | Put every CloudTAK internal import behind one folder (for example `src/host/`). The list is `bundle/shims/` on the experiment branch (issue 58) | Switching to a bundle, or adopting a new CloudTAK API, then changes one place | Safe restructuring |
| 2 | Bring the bundle build script into the main branches and build a bundle at each release (issue 59) | Shows early when a change breaks the bundle | Built and loaded in testing |
| 3 | Read the D4H roster from the server first (issue 57) | A bundle cannot read the browser copy | Server read worked for an administrator |
| 4 | Move agency defaults to `api.settings` when loaded as a bundle; keep `deployment/` files and Shared Settings for built-in. Check how the plugin was loaded first: built-in throws on `api.settings` (issue 60) | One bundle then serves any agency | API tested as administrator; plugin changes not built. Only System Administrators can write |
| 5 | Show saved logs when the server cannot be reached, instead of only an error (issue 61) | Improves today's offline use too | Saved logs were present in the browser |
| 6 | Decode the PDF templates in the plugin's own code (issue 62) | Needed for forms inside a bundle | One form checked |
| 7 | Make sure the WiSAR address is set through settings, not only a built-in default file (issue 60) | The test bundle ran with the wrong default | Observed |
| 8 | Try public routes in place of internals: filing into folders, channel list (`/api/marti/group`), fly-to using `api.map` (issue 63) | Each success removes a request from Part 2 | Folder filing confirmed by the server only; other two not tried |

## Part 2: what to ask the CloudTAK developer

Please keep compiled-in plugins until at least requests 1 to 4 exist.

| Priority | Request: please give bundles a supported way to... | Without it |
|---|---|---|
| 1 | Read and write DataSync logs, features, files, folders and role, with live updates and the offline cache | Depends on CloudTAK internals in about 15 files |
| 2 | Load a DataSync on the map and make it the active one | Private internals |
| 3 | Add a map overlay and have the open page show it at once | Saved on the server but usually not shown; needs the private sync worker |
| 4 | Add features into a DataSync folder, and create folders that appear without a manual refresh | Private worker and live connection; folders needed a refresh |
| 5 | Get the server address and make signed-in requests, including session renewal | The plugin reads CloudTAK's stored token; expiry untested |
| 6 | Control the floating window (position, size, title icon) and use the standard menu frame and mobile-layout flag | Private internals, copied component, lost icon |
| 7 | Use the channel picker | Copied component |
| 8 | Look up a DataSync item by id (to fly to it) | Private internals |
| 9 | Dock a plugin bar beside the map controls | Attached by hand to CloudTAK's page layout |
| 10 | Ship files (PDF templates) with a bundle | Files stored inside the script; production security rules untested |
| 11 | Let plugins find each other (CalTopo, preplans) | Informal handshake; untested as bundles |

Questions for the developer:

- When will compiled-in plugins be removed, and how much notice will there be?
- Will plugins still be able to add server routes? D4H depends on two server files.
- Can users other than System Administrators ever write plugin settings?

Already provided, thank you: shared plugin settings and the shared map library (14.7.0).

## Still untested

Non-administrator user, changes from a second user, session expiry, CalTopo and preplans,
disabling and upgrading a bundle, production web server security rules.
