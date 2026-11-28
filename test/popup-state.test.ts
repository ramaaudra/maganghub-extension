import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { FILTER_PRESETS_KEY } from "@/lib/filter-presets";
import {
	defaultSortKeyForTab,
	parseSortKey,
	persistSortKey,
	readPersistedSortKey,
	shouldRefreshPopupForStorageKey,
	sortStorageKey,
} from "@/lib/popup-state";

describe("popup storage refresh boundary", () => {
	it("refreshes for favorite records, saved filter presets, and the content-script health signal", () => {
		expect(shouldRefreshPopupForStorageKey("fav:first")).toBe(true);
		expect(shouldRefreshPopupForStorageKey(FILTER_PRESETS_KEY)).toBe(true);
		expect(shouldRefreshPopupForStorageKey("__health")).toBe(true);
	});

	it("ignores popup bookkeeping and unrelated local storage writes", () => {
		expect(shouldRefreshPopupForStorageKey("meta:popupLastOpenedAt")).toBe(
			false,
		);
		expect(shouldRefreshPopupForStorageKey("ui:unrelated")).toBe(false);
	});
});

describe("persisted sort key boundary", () => {
	beforeEach(() => {
		fakeBrowser.reset();
	});

	it("accepts valid sort keys for each tab", () => {
		expect(parseSortKey("savedAt", "aktif")).toBe("savedAt");
		expect(parseSortKey("stageSeats", "aktif")).toBe("stageSeats");
		expect(parseSortKey("organizer", "aktif")).toBe("organizer");
		expect(parseSortKey("location", "aktif")).toBe("location");

		expect(parseSortKey("archivedAt", "arsip")).toBe("archivedAt");
		expect(parseSortKey("stageSeats", "arsip")).toBe("stageSeats");
	});

	it("falls back to the tab default for invalid or tab-incompatible values", () => {
		expect(parseSortKey("archivedAt", "aktif")).toBe("savedAt");
		expect(parseSortKey("bogus", "aktif")).toBe("savedAt");
		expect(parseSortKey(null, "aktif")).toBe("savedAt");
		expect(parseSortKey(42, "aktif")).toBe("savedAt");
		expect(parseSortKey(undefined, "aktif")).toBe("savedAt");

		expect(parseSortKey("bogus", "arsip")).toBe("archivedAt");
		expect(parseSortKey(undefined, "arsip")).toBe("archivedAt");
		expect(defaultSortKeyForTab("aktif")).toBe("savedAt");
		expect(defaultSortKeyForTab("arsip")).toBe("archivedAt");
	});

	it("validates stored values when reading and writing session storage", async () => {
		await browser.storage.session.set({
			[sortStorageKey("aktif")]: "archivedAt",
			[sortStorageKey("arsip")]: "invalid-key",
		});

		expect(await readPersistedSortKey("aktif")).toBe("savedAt");
		expect(await readPersistedSortKey("arsip")).toBe("archivedAt");

		await persistSortKey("aktif", "organizer");
		await persistSortKey("arsip", "location");
		expect(await readPersistedSortKey("aktif")).toBe("organizer");
		expect(await readPersistedSortKey("arsip")).toBe("location");

		await persistSortKey("aktif", "archivedAt");
		expect(await readPersistedSortKey("aktif")).toBe("savedAt");
	});
});
