import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type {
	FilterPresetMutationResponse,
	SavedFilterPreset,
} from "@/lib/filter-presets";
import {
	deleteFilterPreset,
	executeFilterPresetMutation,
	FILTER_PRESET_NAME_MAX_LENGTH,
	FILTER_PRESETS_KEY,
	findPresetByUrl,
	isFilterPresetMutationRequest,
	isMagangHubUrl,
	listFilterPresets,
	MAGANGHUB_LOWONGAN_URL,
	makeUniqueDefaultPresetName,
	normalizeLowonganFilterUrl,
	renameFilterPreset,
	saveFilterPreset,
	summarizeFilterUrl,
	updateFilterPresetUrl,
	validatePresetName,
} from "@/lib/filter-presets";
import { listFavorites } from "@/lib/storage";

describe("filter preset URL recognition and normalization", () => {
	it("recognizes valid MagangHub HTTPS URLs across any path and rejects others", () => {
		expect(FILTER_PRESETS_KEY).toBe("ui:filterPresets:v1");
		expect(FILTER_PRESET_NAME_MAX_LENGTH).toBe(40);
		expect(MAGANGHUB_LOWONGAN_URL).toBe(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan",
		);

		expect(isMagangHubUrl("https://maganghub.kemnaker.go.id/")).toBe(true);
		expect(
			isMagangHubUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
			),
		).toBe(true);
		expect(
			isMagangHubUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan/frontend-11111111-1111-4111-8111-111111111111",
			),
		).toBe(true);

		expect(isMagangHubUrl(undefined)).toBe(false);
		expect(isMagangHubUrl("")).toBe(false);
		expect(isMagangHubUrl("not a url")).toBe(false);
		expect(
			isMagangHubUrl(
				"http://maganghub.kemnaker.go.id/magang-nasional/lowongan",
			),
		).toBe(false);
		expect(
			isMagangHubUrl(
				"https://evil.maganghub.kemnaker.go.id/magang-nasional/lowongan",
			),
		).toBe(false);
		expect(
			isMagangHubUrl(
				"https://maganghub.kemnaker.go.id:8443/magang-nasional/lowongan",
			),
		).toBe(false);
		expect(isMagangHubUrl("https://example.com/magang-nasional/lowongan")).toBe(
			false,
		);
	});

	it("rejects non-Lowongan, non-HTTPS, detail, malformed, and unfiltered URLs", () => {
		expect(normalizeLowonganFilterUrl("not-a-url")).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"http://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://example.com/magang-nasional/lowongan?keyword=react",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan/frontend-1234?keyword=react",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/penyelenggara?keyword=pt",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan/?page=2&keyword=%20%20&sort=",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?PAGE=3&is_disability=0",
			),
		).toBeNull();
	});

	it("strips pagination and blank params, tolerates trailing slash, and canonicalizes parameter order", () => {
		const urlA =
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan/?page=3&province[0][id]=31&province[0][label]=DKI+Jakarta&education_level[0][id]=bachelor&education_level[0][label]=Sarjana&keyword=#results";
		const urlB =
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level[0][label]=Sarjana&education_level[0][id]=bachelor&province[0][label]=DKI%20Jakarta&province[0][id]=31&PAGE=1";

		const normA = normalizeLowonganFilterUrl(urlA);
		const normB = normalizeLowonganFilterUrl(urlB);

		expect(normA).not.toBeNull();
		expect(normB).not.toBeNull();
		expect(normA?.url).toBe(normB?.url);
		expect(normA?.canonicalKey).toBe(normB?.canonicalKey);
		expect(normA?.url).toBe(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level%5B0%5D%5Bid%5D=bachelor&education_level%5B0%5D%5Blabel%5D=Sarjana&province%5B0%5D%5Bid%5D=31&province%5B0%5D%5Blabel%5D=DKI+Jakarta",
		);
	});

	it("strips tracking/analytics query parameters and rejects tracking-only URLs", () => {
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?utm_source=ig&utm_medium=social&UTM_CAMPAIGN=promo&fbclid=abc123&gclid=xyz789&ref=share&page=1",
			),
		).toBeNull();

		const withTracking = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react&utm_source=ig&fbclid=abc&gclid=def&ref=wa",
		);
		const clean = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
		);
		expect(withTracking).not.toBeNull();
		expect(withTracking?.url).toBe(clean?.url);
		expect(withTracking?.canonicalKey).toBe(clean?.canonicalKey);
		expect(withTracking?.summary).toBe('"react"');
	});

	it("excludes default sort values while preserving non-default sorts", () => {
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?sort=default&page=1",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?sort_by=PELUANG_TERBESAR&page=2",
			),
		).toBeNull();
		expect(
			normalizeLowonganFilterUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?order_by=Default",
			),
		).toBeNull();

		// Filtered URL with default sort strips default sort so canonical URL & summary stay clean.
		const filteredWithDefaultSort = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react&sort=peluang_terbesar",
		);
		const filteredClean = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
		);
		expect(filteredWithDefaultSort?.url).toBe(filteredClean?.url);
		expect(filteredWithDefaultSort?.summary).toBe('"react"');

		// Non-default sorts remain valid and preserved.
		const terbaru = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?sort=terbaru",
		);
		expect(terbaru?.summary).toBe("Urut: Terbaru");

		const kuota = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?sort=kuota_terbanyak",
		);
		expect(kuota?.summary).toBe("Urut: Kuota terbanyak");
	});
});

