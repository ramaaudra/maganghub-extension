import { favoriteSeats } from "./seats";
import { isTerminalStage } from "./stage";
import type { Favorite } from "./types";

/**
 * Search + sort helpers for the popup's Favorites list (issue #6). Pure
 * functions over `Favorite[]` so the popup can derive its rendered list without
 * touching storage, and so the edge cases are unit-testable without a browser.
 */

/**
 * Filter Favorites by a free-text query, matched against the saved snapshot's
 * title, Penyelenggara, location, and the user's own Catatan (audit W3 — a
 * note exists to be found again, and it is the one user-authored field).
 */
export function searchFavorites(
	favorites: readonly Favorite[],
	query: string,
): Favorite[] {
	const needle = query.trim().toLowerCase();
	if (!needle) return [...favorites];
	return favorites.filter((fav) => haystack(fav).includes(needle));
}

/**
 * The searchable text of one Favorite: title + Penyelenggara + location +
 * Catatan. The snapshot stays the source of truth (ADR-0002); the title-cased
 * display text is NOT searched because search lowercases both sides already
 * and the raw string is what the page showed.
 */
function haystack(fav: Favorite): string {
	const { title, organizer, location } = fav.savedSnapshot;
	return `${title}\n${organizer}\n${location}\n${fav.catatan}`.toLowerCase();
}

/**
 * The orders the popup offers. `savedAt` is newest-first; `organizer` and
 * `location` are A→Z; `stageSeats` (issue #21) orders active above terminal,
 * then by remaining seats within the active block — it is urgency, not a
 * stage ordering, so the popup labels it "Urgensi" (audit W2). `archivedAt`
 * (ADR-0010) is newest-first by archive timestamp — the natural order for the
 * popup's Arsip tab ("terbaru diarsip" on top). It is only offered in the
 * Arsip tab; in the Aktif tab it would be `null` for every row.
 */
export type SortKey =
	| "savedAt"
	| "organizer"
	| "location"
	| "stageSeats"
	| "archivedAt";

/**
 * The sort key a Favorite lands in under `stageSeats` (issue #21). Lower
 * ranks sort first. Buckets, in priority order:
 *
 * - `withSeats` (0): active stage, kuota + pelamar known, remaining > 0 — the
 *   Lowongan still has open seats. Sorted ascending by remaining so the
 *   closest-to-full rises to the top (the urgency the user can still act on).
 * - `full` (1): active stage, remaining ≤ 0 — the quota is full, but
 *   registration can still be submitted during the registration window.
 *   Kept below `withSeats`; ordered ascending by remaining too, so the
 *   most-over-subscribed (smallest remaining, e.g. −10 before −1) sorts first
 *   — one rule (ascending by remaining) covers both numeric buckets.
 * - `unrefreshed` (2): active stage, but no seat numbers from EITHER source
 *   (never refreshed AND the snapshot captured no badges, or both parsings
 *   failed). No remaining to order by, so newest-saved first — the
 *   recently-saved Lowongan the user might still want to refresh lands above
 *   older stale ones.
 * - `terminal` (3): Status Lamar is Diterima/Ditolak — the user is done with
 *   this one. A full quota is never treated as terminal. Newest-saved first.
 *
 * Carrying `remaining` inside ranks 0 and 1 encodes the invariant in the type:
 * numeric buckets always have a known seat count, computed once from the same
 * source the card renders (`favoriteSeats`).
 */
type StageSeatsKey =
	| { rank: 0 | 1; remaining: number }
	| { rank: 2 | 3 };

function stageSeatsKey(fav: Favorite): StageSeatsKey {
	if (isTerminalStage(fav.statusLamar)) return { rank: 3 };
	const remaining = favoriteSeats(fav).remaining;
	if (remaining === undefined) return { rank: 2 };
	return { rank: remaining > 0 ? 0 : 1, remaining };
}

/**
 * Compare two Favorites under `stageSeats` (issue #21). Bucket first (active
 * above terminal, then seats within active); within a numeric bucket order by
 * remaining ascending; break ties newest-saved so the order is always stable.
 */
function compareByStageSeats(a: Favorite, b: Favorite): number {
	const keyA = stageSeatsKey(a);
	const keyB = stageSeatsKey(b);
	if (keyA.rank !== keyB.rank) return keyA.rank - keyB.rank;
	if (
		(keyA.rank === 0 || keyA.rank === 1) &&
		(keyB.rank === 0 || keyB.rank === 1) &&
		keyA.remaining !== keyB.remaining
	) {
		return keyA.remaining - keyB.remaining;
	}
	return b.savedAt.localeCompare(a.savedAt);
}

/**
 * Compare two Favorites by archive timestamp, newest first (ADR-0010).
 * Unarchived records (`archivedAt: null`) are explicitly supported and always
 * sort after archived records; ties (including two unarchived records) break
 * newest-saved first, matching every other sort key.
 */
function compareByArchivedAt(a: Favorite, b: Favorite): number {
	if (a.archivedAt !== b.archivedAt) {
		if (a.archivedAt === null) return 1;
		if (b.archivedAt === null) return -1;
		const byArchived = b.archivedAt.localeCompare(a.archivedAt);
		if (byArchived !== 0) return byArchived;
	}
	return b.savedAt.localeCompare(a.savedAt);
}

/**
 * Sort Favorites by `key`, returning a new array (input untouched).
 *
 * `savedAt` is newest-first (matching the storage layer's default order);
 * `organizer` and `location` are A→Z, compared with Indonesian locale collation
 * so accents and case sort the way a reader expects. `stageSeats` (issue #21,
 * shown to the user as "Urgensi" since audit W2 — it is urgency ordering, not
 * a stage ordering) orders active above terminal, then by remaining seats
 * within the active block — see `compareByStageSeats`. `archivedAt`
 * (ADR-0010) is newest-first by archive timestamp, placing unarchived records
 * (`archivedAt: null`) after archived ones — see `compareByArchivedAt`. All
 * keys fall back to newest-first on ties, so every sort is stable and
 * meaningful.
 */
export function sortFavorites(
	favorites: readonly Favorite[],
	key: SortKey,
): Favorite[] {
	const sorted = [...favorites];
	if (key === "stageSeats") {
		sorted.sort(compareByStageSeats);
		return sorted;
	}
	if (key === "archivedAt") {
		sorted.sort(compareByArchivedAt);
		return sorted;
	}
	sorted.sort((a, b) => {
		if (key !== "savedAt") {
			const byKey = collate(a.savedSnapshot[key], b.savedSnapshot[key]);
			if (byKey !== 0) return byKey;
		}
		return b.savedAt.localeCompare(a.savedAt);
	});
	return sorted;
}

/**
 * Compare two display strings A→Z the way a reader scanning the list expects.
 *
 * Punctuation is ignored because it is formatting, not content, in both fields
 * we sort: locations read `Kota, Provinsi` (so "Jakarta, DKI Jakarta" belongs
 * before "Jakarta Pusat, DKI Jakarta" — D before P, the comma is noise), and a
 * Penyelenggara is written both "PT Maju" and "PT. Maju", which readers expect
 * to sort adjacent. Case and accents are folded for the same reason.
 */
function collate(a: string, b: string): number {
	return a.localeCompare(b, "id", {
		sensitivity: "base",
		ignorePunctuation: true,
	});
}
