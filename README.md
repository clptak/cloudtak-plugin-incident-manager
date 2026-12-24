# cloudtak-plugin-incidentManager

A CloudTAK floating-pane plugin: a SAR Incident Manager, porting the Incident
Manager tab from a legacy SAR TAK Electron app into native CloudTAK Vue.

## Branches

- **`main`** — generic defaults for public use (neutral labels, placeholders, and docs).
- **`ccso`** — agency-specific fork with Coconino/CCSO labels, default agencies, patrol-report wording, and reference PDFs.

## What it is

A single plugin mounted under `api/web/plugins/incident-manager/`. It adds an
**Incident Manager** main-menu entry that opens a draggable/resizable floating
pane (built on the host `FloatingPane`). Inside: a left vertical nav and
horizontal **Main / Task / Dashboard** tabs.

## Features

- **Create | Open**
  - **Create Incident (DataSync)** — creates a DataSync (TAK Mission) via the CloudTAK API,
    with SAR detail fields, multi-format coordinate parsing, and an optional
    "Create Caltopo map" checkbox (delegated to the caltopo-sync plugin).
  - **Open Existing Incident (DataSync)** — lists missions and activates the selected one.
- **Logger** — Initial Information (incident details + MPS/CFS parse → mission logs), Search Area (LPB
  rings → mission features over CoT), Search Urgency, Search Scenarios, Risk
  Assessment (Objectives/Strategies/Tactics), Incident POST (patrol report .md).