describe("Indonesian summary and default name extraction", () => {
	it("extracts readable multi-facet labels in priority order and deduplicates labels", () => {
		const url =
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?interview_type[0][id]=online&interview_type[0][label]=Online&organizer_type[0][id]=bumn&organizer_type[0][label]=BUMN&study_program[0][id]=ti&study_program[0][label]=Teknik+Informatika&city[0][id]=3174&city[0][label]=Kota+Jakarta+Selatan&education_level[0][id]=s1&education_level[0][label]=Sarjana&education_level[1][id]=s1_dup&education_level[1][label]=sarjana";

		const result = normalizeLowonganFilterUrl(url);
		expect(result?.summary).toBe(
			"Sarjana · Kota Jakarta Selatan · Teknik Informatika · BUMN · Online",
		);
		expect(summarizeFilterUrl(url)).toBe(
			"Sarjana · Kota Jakarta Selatan · Teknik Informatika · BUMN · Online",
		);
		expect(result?.defaultName.length).toBeLessThanOrEqual(
			FILTER_PRESET_NAME_MAX_LENGTH,
		);
		expect(result?.defaultName).toBe(
			"Sarjana · Kota Jakarta Selatan · Teknik…",
		);
	});

	it("handles keyword-only, disability flag, and sort parameters", () => {
		const keywordOnly = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=frontend",
		);
		expect(keywordOnly?.summary).toBe('"frontend"');
		expect(keywordOnly?.defaultName).toBe('"frontend"');

		const combined = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react&education_level[0][label]=Sarjana&is_disability=1&sort=newest",
		);
		expect(combined?.summary).toBe(
			'"react" · Sarjana · Disabilitas · Urut: Terbaru',
		);

		const customSort = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?sort_by=quota_desc",
		);
		expect(customSort?.summary).toBe("Urut: Kuota terbanyak");
		expect(customSort?.defaultName).toBe("Urut: Kuota terbanyak");
	});

	it("falls back gracefully when query params have no recognized labels", () => {
		const unknown = normalizeLowonganFilterUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?foo=bar&baz=qux",
		);
		expect(unknown?.summary).toBe("Filter MagangHub (2 parameter)");
		expect(unknown?.defaultName).toBe("Filter MagangHub");
		expect(summarizeFilterUrl("https://example.com")).toBe("Filter MagangHub");
	});

	it("truncates long defaultName cleanly to <= 40 chars without splitting surrogate pairs", () => {
		const emojiBoundary = `${"a".repeat(37)}🚀extra`;
		const url = `https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=${encodeURIComponent(emojiBoundary)}`;
		const result = normalizeLowonganFilterUrl(url);
		expect(result).not.toBeNull();
		const name = result?.defaultName ?? "";
		expect(name.length).toBeLessThanOrEqual(FILTER_PRESET_NAME_MAX_LENGTH);
		expect(name).toBe(`"${"a".repeat(37)}…`);
		// Must not contain any lone surrogate code unit
		expect(name).not.toMatch(/[\uD800-\uDFFF]/);
	});
});

