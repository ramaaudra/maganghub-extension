import type { SortKey } from "./filter";
import type { Favorite } from "./types";

export const GROUP_THRESHOLD = 3;

export const GROUPING_SORT_KEYS: ReadonlySet<SortKey> = new Set([
	"savedAt",
	"organizer",
	"archivedAt",
]);

export function shouldGroup(sortKey: SortKey): boolean {
	return GROUPING_SORT_KEYS.has(sortKey);
}

export interface StageSummary {
	aktif: number;
	interview: number;
	diterima: number;
	ditolak: number;
}

const SUMMARY_LABELS: ReadonlyArray<readonly [keyof StageSummary, string]> = [
	["aktif", "aktif"],
	["interview", "interview"],
	["diterima", "diterima"],
	["ditolak", "ditolak"],
];

export type GroupedItem =
	| { kind: "solo"; favorite: Favorite }
	| {
			kind: "group";
			organizer: string;
			favorites: Favorite[];
			summary: StageSummary;
	  };

function organizerOf(fav: Favorite): string {
	return fav.savedSnapshot.organizer;
}

export function summarizeStages(favorites: readonly Favorite[]): StageSummary {
	const summary: StageSummary = {
		aktif: 0,
		interview: 0,
		diterima: 0,
		ditolak: 0,
	};
	for (const fav of favorites) {
		const stage = fav.statusLamar;
		if (stage === "interview") summary.interview += 1;
		else if (stage === "diterima") summary.diterima += 1;
		else if (stage === "ditolak") summary.ditolak += 1;
		else summary.aktif += 1;
	}
	return summary;
}

export function summaryText(summary: StageSummary): string {
	return SUMMARY_LABELS.filter(([key]) => summary[key] > 0)
		.map(([key, label]) => `${summary[key]} ${label}`)
		.join(", ");
}

export function groupFavorites(favorites: readonly Favorite[]): GroupedItem[] {
	const counts = new Map<string, number>();
	for (const fav of favorites) {
		const organizer = organizerOf(fav);
		counts.set(organizer, (counts.get(organizer) ?? 0) + 1);
	}

	const groupedOrganizers = new Set<string>();
	for (const [organizer, count] of counts) {
		if (count > GROUP_THRESHOLD) groupedOrganizers.add(organizer);
	}

	const items: GroupedItem[] = [];
	const emittedGroups = new Set<string>();
	for (const fav of favorites) {
		const organizer = organizerOf(fav);
		if (!groupedOrganizers.has(organizer)) {
			items.push({ kind: "solo", favorite: fav });
			continue;
		}

		if (emittedGroups.has(organizer)) continue;
		emittedGroups.add(organizer);
		const groupFavoritesList = favorites.filter(
			(f) => organizerOf(f) === organizer,
		);
		items.push({
			kind: "group",
			organizer,
			favorites: groupFavoritesList,
			summary: summarizeStages(groupFavoritesList),
		});
	}
	return items;
}
