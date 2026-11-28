import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { type ExportFile, exportFavorites, importFavorites } from "@/lib/io";
import type { FavoriteV1 } from "@/lib/migrations";
import { getFavorite, listFavorites, setFavorite } from "@/lib/storage";
import { type Favorite, SCHEMA_VERSION } from "@/lib/types";

beforeEach(() => {
	fakeBrowser.reset();
});

const baseFavorite = (uuid: string, title: string): Favorite => ({
	schemaVersion: SCHEMA_VERSION,
	uuid,
	detailUrl: `/magang-nasional/lowongan/${title.toLowerCase().replace(/\s+/g, "-")}-${uuid}`,
	savedSnapshot: {
		title,
		organizer: "PT Contoh",
		location: "Jakarta",
		capturedAt: "2026-01-01T00:00:00Z",
	},
	catatan: "",
	statusLamar: undefined,
	liveStatus: { status: "unknown", lastChecked: null },
	savedAt: "2026-01-01T00:00:00Z",
	archivedAt: null,
});

const v1Record = (uuid: string): FavoriteV1 => ({
	schemaVersion: 1,
	uuid,
	detailUrl: `/magang-nasional/lowongan/old-${uuid}`,
	savedSnapshot: {
		title: "Magang Lama",
		organizer: "PT Lama",
		location: "Bandung",
		capturedAt: "2025-01-01T00:00:00Z",
	},
	savedAt: "2025-01-01T00:00:00Z",
});

