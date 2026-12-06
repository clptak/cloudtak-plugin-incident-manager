# CloudTAK internals

Everything the plugin takes from CloudTAK's own source goes through this folder
(#58). The rest of `src/` imports from here; `src/lib/hostBoundary.test.ts`
fails if a file reaches outside the plugin.

- One file per CloudTAK module, with the names listed explicitly. Grouping
  modules would change what gets loaded when.
- All type-only imports are in `types.ts`.
- Re-exports only, no logic. A runtime bundle replaces these files, and the list
  is what the plugin needs from CloudTAK that the Plugin API does not offer.
