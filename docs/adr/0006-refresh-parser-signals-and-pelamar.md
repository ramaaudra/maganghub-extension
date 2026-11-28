# Refresh parser signals & the Pelamar question (resolved)

> Historical note: ADR-0013 supersedes this ADR's open/filling/closed status taxonomy. The DOM anchors and the conclusion that Pelamar is available remain useful; current code derives Status Kuota only from Kuota and Pelamar.

Refreshing a Favorite's Status Lowongan fetches the public detail-page HTML and parses it (ADR-0003) inside an MV3 offscreen document (ADR-0005). This ADR records the concrete DOM signals the parser keys off, confirmed against the live MagangHub detail page via camofox (docs/agents/camofox-browser.md), and resolves the open question from issue #1 / #5: **whether Pelamar is obtainable on the detail page**, which determines whether `Filling` is reliable or merely best-effort.

## Confirmed detail-page structure (recorded via camofox)

The detail page renders its key facts as label/value info rows:

```html
<div class="flex items-center justify-between text-sm">
  <span class="text-muted-foreground">Kuota</span>
  <span class="font-semibold">5 orang</span>
</div>
```

…with rows for `Durasi Magang`, `Lokasi Magang`, `Kuota`, `Pelamar`, and `Tunjangan`. Batch is a badge: `<span class="mh-badge">Batch 1 · 2026</span>`. The apply action is a `<button>Lamar Sekarang</button>`. The values contain Next.js RSC text-splitting comments (`5<!-- --> orang`) which `textContent` collapses to `5 orang`, so the parser reads `textContent` and pulls the leading integer.

## Parser rules (`src/lib/parse.ts`)

- **open** — "Lamar Sekarang" button present.
- **filling** — "Lamar Sekarang" present AND Pelamar ≥ 80% of Kuota (both numbers must parse). Reliable whenever both numbers are available (they are — see below).
- **closed** — the page is recognisably a Lowongan page (has an `<h1>`, info rows, or a Batch badge) but "Lamar Sekarang" is absent. A hard HTTP 404/410 is also `closed` (handled at the fetch layer). This single signal covers Kuota full, Batch closed, and listing-removed-but-rendered, because all three surface as the apply button being gone.
- **unknown** — the page isn't a Lowongan page at all (e.g. a Cloudflare challenge, an empty 200). The parser throws `NotALowonganError`; the caller records `unknown` and preserves the last-known `liveStatus` (no data loss).

The parser and live-page snapshot extractor share the same label/value row reader so refreshed counts and saved fields cannot drift to different selectors. Text is read through `textContent` and whitespace is collapsed before matching: server-rendered text can be split by hydration markers or line wrapping. Indonesian counts are normalized by removing non-digit separators and parsing as whole numbers; a value with no digits remains unavailable rather than becoming zero.

## The Pelamar question — resolved

**Pelamar IS obtainable on the detail page.** The live detail page exposes a `Pelamar` info row with the current applicant count (e.g. "1 orang"). `Filling` (Pelamar ≥ ~80% of Kuota) is therefore **reliable whenever both numbers parse**, not merely best-effort as the MVP spec hedged. The parser computes it directly; the only case `Filling` is unavailable is when the page stops exposing Pelamar or Kuota (a markup change), in which case the status falls back to `open`/`closed` and the breakage is surfaced as a parse failure → `unknown`, never silent.

## Trade-off

Parsing HTML couples the extension to MagangHub's markup (ADR-0003 already accepts this). The signals here are the least-fragile anchors available: semantic-ish class names (`mh-badge`), stable label text (`Kuota`, `Pelamar`, `Lamar Sekarang`), and structural row layout. If MagangHub redesigns, the fallback is "refresh gagal" + the last-known snapshot/liveStatus (no data loss), and the health surface in the popup tells the user the extension needs an update — never silent breakage.

Injection health describes only a Lowongan surface; visiting Beranda, organizer, or FAQ pages does not report a healthy or degraded Lowongan state. The content script writes a health value only when it changes, since repeated writes on mutation bursts would wake every storage listener and cause unnecessary popup refreshes.

List health inspects the first card and reports `degraded` only when both organizer and location are unreadable. Either field may genuinely be absent, while both missing from an existing card means the selector structure no longer matches; a cardless empty result list is healthy, but Lowongan links without recognizable cards indicate a broken card structure. Detail health requires the title, share cluster, and stage sidebar because each is an injection landmark, and it excludes the optional similar-Lowongan grid so an empty recommendation section does not produce a false alarm. No fallback placement is used when an anchor is missing.

List-card extraction uses independent semantic anchors for the heading, logo, and location icon, then tolerates class changes field-by-field. Organizer extraction is surface-specific: the list card uses its primary organizer paragraph, while the detail page's muted paragraph carries the organizer. The detail header and sidebar are disjoint extraction scopes; the sidebar mount uses the application-flow landmarks and excludes repeated listing cards from its fallback search.

The parser collapses internal whitespace in both row labels and values before matching or parsing. MagangHub may split a value across rendered lines or hydration markers, and a split label must normalize to the same key used by the info-row lookup.

The synthetic `lowongan-list-invented-classes.html` fixture is retained as a selector regression case, not as a representation of MagangHub. Its invented `.mh-lowongan-*` field classes verify that semantic fallbacks preserve available title/logo data and leave missing fields empty; the altered-card fixture separately covers loss of the real card anchor and degraded health.

The `__health` value is transient browser-local environment state, outside the `fav:` namespace and excluded from Favorite listing and backup export. It describes the current browser's view of MagangHub, not user-owned Favorite data.