- **Dashboard** — sortable combined log table for the active mission.
- **Shared Settings** — one set of agency settings for the whole team, kept on a DataSync (see below).
- [CASIE](https://www.wcasie3.com/) / Task / Wrap Up — placeholders / report reuse, matching the source.

## Integration paths (all native, no core changes)

- Mission logs (write): `Subscription.load(guid).log.create(...)`.
- Mission logs (read): `sub.log.list({ refresh: true })`.
- Mission map features: `mapStore.worker.conn.sendCOT(feature)` with
  `properties.dest = [{ 'mission-guid': guid }]`.
- Caltopo: `window.__cloudtakCaltopo.createMap(...)` runtime contract.
- **Minimize float → plugin chip bar** (plugin-owned overlay beside DataSync; works on stock CloudTAK without a host PluginPane patch): see [float-minimize-to-bottom-bar.md](./float-minimize-to-bottom-bar.md).

## Installation (VPS / Docker Compose)

This is a **build-time** CloudTAK web plugin. It is not a separate container or service. To install it on a VPS, you rebuild the CloudTAK web/API image with the plugin repo included in `WEB_PLUGINS`.

**Service name:** Examples below use `api` as the Docker Compose service that builds the CloudTAK web image. Your deployment may name this service differently (e.g. `web`, `cloudtak`, `cloudtak-api`). Substitute your service name in `docker compose build … <service>` and in `docker-compose.override.yml`.

If you do not already have CloudTAK running on your VPS, start with the official docs: `https://docs.cloudtak.io/deploy/`.

### Prerequisites

- A working CloudTAK Docker Compose deployment (usually a `~/CloudTAK` clone on the VPS).
- SSH access to the VPS with permission to run Docker (typically your user is in the `docker` group).
- Outbound HTTPS access during `docker compose build` (Docker will clone the plugin repo during the build).

### Step-by-step

1. SSH into your VPS.
2. Change into your CloudTAK directory (adjust if yours is different):

```bash
cd ~/CloudTAK
```

3. Rebuild the web/API service (shown as `api` below) with this plugin pinned to a known release tag:

```bash
docker compose build \
  --build-arg WEB_PLUGINS="https://github.com/clptak/cloudtak-plugin-incident-manager.git#v0.1.3" \
  api
```

4. Restart CloudTAK:

```bash
docker compose up -d
```

### Important: local plugin copy on the VPS

Many Docker Compose stacks (including `tak-stack`) **copy the whole CloudTAK tree into the image** before running `bin/plugin.ts`. If `api/web/plugins/incident-manager/` already exists on the VPS, CloudTAK **skips cloning** from `WEB_PLUGINS` and uses that local folder instead.

Before rebuilding, update the local plugin checkout on the VPS:

```bash
cd ~/tak-stack/CloudTAK/api/web/plugins/incident-manager   # adjust path if different
git fetch --tags
git checkout ccso          # or main for the generic branch
git pull
git checkout v0.1.4-ccso # ccso branch release with Docker build fixes (or v0.1.3 on main)
```

Verify the fix is present (should show `const mission = activeMission.value`, not `activeMission.value.name` directly):

```bash
sed -n '609,615p' src/components/panes/DashboardTab.vue
```

Then rebuild from your stack directory:

```bash
cd ~/tak-stack
docker compose build cloudtak-api --no-cache
docker compose up -d
```

### Shared Settings (one set of settings for your whole team)

Incident Manager has settings such as your agency name, incident types, subject types, aiding agencies, roster, default channels, CAD time offset and event symbols. Without Shared Settings, each of these is saved only in the browser where it was typed, so every person on every computer enters them again. Shared Settings saves them in one DataSync on your TAK Server, and everyone who can see that DataSync gets the same settings on any computer or phone.

**Set it up once (one person):**

1. Fill in the settings you want everyone to have in Incident Manager → **Settings**. They become the starting values.
2. In the **Shared Settings** card at the top of Settings, pick the channels your team uses under **Share on channels**.
3. Click **Create shared settings**.

A DataSync named like *Example County SAR - Incident Manager Settings* is created. Nobody else has to do anything: the next time a team member opens Incident Manager, it finds that DataSync on their channels and uses it. The Shared Settings card shows which DataSync the settings come from.

**Who can change them:** the person who created it is the **Owner** (green badge), and changes they make in Settings are saved for everyone. Everyone else is **Read-only** (grey badge) and sees the settings with the boxes greyed out. An owner using a different computer, or someone made an owner in TAK, subscribes to the settings DataSync once in CloudTAK's **Data Syncs** and clicks **Refresh** in the Shared Settings card to get the Owner badge.

**Good to know:**

- Each computer keeps a copy, so settings still work offline and catch up when the server can be reached again.
- **Case File Folder** is not shared. It is about where files save on that computer.
- Several agencies on one TAK Server: each creates its own on its own channels, and people only see the one on their channels. See [State or regional servers](#state-or-regional-servers-settings-per-agency) below.
- To stop sharing, delete the DataSync in TAK. Everyone goes back to the settings saved in their own browser.
- When shared, the settings win over `config.local.ts` (below). A setting the shared DataSync does not have still falls back to `config.local.ts`.
- For troubleshooting: Incident Manager finds the DataSync by the keyword `im-settings`, not by its name, so renaming it is fine. On TAK Server 5.9+ each setting is stored as a Mission Property; older servers get an `incident-manager-settings.json` file on the DataSync.

#### State or regional servers: settings per agency

On a server shared by several agencies, an administrator can set up each agency's settings, so its members get them without typing anything:

1. Open Settings. In the Shared Settings card, open **Set up settings for another agency**. You don't need Shared Settings of your own first.
2. Enter the agency's name, tick **only that agency's management channel**, and click **Create agency settings**. You must be on that channel yourself. You become its owner; the settings in use on your computer do not change.
3. Pick the new DataSync in the card's list to fill in that agency's settings, then pick your own again (or *This browser's own settings*).

Each agency has one settings set, named *&lt;agency&gt; - Incident Manager Settings*. Entering an agency that already has settings shows an error; pick its DataSync in the list to change it instead.

Which settings a person gets:

- Settings they picked in the card's list always win on that computer.
- Otherwise, if only one settings DataSync is on their channels, that one.
- Otherwise, if one DataSync's channels all fall inside another's (an agency's channel inside a statewide one), the agency's wins.
- Otherwise (for example someone on two agencies' channels), the card asks them to pick, and remembers the choice.

Each agency can also have its own IAP template libraries. With the agency's settings in use, an owner ticks the libraries that belong to it in the **IAP Template Libraries** card. *Import template* and *Save to library* then use only those. With none ticked, everyone sees every library on their channels. A ticked library that was deleted, or isn't on someone's channels, is flagged in Settings and in *Import template*.

### Incident types

The buttons under **Incident Type** on Create Incident (DataSync) come from Settings → **Incident Types**. Out of the box they are Search, Rescue, Recovery, Evidence, Wildland Fire, Disaster and Other. An agency can rename them, drag them into any order, remove them, or add its own (for example *Warrant Service* or *Barricade*), then click **Save**. With [Shared Settings](#shared-settings-one-set-of-settings-for-your-whole-team), the list is the same for the whole team.

Each type has three switches for what an incident of that type gets:

| Switch | What it turns on |
|---|---|
| **Search tools** | The search screens: Search Urgency, Search Scenarios, Lost Person Behavior, Motion Model Tools, Search Area, Segmentation, Initial Consensus, [CASIE](https://www.wcasie3.com/) and Clues |
| **Subject profile** | The Subject Profile field on Create Incident (DataSync) |
| **ICS 207 / 209** | Adds the ICS 207 (organization chart) and ICS 209 (status summary) to the IAP |

Each type also has a short saved name shown as *Saved as `warrant-service`*. It is written on every incident created with that type and never changes, so renaming a type is safe. Incidents created with a type that was later removed keep working: built-in types keep their original behavior, and other types simply get none of the extras.

### Deployment settings (`config.local.ts`)

Shared settings for this CloudTAK go in `config.local.ts` in the plugin folder. They are compiled into the web bundle when the image is built. Without the file, the plugin uses its built-in defaults. Each user can still override most values in the plugin's Settings tab; those overrides are saved in that user's browser and a rebuild does not change them. With [Shared Settings](#shared-settings-one-set-of-settings-for-your-whole-team), the shared values replace those browser overrides for everyone.

`config.local.ts` and `deployment/` are gitignored and never committed, so `git pull` leaves them alone. A fresh clone does not have them, and neither does a plugin folder that an update script deletes and re-copies.

Create it once, next to `config.local.example.ts`:

```bash
cd ~/tak-stack/CloudTAK/app/plugins/incident-manager   # adjust path if different
cp config.local.example.ts config.local.ts
nano config.local.ts
```

| Key | Purpose |
|---|---|
| `yourAgency` | Your agency name, used in Resources and documents |
| `useD4hAidingAgencies`, `useD4hPersonnel` | Read agencies / personnel from the D4H plugin (`true`) or from staged files (`false`) |
| `searchOpTemplateId` | DataSync template id for search OPs. Empty picks the template named SAR |
| `wisarUrl` | WiSAR server for this CloudTAK |
| `aidingAgenciesFile`, `personnelFile`, `subjectProfilesFile`, `lpbTableFile` | Basenames of list files you copy from `deployment.example/` into `deployment/`. A missing file is skipped |
| `eventIconsFile` | Optional CAD Type symbol map ([docs/event-icons.md](docs/event-icons.md)) |
| `cadUtcOffset` | UTC offset of times in pasted CAD calls (default `-07:00`) |
| `defaultFieldChannels`, `defaultMgmtChannels` | Channels pre-selected on Create Incident (DataSync) ([docs/default-channels.md](docs/default-channels.md)) |

Values in `config.local.ts` are readable by anyone who can load CloudTAK. Do not put secrets in it.

### Updating on a tak-stack VPS: `scripts/vps-update.sh`

Use this script instead of running `git pull` by hand. It backs up `config.local.ts` and `deployment/` to `~/tak-stack/plugin-config-backups/incident-manager/` and pulls the branch (fast-forward only). If either one is missing afterwards, it puts it back. It also lists any settings that are new in `config.local.example.ts`.

```bash
~/tak-stack/CloudTAK/app/plugins/incident-manager/scripts/vps-update.sh
```

To also rebuild and restart through `~/tak-stack/cloudtak-update.sh`, and then confirm the running image has `config.local.ts`:

```bash
~/tak-stack/CloudTAK/app/plugins/incident-manager/scripts/vps-update.sh --rebuild
```

Options: `--branch <name>` (default `ccso`), `--init` (create `config.local.ts` from the example when none exists), `-y` (no prompts). Set `STACK_DIR` if your stack is not `~/tak-stack`.

### Persist the plugin across future rebuilds (recommended)

If you later run `./cloudtak.sh update` or `docker compose build` without re-supplying `WEB_PLUGINS`, the plugin will not be included in the rebuilt image. The most reliable approach is to persist it in `docker-compose.override.yml` next to your `docker-compose.yml`.

Create or edit `docker-compose.override.yml` and add this under your web/API service (shown as `api`):

```yaml
services:
  api:
    build:
      args:
        WEB_PLUGINS: "https://github.com/clptak/cloudtak-plugin-incident-manager.git#v0.1.3"
```

If you already use `WEB_PLUGINS` for other plugins, set it to a **comma-separated list** of git URLs (no spaces):

```text
WEB_PLUGINS="https://github.com/org/plugin-a.git,https://github.com/org/plugin-b.git,https://github.com/clptak/cloudtak-plugin-incident-manager.git#v0.1.3"
```

### Verify it worked

- Open your CloudTAK web UI and do a hard refresh (Ctrl+Shift+R / Cmd+Shift+R).
- Open the main menu and confirm there is an **Incident Manager** entry.
- Click it and confirm the floating pane loads.

### First use notes

- To create/open missions and write mission logs, you must be logged in.
- For mission log writes, you generally need to **Subscribe** to the mission on the map first (and enter the mission password if required by your TAK Server).

### Updating the plugin

To update, change the pinned tag/commit in `WEB_PLUGINS`, rebuild the web/API service, restart CloudTAK, and hard refresh your browser.

### Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No “Incident Manager” menu entry | Plugin is not in the image you are running | Rebuild the web/API service with `WEB_PLUGINS` and restart (`docker compose up -d`) |
| It worked before, but disappeared after an update | `WEB_PLUGINS` was not persisted | Add the `docker-compose.override.yml` snippet above, then rebuild the web/API service |
| `docker compose build` fails vue-tsc on incident-manager | VPS is building a stale local plugin copy (wrong branch/commit) | Update the local plugin checkout (see above), verify `DashboardTab.vue`, then rebuild with `--no-cache` |
| Pane loads but mission actions fail | You are not subscribed / not authorized for the mission | Subscribe to the mission on the map (mission password if required) |
| UI looks unchanged after rebuild | Browser cache | Hard refresh (Ctrl+Shift+R / Cmd+Shift+R) |
| Deployment settings missing after a rebuild | `config.local.ts` was not in the plugin folder when the image was built | Run `scripts/vps-update.sh --rebuild`; it restores the file from its last backup and checks the running image |

Loading the plugin as an uploaded runtime bundle is experimental; see [bundle/README.md](bundle/README.md).

## Optional integrations

- **Caltopo**: The “Create Caltopo map” checkbox calls a runtime provider published by a separate plugin (via `window.__cloudtakCaltopo`). If that provider is not installed/enabled, Caltopo creation is skipped.
- **D4H**: The Organization/Resources tabs ask the CloudTAK server for the roster (`/api/d4h/roster`, from the D4H Personnel plugin's server files), and keep a copy of the answer in the browser, per user, for when the server cannot be reached. Without those routes they read the roster D4H Personnel writes into CloudTAK KV (keys like `d4h:roster`). With neither, the screens prompt you to sync in D4H Personnel.

## Roadmap

CSV upload support for personnel and equipment rosters will be added in a future update.

## Dev

```sh
ln -sf "$PWD" ~/CloudTAK/api/web/plugins/incident-manager
cd ~/CloudTAK/api/web && npm run serve
```

Then open the **Incident Manager** entry from the CloudTAK main menu.
To validate like the CloudTAK Docker build gate, run `bash scripts/check-like-docker.sh ~/CloudTAK/api/web`.

## Releases and changelog

Release notes are built from commit messages, grouped by the GitHub issue
each commit names in brackets: `(#25)`, `(#17 phase 3)` or `(Closes #20)`.

Preview what the next release will list:

```sh
npm run changelog
```

To release, tag and push. The **Release notes** workflow publishes a GitHub
Release and adds the notes to `CHANGELOG.md` on that branch:

```sh
git tag v0.1.5 && git push origin v0.1.5             # multi-op
git tag v0.1.5-ccso ccso && git push origin v0.1.5-ccso   # ccso
```

`v*-ccso` tags are compared with the previous `-ccso` tag, and other tags
with the previous plain `v*` tag. Pull after a release to get the
`CHANGELOG.md` commit.
