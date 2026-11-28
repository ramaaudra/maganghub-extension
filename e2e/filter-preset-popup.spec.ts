import { expect, LIST_URL, serveFixture, test } from "./fixtures";
import { openPopup } from "./pages/popup";

const SIDEBAR_FILTER_URL = `${LIST_URL}?education_level[0][id]=bachelor&education_level[0][label]=Sarjana&city[0][id]=3174&city[0][label]=Kota+Jakarta+Selatan&page=3`;
const KEYWORD_ONLY_URL = `${LIST_URL}?keyword=frontend`;
const UPDATED_FILTER_URL = `${LIST_URL}?province[0][id]=32&province[0][label]=Jawa+Barat`;

test("supports 3-tab APG navigation and shows borderless empty state in Filter tab", async ({
	context,
	extensionId,
}) => {
	const popup = await openPopup(context, extensionId);

	const aktifTab = popup.getByRole("tab", { name: /^Aktif/ });
	const arsipTab = popup.getByRole("tab", { name: /^Arsip/ });
	const filterTab = popup.getByRole("tab", { name: /^Filter/ });
	const panel = popup.getByRole("tabpanel");

	await expect(aktifTab).toHaveAttribute("aria-selected", "true");
	await expect(aktifTab).toHaveAttribute("tabindex", "0");
	await expect(arsipTab).toHaveAttribute("tabindex", "-1");
	await expect(filterTab).toHaveAttribute("tabindex", "-1");
	await expect(panel).toHaveAttribute("aria-labelledby", "tab-aktif");

	// Header keeps Favorite controls on Aktif and hides them on Filter.
	await expect(popup.getByPlaceholder("Cari favorit...")).toBeVisible();
	await expect(popup.getByLabel("Urutkan")).toBeVisible();
	await expect(popup.getByLabel("Tahap")).toBeVisible();

	// APG keyboard navigation: Right → Arsip, Right → Filter, Right → wraps to Aktif.
	await aktifTab.focus();
	await popup.keyboard.press("ArrowRight");
	await expect(arsipTab).toBeFocused();
	await expect(arsipTab).toHaveAttribute("aria-selected", "true");
	await expect(panel).toHaveAttribute("aria-labelledby", "tab-arsip");

	await popup.keyboard.press("ArrowRight");
	await expect(filterTab).toBeFocused();
	await expect(filterTab).toHaveAttribute("aria-selected", "true");
	await expect(filterTab).toHaveAttribute("tabindex", "0");
	await expect(aktifTab).toHaveAttribute("tabindex", "-1");
	await expect(panel).toHaveAttribute("aria-labelledby", "tab-filter");

	// Favorite-specific header controls are hidden on Filter tab.
	await expect(popup.getByPlaceholder("Cari favorit...")).toHaveCount(0);
	await expect(popup.getByLabel("Urutkan")).toHaveCount(0);
	await expect(popup.getByLabel("Tahap")).toHaveCount(0);
	await expect(
		popup.getByRole("button", { name: "Segarkan semua" }),
	).toHaveCount(0);

	// Empty state in Filter tab is borderless with an exit link to MagangHub Lowongan.
	await expect(popup.locator("[data-empty-state]")).toBeVisible();
	await expect(popup.locator("[data-empty-state-icon] svg")).toHaveCount(1);
	const openLink = popup.getByRole("link", {
		name: "Buka Lowongan MagangHub",
	});
	await expect(openLink).toBeVisible();
	await expect(openLink).toHaveAttribute(
		"href",
		"https://maganghub.kemnaker.go.id/magang-nasional/lowongan",
	);

	// Right wraps back to Aktif; Left wraps to Filter; Home/End jump to ends.
	await popup.keyboard.press("ArrowRight");
	await expect(aktifTab).toBeFocused();
	await popup.keyboard.press("ArrowLeft");
	await expect(filterTab).toBeFocused();
	await popup.keyboard.press("Home");
	await expect(aktifTab).toBeFocused();
	await popup.keyboard.press("End");
	await expect(filterTab).toBeFocused();
});

