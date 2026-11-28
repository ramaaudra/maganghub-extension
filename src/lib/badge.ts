import { formatChangeNotice } from "./change";
import { listFavorites } from "./storage";
import type { Favorite } from "./types";

export const POPUP_LAST_OPENED_KEY = "meta:popupLastOpenedAt";

export function countsAsUnseenChange(
	favorite: Favorite,
	lastOpenedAt: string | null | undefined,
): boolean {
	if (favorite.archivedAt !== null) return false;
	if (!formatChangeNotice(favorite.liveStatus)) return false;
	const changedAt = favorite.liveStatus.changedAt;
	if (!changedAt) return false;
	if (!lastOpenedAt) return true;
	return changedAt > lastOpenedAt;
}

export function countUnseenChanges(
	favorites: readonly Favorite[],
	lastOpenedAt: string | null | undefined,
): number {
	let n = 0;
	for (const fav of favorites) {
		if (countsAsUnseenChange(fav, lastOpenedAt)) n++;
	}
	return n;
}

export async function readPopupLastOpenedAt(): Promise<string | null> {
	const result = await browser.storage.local.get(POPUP_LAST_OPENED_KEY);
	const value = result[POPUP_LAST_OPENED_KEY];
	return typeof value === "string" ? value : null;
}

export async function markPopupOpened(
	now: string = new Date().toISOString(),
): Promise<void> {
	await browser.storage.local.set({ [POPUP_LAST_OPENED_KEY]: now });
}

export async function syncToolbarBadge(
	favorites: readonly Favorite[],
	lastOpenedAt: string | null | undefined,
): Promise<void> {
	const count = countUnseenChanges(favorites, lastOpenedAt);
	const text = count > 0 ? String(count) : "";
	const action = browser.action;
	if (!action?.setBadgeText) return;
	await action.setBadgeText({ text });
	if (count > 0 && action.setBadgeBackgroundColor) {
		await action.setBadgeBackgroundColor({ color: "#d97706" });
	}
}

export async function refreshToolbarBadge(): Promise<void> {
	const [favorites, lastOpenedAt] = await Promise.all([
		listFavorites(),
		readPopupLastOpenedAt(),
	]);
	await syncToolbarBadge(favorites, lastOpenedAt);
}