function makePresetRecord(
	overrides: Partial<SavedFilterPreset> & { id: string; name: string },
): SavedFilterPreset {
	return {
		url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
		summary: '"react"',
		createdAt: "2026-09-01T00:00:00Z",
		updatedAt: "2026-09-01T00:00:00Z",
		...overrides,
	};
}

describe("preset name validation and unique default naming", () => {
	it("trims valid names and enforces 1..40 character bounds", () => {
		expect(validatePresetName("  Frontend Jakarta  ", [])).toEqual({
			ok: true,
			normalized: "Frontend Jakarta",
		});

		const exact40 = "A".repeat(40);
		expect(validatePresetName(exact40, [])).toEqual({
			ok: true,
			normalized: exact40,
		});

		const blank = validatePresetName("   ", []);
		expect(blank.ok).toBe(false);
		if (!blank.ok) {
			expect(blank.reason).toBe("invalid_name");
			expect(blank.message).toMatch(/1[–-]40/);
		}

		const tooLong = validatePresetName("A".repeat(41), []);
		expect(tooLong.ok).toBe(false);
		if (!tooLong.ok) {
			expect(tooLong.reason).toBe("invalid_name");
			expect(tooLong.message).toContain("40");
		}
	});

	it("rejects case-insensitive duplicate names and honors excludeId", () => {
		const existing = [
			makePresetRecord({ id: "preset-1", name: "Sarjana · Jakarta" }),
			makePresetRecord({ id: "preset-2", name: "Backend Bandung" }),
		];

		const dup = validatePresetName("  sarjana · JAKARTA  ", existing);
		expect(dup.ok).toBe(false);
		if (!dup.ok) {
			expect(dup.reason).toBe("duplicate_name");
			expect(dup.message).toContain("sudah dipakai");
		}

		// Renaming preset-1 with different casing of its own name is allowed
		expect(
			validatePresetName("SARJANA · JAKARTA", existing, "preset-1"),
		).toEqual({
			ok: true,
			normalized: "SARJANA · JAKARTA",
		});

		// Renaming preset-1 to preset-2's name is still rejected
		const conflictOther = validatePresetName(
			"backend bandung",
			existing,
			"preset-1",
		);
		expect(conflictOther.ok).toBe(false);
		if (!conflictOther.ok) {
			expect(conflictOther.reason).toBe("duplicate_name");
		}
	});

	it("generates unique default preset names with numeric suffixes clamped to <= 40 chars", () => {
		const existing = [
			makePresetRecord({ id: "1", name: "Sarjana · Jakarta" }),
			makePresetRecord({ id: "2", name: "sarjana · jakarta (2)" }),
		];

		expect(makeUniqueDefaultPresetName("Sarjana · Jakarta", existing)).toBe(
			"Sarjana · Jakarta (3)",
		);
		expect(makeUniqueDefaultPresetName("   ", [])).toBe("Filter MagangHub");

		const maxLenBase = "B".repeat(40);
		const longExisting = [makePresetRecord({ id: "3", name: maxLenBase })];
		const uniqueLong = makeUniqueDefaultPresetName(maxLenBase, longExisting);
		expect(uniqueLong.length).toBeLessThanOrEqual(
			FILTER_PRESET_NAME_MAX_LENGTH,
		);
		expect(uniqueLong.endsWith(" (2)")).toBe(true);
		expect(validatePresetName(uniqueLong, longExisting).ok).toBe(true);
	});
});

