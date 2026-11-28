import type {
	FavoriteV1,
	FavoriteV2,
	FavoriteV3,
	FavoriteV4,
	FavoriteV5,
} from "./migrations";
import { migrateFavorite } from "./migrations";
import type { Favorite, LiveStatus, StatusLamar } from "./types";
import { initialLiveStatus, SCHEMA_VERSION } from "./types";

/**
 * Local-first storage for Favorites (ADR-0001). Each Favorite is persisted to
 * `chrome.storage.local` under a key derived from its UUID, so the storage is
 * literally "keyed by the Lowongan UUID". No network, no credentials.
 *
 * Uses WXT's `browser` global (webextension-polyfill), which the WXT vitest
 * plugin polyfills in-memory with @webext-core/fake-browser for unit tests.
 */

const KEY_PREFIX = "fav:";
/** Storage key prefix for a Favorite (`fav:<uuid>`). Exported so other modules
 * (e.g. the content script's storage-change listener) can identify Favorite
 * keys without duplicating the prefix. */
export const FAVORITE_KEY_PREFIX = KEY_PREFIX;
const keyFor = (uuid: string) => `${KEY_PREFIX}${uuid}`;

export async function getFavorite(uuid: string): Promise<Favorite | undefined> {
	const result = await browser.storage.local.get(keyFor(uuid));
	const stored = result[keyFor(uuid)] as
		| Favorite
		| FavoriteV1
		| FavoriteV2
		| FavoriteV3
		| FavoriteV4
		| FavoriteV5
		| undefined;
	return stored ? migrateFavorite(stored) : undefined;
}

export async function isFavorited(uuid: string): Promise<boolean> {
	return (await getFavorite(uuid)) !== undefined;
}

export interface FavoriteSeedInput {
	uuid: string;
	detailUrl: string;
	savedSnapshot: Favorite["savedSnapshot"];
}

export interface ToggleFavoriteResult {
	favorited: boolean;
	favorite?: Favorite;
}

export type FavoriteMutationRequest =
	| { type: "favorites:set"; favorite: Favorite }
	| { type: "favorites:remove"; uuid: string }
	| { type: "favorites:toggle"; input: FavoriteSeedInput }
	| { type: "favorites:setCatatan"; uuid: string; catatan: string }
	| {
			type: "favorites:setStatusLamar";
			uuid: string;
			statusLamar: StatusLamar | undefined;
			createIfMissing?: Omit<FavoriteSeedInput, "uuid">;
	  }
	| { type: "favorites:setLiveStatus"; uuid: string; liveStatus: LiveStatus }
	| { type: "favorites:archive"; uuid: string; now?: string }
	| { type: "favorites:unarchive"; uuid: string };

export type FavoriteMutationResult = ToggleFavoriteResult | undefined;

export type FavoriteMutationResponse =
	| { ok: true; result: FavoriteMutationResult }
	| { ok: false; error: string };

/**
 * Per-UUID mutation queue so rapid clicks or overlapping read-modify-write
 * operations for the same Lowongan execute sequentially without losing updates.
 */
const favoriteMutationQueues = new Map<string, Promise<unknown>>();

function mutationUuid(request: FavoriteMutationRequest): string {
	switch (request.type) {
		case "favorites:set":
			return request.favorite.uuid;
		case "favorites:toggle":
			return request.input.uuid;
		default:
			return request.uuid;
	}
}

function enqueueFavoriteMutation<T>(
	uuid: string,
	work: () => Promise<T>,
): Promise<T> {
	const previous = favoriteMutationQueues.get(uuid) ?? Promise.resolve();
	const next = previous.catch(() => undefined).then(work);
	const settled = next.then(
		() => undefined,
		() => undefined,
	);
	favoriteMutationQueues.set(uuid, settled);
	void settled.finally(() => {
		if (favoriteMutationQueues.get(uuid) === settled) {
			favoriteMutationQueues.delete(uuid);
		}
	});
	return next;
}

export function isFavoriteMutationRequest(
	value: unknown,
): value is FavoriteMutationRequest {
	if (typeof value !== "object" || value === null || !("type" in value)) {
		return false;
	}
	const type = (value as { type: unknown }).type;
	return (
		type === "favorites:set" ||
		type === "favorites:remove" ||
		type === "favorites:toggle" ||
		type === "favorites:setCatatan" ||
		type === "favorites:setStatusLamar" ||
		type === "favorites:setLiveStatus" ||
		type === "favorites:archive" ||
		type === "favorites:unarchive"
	);
}

