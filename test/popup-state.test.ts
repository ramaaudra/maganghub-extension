import { describe, expect, it } from "vitest";
import { FILTER_PRESETS_KEY } from "@/lib/filter-presets";
import { shouldRefreshPopupForStorageKey } from "@/lib/popup-state";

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
		expect(shouldRefreshPopupForStorageKey("__testDetailFixtures")).toBe(false);
	});
});
