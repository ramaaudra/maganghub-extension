import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { FavoriteV1 } from "@/lib/migrations";
import {
	archiveFavorite,
	createFavorite,
	executeFavoriteMutation,
	FAVORITE_KEY_PREFIX,
	getFavorite,
	isFavoriteMutationRequest,
	isFavorited,
	listFavorites,
	removeFavorite,
	setCatatan,
	setFavorite,
	setLiveStatus,
	setStatusLamar,
	toggleFavorite,
	unarchiveFavorite,
} from "@/lib/storage";
import type { Favorite, LiveStatus } from "@/lib/types";
import { initialLiveStatus, SCHEMA_VERSION } from "@/lib/types";

function makeFavorite(uuid: string, savedAt: string, title: string): Favorite {
	return {
		schemaVersion: SCHEMA_VERSION,
		uuid,
		detailUrl: `/magang-nasional/lowongan/${title.toLowerCase().replace(/\s+/g, "-")}-${uuid}`,
		savedSnapshot: {
			title,
			organizer: "PT Contoh",
			location: "Jakarta",
			capturedAt: savedAt,
		},
		catatan: "",
		statusLamar: undefined,
		liveStatus: initialLiveStatus(),
		savedAt,
		archivedAt: null,
	};
}

function makeFavoriteV1(
	uuid: string,
	savedAt: string,
	title: string,
): FavoriteV1 {
	return {
		schemaVersion: 1,
		uuid,
		detailUrl: `/magang-nasional/lowongan/${title.toLowerCase().replace(/\s+/g, "-")}-${uuid}`,
		savedSnapshot: {
			title,
			organizer: "PT Contoh",
			location: "Jakarta",
			capturedAt: savedAt,
		},
		savedAt,
	};
}