test("saves active MagangHub filters (including keyword-only), validates inline, restores focus on Escape, and prevents duplicate URLs", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(SIDEBAR_FILTER_URL);

	const popup = await openPopup(context, extensionId);
	await popup.getByRole("tab", { name: /^Filter/ }).click();

	// Contextual save band detects active MagangHub tab filters and renders summary.
	await expect(popup.getByText("Filter aktif di tab ini")).toBeVisible();
	await expect(popup.locator("[data-active-filter-summary]")).toHaveText(
		"Sarjana · Kota Jakarta Selatan",
	);

	const saveTrigger = popup.getByRole("button", { name: "Simpan filter ini" });
	await saveTrigger.click();

	// Smart default name is pre-filled, focused, and pre-selected.
	const nameInput = popup.getByRole("textbox", { name: "Nama preset" });
	await expect(nameInput).toBeFocused();
	await expect(nameInput).toHaveValue("Sarjana · Kota Jakarta Selatan");
	const selectedText = await nameInput.evaluate((el) => {
		const input = el as HTMLInputElement;
		return input.value.slice(
			input.selectionStart ?? 0,
			input.selectionEnd ?? 0,
		);
	});
	expect(selectedText).toBe("Sarjana · Kota Jakarta Selatan");

	// Escape cancels the form and restores focus to the trigger button.
	await popup.keyboard.press("Escape");
	await expect(nameInput).toHaveCount(0);
	await expect(saveTrigger).toBeFocused();

	// Re-open and exercise inline validation (submit button stays enabled).
	await saveTrigger.click();
	const submitButton = popup.getByRole("button", {
		name: "Simpan",
		exact: true,
	});
	await expect(submitButton).toBeEnabled();

	// Empty name validation.
	await nameInput.fill("   ");
	await submitButton.click();
	await expect(nameInput).toHaveAttribute("aria-invalid", "true");
	const errorId = await nameInput.getAttribute("aria-describedby");
	expect(errorId).toBeTruthy();
	await expect(popup.locator(`#${errorId}`)).toContainText("1–40 karakter");

	// Over-40-character validation.
	await nameInput.fill("a".repeat(41));
	await submitButton.click();
	await expect(nameInput).toHaveAttribute("aria-invalid", "true");
	await expect(popup.locator(`#${errorId}`)).toContainText(
		"maksimal 40 karakter",
	);

	// Valid custom name submits via Enter.
	await nameInput.fill("Frontend S1 Jaksel");
	await nameInput.press("Enter");

	// Tab badge updates, preset card renders with Aktif di tab ini, and duplicate save disappears.
	await expect(popup.getByRole("tab", { name: /^Filter/ })).toContainText(
		"(1)",
	);
	await expect(
		popup.getByRole("button", { name: "Simpan filter ini" }),
	).toHaveCount(0);
	await expect(popup.locator("[data-already-saved-note]")).toContainText(
		"Frontend S1 Jaksel",
	);
	const card = popup.locator("[data-preset-id]").first();
	await expect(card.locator("[data-preset-name]")).toHaveText(
		"Frontend S1 Jaksel",
	);
	await expect(card.locator("[data-preset-summary]")).toHaveText(
		"Sarjana · Kota Jakarta Selatan",
	);
	await expect(card.locator("[data-preset-active-badge]")).toHaveText(
		"Aktif di tab ini",
	);
	await expect(popup.locator("[data-filter-status]")).toContainText(
		"Frontend S1 Jaksel",
	);
	// Keyboard focus moves cleanly to the newly saved preset's open button
	// after the contextual save card unmounts.
	await expect(card.locator("[data-preset-open]")).toBeFocused();

	// Navigate MagangHub tab to a keyword-only search (where MagangHub omits Reset Filter).
	await page.bringToFront();
	await page.goto(KEYWORD_ONLY_URL);
	await popup.bringToFront();

	await expect(popup.locator("[data-active-filter-summary]")).toHaveText(
		'"frontend"',
	);
	await popup.getByRole("button", { name: "Simpan filter ini" }).click();

	const secondInput = popup.getByRole("textbox", { name: "Nama preset" });
	await expect(secondInput).toHaveValue('"frontend"');

	// Case-insensitive duplicate name is rejected inline with recovery copy.
	await secondInput.fill("frontend s1 jaksel");
	await popup.getByRole("button", { name: "Simpan", exact: true }).click();
	await expect(secondInput).toHaveAttribute("aria-invalid", "true");
	await expect(popup.locator("[data-save-error]")).toContainText(
		"Gunakan nama lain",
	);

	// Save with a unique name and confirm count becomes (2).
	await secondInput.fill("Kata kunci Frontend");
	await secondInput.press("Enter");
	await expect(popup.getByRole("tab", { name: /^Filter/ })).toContainText(
		"(2)",
	);
	await expect(popup.locator("[data-preset-name]")).toHaveText([
		"Kata kunci Frontend",
		"Frontend S1 Jaksel",
	]);
});