describe("filter presets local storage CRUD", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("saves presets with custom or auto-generated names, strips page, and isolates from Favorites", async () => {
		const first = await saveFilterPreset({
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level[0][id]=s1&education_level[0][label]=Sarjana&city[0][id]=3174&city[0][label]=Kota+Jakarta+Selatan&page=3",
			now: "2026-09-01T10:00:00Z",
		});
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		expect(first.preset.id).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
		);
		expect(first.preset.name).toBe("Sarjana · Kota Jakarta Selatan");
		expect(first.preset.summary).toBe("Sarjana · Kota Jakarta Selatan");
		expect(first.preset.url).not.toContain("page=");
		expect(first.preset.createdAt).toBe("2026-09-01T10:00:00Z");
		expect(first.preset.updatedAt).toBe("2026-09-01T10:00:00Z");

		// Saving a different URL whose defaultName collides auto-suffixes cleanly
		const second = await saveFilterPreset({
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level[0][id]=s1_alt&education_level[0][label]=Sarjana&city[0][id]=3174&city[0][label]=Kota+Jakarta+Selatan",
			now: "2026-09-02T10:00:00Z",
		});
		expect(second.ok).toBe(true);
		if (!second.ok) return;
		expect(second.preset.name).toBe("Sarjana · Kota Jakarta Selatan (2)");

		// Explicit custom name trims cleanly
		const third = await saveFilterPreset({
			name: "  Frontend React  ",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=react",
			now: "2026-09-03T10:00:00Z",
		});
		expect(third.ok).toBe(true);
		if (!third.ok) return;
		expect(third.preset.name).toBe("Frontend React");

		// Stored under ui:filterPresets:v1 and completely invisible to listFavorites
		expect(await listFavorites()).toEqual([]);

		// Newest updatedAt first; when updatedAt ties, newer createdAt wins
		const bumpedFirst = await renameFilterPreset(
			first.preset.id,
			"Sarjana Jaksel",
			"2026-09-03T10:00:00Z",
		);
		expect(bumpedFirst.ok).toBe(true);

		const listed = await listFilterPresets();
		expect(listed.map((p) => p.id)).toEqual([
			third.preset.id,
			first.preset.id,
			second.preset.id,
		]);
	});

	it("rejects invalid URLs, duplicate canonical URLs, invalid names, and duplicate names on save", async () => {
		const invalidUrl = await saveFilterPreset({
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?page=2",
		});
		expect(invalidUrl.ok).toBe(false);
		if (!invalidUrl.ok) expect(invalidUrl.reason).toBe("invalid_url");

		const saved = await saveFilterPreset({
			name: "Sarjana Jakarta",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?province[0][id]=31&province[0][label]=DKI+Jakarta&education_level[0][id]=s1&education_level[0][label]=Sarjana",
			now: "2026-09-01T00:00:00Z",
		});
		expect(saved.ok).toBe(true);
		if (!saved.ok) return;

		// Same canonical filter with reordered params + pagination -> duplicate_url
		const dupUrl = await saveFilterPreset({
			name: "Nama Baru",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level[0][label]=Sarjana&education_level[0][id]=s1&province[0][label]=DKI%20Jakarta&province[0][id]=31&page=5",
		});
		expect(dupUrl.ok).toBe(false);
		if (!dupUrl.ok) {
			expect(dupUrl.reason).toBe("duplicate_url");
			expect(dupUrl.existing?.id).toBe(saved.preset.id);
			expect(dupUrl.message).toContain("Sarjana Jakarta");
		}

		// Duplicate name case-insensitively -> duplicate_name
		const dupName = await saveFilterPreset({
			name: "sarjana jakarta",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=vue",
		});
		expect(dupName.ok).toBe(false);
		if (!dupName.ok) expect(dupName.reason).toBe("duplicate_name");

		// Invalid blank or >40-char name -> invalid_name
		const emptyName = await saveFilterPreset({
			name: "   ",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=vue",
		});
		expect(emptyName.ok).toBe(false);
		if (!emptyName.ok) expect(emptyName.reason).toBe("invalid_name");

		const longName = await saveFilterPreset({
			name: "X".repeat(41),
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=vue",
		});
		expect(longName.ok).toBe(false);
		if (!longName.ok) expect(longName.reason).toBe("invalid_name");
	});

	it("finds matching preset by canonical URL regardless of param order or pagination", async () => {
		const saved = await saveFilterPreset({
			name: "Backend S1",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=backend&education_level[0][id]=s1&education_level[0][label]=Sarjana",
		});
		expect(saved.ok).toBe(true);
		if (!saved.ok) return;

		const match = await findPresetByUrl(
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?education_level[0][label]=Sarjana&education_level[0][id]=s1&keyword=backend&page=4",
		);
		expect(match?.id).toBe(saved.preset.id);

		expect(
			await findPresetByUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan",
			),
		).toBeUndefined();
		expect(
			await findPresetByUrl(
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=other",
			),
		).toBeUndefined();
	});

	it("renames a preset, bumps updatedAt ordering, and validates conflicts", async () => {
		const first = await saveFilterPreset({
			name: "Preset Satu",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=satu",
			now: "2026-09-01T00:00:00Z",
		});
		const second = await saveFilterPreset({
			name: "Preset Dua",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=dua",
			now: "2026-09-02T00:00:00Z",
		});
		expect(first.ok && second.ok).toBe(true);
		if (!first.ok || !second.ok) return;

		const missing = await renameFilterPreset("missing-id", "Baru");
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.reason).toBe("not_found");

		const conflict = await renameFilterPreset(first.preset.id, "preset dua");
		expect(conflict.ok).toBe(false);
		if (!conflict.ok) expect(conflict.reason).toBe("duplicate_name");

		const renamed = await renameFilterPreset(
			first.preset.id,
			"  PRESET SATU  ",
			"2026-09-05T00:00:00Z",
		);
		expect(renamed.ok).toBe(true);
		if (!renamed.ok) return;
		expect(renamed.preset.name).toBe("PRESET SATU");
		expect(renamed.preset.updatedAt).toBe("2026-09-05T00:00:00Z");

		const listed = await listFilterPresets();
		expect(listed[0]?.id).toBe(first.preset.id);
	});

	it("updates a preset URL and summary while rejecting foreign duplicates and invalid URLs", async () => {
		const first = await saveFilterPreset({
			name: "Preset A",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=alpha",
			now: "2026-09-01T00:00:00Z",
		});
		const second = await saveFilterPreset({
			name: "Preset B",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=beta",
			now: "2026-09-02T00:00:00Z",
		});
		expect(first.ok && second.ok).toBe(true);
		if (!first.ok || !second.ok) return;

		const notFound = await updateFilterPresetUrl(
			"missing-id",
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=gamma",
		);
		expect(notFound.ok).toBe(false);
		if (!notFound.ok) expect(notFound.reason).toBe("not_found");

		const invalidUrl = await updateFilterPresetUrl(
			first.preset.id,
			"https://example.com/?keyword=gamma",
		);
		expect(invalidUrl.ok).toBe(false);
		if (!invalidUrl.ok) expect(invalidUrl.reason).toBe("invalid_url");

		const dupOther = await updateFilterPresetUrl(
			first.preset.id,
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=beta&page=2",
		);
		expect(dupOther.ok).toBe(false);
		if (!dupOther.ok) {
			expect(dupOther.reason).toBe("duplicate_url");
			expect(dupOther.existing?.id).toBe(second.preset.id);
		}

		// Updating with its own canonical URL succeeds
		const sameSelf = await updateFilterPresetUrl(
			first.preset.id,
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=alpha&page=9",
			"2026-09-03T00:00:00Z",
		);
		expect(sameSelf.ok).toBe(true);

		// Updating to a new valid URL refreshes canonical url, summary, and updatedAt
		const updated = await updateFilterPresetUrl(
			first.preset.id,
			"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=gamma&is_disability=1&page=2",
			"2026-09-04T00:00:00Z",
		);
		expect(updated.ok).toBe(true);
		if (!updated.ok) return;
		expect(updated.preset.summary).toBe('"gamma" · Disabilitas');
		expect(updated.preset.url).not.toContain("page=");
		expect(updated.preset.updatedAt).toBe("2026-09-04T00:00:00Z");
	});

	it("deletes existing presets and returns false for unknown ids", async () => {
		const saved = await saveFilterPreset({
			name: "Sementara",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=temp",
		});
		expect(saved.ok).toBe(true);
		if (!saved.ok) return;

		expect(await deleteFilterPreset("unknown-id")).toBe(false);
		expect(await deleteFilterPreset(saved.preset.id)).toBe(true);
		expect(await deleteFilterPreset(saved.preset.id)).toBe(false);
		expect(await listFilterPresets()).toEqual([]);
	});

	it("filters corrupted or invalid storage entries defensively and re-derives summaries on read", async () => {
		// Non-array corrupted storage value
		await browser.storage.local.set({ [FILTER_PRESETS_KEY]: "corrupted" });
		expect(await listFilterPresets()).toEqual([]);

		// Mixed valid and malformed entries
		await browser.storage.local.set({
			[FILTER_PRESETS_KEY]: [
				null,
				42,
				{ id: "missing-url", name: "Broken" },
				{
					id: "foreign-url",
					name: "Evil",
					url: "https://evil.example/magang-nasional/lowongan?keyword=x",
					summary: "x",
					createdAt: "2026-09-01T00:00:00Z",
					updatedAt: "2026-09-01T00:00:00Z",
				},
				{
					id: "unfiltered-url",
					name: "Kosong",
					url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan",
					summary: "x",
					createdAt: "2026-09-01T00:00:00Z",
					updatedAt: "2026-09-01T00:00:00Z",
				},
				{
					id: "valid-1",
					name: "  Valid Preset  ",
					url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=design&page=4",
					summary: "stale cached summary",
					createdAt: "2026-09-01T00:00:00Z",
					updatedAt: "2026-09-02T00:00:00Z",
				},
			],
		});

		const listed = await listFilterPresets();
		expect(listed).toHaveLength(1);
		expect(listed[0]).toEqual({
			id: "valid-1",
			name: "Valid Preset",
			url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=design",
			summary: '"design"',
			createdAt: "2026-09-01T00:00:00Z",
			updatedAt: "2026-09-02T00:00:00Z",
		});
	});

	it("serializes concurrent saves, renames, updates, and deletes without lost updates", async () => {
		const [first, second, third] = await Promise.all([
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=alpha",
				now: "2026-09-01T00:00:00Z",
			}),
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=beta",
				now: "2026-09-02T00:00:00Z",
			}),
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=alpha&page=2",
				now: "2026-09-03T00:00:00Z",
			}),
		]);

		expect(first.ok).toBe(true);
		expect(second.ok).toBe(true);
		expect(third.ok).toBe(false);
		if (!first.ok || !second.ok || third.ok) return;
		expect(third.reason).toBe("duplicate_url");

		const afterSaves = await listFilterPresets();
		expect(afterSaves.map((p) => p.summary)).toEqual(['"beta"', '"alpha"']);

		// Mix concurrent save, rename, update, and delete on overlapping presets.
		const [renamed, savedGamma, deletedBeta] = await Promise.all([
			renameFilterPreset(first.preset.id, "Alpha Baru", "2026-09-04T00:00:00Z"),
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=gamma",
				now: "2026-09-05T00:00:00Z",
			}),
			deleteFilterPreset(second.preset.id),
		]);

		expect(renamed.ok).toBe(true);
		expect(savedGamma.ok).toBe(true);
		expect(deletedBeta).toBe(true);

		const finalPresets = await listFilterPresets();
		expect(finalPresets.map((p) => p.name)).toEqual(['"gamma"', "Alpha Baru"]);
	});

	it("recovers the serialized queue after a storage failure", async () => {
		const originalSet = browser.storage.local.set.bind(browser.storage.local);
		const setSpy = vi
			.spyOn(browser.storage.local, "set")
			.mockRejectedValueOnce(new Error("quota exceeded"))
			.mockImplementation((items) => originalSet(items));

		const [failed, succeeded] = await Promise.allSettled([
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=fail",
			}),
			saveFilterPreset({
				url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=recover",
			}),
		]);
		setSpy.mockRestore();

		expect(failed.status).toBe("rejected");
		expect(succeeded.status).toBe("fulfilled");
		if (succeeded.status === "fulfilled") {
			expect(succeeded.value.ok).toBe(true);
		}
		expect((await listFilterPresets()).map((p) => p.summary)).toEqual([
			'"recover"',
		]);
	});

	it("routes mutations through the background runtime listener and propagates background errors", async () => {
		const handledTypes: string[] = [];
		const listener = (message: unknown) => {
			if (!isFilterPresetMutationRequest(message)) return undefined;
			handledTypes.push(message.type);
			return executeFilterPresetMutation(message).then(
				(result): FilterPresetMutationResponse => ({ ok: true, result }),
			);
		};
		fakeBrowser.runtime.onMessage.addListener(listener);

		try {
			const [savedA, savedB] = await Promise.all([
				saveFilterPreset({
					name: "Backend",
					url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=backend",
				}),
				saveFilterPreset({
					name: "Frontend",
					url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=frontend",
				}),
			]);
			expect(savedA.ok).toBe(true);
			expect(savedB.ok).toBe(true);
			if (!savedA.ok || !savedB.ok) return;

			const renamed = await renameFilterPreset(savedA.preset.id, "Backend Go");
			expect(renamed.ok).toBe(true);

			const updated = await updateFilterPresetUrl(
				savedB.preset.id,
				"https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=svelte",
			);
			expect(updated.ok).toBe(true);

			expect(await deleteFilterPreset(savedA.preset.id)).toBe(true);
			expect(handledTypes).toEqual([
				"filterPresets:save",
				"filterPresets:save",
				"filterPresets:rename",
				"filterPresets:updateUrl",
				"filterPresets:delete",
			]);
			expect((await listFilterPresets()).map((p) => p.summary)).toEqual([
				'"svelte"',
			]);
		} finally {
			fakeBrowser.runtime.onMessage.removeListener(listener);
		}

		// Explicit `{ ok: false, error }` from the background writer must reject
		// instead of silently falling back to an unserialized local write.
		const failingListener = (
			message: unknown,
		): FilterPresetMutationResponse | undefined => {
			if (!isFilterPresetMutationRequest(message)) return undefined;
			return { ok: false, error: "background write failed" };
		};
		fakeBrowser.runtime.onMessage.addListener(failingListener);
		try {
			await expect(
				saveFilterPreset({
					url: "https://maganghub.kemnaker.go.id/magang-nasional/lowongan?keyword=blocked",
				}),
			).rejects.toThrow("background write failed");
			expect((await listFilterPresets()).map((p) => p.summary)).toEqual([
				'"svelte"',
			]);
		} finally {
			fakeBrowser.runtime.onMessage.removeListener(failingListener);
		}
	});
});
