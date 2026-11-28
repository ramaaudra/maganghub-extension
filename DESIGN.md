---
name: SakuMagang — Popup
description: Field-notebook UI for a credential-free MagangHub favorites tool; sharp corners, Geist sans, one calm blue.
colors:
  background: "oklch(1 0 0)"
  foreground: "oklch(0.145 0 0)"
  card: "oklch(1 0 0)"
  card-foreground: "oklch(0.145 0 0)"
  popover: "oklch(1 0 0)"
  popover-foreground: "oklch(0.145 0 0)"
  border: "oklch(0.922 0 0)"
  input: "oklch(0.922 0 0)"
  muted: "oklch(0.97 0 0)"
  muted-foreground: "oklch(0.556 0 0)"
  accent: "oklch(0.97 0 0)"
  accent-foreground: "oklch(0.205 0 0)"
  secondary: "oklch(0.967 0.001 286.375)"
  secondary-foreground: "oklch(0.21 0.006 285.885)"
  primary: "oklch(0.5 0.134 242.749)"
  primary-foreground: "oklch(0.977 0.013 236.62)"
  ring: "oklch(0.708 0 0)"
  destructive: "oklch(0.577 0.245 27.325)"
  chart-1: "oklch(0.897 0.196 126.665)"
  chart-2: "oklch(0.768 0.233 130.85)"
  chart-3: "oklch(0.648 0.2 131.684)"
  chart-4: "oklch(0.532 0.157 131.589)"
  chart-5: "oklch(0.453 0.124 130.933)"
  sidebar: "oklch(0.985 0 0)"
  sidebar-foreground: "oklch(0.145 0 0)"
  sidebar-primary: "oklch(0.588 0.158 241.966)"
  sidebar-border: "oklch(0.922 0 0)"
  sidebar-ring: "oklch(0.708 0 0)"
  primary-dark: "oklch(0.443 0.11 240.79)"
typography:
  title:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "1.3"
  body:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "1.5"
  label:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "1.3"
  caption:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "1.4"
rounded:
  sharp: "0rem"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.sharp}"
    padding: "16px"
  card-resting-row:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.sharp}"
    padding: "10px 16px"
  card-tray:
    backgroundColor: "transparent"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.sharp}"
    padding: "10px 16px 12px"
  card-active-stage:
    backgroundColor: "oklch(0.5 0.134 242.749 / 0.05)"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.sharp}"
    padding: "16px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sharp}"
    padding: "4px 10px"
  button-outline-hover:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sharp}"
    padding: "4px 10px"
  status-chip:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  link-primary:
    textColor: "{colors.primary}"
    rounded: "{rounded.sharp}"
    padding: "4px 8px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sharp}"
    padding: "4px 8px"
  group-toggle:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sharp}"
    padding: "4px 4px 6px"
---

# Design System: SakuMagang — Popup

## Overview

**Creative North Star: "The Field Notebook"**

The popup reads like a field notebook: sharp-cornered, plain-faced, dependable. Geist's geometric sans sets a Swiss, instrument-like tone; the single calm blue (oklch 0.5 0.134 242.749) is the only chromatic voice and it is used sparingly — to mark the Lowongan a user is still acting on, the link back to MagangHub, and focus. Everything else is ink on paper: near-black foreground (oklch 0.145 0 0) on pure white, with a light-gray border (oklch 0.922 0 0) and a muted field (oklch 0.97 0 0) carrying secondary surfaces. Depth is conveyed by 1px borders and the muted fill, not by shadow; the Card's faint `shadow-sm` is the only elevation and it never grows.