test("1-click quick access updates an active MagangHub tab in place and opens a new tab from non-MagangHub", async ({
	page,
	context,
	extensionId,
}) => {
	await context.route("https://maganghub.kemnaker.go.id/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "text/html; charset=utf-8",
			body: "<!doctype html><html><body><main>MagangHub</main></body></html>",
		}),
	);
	await page.goto(SIDEBAR_FILTER_URL);

	const popup = await openPopup(context, extensionId);
	await popup.getByRole("tab", { name: /^Filter/ }).click();

	// Save the filtered URL (with page=3 stripped on save).
	await popup.getByRole("button", { name: "Simpan filter ini" }).click();
	const saveInput = popup.getByRole("textbox", { name: "Nama preset" });
	await saveInput.fill("S1 Jaksel");
	await saveInput.press("Enter");
	await expect(popup.locator("[data-preset-name]")).toHaveText(["S1 Jaksel"]);

	// Navigate the MagangHub tab to unfiltered Lowongan, then click the preset:
	// it must update that existing MagangHub tab in place (no extra tab created)
	// and land on the canonical URL without `page=3`.
	await page.bringToFront();
	await page.goto(LIST_URL);
	await popup.bringToFront();

	const tabCountBefore = context.pages().length;
	// Clicking the reading body does not navigate accidentally; the explicit
	// "Terapkan" button drives in-place navigation on a MagangHub tab.
	await popup.locator("[data-preset-body]").first().click();
	expect(page.url()).toBe(LIST_URL);

	const applyButton = popup.getByRole("button", {
		name: "Terapkan preset S1 Jaksel di MagangHub",
	});
	await expect(applyButton).toHaveText(/Terapkan/);
	await applyButton.click();

	await expect
		.poll(() => new URL(page.url()).searchParams.get("city[0][id]"))
		.toBe("3174");
	expect(new URL(page.url()).searchParams.get("page")).toBeNull();
	expect(context.pages().length).toBe(tabCountBefore);

	// Modifier-click (Cmd on macOS, Ctrl elsewhere) on an active MagangHub tab
	// opens a NEW tab instead of replacing the current tab.
	await popup.bringToFront();
	const modifierNewPagePromise = context.waitForEvent("page");
	await applyButton.click({
		modifiers: [process.platform === "darwin" ? "Meta" : "Control"],
	});
	const modifierOpenedTab = await modifierNewPagePromise;
	await modifierOpenedTab.waitForLoadState("domcontentloaded");
	expect(new URL(modifierOpenedTab.url()).searchParams.get("city[0][id]")).toBe(
		"3174",
	);
	await modifierOpenedTab.close();

	// Middle-click (auxclick) on the explicit apply button while the active tab
	// is MagangHub opens a NEW tab without navigating the active MagangHub tab.
	await page.bringToFront();
	await page.goto(LIST_URL);
	await popup.bringToFront();
	const middleNewPagePromise = context.waitForEvent("page");
	await applyButton.click({ button: "middle" });
	const middleOpenedTab = await middleNewPagePromise;
	await middleOpenedTab.waitForLoadState("domcontentloaded");
	expect(new URL(middleOpenedTab.url()).searchParams.get("city[0][id]")).toBe(
		"3174",
	);
	expect(page.url()).toBe(LIST_URL);
	await middleOpenedTab.close();

	// Now navigate the active webpage tab to a non-MagangHub page:
	// the explicit button switches to "Buka filter" and opens a NEW tab,
	// leaving the non-MagangHub tab untouched.
	await page.bringToFront();
	await page.goto("about:blank");
	await popup.bringToFront();
	await expect(popup.locator("[data-filter-guidance]")).toBeVisible();

	const openButton = popup.getByRole("button", {
		name: "Buka filter S1 Jaksel di MagangHub",
	});
	await expect(openButton).toHaveText(/Buka filter/);

	const newPagePromise = context.waitForEvent("page");
	await openButton.click();
	const openedTab = await newPagePromise;
	await openedTab.waitForLoadState("domcontentloaded");
	expect(new URL(openedTab.url()).origin).toBe(
		"https://maganghub.kemnaker.go.id",
	);
	expect(new URL(openedTab.url()).searchParams.get("city[0][id]")).toBe("3174");
	expect(page.url()).toBe("about:blank");
});

