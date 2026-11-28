import { expect, FIRST_UUID, LIST_URL, serveFixture, test } from "./fixtures";
import {
	expandCard,
	favoriteCard,
	openFirstCard,
	openPopup,
} from "./pages/popup";

test("archiving a favorite moves it to the Arsip tab and keeps the star filled on MagangHub", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const star = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await star.click();

	const popup = await openPopup(context, extensionId);

	await openFirstCard(popup);
	await expect(popup.getByRole("button", { name: "Arsipkan" })).toBeVisible();

	await popup.getByRole("button", { name: "Arsipkan" }).click();

	await expect(popup.getByRole("button", { name: "Arsipkan" })).toHaveCount(0);
	await expect(popup.locator("[data-empty-state-icon] svg")).toHaveCount(1);

	await expect(popup.getByRole("tab", { name: /Arsip/ })).toContainText("(1)");

	await popup.getByRole("tab", { name: /Arsip/ }).click();
	await openFirstCard(popup);
	await expect(
		popup.getByRole("button", { name: "Pulihkan ke daftar aktif" }),
	).toBeVisible();
	await expect(
		popup.getByRole("button", { name: "Segarkan Status Kuota" }),
	).toHaveCount(0);

	await expect(star).toHaveAttribute("data-filled", "true");
});

test("restoring an archived favorite returns it to the Aktif tab", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();

	const popup = await openPopup(context, extensionId);
	await openFirstCard(popup);
	await popup.getByRole("button", { name: "Arsipkan" }).click();

	await popup.getByRole("tab", { name: /Arsip/ }).click();
	await openFirstCard(popup);
	await popup.getByRole("button", { name: "Pulihkan ke daftar aktif" }).click();

	await popup.getByRole("tab", { name: "Aktif" }).click();
	await openFirstCard(popup);
	await expect(
		popup.getByRole("button", { name: "Segarkan Status Kuota" }),
	).toBeVisible();
	await expect(popup.getByRole("button", { name: "Arsipkan" })).toBeVisible();

	await expect(popup.getByRole("tab", { name: /Arsip/ })).not.toContainText(
		"(0)",
	);
});

test("delete permanent is guarded by an inline confirm and removes the favorite permanently", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);
	const star = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await star.click();

	const popup = await openPopup(context, extensionId);
	await openFirstCard(popup);
	await popup.getByRole("button", { name: "Arsipkan" }).click();
	await popup.getByRole("tab", { name: /Arsip/ }).click();
	await openFirstCard(popup);

	const deleteTrigger = popup.getByRole("button", { name: "Hapus permanen" });
	await deleteTrigger.click();
	const confirmDelete = popup.getByRole("button", { name: "Ya, hapus permanen" });
	await expect(confirmDelete).toBeVisible();
	await expect(confirmDelete).toBeFocused();
	await expect(
		popup.getByRole("button", { name: "Batal hapus" }),
	).toBeVisible();

	await confirmDelete.click();
	await expect(popup.getByText(/Belum ada arsip/i)).toBeVisible();
	await expect(popup.getByRole("searchbox", { name: "Cari favorit" })).toBeFocused();
	await expect(star).toHaveAttribute("data-filled", "false");
});

test("canceling the delete confirm keeps the archived favorite", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();

	const popup = await openPopup(context, extensionId);
	await openFirstCard(popup);
	await popup.getByRole("button", { name: "Arsipkan" }).click();
	await popup.getByRole("tab", { name: /Arsip/ }).click();
	await openFirstCard(popup);

	const deleteTrigger = popup.getByRole("button", { name: "Hapus permanen" });
	await deleteTrigger.click();
	await popup.getByRole("button", { name: "Batal hapus" }).click();
	await expect(deleteTrigger).toBeFocused();

	await expect(
		popup.getByRole("button", { name: "Pulihkan ke daftar aktif" }),
	).toBeVisible();
	await expect(
		popup.getByRole("button", { name: "Ya, hapus permanen" }),
	).toHaveCount(0);
});

test("the resting card shows the saved Kuota and Pelamar before any refresh", async ({
	page,
	context,
	extensionId,
}) => {

	await serveFixture(page);
	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();

	const popup = await openPopup(context, extensionId);
	const card = favoriteCard(popup, FIRST_UUID);
	const strip = card.locator("[data-signal-strip]");

	await expect(strip).toContainText("sisa 4 kursi");
	await expect(strip).toContainText("1 dari 5");

	await expect(strip).not.toContainText("Kuota: 5");

	await expect(strip).toContainText("Belum dicek");
	await expect(strip).not.toContainText("saat disimpan");

	await expandCard(card);
	await expect(card.locator("[data-provenance]")).toContainText(
		"saat disimpan",
	);
});
