# Saved filter presets model MagangHub Lowongan search URLs

Date: 2026-11-28

Status: accepted (supersedes earlier draft modeling popup-only Favorites filter presets)

## Context

Browsing Lowongan on MagangHub requires repeatedly combining sidebar facets (Tipe Penyelenggara, Jenjang, Tipe Wawancara, Lokasi, Prodi, Disabilitas), keyword search, and sort order. MagangHub already serializes active filters into the Lowongan list URL — including human-readable `*[label]` parameters alongside pagination (`page`) — yet offers no built-in way to save and reopen recurring searches.

An earlier draft modeled filter presets as popup-internal view state (`{ query, stageFilter, sortKey, tab }`) inside the SakuMagang popup header to filter local Favorites. In practice, that approach crowded the fixed 360px Field-Notebook header (ADR-0008), conflicted with the unfiltered-default Favorites posture (ADR-0012), and solved the wrong problem: the Favorites shortlist is already small and quick to scan, whereas the real recurring filtering pain lives on MagangHub's Lowongan list page.

## Decision

- **A preset is a canonicalized MagangHub Lowongan search URL.** Each record stores `{ id, name, url, summary, createdAt, updatedAt }` in `chrome.storage.local` under `ui:filterPresets:v1`, completely outside the `fav:<uuid>` Favorite namespace so Favorites export/import and schema migrations never touch it.
- **Strict URL validation and canonicalization.** Only `https://maganghub.kemnaker.go.id/magang-nasional/lowongan` URLs with at least one meaningful active filter, keyword, disability flag, or sort parameter are accepted. Transient `page` parameters and blank placeholder parameters (such as empty `keyword=`) are stripped, and remaining query pairs are sorted deterministically so reordered parameters map to the same canonical key for duplicate detection.
- **Readable Indonesian summaries are derived from the URL.** `summary` and the smart `defaultName` (clamped to 40 characters without splitting UTF-16 surrogate pairs) are extracted from MagangHub's `*[label]` parameters, keyword, disability flag, and sort parameter, with a graceful fallback (`Filter MagangHub (<N> parameter)`) if MagangHub renames query keys. Summaries are re-derived on read so formatting improvements apply automatically to previously saved presets.
- **Two synchronized surfaces, zero new permissions.**
  1. On MagangHub's Lowongan list page, SakuMagang injects a compact **Simpan filter** control (with the SakuMagang Route mark and explicit SakuMagang attribution, rendered inside a closed Shadow DOM per ADR-0004) directly beside MagangHub's **Reset Filter** button whenever sidebar filters are active. Absence of **Reset Filter** (unfiltered pages or keyword-only searches) never marks Lowongan list health as `degraded`.
  2. In the SakuMagang popup, a dedicated **Filter** tab sits beside **Aktif** and **Arsip** (keeping the Favorites header clean and compact). Users can save the active MagangHub tab's filtered Lowongan URL — including keyword-only searches — and open, rename, update, or delete presets with inline confirmation.
- **Serialized single-writer mutations across contexts.** Content scripts and the popup route preset writes (`save`, `rename`, `updateUrl`, `delete`) through a serialized promise queue in `src/entrypoints/background.ts` (falling back to the same in-process queue in unit tests with no background listener). This keeps `ui:filterPresets:v1` intact while preventing concurrent lost updates and preserving atomic duplicate-URL and unique-name checks across tabs and the popup.
- **Minimal permission posture preserved (ADR-0001).** Manifest permissions stay `["storage", "offscreen"]` with `host_permissions: ["https://maganghub.kemnaker.go.id/*"]`. Chrome already exposes `tab.url` for host-matched MagangHub tabs without requesting `tabs`, and `browser.tabs.update` / `browser.tabs.create` open saved URLs without additional permissions or SiapKerja session access.
- The on-page save control targets the visible Reset Filter action in the active-filter row when duplicate responsive controls exist; absent or hidden Reset Filter buttons do not mount the control or mark list health as degraded.
- Popup tab resolution uses `browser.tabs.query` without requesting the broad `tabs` permission. When the active tab has no readable URL or is an extension page, the popup selects the most recently accessed non-extension tab in the current window; if querying fails or no candidate exists, no tab is selected. Save, rename, update, and delete outcomes are announced through a persistent polite live region.

## Rejected alternatives

- **Popup-only Favorites filter presets in the Aktif/Arsip header.** Crowds the 360px header, breaks baseline height parity, and solves a secondary problem while leaving MagangHub's multi-facet Lowongan search untouched.
- **Requesting the `tabs` permission to inspect all browser tabs.** Violates SakuMagang's minimal-permission posture (ADR-0001) and is unnecessary because `host_permissions` already grants URL visibility on MagangHub tabs while keeping non-MagangHub tabs opaque.
- **Including saved filter presets in the Favorites JSON backup.** Presets are browser-local search shortcuts rather than curated Lowongan records with Catatan and Status Lamar; keeping them under `ui:filterPresets:v1` avoids coupling Favorite schema migrations to UI shortcut storage.

## Consequences

- `src/lib/filter-presets.ts` owns URL recognition, normalization, canonicalization, Indonesian summary/default-name extraction, name validation, and `browser.storage.local` CRUD with defensive filtering of corrupted records.
- `src/lib/popup-state.ts` includes `FILTER_PRESETS_KEY` in `shouldRefreshPopupForStorageKey` so presets saved from the MagangHub content script sync into an open popup immediately.
- No manifest permission changes, no Favorite schema version bump, and no impact on existing `Aktif`/`Arsip` Favorites flows.
