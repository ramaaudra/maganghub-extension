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
import { getFavorite, listFavorites, setLiveStatus } from "@/lib/storage";

/** Max concurrent refreshes for "refresh all". */
const REFRESH_CONCURRENCY = 3;
/** Small polite delay between refresh starts (ms) — be respectful to MagangHub. */
const REFRESH_STAGGER_MS = 250;

/** Offscreen document reasons ('DOM_PARSER' covers parsing the fetched HTML). */
const OFFSCREEN_URL = "offscreen.html";

/**
 * Minimal view of the MV3 `chrome.offscreen` API. WXT types `browser`
 * (webextension-polyfill) but not the Chrome-specific `chrome.offscreen`, and
 * we don't want to pull in @types/chrome just for this one call. At runtime in
 * the service worker `globalThis.chrome.offscreen` exists; in unit tests
 * (fake-browser) it is absent and this returns undefined, which is fine — the
 * refresh code path only runs in the real SW.
 */
interface ChromeOffscreen {
	hasDocument(): Promise<boolean>;
	createDocument(opts: {
		url: string;
		reasons: string[];
		justification: string;
	}): Promise<void>;
}

function getChromeOffscreen(): ChromeOffscreen | undefined {
	const g = globalThis as unknown as {
		chrome?: { offscreen?: ChromeOffscreen };
	};
	return g.chrome?.offscreen;
}

let ensuringOffscreen: Promise<void> | null = null;

/** Ensure the offscreen document exists, idempotently across concurrent calls. */
async function ensureOffscreen(): Promise<void> {
	const offscreen = getChromeOffscreen();
	if (offscreen?.hasDocument) {
		try {
			if (await offscreen.hasDocument()) return;
		} catch {
			// fall through to createDocument
		}
	}
	if (ensuringOffscreen) return ensuringOffscreen;
	ensuringOffscreen = (async () => {
		await offscreen?.createDocument({
			url: OFFSCREEN_URL,
			reasons: ["DOM_PARSER"],
			justification:
				"Fetch and parse MagangHub Lowongan detail pages to refresh a Favorite's Status Kuota (ADR-0005).",
		});
	})();
	try {
		await ensuringOffscreen;
	} finally {
		ensuringOffscreen = null;
	}
}

/** Ask the offscreen document to fetch + parse one detail URL.
 *  Retries briefly because `chrome.offscreen.createDocument` can resolve
 *  before the offscreen's module script has registered its `onMessage`
 *  listener — the first sendMessage then fails with "Receiving end does not
 *  exist", which clears once the script finishes loading. */
async function fetchAndParse(
	uuid: string,
	url: string,
): Promise<OffscreenResponse> {
	const request: OffscreenRequest = {
		type: "fetchAndParse",
		uuid,
		url,
		...(await maybeTestFixture(uuid)),
	};
	const maxAttempts = 10;
	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			const response = (await browser.runtime.sendMessage(request)) as
				| OffscreenResponse
				| undefined;
			if (response && typeof response.ok === "boolean") return response;
			// No responder yet — the offscreen script hasn't registered. Retry.
		} catch (err) {
			if (attempt === maxAttempts) {
				return {
					ok: false,
					uuid,
					error: `offscreen unreachable: ${String(err)}`,
				};
			}
		}
		await delay(50 * attempt);
	}
	return { ok: false, uuid, error: "offscreen returned no response" };
}

/** E2E test seam: if a fixture is staged under `__testDetailFixtures` for this
 *  UUID, return it so the offscreen parses the staged body instead of
 *  fetching. Production never stages these keys, so this is a no-op in real
 *  use (one cheap storage read per refresh). The offscreen document itself
 *  can't read chrome.storage, so the background (which can) fronts it. */
const TEST_FIXTURES_KEY = "__testDetailFixtures";
interface TestFixture {
	status: number;
	body: string;
}
async function maybeTestFixture(
	uuid: string,
): Promise<{ testBody?: string; testStatus?: number }> {
	const result = (await browser.storage.local.get(TEST_FIXTURES_KEY)) as Record<
		string,
		Record<string, TestFixture> | undefined
	>;
	const fixture = result[TEST_FIXTURES_KEY]?.[uuid];
	if (!fixture) return {};
	return { testBody: fixture.body, testStatus: fixture.status };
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
			message: RefreshRequest | FilterPresetMutationRequest,
			sender,
			sendResponse: (r: RefreshResponse | FilterPresetMutationResponse) => void,
		) => {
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
