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

	await expect(popup.getByPlaceholder("Cari favorit...")).toBeVisible();
	await expect(popup.getByLabel("Urutkan")).toBeVisible();
	await expect(popup.getByLabel("Tahap")).toBeVisible();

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

	await expect(popup.getByPlaceholder("Cari favorit...")).toHaveCount(0);
	await expect(popup.getByLabel("Urutkan")).toHaveCount(0);
	await expect(popup.getByLabel("Tahap")).toHaveCount(0);
	await expect(
		popup.getByRole("button", { name: "Segarkan semua" }),
	).toHaveCount(0);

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

	await expect(popup.getByText("Filter aktif di tab ini")).toBeVisible();
	await expect(popup.locator("[data-active-filter-summary]")).toHaveText(
		"Sarjana · Kota Jakarta Selatan",
	);

	const saveTrigger = popup.getByRole("button", { name: "Simpan filter ini" });
	await saveTrigger.click();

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

	await popup.keyboard.press("Escape");
	await expect(nameInput).toHaveCount(0);
	await expect(saveTrigger).toBeFocused();

	await saveTrigger.click();
	const submitButton = popup.getByRole("button", {
		name: "Simpan",
		exact: true,
	});
	await expect(submitButton).toBeEnabled();

	await nameInput.fill("   ");
	await submitButton.click();
	await expect(nameInput).toHaveAttribute("aria-invalid", "true");
	const errorId = await nameInput.getAttribute("aria-describedby");
	expect(errorId).toBeTruthy();
	await expect(popup.locator(`#${errorId}`)).toContainText("1–40 karakter");

	await nameInput.fill("a".repeat(41));
	await submitButton.click();
	await expect(nameInput).toHaveAttribute("aria-invalid", "true");
	await expect(popup.locator(`#${errorId}`)).toContainText(
		"maksimal 40 karakter",
	);

	await nameInput.fill("Frontend S1 Jaksel");
	await nameInput.press("Enter");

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

	await expect(card.locator("[data-preset-open]")).toBeFocused();

	await page.bringToFront();
	await page.goto(KEYWORD_ONLY_URL);
	await popup.bringToFront();

	await expect(popup.locator("[data-active-filter-summary]")).toHaveText(
		'"frontend"',
	);
	await popup.getByRole("button", { name: "Simpan filter ini" }).click();

	const secondInput = popup.getByRole("textbox", { name: "Nama preset" });
	await expect(secondInput).toHaveValue('"frontend"');

	await secondInput.fill("frontend s1 jaksel");
	await popup.getByRole("button", { name: "Simpan", exact: true }).click();
	await expect(secondInput).toHaveAttribute("aria-invalid", "true");
	await expect(popup.locator("[data-save-error]")).toContainText(
		"Gunakan nama lain",
	);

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

	await popup.getByRole("button", { name: "Simpan filter ini" }).click();
	const saveInput = popup.getByRole("textbox", { name: "Nama preset" });
	await saveInput.fill("S1 Jaksel");
	await saveInput.press("Enter");
	await expect(popup.locator("[data-preset-name]")).toHaveText(["S1 Jaksel"]);

	await page.bringToFront();
	await page.goto(LIST_URL);
	await popup.bringToFront();

	const tabCountBefore = context.pages().length;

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

	await popup.getByRole("button", { name: "Simpan filter ini" }).click();
	const initialInput = popup.getByRole("textbox", { name: "Nama preset" });
	await initialInput.fill("Preset Pertama");
	await initialInput.press("Enter");
	await expect(popup.locator("[data-preset-name]")).toHaveText([
		"Preset Pertama",
	]);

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

	await expect(firstCard.locator("[data-preset-open]")).toBeFocused();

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

	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Aktif/ }).click();
	await assertNoHorizontalOverflow();
	await popup.getByRole("tab", { name: /^Arsip/ }).click();
	await assertNoHorizontalOverflow();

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
