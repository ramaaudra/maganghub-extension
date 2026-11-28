import { favoriteSeats } from "./seats";
import type { Favorite, StatusLamar } from "./types";

export function searchFavorites(
	favorites: readonly Favorite[],
	query: string,
): Favorite[] {
	const needle = query.trim().toLowerCase();
	if (!needle) return [...favorites];
	return favorites.filter((fav) => haystack(fav).includes(needle));
}

function haystack(fav: Favorite): string {
	const { title, organizer, location } = fav.savedSnapshot;
	return `${title}\n${organizer}\n${location}\n${fav.catatan}`.toLowerCase();
}

export type SortKey =
	| "savedAt"
	| "organizer"
	| "location"
	| "stageSeats"
	| "archivedAt";

const TERMINAL_STAGES: ReadonlySet<StatusLamar> = new Set([
	"diterima",
	"ditolak",
]);

type StageSeatsRank = 0 | 1 | 2 | 3;

function stageSeatsRank(fav: Favorite): StageSeatsRank {
	if (fav.statusLamar && TERMINAL_STAGES.has(fav.statusLamar)) return 3;
	const remaining = remainingSeats(fav);
	if (remaining === undefined) return 2;
	return remaining > 0 ? 0 : 1;
}

function remainingSeats(fav: Favorite): number | undefined {
	return favoriteSeats(fav).remaining;
}

function compareByStageSeats(a: Favorite, b: Favorite): number {
	const rankA = stageSeatsRank(a);
	const rankB = stageSeatsRank(b);
	if (rankA !== rankB) return rankA - rankB;
	if (rankA === 0 || rankA === 1) {

		const remainingA = remainingSeats(a) ?? 0;
		const remainingB = remainingSeats(b) ?? 0;
		if (remainingA !== remainingB) return remainingA - remainingB;
	}
	return b.savedAt.localeCompare(a.savedAt);
}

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

		sorted.sort((a, b) => {
			const ta = a.archivedAt ?? "";
			const tb = b.archivedAt ?? "";
			return tb.localeCompare(ta);
		});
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

function collate(a: string, b: string): number {
	return a.localeCompare(b, "id", {
		sensitivity: "base",
		ignorePunctuation: true,
	});
}
