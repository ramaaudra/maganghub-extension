# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone browsing MagangHub for a Lowongan — fresh graduates hunting a first placement, students doing a required internship, career-switchers, and repeat applicants across Batches. Confirmed with the user as the intended audience; the MVP issue's "fresh graduates" framing is the origin story, not the boundary.

The situation is competitive and time-pressured: registration follows a Kemnaker-controlled window, and applicants are selected only after that window. A full Kuota does not stop registration, but it changes the competition signal. The job is to shortlist candidate Lowongan while browsing, remember why each one mattered, track which ones were applied to, and notice quota changes or refresh failures.

The user is browsing the official site in a normal desktop browser tab, not a dedicated app. They may or may not be logged in to MagangHub — the extension works either way.

## Product Purpose

A browser extension that augments the official MagangHub site (maganghub.kemnaker.go.id) with the shortlisting and monitoring features it lacks: local Favorites, Catatan, a manual Status Lamar stage, refreshable Status Kuota, search/sort, and export/import.

It exists because third-party MagangHub "helper" sites appeared that ask users for their real SiapKerja password. Those sites hand government credentials to unofficial, unauditable servers, and users may not recognize the risk. This extension is the safe alternative *by construction* — not by promise.

Success is a user who shortlists Lowongan confidently, never types a SiapKerja password into anything but the official site, and can verify that claim from the permission prompt and the public source.

## Positioning

The product is named **SakuMagang** (ADR-0009) — standalone, and deliberately not "MagangHub …". A name that leads with the platform reads as a product Kemnaker made, which is the exact claim the trust posture forbids and the exact impression the credential-harvesting helper sites trade on. MagangHub is named in the description, where it identifies the site we support.

Safe by construction, not by promise. The extension never reads, stores, or transmits the SiapKerja password or the MagangHub login session (ADR-0001), and the permission set is auditable proof: `storage` + `offscreen` + one host permission for `maganghub.kemnaker.go.id`. No `cookies`, no `identity`, no `<all_urls>`, no backend, no telemetry.

A credential-harvesting helper site cannot truthfully copy this. Neither can a well-meaning competitor that reads the login session to auto-detect applied state — that capability is the exact attack surface this product exists to avoid, which is why Status Lamar is deliberately manual.

The trade-off is stated openly in ADR-0001: features that would need the session (auto-detected "already applied") and a backend (cross-device sync) are given up. Local-first is reversible for sync later via end-to-end encryption; the never-touch-credentials line is permanent.

## Operating Context

Two injected surfaces plus one owned surface:

- **MagangHub list page** (`/magang-nasional/lowongan`) — a star toggle injected into the bottom-right corner of every Lowongan card, plus a compact **Simpan filter** button (with the SakuMagang Route mark) injected beside MagangHub's **Reset Filter** button when sidebar filters are active (ADR-0014). MagangHub is a Next.js SPA: filters and pagination swap cards in place, and list ↔ detail is a client-side route change, so injection re-runs on DOM mutation.
- **MagangHub detail page** (`/magang-nasional/lowongan/<slug>-<uuid>`) — a favorite toggle injected into MagangHub's own share cluster beside "Bagikan", sized to match it, plus a **Status Lamar** stage card ("Lamaranku · catatan pribadi") mounted at the end of the detail sidebar for saved Favorites (ADR-0007). The detail page also renders a "Lowongan Serupa" grid of the same card markup, which stars like the list.
- **Extension popup** — the owned surface. 360px wide, fixed. Houses three tabs: **Aktif**, **Arsip**, and **Filter** (saved Lowongan filter presets).

All injected controls live in closed Shadow DOMs (ADR-0004): styles are isolated from MagangHub's Tailwind and vice-versa, and no framework runtime is shipped to the page.

MagangHub's markup is not under our control. When a selector stops matching, the extension degrades silently on the page and reports `degraded` health, which the popup surfaces as "Extension mungkin butuh update".

## Capabilities and Constraints

**Confirmed shipped:** star toggle on list cards; toggle + Status Lamar stage card on detail pages; cross-surface and cross-tab state sync via `chrome.storage.local`; popup Favorites list (read-at-rest cards with disclosure trays, ADR-0011) with shared empty states; Catatan editor (with star tooltip on page); manual Status Lamar; per-Favorite and "Segarkan semua" Status Kuota refresh aligned with Kemnaker's registration window (throttled, offscreen document, public HTML only, ADR-0005 / ADR-0013); search (including Catatan), Tahap filter, Urgensi and other session-remembered sorts, and sort-conditional Penyelenggara grouping (ADR-0012); JSON export/import with schema migration and local-authoritative merge; **Arsip** — soft-hide Favorites from the active list (restorable, data intact), with Aktif/Arsip tabs, excluded from refresh and the toolbar badge (ADR-0010); **Preset Filter** — save, apply/open, rename, update, and delete canonicalized MagangHub Lowongan search URLs via the injected `Simpan filter` button and the popup's `Filter` tab without adding permissions (ADR-0014); injection health indicator; trust explainer, creator attribution, and Trakteer support link in the popup footer.

**Technical constraints:**
- MV3 extension built with WXT; Svelte + Tailwind + shadcn-svelte in the popup only; plain DOM in the content script (ADR-0004).
- Popup viewport is a fixed 360px-wide panel, not a responsive page.
- Copy is Indonesian throughout the user-facing surface.
- Refresh fetches public detail HTML from an offscreen document (ADR-0005) with credentials omitted, and must stay throttled — it hits a government site we do not own.
- Favorites are schema-versioned (`SCHEMA_VERSION = 6`) with a lazy migration registry; an upgrade must never lose stored Favorites.
- Saved filter presets are stored separately under `ui:filterPresets:v1` so Favorites export/import and schema migrations never couple to UI search shortcuts (ADR-0014).
- Chrome is the primary target (published on Chrome Web Store with automated tag-based publishing); a Firefox build target exists (`wxt -b firefox`) but is not a confirmed shipping commitment.

