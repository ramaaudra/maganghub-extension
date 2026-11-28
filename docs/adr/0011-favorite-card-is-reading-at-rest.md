# A Favorite card is reading at rest, controls on demand

The popup's Favorite card grew a band per feature. By the time Archive (ADR-0010) landed it stacked six always-visible rows — title, seat strip, change notice, Status Lamar select, action row, Catatan textarea — at roughly 180px each. In a 360×600 popup that means **two cards fill the viewport**. A user with eight shortlisted Lowongan could not see them together, and comparing seats across Penyelenggara meant scrolling a form. Comparing candidates is the one thing a shortlist exists for, and the card had optimized against it.

The reported symptom was "sulit dibaca, crowded, sangat text heavy". The cause was not type or spacing; it was that every card rendered its full editing surface whether or not the user was editing.

## The decision

**A Favorite card renders reading at rest and controls on demand.**

- **The resting card is three lines**, ~76px, so roughly six fit the viewport: (1) title + Status Lamar chip, (2) Penyelenggara · Lokasi, (3) the decision line — seat count, a Catatan mark when a note exists, Status Kuota chip, chevron.
- **Every control lives in a disclosure tray**: Status Lamar select, Catatan textarea, Segarkan, Arsipkan, Pulihkan, Hapus permanen, Buka di MagangHub, and the "terakhir dicek" provenance line. The whole resting row is the toggle — a 360px row with a separate 24px chevron target wastes the width and invites mis-clicks.
- **Two things stay outside the tray** because they are news, not chrome: the **change notice** (a quota count that moved since the last check — the user must not have to open a card to learn the quota is full) and the **two chips** (they *are* the resting-state summary).
- **Cold Favorites show numbers, not instructions.** A never-refreshed Favorite falls back to the Kuota and Pelamar captured in its snapshot at star time. Previously every unchecked card said "tekan Segarkan" — instructional prose repeated N times, in place of numbers the user had already seen on the card they starred. `src/lib/seats.ts` normalizes both sources behind one shape and owns the wording.
- **All-caps source text is title-cased at display time.** MagangHub publishes many titles and Penyelenggara names shouted ("PERAWAT KESEHATAN", "RUMAH TAHANAN NEGARA KELAS IIA"). `src/lib/titlecase.ts` repairs strings that are *entirely* uppercase, preserving acronyms (PT, RSUD, UPT, PLN), Indonesian particles, and roman numerals. `savedSnapshot` is untouched — this is a view function, so ADR-0002's immutability holds and `searchFavorites` still matches the raw string.
- **The group header gave up its box.** It was a filled, bordered bar as tall as a card band, so a screen of grouped Favorites alternated two competing container styles. It is now a label — chevron, organizer, stage summary — on a bottom rule. Only cards carry borders.

The header and footer were compressed on the same principle: tabs and sort share one baseline row, and every advisory (health, unchecked count, trust promise) is one line rather than a paragraph.

## Rejected alternatives

- **Keep every card fully expanded, and fix crowding with type and spacing alone.** The measured problem is vertical: six bands at 180px cannot be tuned into a comparable list at 360×600. Tightening leading would have made a dense card denser and still shown two of them.
- **Expand the card on hover.** A hover-expanded row reflows the list under the pointer and is unreachable by touch and keyboard. Click is explicit and works for every input mode.
- **Auto-expand cards with an active Status Lamar.** Considered and offered to the user. It makes card height depend on data, so the list's rhythm changes as stages are set, and the user loses a stable scan target. Rejected in favor of uniform resting height; the active-stage tint already singles those cards out.
- **Move controls to a detail view or a modal.** A second screen in a 360px popup costs a navigation model and a back affordance for what is one row of buttons. Inline disclosure keeps the card in context.
- **Normalize the shouted titles at capture time.** That would mutate `savedSnapshot`, which ADR-0002 forbids, and would bake an irreversible guess into storage. Display-time repair is reversible and keeps search matching what the page actually said.
- **Show live and snapshot seats together on one line.** Two provenances on one line invites reading a stale number as a fresh one. One source at a time, with the qualifier stated once in the tray.

## Consequences

