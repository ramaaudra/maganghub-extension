import { expect, LIST_URL, serveFixture, test } from "./fixtures";
import { openPopup } from "./pages/popup";

// `chrome` exists in the extension page context where `popup.evaluate` runs;
// declare a minimal shape so evaluate bodies typecheck cleanly.
declare const chrome: {
	storage: {
		local: {
			get(keys: string | string[] | null): Promise<Record<string, unknown>>;
			set(items: Record<string, unknown>): Promise<void>;
			remove(keys: string | string[]): Promise<void>;
		};
	};
};

interface StoredPreset {
	id: string;
	name: string;
	url: string;
	summary: string;
	createdAt: string;
	updatedAt: string;
}

const FILTER_PRESETS_KEY = "ui:filterPresets:v1";
const SAVE_HOST = ".mh-save-filter-host";

const FILTERED_URL = `${LIST_URL}?education_level[0][id]=bachelor&education_level[0][label]=Sarjana&city[0][id]=3174&city[0][label]=Kota+Jakarta+Selatan&page=3`;
const DIFFERENT_FILTERED_URL = `${LIST_URL}?education_level[0][id]=diploma&education_level[0][label]=Diploma`;

test("injects Simpan filter immediately after Reset Filter with Route mark and SakuMagang attribution", async ({
	page,
}) => {
	await serveFixture(page, { listFixture: "lowongan-list-filtered.html" });
	await page.goto(FILTERED_URL);

	const host = page.locator(SAVE_HOST);
	await expect(host).toHaveCount(1);
	await expect(host).toHaveAttribute("data-saved", "false");
	await expect(host).toHaveAttribute("data-attribution", "SakuMagang");
	await expect(host).toHaveAttribute("data-has-brand-icon", "true");
	await expect(host).toHaveAttribute("data-label", "Simpan filter");
	await expect(host).toHaveAttribute("data-aria-label", /SakuMagang/i);

	// Mounted immediately after MagangHub's "Reset Filter" button inside the
	// active-filter chip row.
	const isImmediatelyAfterReset = await page.evaluate(() => {
		const resetBtn = [...document.querySelectorAll("button")].find(
			(btn) => btn.textContent?.trim() === "Reset Filter",
		);
		return (
			resetBtn?.nextElementSibling?.classList.contains("mh-save-filter-host") ??
			false
		);
	});
	expect(isImmediatelyAfterReset).toBe(true);
});

test("clicking Simpan filter persists normalized URL without pagination, avoids duplicates, and does not navigate", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page, { listFixture: "lowongan-list-filtered.html" });
	await page.goto(FILTERED_URL);

	const host = page.locator(SAVE_HOST);
	await expect(host).toHaveAttribute("data-saved", "false");

	// Scroll down slightly to confirm clicking never jumps or reloads the page.
	await page.evaluate(() => {
		document.body.style.minHeight = "2000px";
		window.scrollTo(0, 120);
	});
	const scrollBefore = await page.evaluate(() => window.scrollY);
	const urlBefore = page.url();
	await host.click();

	// Never navigates, reloads, or disturbs scroll position.
	expect(page.url()).toBe(urlBefore);
	expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
	await expect(host).toHaveAttribute("data-saved", "true");
	await expect(host).toHaveAttribute("data-label", "Tersimpan di SakuMagang");
	await expect(host).toHaveAttribute(
		"data-preset-name",
		"Sarjana · Kota Jakarta Selatan",
	);
	await expect(host).toHaveAttribute(
		"data-aria-label",
		/Filter sudah tersimpan di SakuMagang.*Sarjana/i,
	);

	// Verify persisted storage record stripped `page=3`.
	const popup = await openPopup(context, extensionId);
	const storedAfterFirst = await popup.evaluate(async (key) => {
		const data = await chrome.storage.local.get(key);
		return (data[key] as StoredPreset[] | undefined) ?? [];
	}, FILTER_PRESETS_KEY);

	expect(storedAfterFirst).toHaveLength(1);
	expect(storedAfterFirst[0].name).toBe("Sarjana · Kota Jakarta Selatan");
	expect(storedAfterFirst[0].url).not.toContain("page=");
	expect(storedAfterFirst[0].url).toContain("education_level");
	expect(storedAfterFirst[0].url).toContain("city");

	// Repeated clicks must never create a duplicate preset.
	await host.click();
	await host.click();
	const storedAfterRepeat = await popup.evaluate(async (key) => {
		const data = await chrome.storage.local.get(key);
		return (data[key] as StoredPreset[] | undefined) ?? [];
	}, FILTER_PRESETS_KEY);
	expect(storedAfterRepeat).toHaveLength(1);

	// Reloading reflects the resting saved label ("Filter tersimpan").
	await page.reload();
	await expect(host).toHaveAttribute("data-saved", "true");
	await expect(host).toHaveAttribute("data-label", "Filter tersimpan");
	await expect(host).toHaveAttribute(
		"data-preset-name",
		"Sarjana · Kota Jakarta Selatan",
	);
});