**Undecided — do not assume settled:**
- **Store artwork updates.** Listing copy (`CHROMEWEBSTORE.md`, `store-assets/cws-listing-copy.md`) and HTML promo/showcase sources (`store-assets/`) exist alongside the Route toolbar icon, while refreshed store screenshots and exported promo tiles still need manual sync in the Developer Dashboard.
- **Firefox as a supported channel.** Build script exists; the commitment does not.
- **Repo and package identity.** The GitHub repo and `package.json` are still `maganghub-extension`. Left deliberately: renaming the repo breaks the public URL this product cites as its auditability proof, and the package name is never user-visible. Package name ≠ product name.

## Brand Commitments

The name is **SakuMagang**, one word, both capitals — carried by the manifest `name`, the popup `<h1>`, and the toolbar icon: the blue Route mark on a Paper surface, rendered from the canonical `src/public/icon/route.svg` by `scripts/render-icon.mjs` (ADR-0009). The popup header shows the mark beside the name; it does not also label the list, because the list already labels itself.

The popup carries its own identity — a "Field-Notebook" look (one calm blue accent, sharp corners, Geist, flat depth) defined by the shadcn-svelte preset "sera" and normative in `DESIGN.md` — so it reads as a plainly different, trustworthy instrument beside the site, not as a mimicry of it (ADR-0008 supersedes ADR-0004's original "match MagangHub's aesthetic" commitment). The injected detail toggle is a separate matter and still mirrors the measured geometry of MagangHub's "Bagikan" button — 40×40, 14px radius, 1px `#e1e7ef` border, white background (ADR-0004, unchanged) — because a differently shaped button in a two-button cluster reads as bolted on, and the content script ships no framework runtime.

Voice: plain Indonesian, direct, no alarm. The health warning and the trust explainer both state facts a user can act on without dramatizing them.

Vocabulary is fixed and non-negotiable across code, docs, and UI: **SakuMagang**, **Lowongan**, **Penyelenggara**, **Batch**, **Kuota**, **Pelamar**, **Favorite**, **Catatan**, **Status Lamar**, **Status Kuota**, **Arsip**, **Preset Filter**, **SiapKerja**, **MagangHub**. See `CONTEXT.md` for each term and its banned alternatives.

## Evidence on Hand

- `CONTEXT.md` — the domain glossary; the authority on terminology.
- `docs/adr/0001`–`0014` — the fourteen architectural decisions, each with its rejected alternative recorded. ADR-0008 supersedes the popup-aesthetic portion of ADR-0004 (the content-script split in ADR-0004 stands); ADR-0013 replaces open/filling/closed with Status Kuota; ADR-0014 models saved Lowongan filter presets.
- GitHub issue #1 — the MVP PRD with 50 user stories; issues #2–#10 are its implementation slices; issue #24 covers saved Lowongan filter presets.
- `test/fixtures/` — recorded HTML fixtures of real MagangHub pages, captured via the Camoufox automation server. These are the ground truth for MagangHub's actual markup and are what the Playwright suite in `e2e/` runs against.
- Open-source repository: `https://github.com/ramaaudra/maganghub-extension` — the auditability claim rests on this being public.
- Live Chrome Web Store listing: `https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf`, documented in `CHROMEWEBSTORE.md` and `store-assets/`.

**Absences future work must not fabricate:**
- **No fabricated install counts, ratings, reviews, or testimonials.** Never invent social proof or usage numbers not backed by a real source.
- **No press, endorsement, or affiliation with Kemnaker.** The extension is unofficial and third-party; implying otherwise would be false and would undermine the trust posture it is built on.
- **No additional logo lockups.** The Route mark (`src/public/icon/route.svg`, ADR-0009) is the sole production brand mark.
- **No telemetry or analytics**, by design — so no usage data exists to cite.

## Product Principles

1. **Trust is a construction, not a claim.** Every feature is judged first on whether it needs the SiapKerja session or a server. If it does, it does not ship. Auditable permissions and public source are part of the product, not the README.
2. **Manual beats magic when magic costs credentials.** Status Lamar is user-set because detecting it would require reading the login session. Where automation would breach the posture, make the manual path fast and obvious instead of apologizing for it.
3. **The user's data outlives the listing.** A Favorite keeps an immutable snapshot alongside a live reference (ADR-0002). A removed Lowongan, a failed refresh, a schema upgrade, an unlucky import — none of them may lose what the user saved.
4. **Feel native on MagangHub; stay unmistakably separate in the popup.** Injected UI adopts the host page's geometry and idiom (ADR-0004), while carrying clear SakuMagang attribution where ownership matters (stage card, `Simpan filter`). The popup carries its own Field-Notebook identity (ADR-0008) so its credential-free, third-party posture is legible at first glance.
5. **Break loudly to the user, silently to the page.** MagangHub's markup will change. When it does, never throw into their page or log errors in their console — degrade, and tell the user plainly in the popup that the extension needs an update.

## Accessibility & Inclusion

- Injected toggles are real `<button>` elements with `aria-pressed` and Indonesian `aria-label`s that change with state; the icon-only detail toggle carries `title` for pointer users alongside `aria-label` for assistive tech.
- Toggle state is mirrored to a light-DOM `data-filled` attribute so it is observable without piercing the closed Shadow DOM.
- Popup controls carry explicit `aria-label`s; transient status messages use `role="status"`.
- No product-specific conformance standard has been established with the user. Treat WCAG 2.2 AA as the working floor rather than a confirmed requirement.