describe("favorites storage", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("round-trips a favorite keyed by UUID", async () => {
		const fav = makeFavorite(
			"a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
			"2026-01-01T00:00:00Z",
			"Magang A",
		);
		await setFavorite(fav);
		expect(await getFavorite(fav.uuid)).toEqual(fav);
		expect(await isFavorited(fav.uuid)).toBe(true);
	});

	it("reports not-favorited for an unknown UUID", async () => {
		expect(await isFavorited("11111111-1111-4111-8111-111111111111")).toBe(
			false,
		);
		expect(
			await getFavorite("11111111-1111-4111-8111-111111111111"),
		).toBeUndefined();
	});

	it("removes a favorite", async () => {
		const fav = makeFavorite(
			"b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
			"2026-01-02T00:00:00Z",
			"Magang B",
		);
		await setFavorite(fav);
		await removeFavorite(fav.uuid);
		expect(await isFavorited(fav.uuid)).toBe(false);
	});

	it("lists favorites newest-first by savedAt", async () => {
		await setFavorite(
			makeFavorite(
				"11111111-1111-4111-8111-111111111111",
				"2026-01-01T00:00:00Z",
				"Old",
			),
		);
		await setFavorite(
			makeFavorite(
				"22222222-2222-4222-8222-222222222222",
				"2026-01-03T00:00:00Z",
				"New",
			),
		);
		await setFavorite(
			makeFavorite(
				"33333333-3333-4333-8333-333333333333",
				"2026-01-02T00:00:00Z",
				"Mid",
			),
		);
		const list = await listFavorites();
		expect(list.map((f) => f.uuid)).toEqual([
			"22222222-2222-4222-8222-222222222222",
			"33333333-3333-4333-8333-333333333333",
			"11111111-1111-4111-8111-111111111111",
		]);
	});

	it("createFavorite stamps the current schema version and a savedAt timestamp", () => {
		const fav = createFavorite({
			uuid: "44444444-4444-4444-8444-444444444444",
			detailUrl:
				"/magang-nasional/lowongan/x-44444444-4444-4444-8444-444444444444",
			savedSnapshot: {
				title: "T",
				organizer: "O",
				location: "L",
				capturedAt: "2026-01-01T00:00:00Z",
			},
		});
		expect(fav.schemaVersion).toBe(SCHEMA_VERSION);
		expect(fav.uuid).toBe("44444444-4444-4444-8444-444444444444");
		expect(typeof fav.savedAt).toBe("string");
	});

	it("createFavorite defaults catatan to empty and statusLamar to no stage", () => {
		const fav = createFavorite({
			uuid: "55555555-5555-4555-8555-555555555555",
			detailUrl:
				"/magang-nasional/lowongan/x-55555555-5555-4555-8555-555555555555",
			savedSnapshot: {
				title: "T",
				organizer: "O",
				location: "L",
				capturedAt: "2026-01-01T00:00:00Z",
			},
		});
		expect(fav.catatan).toBe("");
		expect(fav.statusLamar).toBeUndefined();
	});

	it("setCatatan updates the Catatan on a stored favorite", async () => {
		const fav = makeFavorite(
			"66666666-6666-4666-8666-666666666666",
			"2026-01-01T00:00:00Z",
			"Magang C",
		);
		await setFavorite(fav);
		await setCatatan(fav.uuid, "alasan aku simpan ini");
		expect((await getFavorite(fav.uuid))?.catatan).toBe(
			"alasan aku simpan ini",
		);
	});

	it("setCatatan edits an existing Catatan to a new value", async () => {
		const fav = makeFavorite(
			"a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6",
			"2026-01-01T00:00:00Z",
			"Magang G",
		);
		await setFavorite(fav);
		await setCatatan(fav.uuid, "catatan pertama");
		await setCatatan(fav.uuid, "catatan kedua yang lebih panjang");
		expect((await getFavorite(fav.uuid))?.catatan).toBe(
			"catatan kedua yang lebih panjang",
		);
	});

	it("setCatatan can clear a Catatan back to empty (delete)", async () => {
		const fav = makeFavorite(
			"b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7",
			"2026-01-01T00:00:00Z",
			"Magang H",
		);
		await setFavorite(fav);
		await setCatatan(fav.uuid, "akan dihapus");
		await setCatatan(fav.uuid, "");
		expect((await getFavorite(fav.uuid))?.catatan).toBe("");
	});

	it("setStatusLamar updates Status Lamar on a stored favorite", async () => {
		const fav = makeFavorite(
			"77777777-7777-4777-8777-777777777777",
			"2026-01-01T00:00:00Z",
			"Magang D",
		);
		await setFavorite(fav);
		await setStatusLamar(fav.uuid, "dilamar");
		expect((await getFavorite(fav.uuid))?.statusLamar).toBe("dilamar");
	});

	it("setStatusLamar can clear a stage back to no stage (undefined)", async () => {
		const fav = makeFavorite(
			"77777777-7777-4777-8777-777777777778",
			"2026-01-01T00:00:00Z",
			"Magang D Clear",
		);
		await setFavorite(fav);
		await setStatusLamar(fav.uuid, "interview");
		expect((await getFavorite(fav.uuid))?.statusLamar).toBe("interview");
		await setStatusLamar(fav.uuid, undefined);
		expect((await getFavorite(fav.uuid))?.statusLamar).toBeUndefined();
	});

	it("setLiveStatus writes a refreshed liveStatus without touching the snapshot", async () => {
		const fav = makeFavorite(
			"77777777-7777-4777-8777-77777777777a",
			"2026-01-01T00:00:00Z",
			"Magang D2",
		);
		await setFavorite(fav);

		const live: LiveStatus = {
			status: "belum_penuh",
			kuota: 50,
			pelamar: 12,
			batch: "Batch 1 · 2026",
			tunjangan: "Dari Pemerintah",
			lastChecked: "2026-01-02T00:00:00Z",
		};
		await setLiveStatus(fav.uuid, live);

		const stored = await getFavorite(fav.uuid);
		expect(stored?.liveStatus).toEqual(live);
		// The saved snapshot is immutable — refresh must not touch it.
		expect(stored?.savedSnapshot).toEqual(fav.savedSnapshot);
		expect(stored?.catatan).toBe(fav.catatan);
		expect(stored?.statusLamar).toBe(fav.statusLamar);
	});

	it("setLiveStatus records a failed refresh as unknown with lastError", async () => {
		const fav = makeFavorite(
			"77777777-7777-4777-8777-77777777777b",
			"2026-01-01T00:00:00Z",
			"Magang D3",
		);
		await setFavorite(fav);
		await setLiveStatus(fav.uuid, {
			status: "unknown",
			lastChecked: "2026-01-02T00:00:00Z",
			lastError: "network: timeout",
		});
		const stored = await getFavorite(fav.uuid);
		expect(stored?.liveStatus.status).toBe("unknown");
		expect(stored?.liveStatus.lastError).toBe("network: timeout");
	});

	it("getFavorite lazily migrates a v1 record to the current schema", async () => {
		const v1 = makeFavoriteV1(
			"88888888-8888-4888-8888-888888888888",
			"2026-01-01T00:00:00Z",
			"Magang E",
		);
		await browser.storage.local.set({
			[`${FAVORITE_KEY_PREFIX}${v1.uuid}`]: v1,
		});

		const migrated = await getFavorite(v1.uuid);
		expect(migrated?.schemaVersion).toBe(SCHEMA_VERSION);
		expect(migrated?.catatan).toBe("");
		expect(migrated?.statusLamar).toBeUndefined(); // v1→v2 not_applied → v3→v4 no stage
	});

	it("listFavorites lazily migrates v1 records to the current schema", async () => {
		const v1 = makeFavoriteV1(
			"99999999-9999-4999-8999-999999999999",
			"2026-01-01T00:00:00Z",
			"Magang F",
		);
		await browser.storage.local.set({
			[`${FAVORITE_KEY_PREFIX}${v1.uuid}`]: v1,
		});

		const [migrated] = await listFavorites();
		expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
		expect(migrated.catatan).toBe("");
		expect(migrated.statusLamar).toBeUndefined(); // v1→v2 not_applied → v3→v4 no stage
	});
});