test("tracks SPA active-filter bar removal/re-appearance, pushState URL changes, and live storage deletes", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page, { listFixture: "lowongan-list-filtered.html" });
	await page.goto(FILTERED_URL);

	const host = page.locator(SAVE_HOST);
	await expect(host).toHaveCount(1);
	await host.click();
	await expect(host).toHaveAttribute("data-saved", "true");

	// 1. Changing URL in place via history.pushState to an unsaved filter flips
	//    data-saved to "false" without duplicating the host.
	await page.evaluate((nextUrl) => {
		history.pushState({}, "", nextUrl);
	}, DIFFERENT_FILTERED_URL);
	await expect(host).toHaveCount(1);
	await expect(host).toHaveAttribute("data-saved", "false");
	await expect(host).toHaveAttribute("data-label", "Simpan filter");

	// Pushing back to the saved filter URL flips data-saved back to "true".
	await page.evaluate((savedUrl) => {
		history.pushState({}, "", savedUrl);
	}, FILTERED_URL);
	await expect(host).toHaveCount(1);
	await expect(host).toHaveAttribute("data-saved", "true");

	// 2. Removing the active-filter bar removes our host cleanly.
	await page.evaluate(() => {
		const resetBtn = [...document.querySelectorAll("button")].find(
			(btn) => btn.textContent?.trim() === "Reset Filter",
		);
		resetBtn?.parentElement?.remove();
	});
	await expect(host).toHaveCount(0);

	// 3. Re-adding the active-filter bar re-injects the host in saved state.
	await page.evaluate(() => {
		const grid = document.querySelector(".grid");
		if (!grid) throw new Error("card grid not found");
		const row = document.createElement("div");
		row.className = "flex flex-wrap items-center gap-2 mb-4 mt-4";
		row.innerHTML =
			'<div class="rounded-full">Jenjang: Sarjana</div><button type="button">Reset Filter</button>';
		grid.insertAdjacentElement("beforebegin", row);
	});
	await expect(host).toHaveCount(1);
	await expect(host).toHaveAttribute("data-saved", "true");

	// 4. Deleting the preset in storage flips data-saved back to "false" live.
	const popup = await openPopup(context, extensionId);
	await popup.evaluate(async (key) => {
		await chrome.storage.local.set({ [key]: [] });
	}, FILTER_PRESETS_KEY);
	await expect(host).toHaveAttribute("data-saved", "false");
	await expect(host).toHaveAttribute("data-label", "Simpan filter");

	// 5. Navigating to an unfiltered Lowongan URL removes the host cleanly.
	await page.evaluate((unfilteredUrl) => {
		history.pushState({}, "", unfilteredUrl);
	}, LIST_URL);
	await expect(host).toHaveCount(0);
});

