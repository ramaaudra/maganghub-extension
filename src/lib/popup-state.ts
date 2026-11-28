import type { SortKey } from "./filter";
import { FILTER_PRESETS_KEY } from "./filter-presets";
import { HEALTH_KEY } from "./health";
import { FAVORITE_KEY_PREFIX } from "./storage";

export type FavoritesTab = "aktif" | "arsip";

const AKTIF_SORT_KEYS: ReadonlySet<SortKey> = new Set([
	"savedAt",
	"stageSeats",
	"organizer",
	"location",
]);

const ARSIP_SORT_KEYS: ReadonlySet<SortKey> = new Set([
	"archivedAt",
	"savedAt",
	"stageSeats",
	"organizer",
	"location",
]);

export function defaultSortKeyForTab(tab: FavoritesTab): SortKey {
	return tab === "arsip" ? "archivedAt" : "savedAt";
}

export function sortStorageKey(tab: FavoritesTab): string {
	return `ui:sortKey:${tab}`;
}

/**
 * Validate a persisted sort key at the storage boundary for `tab`.
 * Invalid values and tab-incompatible keys (such as `archivedAt` on `aktif`)
 * fall back to the tab's default sort key.
 */
export function parseSortKey(raw: unknown, tab: FavoritesTab): SortKey {
	const allowed = tab === "arsip" ? ARSIP_SORT_KEYS : AKTIF_SORT_KEYS;
	if (typeof raw === "string" && allowed.has(raw as SortKey)) {
		return raw as SortKey;
	}
	return defaultSortKeyForTab(tab);
}

export async function readPersistedSortKey(
	tab: FavoritesTab,
): Promise<SortKey> {
	const key = sortStorageKey(tab);
	const stored = await browser.storage.session.get(key);
	return parseSortKey(stored[key], tab);
}

export async function persistSortKey(
	tab: FavoritesTab,
	sortKey: SortKey,
): Promise<void> {
	await browser.storage.session.set({
		[sortStorageKey(tab)]: parseSortKey(sortKey, tab),
	});
}

/**
 * Storage changes that can change what the popup renders. Popup bookkeeping
 * deliberately stays outside this boundary so opening the popup cannot cause
 * its own refresh loop.
 */
export function shouldRefreshPopupForStorageKey(key: string): boolean {
	return (
		key.startsWith(FAVORITE_KEY_PREFIX) ||
		key === FILTER_PRESETS_KEY ||
		key === HEALTH_KEY
	);
}
