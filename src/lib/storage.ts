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

const KEY_PREFIX = "fav:";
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

export async function setFavorite(favorite: Favorite): Promise<void> {
	await browser.storage.local.set({ [keyFor(favorite.uuid)]: favorite });
}

export async function removeFavorite(uuid: string): Promise<void> {
	await browser.storage.local.remove(keyFor(uuid));
}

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

export async function setCatatan(uuid: string, catatan: string): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await setFavorite({ ...favorite, catatan });
}

export async function setStatusLamar(
	uuid: string,
	statusLamar: StatusLamar | undefined,
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await setFavorite({ ...favorite, statusLamar });
}

export async function setLiveStatus(
	uuid: string,
	liveStatus: LiveStatus,
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await setFavorite({ ...favorite, liveStatus });
}

export async function archiveFavorite(
	uuid: string,
	now: string = new Date().toISOString(),
): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	await setFavorite({ ...favorite, archivedAt: now });
}

export async function unarchiveFavorite(uuid: string): Promise<void> {
	const favorite = await getFavorite(uuid);
	if (!favorite) return;
	const liveStatus: LiveStatus =
		favorite.liveStatus.changedAt === undefined ||
		favorite.liveStatus.changedAt === null
			? favorite.liveStatus
			: { ...favorite.liveStatus, changedAt: null };
	await setFavorite({ ...favorite, archivedAt: null, liveStatus });
}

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