The form language is sharp throughout. Containers, controls, inputs, selects, and status labels are square-cornered (radius `0rem`, from the preset's `--radius: 0rem`). The only rounded form (`rounded-full`, 9999px) is the tiny leading dot (`size-1.5`) inside state signals — *Status Kuota* chips (*Kuota belum penuh / Kuota penuh / Kuota belum diketahui* / *Refresh gagal*) and *Status Lamar* stage chips. Every action surface stays a sharp rectangle; status signals stay fill-less uppercase micro-labels led by a semantic dot.

Voice is plain Indonesian, direct, never alarmist — matching PRODUCT.md. ADR-0008 formally supersedes ADR-0004's original "match MagangHub's own shadcn/Tailwind aesthetic" commitment for the popup: the preset establishes a distinct Field-Notebook identity (blue accent, sharp corners, Geist) rather than a neutral mirror of MagangHub. The injected content-script toggles still mirror MagangHub's "Bagikan" geometry per ADR-0004 and are out of scope for this system.

**Key Characteristics:**
- Sharp rectangles for every surface and control; status chips are sharp uppercase micro-labels with a tiny colored dot.
- One accent (calm blue) used on ≤10% of any screen — active state, link, focus ring.
- Flat by default; the single `shadow-sm` lives on the Card and never escalates.
- Geist Variable for every role; hierarchy is size + weight, never a second typeface.
- 360px fixed popup; tight 8px rhythm; information-dense but calm.
- Plain Indonesian copy; fixed vocabulary (Lowongan, Penyelenggara, Batch, Kuota, Pelamar, Favorite, Catatan, Status Lamar, Status Kuota, Arsip, Preset Filter).

## Brand mark

The production mark is the **Route** symbol: a continuous blue path with square endpoint markers on a Paper tile. It carries the product idea—keeping a path toward a magang opportunity—without borrowing the browser bookmark star, a graduation cap, or a generic briefcase. The canonical source is `src/public/icon/route.svg`; `scripts/render-icon.mjs` rasterizes that same file to the manifest's 16/32/48/128px PNGs, and the popup header displays the SVG source directly.

The mark uses `#0069a8` Field Blue on `#f4f3ed` Paper with a one-pixel neutral boundary. Its visible geometry is inset 15 viewBox units from every side, so the mark does not drift vertically or horizontally between the toolbar, popup, and generated PNG sizes. Do not redraw the path in a component or reintroduce the old Geist monogram; update the canonical SVG and regenerate the PNGs instead.

## Colors

A neutral ink-on-paper palette with one calm blue accent and a reserved destructive red. Status semantics (*Kuota belum penuh* / *Kuota penuh* / *Refresh gagal*) borrow Tailwind's emerald/amber/rose text colors as ad-hoc signal text — they are not general surface tokens and should not be introduced elsewhere.

### Primary
- **Field Blue** (`oklch(0.5 0.134 242.749)`): the single accent. Used on the active-stage card tint (`bg-primary/5` + `border-primary/40`), the *dilamar* stage chip (`bg-primary/10 text-primary`), the *Buka di MagangHub* link, and the focus ring. Never a large-surface fill. In dark mode it deepens to `oklch(0.443 0.11 240.79)`.

### Secondary / Tertiary
- Omitted. The system has one accent; secondary/tertiary roles collapse into Neutral. Chart colors (`chart-1`…`chart-5`, a green ramp) exist as tokens but are unused in the popup today.

### Neutral
- **Paper** (`oklch(1 0 0)`, `--background` / `--card` / `--popover`): every primary surface.
- **Ink** (`oklch(0.145 0 0)`, `--foreground`): all body and heading text.
- **Hairline** (`oklch(0.922 0 0)`, `--border` / `--input`): every 1px boundary — cards, inputs, selects, buttons, group toggles.
- **Field** (`oklch(0.97 0 0)`, `--muted` / `--accent`): secondary surface fill — button hover, the boxed `Cari` input (`bg-muted`), loading skeletons, and status banners.
- **Slate** (`oklch(0.556 0 0)`, `--muted-foreground`): secondary text — subtitles, meta lines, placeholder.
- **Warm Paper** (`oklch(0.967 0.001 286.375)`, `--secondary`): available but currently unused in the popup.

### Named Rules
**The One Blue Rule.** Field Blue is used on ≤10% of any screen. Its rarity is the point — it marks the one Lowongan a user is acting on, the exit link, and focus. A blue button or blue header is a failure of restraint.
**The Status-Color Quarantine.** `bg-emerald-100`/`text-emerald-700`, `bg-amber-100`/`text-amber-700`, `bg-rose-100`/`text-rose-700` are permitted only inside status chips and change-notice banners. They are state signals, never decoration, never a card background, never a button.
**The Destructive Reservation.** `--destructive` (`oklch(0.577 0.245 27.325)`) is for genuine failure only — *Refresh gagal*, import errors. Never use it for a "delete" affordance that is reversible, and never as an accent.

## Typography

**Display Font:** Geist Variable (system sans fallback)
**Body Font:** Geist Variable (system sans fallback)
**Label Font:** Geist Variable — no distinct family; hierarchy is size and weight only.

**Character:** A single geometric grotesque throughout. Geist's even color and open apertures keep a 360px popup legible at 12–16px without a second typeface. There is no display size; the popup's largest text is the 16px section title.

### Hierarchy
- **Title** (Geist, 600, 16px, 1.3): the popup header *SakuMagang* (ADR-0009) and `CardTitle`. The ceiling — nothing in the popup is larger.
- **Body** (Geist, 400, 14px, 1.5): a Favorite's title (`font-medium` at this size), organizer, location, and the Catatan textarea.
- **Label** (Geist, 500, 12px, 1.3): buttons (*Segarkan*, *Segarkan semua*, *Ekspor cadangan*, *Impor*, *Simpan filter ini*, *Terapkan* / *Buka filter*), status chips, sort/select labels.
- **Caption** (Geist, 400, 12px, 1.4): *Terakhir dicek* meta, *Tersimpan* flash, placeholder text, preset summaries, and footer attribution/support links — all `text-muted-foreground`.

### Named Rules
**The No-Display Rule.** The popup has no display/headline scale. 16px is the ceiling; if a screen needs a bigger headline, the screen is wrong for a 360px panel, not the type scale.
**The Single-Family Rule.** Geist Variable is the only family. Introducing a second typeface (serif, mono) breaks the instrument voice; use weight and size for hierarchy instead.

## Layout

The popup is a fixed **360px**-wide panel (ADR-0004), not a responsive page. The header sits on its own bottom border (`border-b px-4 pt-3 pb-2`); the body is a single column with a **10px** vertical rhythm between Favorites (`space-y-2.5`, `p-3`). There are no grids, no sidebars, no multi-column layouts — the 360px width forbids them. Spacing scale in use: 2px (chip vertical), 4px (control vertical), 8px (control gap), 10px (list rhythm, control horizontal), 12px (body padding), 16px (header / card horizontal padding).

**The Read-at-Rest Rule.** A Favorite card is *reading* at rest and *controls* on demand. The resting card is exactly three lines — title + Status Lamar chip, Penyelenggara · Lokasi, then the decision line (seats, Catatan mark, Status Kuota chip, chevron) — at ~80px, so about four fit the 360×600 viewport at a glance. Every control (Status Lamar select, Catatan, Segarkan, Arsipkan, Pulihkan, Hapus permanen, Buka di MagangHub) lives in a disclosure tray opened by clicking the card, which is itself the button. Two exceptions surface outside the tray because they are news rather than chrome: the **change notice** (a seat that moved since the last check) and the two **chips**. Before this rule the card stacked six always-visible bands at ~180px, so two cards filled the panel and a shortlist could not be compared — which is the one thing a shortlist is for.

The header carries the identity row (*SakuMagang* + *Segarkan semua* on `Aktif` only, height-pinned with `min-h-7`), then a borderless three-tab strip (`Aktif`, `Arsip`, `Filter`, with `tabular-nums` counts on `Arsip` and `Filter` when non-empty; the selected tab's 2px underline is the strip's only indicator). On `Aktif` and `Arsip`, the Favorites controls follow: a borderless row with *Urutkan* + *Tahap* underline selects, then a full-width **boxed** Cari field. On `Filter`, those Favorite-specific controls stay hidden so saved MagangHub Lowongan filter presets own the panel cleanly. One rule closes the header — its `border-b` — so the band reads as floating control rows over a filled field, not stacked hairlines (Cards line language). Advisories (health, unchecked count, import result) are single lines, never paragraphs. The *Urutkan* select shows foreground ink once the user moves off the tab's baseline default, so a non-default order is visible at a glance. Footer backup buttons stay on one compact wrapping row, while the trust trigger gets its own full-width row so long Indonesian copy cannot overflow the fixed panel.

Saved Lowongan filter presets in the `Filter` tab follow the same Field-Notebook contract (ADR-0014): sharp corners (`--radius: 0rem`), 1px hairline borders, flat depth (`shadow-sm` on cards only), Geist Variable 12–14px, outline buttons only, and a borderless `EmptyState` with a *Buka Lowongan MagangHub* link when no presets exist. When the active browser tab is on a filtered MagangHub Lowongan URL, the tab surfaces either a contextual save card (*Filter aktif di tab ini* + outline *Simpan filter ini*) or a calm *Aktif di tab ini* highlight on the matching saved preset. Each preset card keeps its name, summary, and *Aktif di tab ini* badge as a calm reading block separated by a hairline divider from an explicit action row led by a Field-Blue outline open/apply button (*Terapkan* on a MagangHub tab, *Buka filter* elsewhere) alongside *Ubah nama*, contextual *Perbarui dari tab ini*, and inline-confirmed *Hapus*, announcing mutations through a persistent polite `role="status"` live region.

Favorites collapse into per-**Penyelenggara** groups when one organizer holds more than three — but only under the sorts grouping is compatible with (`savedAt`, `organizer`, `archivedAt`; ADR-0012). Under *Lokasi* or *Urgensi* the order the label promises is strict — a group that collects every card of one org would silently break the A→Z or the urgency buckets — so cards stand alone and the list reads exactly as labeled. The group header is a *label, not a container*: a chevron, the organizer name (`text-xs font-semibold`), and the stage summary (`text-xs text-muted-foreground`) on one row — no fill, no box, no rule. Only cards carry borders, so a screen of grouped Favorites shows one frame style instead of two competing ones.

Dark mode is tokenized (`.dark` class) but the popup does not currently toggle it; the tokens exist so a future setting can switch without rework.

## Elevation & Depth

Flat by default. Depth is conveyed by 1px hairline borders (`--border`) and the muted fill (`--muted`), not by shadow. The single elevation token in use is the Card's `shadow-sm`, a faint lift that separates a Favorite from the panel background; it never grows on hover, never appears on buttons, inputs, or chips. Focus is an outline, not a lift: `outline-ring/50` using `--ring` (oklch 0.708 0 0).

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest. The only shadow is the Card's `shadow-sm`, and it is constant — never a hover shadow, never a popover shadow. If a new surface needs to feel raised, use a border or `bg-muted`, not a larger shadow.

## Shapes

One form: the sharp rectangle (radius `0rem`, the preset's `--radius: 0rem`). Cards, buttons, inputs, selects, textareas, group toggles, and status chips are all square-cornered. The only curved form in the system is the **tiny dot** (`size-1.5`, `rounded-full`) that leads each status/stage chip — it exists solely to carry the chip's semantic color at 10px, since the sera Badge itself is a borderless, fill-less uppercase text label. Borders are always 1px and always `--border`; no double borders, no dashed dividers. The injected content-script star toggle is out of scope here — it mirrors MagangHub's "Bagikan" geometry (40×40, 14px radius) per ADR-0004, deliberately not this system's sharp rectangle.

### Named Rules
**The Sharp-Everywhere Rule.** Every surface and control is square-cornered (radius 0). The only `rounded-full` in the system is the chip's leading dot, and only because a colored dot is the cleanest way to carry semantic color inside a fill-less label. Never put `rounded-full` on a button, input, card, or the chip itself.

## Components

### Buttons
- **Shape:** sharp rectangle (`rounded-md`, 0rem).
- **Outline (default):** transparent background, 1px `--border`, `text-foreground`, `px-2.5 py-1` (10px×4px), `text-xs font-medium`. Hover: `bg-muted`. Disabled: `opacity-50 cursor-not-allowed`. This is the *only* button style in the popup (*Segarkan*, *Segarkan semua*, *Ekspor cadangan*, *Impor*, *Simpan filter ini*, *Ubah nama*, *Perbarui dari tab ini*, plus the Field-Blue outline *Terapkan* / *Buka filter* action on preset cards).
- **Hover / Focus:** `transition-colors` to `bg-muted`; focus via `outline-ring/50`. No fill change, no lift.
- **Primary (filled):** does not exist by design. See The Manual-Action Rule.

### Status chips
- **Style:** sharp uppercase micro-label (sera Badge — `rounded-none`, `border-0`, `bg-transparent`, `px-0 py-0`, `text-[0.625rem] font-semibold tracking-widest uppercase`), with a `size-1.5 rounded-full bg-current` dot leading the text. Colour carries the semantic:
  - Status Kuota (ADR-0013): *Kuota belum penuh* `text-emerald-600`, *Kuota penuh* `text-amber-600`, *Kuota belum diketahui* `text-muted-foreground`, *Refresh gagal* `text-rose-600`.
  - Status Lamar: *Dilamar* `text-primary`, *Interview* `text-blue-600`, *Diterima* `text-emerald-600`, *Ditolak* `text-rose-600`.
- **State:** chips are read-only labels, never interactive. No stage → no chip. The dot's color is the signal at a glance; the uppercase word confirms it.

### Cards
- **Corner:** sharp (`rounded-xl` resolves to 0rem).
- **Background:** `--card` (Paper); active-stage Favorites tint to `bg-primary/5` with `border border-primary` full (the `ring-primary/40` stays — the full border covers it, and it exists so the card's default hairline ring never reads grey against the brand edge).
- **Shadow:** `shadow-sm` (the only elevation); constant, never on hover.
- **Border:** 1px `--border`.
- **Border / shadow:** resting cards carry `border border-border shadow-sm` — the Cards line language keeps the box as the unit, so the box edge is real (not a 5% ring) and darkens on hover (`hover:border-foreground/25`). The shadow is the single elevation token and never grows.
- **Padding:** `py-0 gap-0` on the FavoriteCard shell — the resting row (`px-4 py-3`) and the tray (`px-4 pt-3 pb-3`) own their own padding, so a collapsed card has no dead space under it. Default Card keeps `py-6`.
- **Resting row:** the whole row is a `<button>` carrying `aria-expanded` + an `aria-label` naming the Lowongan, with an inset focus ring. Hover feedback is the Card's hairline darkening, not a row fill. A separate small chevron target would waste the 360px width and invite mis-clicks. Cursor stays `default`: it is a disclosure, not a link.
- **Tray:** separated by `border-t border-border/70` — a hairline, not a gap, so the expanded card still reads as one object. Enters with `.mh-rise-in` (200ms), the same motion the change notice and alerts use.
- **Seat line:** `tabular-nums`, `whitespace-nowrap`, weight from `seatPressure` — `text-muted-foreground` while calm, `font-medium text-foreground` once tight or full. Colour is never the carrier here; the Status Kuota chip owns that.

### Inputs / Fields
- **Style:** underline — `border-b` only, transparent background, sharp corners (sera convention: `border-b-input focus-visible:border-b-ring`). Used for the Catatan textarea (native `<textarea>` styled with the same underline classes) and the two selects.
- **Cari (exception):** the one boxed input in the popup — sera `Input` with `border border-border bg-muted px-2.5 text-xs` (Cards line language). It is the header's closing element, so it reads as a filled field resting on the header's single bottom rule instead of adding a third hairline to the band.
- **Focus:** `focus-visible:border-b-ring` on underlines; `focus-visible:border-ring` on the boxed Cari. No glow, no full border on the underline controls.
- **Search:** `min-w-0 flex-1`, `type="search"`, explicit `aria-label`.

### Selects (native, sera-styled)
- The *Urutkan*, *Tahap*, and *Status Lamar* selects stay **native `<select>`** styled with the sera underline (`border-b border-border bg-transparent rounded-none`), not the bits-ui `Select` component. Reason: e2e drives them with Playwright's `selectOption`, which only works on real `<select>` elements; the bits-ui Select renders a button + portal listbox that `selectOption` cannot target. This is a deliberate testability constraint, not an aesthetic one — the underline styling matches sera.
- The sort option `stageSeats` is **displayed as "Urgensi"** (ADR-0012): the sort is urgency — active-with-seats, closest-to-full first, done items sunk — not a stage ordering. The *Tahap* filter next to it is the real way to isolate a Status Lamar.

### Why FavoriteCard uses native buttons
- Every control in `FavoriteCard` — the resting-row disclosure, *Segarkan*, *Arsipkan*, *Pulihkan*, *Hapus permanen*, and the *Buka di MagangHub* link — is a **native `<button>`/`<a>`**, not the `Button` component. Reason: importing the `Button`/`buttonVariants` module into a component that also runs `$effect.pre` to reset `catatanDraft` + `bind:value` on the Catatan textarea triggers a Svelte 5 reactivity bug that breaks the save-on-blur flow. `App.svelte` (no such effect) uses the `Button` component freely. The tray's four buttons share one `actionClass` string so they cannot drift apart. See the Don'ts.

### Links
- **Link Primary:** `text-primary underline-offset-2 hover:underline`, sharp rectangle, `text-xs font-medium`. Used for *Buka di MagangHub* — the exit back to the official site, never an in-popup navigation.

### Group toggle (signature)
- A full-width **label**, not a container: no fill and no rule (`px-1 py-2`), with `aria-expanded` and a rotating Hugeicons `ArrowDown01Icon` (`-rotate-180` when expanded, matching the Favorite card chevron). Organizer name (`text-xs font-semibold`) at the start, stage summary (`text-xs text-muted-foreground`) at the end, on one row. The only "section header" in the popup. It gave up its box, then its rule (Cards line language): the cards below already carry borders, and a hairline above them made a screen of grouped Favorites alternate rule and box down a 360px column.

### Empty states
- **Borderless.** Centered text on the panel (`px-4 py-10`): a `text-sm font-medium` line, then a `text-xs text-muted-foreground` line capped at ~15rem so it wraps to two lines, not five. A Card frame around a "nothing here" message draws a box that reads as a broken row.
- Every empty state uses a relevant muted line icon in a fixed 20px slot with a 12px gap. Star marks a first-run active list, Archive marks the archive view, Search marks a filtered result with no match, and Filter marks an empty Filter tab. The shared region has a 175px minimum so changing tabs changes the message, not the popup shell height. This slot is a layout contract, not decoration.

### Trust explainer (signature)
- A disclosure with an underlined `text-primary` summary (*Kenapa SakuMagang tidak minta password?*) and muted body copy. The trigger sits on its own full-width row below the backup buttons, so the credential-free details stay available on demand without taking permanent footer space. The final footer line holds the quiet creator attribution (`Created by @ramaaudra`) and optional support link (`Traktir kopi` on Trakteer) in a wrapping row so both stay inside the 360px panel even at large text sizes. This matches PRODUCT.md principle 1 (trust is a construction, surfaced on demand).

## Do's and Don'ts

### Do:
- **Do** keep every surface and control square-cornered (`--radius: 0rem`); the only `rounded-full` is the status chip's leading dot.
- **Do** use Field Blue (`oklch(0.5 0.134 242.749)`) only for the active-stage tint, the *dilamar* chip, the *Buka di MagangHub* link, and focus — ≤10% of any screen.
- **Do** convey depth with 1px `--border` and `bg-muted`; use `shadow-sm` only on Cards and never larger.
- **Do** write UI copy in plain Indonesian using the fixed vocabulary from `CONTEXT.md` (Lowongan, Penyelenggara, Batch, Kuota, Pelamar, Favorite, Catatan, Status Lamar, Status Kuota, Arsip, Preset Filter, SiapKerja, MagangHub).
- **Do** keep the popup at 360px; reach for the 10px list rhythm (`space-y-2.5`) and 8px control gap (`gap-2`) before adding new spacing values.
- **Do** degrade loudly to the user, silently to the page (PRODUCT.md principle 5): `role="status"` banners for health/import states, never `console.error` in MagangHub's page.
- **Do** title-case all-caps snapshot text at display time (`titleCase`) — MagangHub publishes many titles and Penyelenggara names shouted, and the repair is view-only: `savedSnapshot` stays byte-identical (ADR-0002) and search still matches the raw string.
- **Do** show a number where a number is possible: a never-refreshed Favorite falls back to its saved Kuota and Pelamar rather than instructing the user to press Segarkan. Provenance is stated once, in the tray.

### Don't:
- **Don't** introduce a filled primary button — Status Lamar is manual by design (PRODUCT.md principle 2); a primary fill would imply authority the extension deliberately lacks. Outline buttons only.
- **Don't** ship Svelte, shadcn-svelte, or this design system into the content script (ADR-0004). Injected UI is plain DOM in a closed Shadow DOM and mirrors MagangHub's "Bagikan" geometry, not these tokens.
- **Don't** import the `Button`/`buttonVariants` module into `FavoriteCard` — combined with its `$effect.pre` + `bind:value` Catatan pattern it triggers a Svelte 5 reactivity bug that breaks save-on-blur. Use native `<button>` with inline sera classes there; the `Button` component is fine everywhere else.
- **Don't** replace the native *Urutkan* / *Status Lamar* `<select>` with the bits-ui `Select` — e2e relies on `selectOption`, which needs a real `<select>`. Style them sera-underline instead.
- **Don't** use emerald/amber/rose outside status chips and the change-notice / health banners — they are state signals, not a palette.
- **Don't** add a second typeface or a display size; Geist Variable at 12–16px is the whole hierarchy.
- **Don't** use `--destructive` for anything but genuine failure (*Refresh gagal*, import error).
- **Don't** reintroduce a second full-width rule in the header. Both the 3-tab strip row and the compact *Urutkan* / *Tahap* row stay borderless, Cari is the one boxed field, and the header's single `border-b` closes the band — stacked hairlines are exactly the crowded read the Cards line language removed.
- **Don't** promote a control out of the card's disclosure tray to "make it easier to reach" — the resting card is reading, and every band added back costs the shortlist a comparable row. Only news (the change notice) and status (the two chips) live outside it.
- **Don't** state the same fact on both the resting row and the tray. "Belum dicek" as a chip and "saat disimpan" beside the seat count said one thing twice and wrapped the seat line onto two, which made cards uneven.
- **Don't** render a `savedSnapshot.kuota`/`.pelamar` string under a hand-written label — those values already carry their own ("Kuota: 5"), which is what produced *"Kuota Kuota: 1"*. Go through `src/lib/seats.ts`, which owns the wording.
- **Don't** reseed `catatanDraft` from an incoming record while the textarea has focus. Saving writes to storage, which fires `storage.onChanged`, which re-renders the card — an unguarded `$effect.pre` then discards whatever was typed since the save.
- **Don't** fabricate install counts, ratings, reviews, press, or Kemnaker affiliation, or invent additional logo lockups — the Route mark is the only production identity asset (PRODUCT.md absences).
- **Don't** treat this system as a mirror of MagangHub's aesthetic; the preset establishes a distinct Field-Notebook identity. If the project re-commits to ADR-0004's "feel native to MagangHub" goal, this DESIGN.md and the preset must be revisited together.