describe("exportFavorites", () => {
	it("serializes all favorites into an envelope with schemaVersion, exportedAt, and count", async () => {
		const a = baseFavorite("a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d", "A");
		const b = baseFavorite("b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e", "B");
		await setFavorite(a);
		await setFavorite(b);

		const file = await exportFavorites();

		expect(file.schemaVersion).toBe(SCHEMA_VERSION);
		expect(file.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
		expect(file.count).toBe(2);
		expect(file.favorites).toHaveLength(2);

		const uuids = file.favorites.map((f) => f.uuid).sort();
		expect(uuids).toEqual([a.uuid, b.uuid]);
	});

	it("export of an empty store produces a valid envelope with count 0", async () => {
		const file = await exportFavorites();
		expect(file.count).toBe(0);
		expect(file.favorites).toEqual([]);
	});
});

describe("importFavorites", () => {
	it("round-trips: export then import (into an empty store) preserves every Favorite", async () => {
		const a = baseFavorite("a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d", "A");
		const b = baseFavorite("b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e", "B");
		await setFavorite(a);
		await setFavorite(b);
		const file = await exportFavorites();

		await browser.storage.local.clear();
		const result = await importFavorites(file);

		expect(result.imported).toBe(2);
		expect(result.warnings).toEqual([]);
		const after = await listFavorites();
		expect(after.map((f) => f.uuid).sort()).toEqual([a.uuid, b.uuid]);

		const restored = await getFavorite(a.uuid);
		expect(restored).toMatchObject({
			uuid: a.uuid,
			catatan: a.catatan,
			savedSnapshot: a.savedSnapshot,
		});
		expect(restored?.statusLamar).toBe(a.statusLamar);
	});

	it("migrates an old-schema (v1) file up to the current schema on import", async () => {
		const v1 = v1Record("c3d4e5f6-a7b8-4c9d-0e1f-2a3b4c5d6e7f");
		const file: ExportFile = {
			schemaVersion: 1,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [v1 as unknown as Favorite],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(1);
		const migrated = await getFavorite(v1.uuid);
		expect(migrated?.schemaVersion).toBe(SCHEMA_VERSION);
		expect(migrated?.catatan).toBe("");
		expect(migrated?.statusLamar).toBeUndefined();
		expect(migrated?.liveStatus).toEqual({
			status: "unknown",
			lastChecked: null,
		});
		expect(migrated?.savedSnapshot).toEqual(v1.savedSnapshot);
	});

	it("skips imported favorites whose detail URL is outside MagangHub", async () => {
		const untrusted = baseFavorite(
			"d3e4f5a6-b7c8-4d9e-0f1a-2b3c4d5e6f70",
			"Untrusted URL",
		);
		untrusted.detailUrl = "https://attacker.example/phishing";

		const result = await importFavorites({
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2026-01-01T00:00:00Z",
			count: 1,
			favorites: [untrusted],
		});

		expect(result.imported).toBe(0);
		expect(result.warnings).toEqual([
			"Lewati satu favorit dengan tautan yang bukan berasal dari MagangHub.",
		]);
		expect(await getFavorite(untrusted.uuid)).toBeUndefined();
	});

	it("rejects a file from a newer schema than current with a clear warning, importing nothing", async () => {
		const future = baseFavorite(
			"d4e5f6a7-b8c9-4d0e-1f2a-3b4c5d6e7f80",
			"Future",
		) as Favorite & { schemaVersion: number };
		future.schemaVersion = SCHEMA_VERSION + 1;
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION + 1,
			exportedAt: "2099-01-01T00:00:00Z",
			count: 1,
			favorites: [future],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(0);
		expect(result.warnings.length).toBeGreaterThan(0);
		expect(result.warnings[0]).toMatch(/newer|lebih baru|ahead/i);
		expect(await getFavorite(future.uuid)).toBeUndefined();
	});

	it("merge: local is authoritative on conflict — imported record does NOT overwrite a local Favorite's snapshot/savedAt", async () => {

		const local = baseFavorite("e5f6a7b8-c9d0-4e1f-2a3b-4c5d6e7f8091", "Local");
		local.catatan = "catatan lokal";
		local.savedAt = "2026-06-01T00:00:00Z";
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Imported Different");
		importedCopy.catatan = "catatan impor";
		importedCopy.savedAt = "2025-01-01T00:00:00Z";
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(0);
		const after = await getFavorite(local.uuid);

		expect(after?.savedSnapshot.title).toBe("Local");
		expect(after?.savedAt).toBe("2026-06-01T00:00:00Z");
		expect(after?.catatan).toBe("catatan lokal");
	});

	it("merge: imported Catatan/Status Lamar fill only when local is empty", async () => {

		const local = baseFavorite(
			"f6a7b8c9-d0e1-4f2a-3b4c-5d6e7f8091a2",
			"Local Empty",
		);
		local.catatan = "";
		local.statusLamar = undefined;
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Local Empty");
		importedCopy.catatan = "catatan impor";
		importedCopy.statusLamar = "dilamar";
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		await importFavorites(file);

		const after = await getFavorite(local.uuid);
		expect(after?.catatan).toBe("catatan impor");
		expect(after?.statusLamar).toBe("dilamar");
	});

	it("merge: a local stage is authoritative — an imported stage does NOT overwrite it", async () => {
		const local = baseFavorite(
			"38b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b5",
			"Local Stage",
		);
		local.statusLamar = "interview";
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Local Stage");
		importedCopy.statusLamar = "ditolak";
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		await importFavorites(file);

		const after = await getFavorite(local.uuid);
		expect(after?.statusLamar).toBe("interview");
	});

	it("merge: an imported archive fills a local active record (archivedAt null → timestamp)", async () => {
		const local = baseFavorite(
			"69b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b8",
			"Local Active",
		);
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Local Active");
		importedCopy.archivedAt = "2026-02-03T00:00:00Z";
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		await importFavorites(file);

		const after = await getFavorite(local.uuid);
		expect(after?.archivedAt).toBe("2026-02-03T00:00:00Z");
	});

	it("merge: an import never un-archives a locally-archived record", async () => {
		const local = baseFavorite(
			"79b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b9",
			"Local Archived",
		);
		local.archivedAt = "2026-02-01T00:00:00Z";
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Local Archived");
		importedCopy.archivedAt = null;
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		await importFavorites(file);

		const after = await getFavorite(local.uuid);
		expect(after?.archivedAt).toBe("2026-02-01T00:00:00Z");
	});

	it("imports a v3 file: applied migrates to dilamar, not_applied to no stage", async () => {
		const appliedUuid = "48b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b6";
		const notAppliedUuid = "58b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b7";
		const v3Record = (
			uuid: string,
			statusLamar: "applied" | "not_applied",
		) => ({
			schemaVersion: 3,
			uuid,
			detailUrl: `/magang-nasional/lowongan/magang-${uuid}`,
			savedSnapshot: {
				title: "Magang V3",
				organizer: "PT V3",
				location: "Bandung",
				capturedAt: "2025-01-01T00:00:00Z",
			},
			catatan: "",
			statusLamar,
			liveStatus: { status: "unknown", lastChecked: null },
			savedAt: "2025-01-01T00:00:00Z",
		});
		const file: ExportFile = {
			schemaVersion: 3,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 2,
			favorites: [
				v3Record(appliedUuid, "applied"),
				v3Record(notAppliedUuid, "not_applied"),
			] as unknown as Favorite[],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(2);
		expect(result.warnings).toEqual([]);
		const migratedApplied = await getFavorite(appliedUuid);
		expect(migratedApplied?.schemaVersion).toBe(SCHEMA_VERSION);
		expect(migratedApplied?.statusLamar).toBe("dilamar");
		const migratedNotApplied = await getFavorite(notAppliedUuid);
		expect(migratedNotApplied?.statusLamar).toBeUndefined();
	});

	it("merge: imported liveStatus is dropped — local liveStatus is kept (re-derived by refresh)", async () => {

		const local = baseFavorite(
			"07b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b3",
			"Local Live",
		);
		local.liveStatus = {
			status: "belum_penuh",
			kuota: 50,
			pelamar: 12,
			batch: "Batch 1 · 2026",
			lastChecked: "2026-06-01T00:00:00Z",
		};
		await setFavorite(local);

		const importedCopy = baseFavorite(local.uuid, "Local Live");
		importedCopy.liveStatus = {
			status: "penuh",
			lastChecked: "2025-01-01T00:00:00Z",
		};
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [importedCopy],
		};

		await importFavorites(file);

		const after = await getFavorite(local.uuid);

		expect(after?.liveStatus.status).toBe("belum_penuh");
		expect(after?.liveStatus.lastChecked).toBe("2026-06-01T00:00:00Z");
	});

	it("import into an empty store with a brand-new UUID adds the favorite as-is", async () => {
		const fresh = baseFavorite("18b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2b4", "Fresh");
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 1,
			favorites: [fresh],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(1);
		const after = await getFavorite(fresh.uuid);
		expect(after?.savedSnapshot).toEqual(fresh.savedSnapshot);
		expect(after?.catatan).toBe(fresh.catatan);
	});

	it("warns (without blocking import) when the envelope count does not match favorites.length", async () => {
		const fresh = baseFavorite(
			"28b8c9d0-e1f2-4a3b-4c5d-6e7f8091a2c4",
			"Mismatch",
		);
		const file: ExportFile = {
			schemaVersion: SCHEMA_VERSION,
			exportedAt: "2025-01-01T00:00:00Z",
			count: 99,
			favorites: [fresh],
		};

		const result = await importFavorites(file);

		expect(result.imported).toBe(1);
		expect(await getFavorite(fresh.uuid)).toBeDefined();

		expect(
			result.warnings.some((w) => /99.*1|1.*99|tidak cocok/i.test(w)),
		).toBe(true);
	});
});