test("renames, updates from active MagangHub tab, syncs live from storage, and deletes with inline confirmation", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(SIDEBAR_FILTER_URL);

	const popup = await openPopup(context, extensionId);
	await popup.getByRole("tab", { name: /^Filter/ }).click();

	// Save two presets so duplicate rename validation and post-delete focus handoff are tested.
	await popup.getByRole("button", { name: "Simpan filter ini" }).click();
	const initialInput = popup.getByRole("textbox", { name: "Nama preset" });
	await initialInput.fill("Preset Pertama");
	await initialInput.press("Enter");
	await expect(popup.locator("[data-preset-name]")).toHaveText([
		"Preset Pertama",
	]);

	// Simulate an on-page save writing directly to chrome.storage.local (cross-surface sync).
	await popup.evaluate(async (url) => {
		const api = (
			globalThis as unknown as {
				chrome: {
					storage: {
						local: {
							get(k: string): Promise<Record<string, unknown>>;
							set(r: Record<string, unknown>): Promise<void>;
						};
					};
				};
			}
		).chrome;
		const existing = (await api.storage.local.get("ui:filterPresets:v1"))[
			"ui:filterPresets:v1"
		] as unknown[];
		const newerIso = new Date(Date.now() + 60_000).toISOString();
		await api.storage.local.set({
			"ui:filterPresets:v1": [
				{
					id: "sync-preset-2",
					name: "Preset Kedua",
					url,
					summary: '"frontend"',
					createdAt: newerIso,
					updatedAt: newerIso,
				},
				...existing,
			],
		});
	}, KEYWORD_ONLY_URL);

	await expect(popup.getByRole("tab", { name: /^Filter/ })).toContainText(
		"(2)",
	);
	await expect(popup.locator("[data-preset-name]")).toHaveText([
		"Preset Kedua",
		"Preset Pertama",
	]);

	// Rename Preset Kedua with Escape cancel, duplicate validation, and valid rename.
	const secondCard = popup.locator('[data-preset-id="sync-preset-2"]');
	const renameTrigger = secondCard.getByRole("button", {
		name: /Ubah nama preset Preset Kedua/,
	});
	await renameTrigger.click();

	const renameInput = secondCard.getByRole("textbox", { name: "Nama preset" });
	await expect(renameInput).toBeFocused();
	await expect(renameInput).toHaveValue("Preset Kedua");

	await popup.keyboard.press("Escape");
	await expect(renameInput).toHaveCount(0);
	await expect(renameTrigger).toBeFocused();

	await renameTrigger.click();
	await renameInput.fill("preset pertama");
	await secondCard.getByRole("button", { name: "Simpan", exact: true }).click();
	await expect(renameInput).toHaveAttribute("aria-invalid", "true");
	await expect(secondCard.locator("[data-rename-error]")).toContainText(
		"Gunakan nama lain",
	);

	await renameInput.fill("Frontend Khusus");
	await renameInput.press("Enter");
	await expect(secondCard.locator("[data-preset-name]")).toHaveText(
		"Frontend Khusus",
	);
	await expect(popup.locator("[data-filter-status]")).toContainText(
		"Frontend Khusus",
	);

	// Update Preset Pertama's URL from a different active filtered MagangHub tab.
	await page.bringToFront();
	await page.goto(UPDATED_FILTER_URL);
	await popup.bringToFront();

	const firstCard = popup.locator("[data-preset-id]").filter({
		hasText: "Preset Pertama",
	});
	const updateButton = firstCard.getByRole("button", {
		name: /Perbarui Preset Pertama dari tab ini/,
	});
	await expect(updateButton).toBeVisible();
	await updateButton.click();

	await expect(firstCard.locator("[data-preset-summary]")).toHaveText(
		"Jawa Barat",
	);
	await expect(firstCard.locator("[data-preset-active-badge]")).toHaveText(
		"Aktif di tab ini",
	);
	await expect(popup.locator("[data-filter-status]")).toContainText(
		"diperbarui",
	);
	// Keyboard focus moves cleanly to the card's open button after the
	// "Perbarui dari tab ini" button unmounts.
	await expect(firstCard.locator("[data-preset-open]")).toBeFocused();

	// Delete Preset Pertama via inline confirmation (cancel restores focus, confirm moves focus cleanly).
	const deleteTrigger = firstCard.getByRole("button", {
		name: /Hapus preset Preset Pertama/,
	});
	await deleteTrigger.click();
	const confirmDelete = firstCard.getByRole("button", {
		name: /Ya, hapus preset Preset Pertama/,
	});
	await expect(firstCard.locator("[data-delete-confirm]")).toHaveText("Yakin?");
	await expect(confirmDelete).toBeFocused();

	await firstCard
		.getByRole("button", { name: /Batal hapus preset Preset Pertama/ })
		.click();
	await expect(deleteTrigger).toBeFocused();
	await expect(firstCard).toBeVisible();

	await deleteTrigger.click();
	await confirmDelete.click();

	await expect(popup.locator("[data-preset-name]")).toHaveText([
		"Frontend Khusus",
	]);
	await expect(popup.getByRole("tab", { name: /^Filter/ })).toContainText(
		"(1)",
	);
	await expect(
		popup.getByRole("button", {
			name: "Terapkan preset Frontend Khusus di MagangHub",
		}),
	).toBeFocused();
	await expect(popup.locator("[data-filter-status]")).toContainText("dihapus");
});