/**
 * Execute a Favorite mutation inside this context's per-UUID serialized queue.
 * Called directly by `background.ts` as the single cross-context writer, and
 * used as the local serialized fallback in unit tests where no background
 * listener is registered.
 */
export function executeFavoriteMutation(
	request: FavoriteMutationRequest,
): Promise<FavoriteMutationResult> {
	const uuid = mutationUuid(request);
	return enqueueFavoriteMutation(uuid, async () => {
		switch (request.type) {
			case "favorites:set":
				await writeFavoriteLocal(request.favorite);
				return undefined;
			case "favorites:remove":
				await removeFavoriteLocal(request.uuid);
				return undefined;
			case "favorites:toggle":
				return toggleFavoriteLocal(request.input);
			case "favorites:setCatatan":
				await setCatatanLocal(request.uuid, request.catatan);
				return undefined;
			case "favorites:setStatusLamar":
				await setStatusLamarLocal(
					request.uuid,
					request.statusLamar,
					request.createIfMissing,
				);
				return undefined;
			case "favorites:setLiveStatus":
				await setLiveStatusLocal(request.uuid, request.liveStatus);
				return undefined;
			case "favorites:archive":
				await archiveFavoriteLocal(request.uuid, request.now);
				return undefined;
			case "favorites:unarchive":
				await unarchiveFavoriteLocal(request.uuid);
				return undefined;
		}
	});
}

function isServiceWorkerContext(): boolean {
	const ctor = (globalThis as { ServiceWorkerGlobalScope?: unknown })
		.ServiceWorkerGlobalScope;
	return (
		typeof ctor === "function" &&
		globalThis instanceof (ctor as new (...args: unknown[]) => unknown)
	);
}

function isMissingReceiverError(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error);
	return (
		message.includes("Receiving end does not exist") ||
		message.includes("Could not establish connection") ||
		message.includes("No listeners")
	);
}

async function dispatchFavoriteMutation<R extends FavoriteMutationResult>(
	request: FavoriteMutationRequest,
): Promise<R> {
	if (
		!isServiceWorkerContext() &&
		typeof browser.runtime?.sendMessage === "function"
	) {
		try {
			const response = (await browser.runtime.sendMessage(request)) as
				| FavoriteMutationResponse
				| undefined;
			if (response && typeof response === "object" && "ok" in response) {
				if (response.ok) return response.result as R;
				throw new Error(response.error);
			}
		} catch (error) {
			if (!isMissingReceiverError(error)) {
				throw error;
			}
		}
	}
	return (await executeFavoriteMutation(request)) as R;
}

async function writeFavoriteLocal(favorite: Favorite): Promise<void> {
	await browser.storage.local.set({ [keyFor(favorite.uuid)]: favorite });
}

async function removeFavoriteLocal(uuid: string): Promise<void> {
	await browser.storage.local.remove(keyFor(uuid));
}

async function toggleFavoriteLocal(
	input: FavoriteSeedInput,
): Promise<ToggleFavoriteResult> {
	const existing = await getFavorite(input.uuid);
	if (existing) {
		await removeFavoriteLocal(input.uuid);
		return { favorited: false };
	}
	const favorite = createFavorite(input);
	await writeFavoriteLocal(favorite);
	return { favorited: true, favorite };
}

async function setCatatanLocal(uuid: string, catatan: string): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await writeFavoriteLocal({ ...favorite, catatan });
}

async function setStatusLamarLocal(
	uuid: string,
	statusLamar: StatusLamar | undefined,
	createIfMissing?: Omit<FavoriteSeedInput, "uuid">,
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) {
		if (!createIfMissing) return;
		const created = createFavorite({
			uuid,
			detailUrl: createIfMissing.detailUrl,
			savedSnapshot: createIfMissing.savedSnapshot,
		});
		created.statusLamar = statusLamar;
		await writeFavoriteLocal(created);
		return;
	}
	await writeFavoriteLocal({ ...favorite, statusLamar });
}

async function setLiveStatusLocal(
	uuid: string,
	liveStatus: LiveStatus,
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await writeFavoriteLocal({ ...favorite, liveStatus });
}

async function archiveFavoriteLocal(
	uuid: string,
	now: string = new Date().toISOString(),
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await writeFavoriteLocal({ ...favorite, archivedAt: now });
}

