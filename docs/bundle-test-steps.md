# Bundle walkthrough on local CloudTAK (port 8080)

Archive:
`/Users/paulclifton/dev/cloudtak-plugin-incident-manager-bundle/dist/bundle/incident-manager-0.0.1.tar.gz`

The built-in Incident Manager has been moved off port 8080 for the duration
(`~/CloudTAK/app/plugins/incident-manager` is parked at
`~/CloudTAK/incident-manager-plugin-link.aside`).

Use a fresh browser profile (or the in-app browser pane) so old Incident Manager settings
do not hide the built-in defaults. The test build contains only the example deployment
files, with agency name "Bundle Test Agency".

Keep the browser console open. After each group, run `__imBundle.report()` there and
paste the output, plus any red errors.

## Group 0: load

1. Hard-reload `http://localhost:8080` and sign in as a System Administrator.
2. Admin > Plugins: upload the archive, turn on **Enabled**.
3. Settings > Plugins: **Incident Manager (experiment)** > **Load**.
4. Pass: "Incident Manager" is in the main menu and opens.

## Group 1: incident, overlays, data (items 1, 2, 7, 11)

1. Create a test incident with a field channel and a management channel.
2. Pass: both DataSyncs appear in Overlays without reloading; the incident is the active
   DataSync; a marker you draw lands in it.
3. Reload the page. Pass: still loaded, incident still selected and active.
4. Open a different existing incident.
5. Enter some subject information and a log entry; reload; they are still there.

## Group 2: map products (items 3, 4, 6)

1. Send a search area ring and segments to the DataSync.
2. Pass: shapes appear; Mission > Layers shows them in the expected folders without reload.
3. Edit one and resend; delete a search area entry. Pass: replaced, then removed.
4. Click segment, clue and IPP rows. Pass: the map flies to them.
5. In the console: `__imBundle.probeRestFolder('<incident DataSync guid>')`.

## Group 3: settings and server data (items 5, 8, 9, 10)

1. Settings: agency shows "Bundle Test Agency" (fresh profile only).
2. Channel pickers on Create Mission and Settings list channels and keep a selection.
3. Turn D4H personnel on; open Organization. Note what appears.
4. Create or join the Shared Settings DataSync and save a change.
5. Console: `await __imBundle.probeSettings(true)`.

## Group 4: windows, forms, help (items 12, 13, 14, 15)

1. Float pane: move, resize, minimize, restore (same place?), popout, close.
2. Chip bar: docks beside the DataSync control; drag; hide.
3. WiSAR Tools pane opens; **Keep** adds an overlay (needs the WiSAR service).
4. Make the window narrow: the menu opens as a sheet.
5. Generate an IAP, ICS 201, ICS 234 and SAR briefing PDF.
6. Open several help buttons and every tab.
7. If CalTopo or preplans is set up: create an incident with CalTopo; use preplans.

## Group 5: second user, REST mode, offline (items 7, 10b, 11, 13, 17)

1. Second browser with a non-admin user: load the plugin. Change something there and time
   how long until the first browser shows it, or its "updated" banner.
2. As that user: `await __imBundle.probeSettings()` (writes should be refused).
3. First browser: `__imBundle.set('data','rest')`, reload, repeat Group 1 step 5.
4. DevTools > Network > Offline: reopen the pane and read logs. Then `set('data','host')`,
   reload online, go offline again and compare.
5. `__imBundle.set('send','rest')`, reload, send a ring.
6. Settings > Plugins: **Unload**, then **Load** again.

## Teardown (order matters)

1. In **every** browser profile used: Settings > Plugins > **Unload** (a loaded bundle is
   stored and loads again by itself).
2. Admin > Plugins: delete or disable the experiment.
3. Move the link back:

```bash
mv ~/CloudTAK/incident-manager-plugin-link.aside ~/CloudTAK/app/plugins/incident-manager
```