describe("archive / unarchive", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("stamps archivedAt with an ISO timestamp when archiving", async () => {
		const fav = makeFavorite(
			"a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1",
			"2026-01-01T00:00:00Z",
			"Magang A",
		);
		await setFavorite(fav);
		await archiveFavorite(fav.uuid, "2026-02-03T04:05:06Z");

		const stored = await getFavorite(fav.uuid);
		expect(stored?.archivedAt).toBe("2026-02-03T04:05:06Z");
		// Archiving touches only archivedAt — snapshot, catatan, liveStatus stay.
		expect(stored?.savedSnapshot).toEqual(fav.savedSnapshot);
		expect(stored?.catatan).toBe(fav.catatan);
		expect(stored?.liveStatus).toEqual(fav.liveStatus);
	});

	it("clears archivedAt to null when unarchiving", async () => {
		const fav = makeFavorite(
			"b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2",
			"2026-01-01T00:00:00Z",
			"Magang B",
		);
		await setFavorite({ ...fav, archivedAt: "2026-02-03T00:00:00Z" });
		await unarchiveFavorite(fav.uuid);

		expect((await getFavorite(fav.uuid))?.archivedAt).toBeNull();
	});

	it("unarchive resets liveStatus.changedAt so a stale change does not re-raise the badge", async () => {
		const fav = makeFavorite(
			"c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3",
			"2026-01-01T00:00:00Z",
			"Magang C",
		);
		await setFavorite({
			...fav,
			archivedAt: "2026-02-03T00:00:00Z",
			liveStatus: {
				status: "belum_penuh",
				kuota: 5,
				pelamar: 4,
				lastChecked: "2026-01-05T00:00:00Z",
				previousSample: {
					at: "2026-01-01T00:00:00Z",
					status: "belum_penuh",
					kuota: 5,
					pelamar: 2,
				},
				changedAt: "2026-01-05T00:00:00Z",
			},
		});

		await unarchiveFavorite(fav.uuid);

		const stored = await getFavorite(fav.uuid);
		expect(stored?.archivedAt).toBeNull();
		expect(stored?.liveStatus.changedAt).toBeNull();
		// previousSample is historical context — it survives the unarchive.
		expect(stored?.liveStatus.previousSample).toBeDefined();
	});

	it("archive is a no-op on an unknown UUID", async () => {
		await archiveFavorite("11111111-1111-4111-8111-111111111111");
		expect(
			await getFavorite("11111111-1111-4111-8111-111111111111"),
		).toBeUndefined();
	});
});