- `FavoriteCard.svelte` owns a local `expanded` flag. It is component state, not persisted and not lifted: a collapse preference that survived popup close would fight the "default to scannable" intent, and cards are keyed by UUID so a storage sync does not reset it.
- **Catatan is now focus-guarded.** Saving writes to `chrome.storage`, which fires `storage.onChanged`, which re-renders the card. The `$effect.pre` that reseeds `catatanDraft` now skips while the textarea has focus; without the guard a save mid-edit discards everything typed since. This surfaced as a real e2e failure, not a theoretical one.
- **e2e drives the disclosure.** `e2e/pages/popup.ts` gains `favoriteCard`, `expandCard`, `openCard`, and `openFirstCard`; specs that touch a control open the card the way a user would. Assertions about *reading* (seats, chips, change notice) deliberately run against the unexpanded card, so the resting state stays covered.
- Two new pure modules, `src/lib/seats.ts` and `src/lib/titlecase.ts`, unit-tested without a browser (prior art: `filter.ts`, `group.ts`). `seats.ts` shares `NEAR_FULL_THRESHOLD` with the refresh parser for presentation-only seat pressure; the Status Kuota chip itself comes from the counts.
- Fixes a live display bug: `savedSnapshot.kuota` holds a *display string* that already carries its label ("Kuota: 5"), and the popup rendered a hand-written "Kuota" in front of it, showing **"Kuota Kuota: 1"**. All seat wording now goes through `seats.ts`.
- The card's layout remains storage-agnostic. The live status taxonomy and its schema migration are defined separately by ADR-0013; the content script remains untouched.

The popup shell keeps one boxed Cari input, with Urutkan and Tahap as underline controls, and reserves the identity-row height when the refresh action appears only on Aktif. This keeps the header's layout stable across tabs and text scaling. The underline selects can wrap at 200% text size, and the tab targets retain a 30px height with their selected underline aligned to the strip baseline. The three-tab strip stays borderless, the empty-list state differs from a no-match result, and one unchecked-Favorite coach appears above the list rather than once per card. Backup and trust controls sit below the list so they do not compete with candidate scanning.

The three-tab strip follows the [WAI-ARIA Tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): tabs reference the shared panel, focus roves within the strip, and Left/Right/Home/End move between tabs with selection following focus. The panel owns the main scrolling region, leaving the compressed header and footer stable while users browse a long list.

Organizer groups default to expanded and retain their collapse state by organizer while storage updates rebuild the visible list. A group is only introduced when the filtered and sorted results contain enough candidates to justify the summary; collapsing is view state, not Favorite data. The toolbar uses a single disclosure icon for both row and group expansion.

The in-flight refresh set is reassigned after each mutation because `$state` deeply proxies plain objects and arrays, not built-in `Set` instances; Svelte provides `SvelteSet` when in-place Set mutations need to be reactive. This keeps the current Set-based state updates visible to the template.

The seat count's visual emphasis follows seat pressure, while color remains the semantic signal of the Status Kuota chip. Status Lamar chips render without an entrance animation, and the Catatan mark stays text-free with a small dot so a note is visible without competing with its contents. Expanded provenance reserves the cold-state two-line height after refresh, preventing the card and footer from shifting as the label shortens.

The Favorite-card focus ring uses the fully opaque ring color rather than a translucent variant: its state change must remain distinguishable against the card background under [WCAG 2.2 Success Criterion 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) and the [Focus Appearance guidance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance). The measured 30% ring is 1.58:1, while the opaque ring is 5.85:1.

The shared `--ring` token also uses Field Blue for keyboard focus. The previous grey measured 2.59:1 against white and 2.06:1 against the underline-control hairline, below the 3:1 non-text focus indicator floor. Global focus outlines use a 2px ring, with full-bleed Favorite and group controls placing it inside their edges to avoid clipping. The base border color stays in Tailwind's base layer; an unlayered universal border rule would outrank layered border utilities and flatten component states.

Popup empty states reserve a shared 175px region and use a fixed 20px semantic icon slot with a 12px gap, keeping Aktif and Arsip aligned as their descriptions vary. Relative refresh age uses Indonesian thresholds of under 60 seconds for “baru saja”, under 60 minutes for minutes, under 24 hours for hours, and days thereafter; missing or invalid timestamps show no age. Refresh feedback uses a brief static Field Blue wash, while reduced-motion mode removes movement and retains color/opacity feedback.

The expanded Favorite tray uses a container query so its label and control columns stay together at normal card width and the select moves to a full row below 280px. The popup keeps its 360×600 shell fixed, with header and footer stationary and only the main list scrolling.

Display-time title casing is deliberately conservative: only all-uppercase strings change; mixed-case text and strings containing digits remain untouched. Known acronyms and institutional numerals are preserved, while a short list of unambiguous particles is lowercased away from the first word. Roman-numeral matching is limited to I/V/X with A/B suffixes because the broader numeral alphabet collides with ordinary Indonesian words; punctuation and repeated whitespace are preserved. These repairs never modify the saved snapshot or its search text.