test("keeps Filter, Aktif, and Arsip free of horizontal overflow at 360px and 200% text resize", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(SIDEBAR_FILTER_URL);

	const popup = await openPopup(context, extensionId);
	await popup.getByRole("tab", { name: /^Filter/ }).click();

	await popup.getByRole("button", { name: "Simpan filter ini" }).click();
	const longNameInput = popup.getByRole("textbox", { name: "Nama preset" });
	await longNameInput.fill("Filter Super Panjang Empat Puluh Huruf!!");
	await longNameInput.press("Enter");
	await expect(popup.locator("[data-preset-id]")).toHaveCount(1);

	// Switch MagangHub to another filter so the contextual save card AND update button are visible.
	await page.bringToFront();
	await page.goto(UPDATED_FILTER_URL);
	await popup.bringToFront();
	await expect(popup.locator("[data-active-filter-card]")).toBeVisible();

	const assertNoHorizontalOverflow = async () => {
		const metrics = await popup.evaluate(() => {
			const app = document.querySelector<HTMLElement>("#app");
			const header = document.querySelector<HTMLElement>("header");
			const main = document.querySelector<HTMLElement>("main");
			const footer = document.querySelector<HTMLElement>("footer");
			if (!app || !header || !main || !footer) {
				throw new Error("Popup shell is incomplete");
			}
			const controls = Array.from(
				document.querySelectorAll<HTMLElement>(
					"header button, header select, main button, main a, main input",
				),
			);
			const clippedControls = controls
				.filter((el) => el.getBoundingClientRect().width > 0)
				.filter((el) => el.getBoundingClientRect().right > app.clientWidth + 1)
				.map((el) => el.textContent?.trim() || el.tagName);
			return {
				appOverflow: app.scrollWidth - app.clientWidth,
				headerOverflow: header.scrollWidth - header.clientWidth,
				mainOverflow: main.scrollWidth - main.clientWidth,
				footerOverflow: footer.scrollWidth - footer.clientWidth,
				clippedControls,
			};
		});
		expect(metrics.appOverflow).toBeLessThanOrEqual(0);
		expect(metrics.headerOverflow).toBeLessThanOrEqual(0);
		expect(metrics.mainOverflow).toBeLessThanOrEqual(0);
		expect(metrics.footerOverflow).toBeLessThanOrEqual(0);
		expect(metrics.clippedControls).toEqual([]);
	};

	// Verify at 100% zoom (360px).
	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Aktif/ }).click();
	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Arsip/ }).click();
	await assertNoHorizontalOverflow();

	// Verify at 200% text resize (32px root font size).
	await popup.evaluate(() => {
		document.documentElement.style.fontSize = "32px";
	});
	await popup.getByRole("tab", { name: /^Filter/ }).click();
	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Aktif/ }).click();
	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Arsip/ }).click();
	await assertNoHorizontalOverflow();
});