async function unarchiveFavoriteLocal(uuid: string): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	const liveStatus: LiveStatus =
		favorite.liveStatus.changedAt === undefined ||
		favorite.liveStatus.changedAt === null
			? favorite.liveStatus
			: { ...favorite.liveStatus, changedAt: null };
	await writeFavoriteLocal({ ...favorite, archivedAt: null, liveStatus });
}

export async function setFavorite(favorite: Favorite): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:set",
		favorite,
	});
}

export async function removeFavorite(uuid: string): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:remove",
		uuid,
	});
}

/**
 * Atomically toggle a Favorite on or off through the per-UUID serialized writer.
 * Concurrent toggles for the same UUID execute in order rather than interleaving
 * read/modify/write sequences.
 */
export async function toggleFavorite(
	input: FavoriteSeedInput,
): Promise<ToggleFavoriteResult> {
	return dispatchFavoriteMutation<ToggleFavoriteResult>({
		type: "favorites:toggle",
		input,
	});
}

/** All favorites, newest-first by savedAt. Lazily migrates any pre-current-schema records. */
export async function listFavorites(): Promise<Favorite[]> {
	const all = await browser.storage.local.get(null);
	const favorites: Favorite[] = [];
	for (const [key, value] of Object.entries(all)) {
		if (!key.startsWith(KEY_PREFIX)) continue;
		if (isFavoriteRecord(value)) favorites.push(migrateFavorite(value));
	}
	favorites.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
	return favorites;
}

/** Set the Catatan (free-text note) on a stored Favorite. */
export async function setCatatan(uuid: string, catatan: string): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:setCatatan",
		uuid,
		catatan,
	});
}

/**
 * Set Status Lamar (the manual, self-reported application stage) on a stored
 * Favorite. Pass `undefined` to clear the stage back to "no stage" (the default).
 * Pass `createIfMissing` to atomically save an unsaved Lowongan with the stage.
 */
export async function setStatusLamar(
	uuid: string,
	statusLamar: StatusLamar | undefined,
	createIfMissing?: Omit<FavoriteSeedInput, "uuid">,
): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:setStatusLamar",
		uuid,
		statusLamar,
		createIfMissing,
	});
}

/**
 * Write a refreshed `liveStatus` onto a stored Favorite. Only `liveStatus` is
 * touched — the saved snapshot stays immutable (ADR-0002). On failure the
 * caller passes `status: "unknown"` + `lastError`; previous liveStatus fields
 * are preserved by merging, so a failed refresh shows the last-known numbers
 * with a "refresh gagal" badge (no data loss).
 */
export async function setLiveStatus(
	uuid: string,
	liveStatus: LiveStatus,
): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:setLiveStatus",
		uuid,
		liveStatus,
	});
}

/**
 * Archive a Favorite: soft-hide it from the active list by stamping
 * `archivedAt` with `now` (ADR-0010). The record stays in storage, the star on
 * MagangHub's page stays filled, and the data (snapshot, Catatan, liveStatus)
 * is untouched. Pass an explicit timestamp only for tests; production always
 * stamps "now".
 */
export async function archiveFavorite(
	uuid: string,
	now?: string,
): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:archive",
		uuid,
		now,
	});
}

/**
 * Restore an archived Favorite to the active list: clear `archivedAt` to null
 * and reset `liveStatus.changedAt` so a change observed before archiving does
 * not pop a stale toolbar badge the moment the Favorite returns to the active
 * list (ADR-0010). `previousSample` is kept — the historical context
 * survives, only the unseen-change marker resets.
 */
export async function unarchiveFavorite(uuid: string): Promise<void> {
	await dispatchFavoriteMutation<undefined>({
		type: "favorites:unarchive",
		uuid,
	});
}

/** Build a Favorite from a bookmark action. */
export function createFavorite(args: {
	uuid: string;
	detailUrl: string;
	savedSnapshot: Favorite["savedSnapshot"];
}): Favorite {
	return {
		schemaVersion: SCHEMA_VERSION,
		uuid: args.uuid,
		detailUrl: args.detailUrl,
		savedSnapshot: args.savedSnapshot,
		catatan: "",
		statusLamar: undefined,
		liveStatus: initialLiveStatus(),
		savedAt: new Date().toISOString(),
		archivedAt: null,
	};
}

function isFavoriteRecord(value: unknown): value is Favorite | FavoriteV1 {
	return (
		typeof value === "object" &&
		value !== null &&
		"schemaVersion" in value &&
		typeof (value as { schemaVersion: unknown }).schemaVersion === "number" &&
		"uuid" in value &&
		"detailUrl" in value &&
		"savedSnapshot" in value &&
		"savedAt" in value
	);
}