test("syncs UI-to-UI: saving on-page appears in popup Filter tab and deleting in popup resets on-page button", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page, { listFixture: "lowongan-list-filtered.html" });
	await page.goto(FILTERED_URL);

	const host = page.locator(SAVE_HOST);
	await expect(host).toHaveAttribute("data-saved", "false");
	await host.click();
	await expect(host).toHaveAttribute("data-saved", "true");

	// Open the popup and switch to the Filter tab: the preset saved on-page
	// must be immediately visible in the popup UI.
	const popup = await openPopup(context, extensionId);
	const filterTab = popup.getByRole("tab", { name: /^Filter/ });
	await expect(filterTab).toContainText("(1)");
	await filterTab.click();

	const card = popup.locator("[data-preset-id]").first();
	await expect(card.locator("[data-preset-name]")).toHaveText(
		"Sarjana · Kota Jakarta Selatan",
	);
	await expect(card.locator("[data-preset-active-badge]")).toHaveText(
		"Aktif di tab ini",
	);

	// Delete the preset through the popup's inline confirmation (Hapus -> Ya, hapus).
	await card.getByRole("button", { name: /Hapus preset Sarjana/ }).click();
	await card.getByRole("button", { name: /Ya, hapus preset Sarjana/ }).click();

	await expect(popup.locator("[data-preset-id]")).toHaveCount(0);

	// The on-page Simpan filter button immediately flips back to unsaved state.
	await expect(host).toHaveAttribute("data-saved", "false");
	await expect(host).toHaveAttribute("data-label", "Simpan filter");
});

test("serializes concurrent Simpan filter clicks across two MagangHub tabs without losing presets", async ({
	page,
	context,
	extensionId,
}) => {
	const secondPage = await context.newPage();
	try {
		await serveFixture(page, { listFixture: "lowongan-list-filtered.html" });
		await serveFixture(secondPage, {
			listFixture: "lowongan-list-filtered.html",
		});

		await Promise.all([
			page.goto(FILTERED_URL),
			secondPage.goto(DIFFERENT_FILTERED_URL),
		]);

		const hostOne = page.locator(SAVE_HOST);
		const hostTwo = secondPage.locator(SAVE_HOST);
		await expect(hostOne).toHaveAttribute("data-saved", "false");
		await expect(hostTwo).toHaveAttribute("data-saved", "false");

		// Trigger both content-script saves concurrently so they race through
		// the background service worker's serialized writer.
		await Promise.all([hostOne.click(), hostTwo.click()]);

		await expect(hostOne).toHaveAttribute("data-saved", "true");
		await expect(hostTwo).toHaveAttribute("data-saved", "true");

		const popup = await openPopup(context, extensionId);
		const stored = await popup.evaluate(async (key) => {
			const data = await chrome.storage.local.get(key);
			return (data[key] as StoredPreset[] | undefined) ?? [];
		}, FILTER_PRESETS_KEY);

		expect(stored).toHaveLength(2);
		expect(stored.map((preset) => preset.name).sort()).toEqual([
			"Diploma",
			"Sarjana · Kota Jakarta Selatan",
		]);
	} finally {
		await secondPage.close();
	}
});

test("injects nothing and keeps health ok when Reset Filter is absent (unfiltered or keyword-only)", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);

	// Unfiltered list page
	await page.goto(LIST_URL);
	await expect(page.locator(".mh-lowongan-card .mh-favorite-host")).toHaveCount(
		3,
	);
	await expect(page.locator(SAVE_HOST)).toHaveCount(0);

	// Keyword-only search where MagangHub omits "Reset Filter"
	await page.goto(`${LIST_URL}?keyword=frontend`);
	const firstStar = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await expect(firstStar).toHaveAttribute("data-filled", "false");
	await expect(page.locator(SAVE_HOST)).toHaveCount(0);

	// Card stars remain fully functional.
	await firstStar.click();
	await expect(firstStar).toHaveAttribute("data-filled", "true");

	// Extension health stays "ok" (never degraded by absent Reset Filter).
	const popup = await openPopup(context, extensionId);
	const health = await popup.evaluate(async () => {
		const data = await chrome.storage.local.get("__health");
		return data.__health ?? "ok";
	});
	expect(health).toBe("ok");
});