describe("serialized Favorite mutations (#35)", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("serializes concurrent toggleFavorite calls for the same UUID", async () => {
		const uuid = "d4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4";
		const input = {
			uuid,
			detailUrl: `/magang-nasional/lowongan/magang-d-${uuid}`,
			savedSnapshot: {
				title: "Magang D",
				organizer: "PT Contoh",
				location: "Jakarta",
				capturedAt: "2026-01-01T00:00:00Z",
			},
		};

		// Two simultaneous toggles: first saves, second removes — no lost toggle.
		const [first, second] = await Promise.all([
			toggleFavorite(input),
			toggleFavorite(input),
		]);
		expect(first.favorited).toBe(true);
		expect(second.favorited).toBe(false);
		expect(await isFavorited(uuid)).toBe(false);

		// Three simultaneous toggles: save → remove → save.
		const [t1, t2, t3] = await Promise.all([
			toggleFavorite(input),
			toggleFavorite(input),
			toggleFavorite(input),
		]);
		expect([t1.favorited, t2.favorited, t3.favorited]).toEqual([
			true,
			false,
			true,
		]);
		expect(await isFavorited(uuid)).toBe(true);
	});

	it("preserves both Catatan and Status Lamar under concurrent updates for the same UUID", async () => {
		const fav = makeFavorite(
			"e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5",
			"2026-01-01T00:00:00Z",
			"Magang E",
		);
		await setFavorite(fav);

		await Promise.all([
			setCatatan(fav.uuid, "catatan penting"),
			setStatusLamar(fav.uuid, "interview"),
			archiveFavorite(fav.uuid, "2026-02-01T00:00:00Z"),
		]);

		const stored = await getFavorite(fav.uuid);
		expect(stored?.catatan).toBe("catatan penting");
		expect(stored?.statusLamar).toBe("interview");
		expect(stored?.archivedAt).toBe("2026-02-01T00:00:00Z");
	});

	it("setStatusLamar with createIfMissing atomically creates an unsaved Favorite with its stage", async () => {
		const uuid = "f6f6f6f6-f6f6-4f6f-8f6f-f6f6f6f6f6f6";
		await setStatusLamar(uuid, "dilamar", {
			detailUrl: `/magang-nasional/lowongan/magang-f-${uuid}`,
			savedSnapshot: {
				title: "Magang F",
				organizer: "PT Contoh",
				location: "Bandung",
				capturedAt: "2026-01-01T00:00:00Z",
			},
		});

		const stored = await getFavorite(uuid);
		expect(stored?.statusLamar).toBe("dilamar");
		expect(stored?.savedSnapshot.title).toBe("Magang F");
	});

	it("recognizes and executes FavoriteMutationRequest via background handler helper", async () => {
		const req = {
			type: "favorites:setCatatan" as const,
			uuid: "12121212-1212-4121-8121-121212121212",
			catatan: "via handler",
		};
		expect(isFavoriteMutationRequest(req)).toBe(true);
		expect(isFavoriteMutationRequest({ type: "refresh" })).toBe(false);

		await setFavorite(
			makeFavorite(req.uuid, "2026-01-01T00:00:00Z", "Magang Handler"),
		);
		await executeFavoriteMutation(req);
		expect((await getFavorite(req.uuid))?.catatan).toBe("via handler");
	});
});
