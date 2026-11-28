import { refreshToolbarBadge } from "@/lib/badge";
import {
	executeFilterPresetMutation,
	type FilterPresetMutationRequest,
	type FilterPresetMutationResponse,
	isFilterPresetMutationRequest,
} from "@/lib/filter-presets";
import {
	type OffscreenRequest,
	type OffscreenResponse,
	type RefreshRequest,
	type RefreshResponse,
	resolveDetailUrl,
	runWithConcurrency,
	toLiveStatus,
} from "@/lib/refresh";
import {
	executeFavoriteMutation,
	type FavoriteMutationRequest,
	type FavoriteMutationResponse,
	getFavorite,
	isFavoriteMutationRequest,
	listFavorites,
	setLiveStatus,
} from "@/lib/storage";

/** Max concurrent refreshes for "refresh all". */
const REFRESH_CONCURRENCY = 3;
/** Small polite delay between refresh starts (ms) — be respectful to MagangHub. */
const REFRESH_STAGGER_MS = 250;

/** Offscreen document reasons ('DOM_PARSER' covers parsing the fetched HTML). */
const OFFSCREEN_URL = "offscreen.html";

let ensuringOffscreen: Promise<void> | null = null;

/** Ensure the offscreen document exists, idempotently across concurrent calls. */
async function ensureOffscreen(): Promise<void> {
	const offscreen = browser.offscreen;
	if (!offscreen) return;
	if (typeof offscreen.hasDocument === "function") {
		try {
			if (await offscreen.hasDocument()) return;
		} catch {
			// fall through to createDocument
		}
	}
	if (ensuringOffscreen) return ensuringOffscreen;
	ensuringOffscreen = (async () => {
		try {
			await offscreen.createDocument({
				url: OFFSCREEN_URL,
				reasons: ["DOM_PARSER"],
				justification:
					"Fetch and parse MagangHub Lowongan detail pages to refresh a Favorite's Status Kuota (ADR-0005).",
			});
		} catch (error) {
			// On Chrome versions without hasDocument, creating when a document
			// already exists throws a single-document error — treat as idempotent.
			if (!String(error).includes("Only a single offscreen document")) {
				throw error;
			}
		}
	})();
	try {
		await ensuringOffscreen;
	} finally {
		ensuringOffscreen = null;
	}
}

/**
 * Ask the offscreen document to fetch + parse one detail URL.
 * `createDocument` resolves after the offscreen page's initial load completes,
 * and `offscreen/main.ts` registers its `onMessage` listener synchronously, so
 * a single `sendMessage` suffices.
 */
async function fetchAndParse(
	uuid: string,
	url: string,
): Promise<OffscreenResponse> {
	const request: OffscreenRequest = {
		type: "fetchAndParse",
		uuid,
		url,
	};
	try {
		const response = (await browser.runtime.sendMessage(request)) as
			| OffscreenResponse
			| undefined;
		if (response && typeof response.ok === "boolean") return response;
		return { ok: false, uuid, error: "offscreen returned no response" };
	} catch (err) {
		return {
			ok: false,
			uuid,
			error: `offscreen unreachable: ${String(err)}`,
		};
	}
}

/** Refresh a single Favorite and persist its liveStatus. */
async function refreshOne(uuid: string, detailUrl: string): Promise<void> {
	const previous = (await getFavorite(uuid))?.liveStatus;
	const url = resolveDetailUrl(detailUrl);
	if (!url) {
		await setLiveStatus(
			uuid,
			toLiveStatus({
				ok: false,
				uuid,
				error: "Tautan Lowongan bukan berasal dari MagangHub.",
			}, previous),
		);
		await refreshToolbarBadge();
		return;
	}
	await ensureOffscreen();
	const response = await fetchAndParse(uuid, url);
	const liveStatus = toLiveStatus(response, previous);
	await setLiveStatus(uuid, liveStatus);
	// B1: repaint the toolbar badge if this refresh introduced a change.
	await refreshToolbarBadge();
}

/** Refresh every Favorite with throttled concurrency; persist each as it lands. */
async function refreshAll(): Promise<void> {
	const favorites = await listFavorites();
	await ensureOffscreen();
	await runWithConcurrency(
		favorites.filter((favorite) => resolveDetailUrl(favorite.detailUrl) !== null),
		REFRESH_CONCURRENCY,
		async (fav, index) => {
			if (index > 0)
				await delay(REFRESH_STAGGER_MS * (index % REFRESH_CONCURRENCY));
			const previous = (await getFavorite(fav.uuid))?.liveStatus;
			const url = resolveDetailUrl(fav.detailUrl);
			if (!url) return;
			const response = await fetchAndParse(
				fav.uuid,
				url,
			);
			await setLiveStatus(fav.uuid, toLiveStatus(response, previous));
		},
	);
	// One badge pass at the end of the batch (cheaper than per-item).
	await refreshToolbarBadge();
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export default defineBackground(() => {
	console.log("[maganghub] background loaded", { id: browser.runtime.id });

	browser.runtime.onMessage.addListener(
		(
			message:
				| RefreshRequest
				| FilterPresetMutationRequest
				| FavoriteMutationRequest,
			sender,
			sendResponse: (
				r:
					| RefreshResponse
					| FilterPresetMutationResponse
					| FavoriteMutationResponse,
			) => void,
		) => {
			if (isFavoriteMutationRequest(message)) {
				if (sender.id && sender.id !== browser.runtime.id) {
					return false;
				}
				void (async () => {
					try {
						const result = await executeFavoriteMutation(message);
						sendResponse({ ok: true, result });
					} catch (err) {
						sendResponse({ ok: false, error: String(err) });
					}
				})();
				return true; // async
			}
			if (isFilterPresetMutationRequest(message)) {
				if (sender.id && sender.id !== browser.runtime.id) {
					return false;
				}
				void (async () => {
					try {
						const result = await executeFilterPresetMutation(message);
						sendResponse({ ok: true, result });
					} catch (err) {
						sendResponse({ ok: false, error: String(err) });
					}
				})();
				return true; // async
			}
			if (message?.type === "refresh") {
				void (async () => {
					try {
						await refreshOne(message.uuid, message.detailUrl);
						sendResponse({ ok: true });
					} catch (err) {
						sendResponse({ ok: false, error: String(err) });
					}
				})();
				return true; // async
			}
			if (message?.type === "refreshAll") {
				void (async () => {
					try {
						await refreshAll();
						sendResponse({ ok: true });
					} catch (err) {
						sendResponse({ ok: false, error: String(err) });
					}
				})();
				return true; // async
			}
			return false; // not a refresh or preset-mutation message — let another listener handle it
		},
	);
});
