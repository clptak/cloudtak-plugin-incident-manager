# Experimental runtime bundle

CloudTAK 14.2+ can load a plugin that an administrator uploads, instead of one
compiled into the web build. This folder builds Incident Manager that way. It is
**not ready for users**: keep installing the plugin as described in the main
README.

## Build and check

You need a CloudTAK checkout (14.17.x or 14.18.x) with `npm install` run in both
`app/` and `api/`.

```bash
npm run bundle
```

```bash
npm run bundle:check
```

The archive is written to `dist/bundle/`. Set `CLOUDTAK_DIR` if CloudTAK is not
in `~/CloudTAK`, and `BUNDLE_VERSION` to override the version in `package.json`
(the server refuses a version it already has).

Only files git would commit are built, so your `deployment/` files and
`config.local.ts` are left out. Never add them: every signed-in user can read a
bundle.

Every version tag also builds and checks the bundle on GitHub
(**Actions → Runtime bundle**), which keeps the archive for 14 days.

The bundle loads only on CloudTAK 14.17.x and 14.18.x. It relies on CloudTAK internals, so
after upgrading CloudTAK, retest before widening the range in `build.mjs` and
the `CLOUDTAK_REF` in the workflow.

## What the check shows

Only that CloudTAK's upload validator accepts the archive, that the plugin
enables and disables against a fake app, and that it does nothing when the
plugin is already built into the web app. It cannot show that screens, the map
or DataSyncs work.

## Stand-ins

A bundle cannot import CloudTAK's source, so each file in `src/host/` is swapped
for a stand-in in `shims/`, as listed in `hosts.json`. Many of them use private
CloudTAK internals and can break on any CloudTAK release. Adding a file to
`src/host/` means adding it to `hosts.json` (a test checks this).
