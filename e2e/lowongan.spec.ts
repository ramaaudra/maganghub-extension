import {
	FIRST_DETAIL_URL as DETAIL_URL,
	FIRST_UUID,
	expect,
	LIST_URL,
	serveFixture,
	test,
} from "./fixtures";
import { openCard, openPopup } from "./pages/popup";

declare const chrome: {
	storage: { local: { get(keys: null): Promise<Record<string, unknown>> } };
};

test("stars inject into every Lowongan card", async ({ page }) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const cards = page.locator(".mh-lowongan-card");
	await expect(cards).toHaveCount(3);

	const starHosts = page.locator(".mh-lowongan-card .mh-favorite-host");
	await expect(starHosts).toHaveCount(3);
	await expect(starHosts.first()).toHaveAttribute("data-filled", "false");
});

test("clicking a star toggles it, persists, and does not navigate", async ({
	page,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const firstHost = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await expect(firstHost).toHaveAttribute("data-filled", "false");

	await firstHost.click();

	expect(page.url()).toContain("/magang-nasional/lowongan");
	await expect(firstHost).toHaveAttribute("data-filled", "true");
});

test("a starred Lowongan appears in the popup with title, Penyelenggara, and location", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();
	await expect(
		page.locator(".mh-lowongan-card .mh-favorite-host").first(),
	).toHaveAttribute("data-filled", "true");

	const popup = await openPopup(context, extensionId);
	await expect(popup.locator("main")).toBeVisible();
	await expect(popup.getByText("Magang Data Analyst")).toBeVisible();
	await expect(popup.getByText("PT Maju Bersama")).toBeVisible();
	await expect(popup.getByText("Jakarta, DKI Jakarta")).toBeVisible();
});

test("the popup shows an empty state when there are no favorites", async ({
	context,
	extensionId,
}) => {
	const popup = await openPopup(context, extensionId);
	await expect(popup.getByText("Belum ada favorit")).toBeVisible();
	await expect(popup.locator("[data-empty-state-icon]")).toHaveCSS(
		"border-width",
		"0px",
	);
	await expect(popup.locator("[data-empty-state-icon] svg")).toHaveCount(1);
	await expect(popup.getByPlaceholder("Cari favorit...")).toHaveCSS(
		"font-size",
		"12px",
	);
});
test("a favorited Lowongan shows filled on reload (state read from storage on inject)", async ({
	page,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const firstHost = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await expect(firstHost).toHaveAttribute("data-filled", "false");
	await firstHost.click();
	await expect(firstHost).toHaveAttribute("data-filled", "true");

	await page.reload();
	await expect(
		page.locator(".mh-lowongan-card .mh-favorite-host").first(),
	).toHaveAttribute("data-filled", "true");
});

test("a favorite toggle is injected into the share cluster on a Lowongan detail page", async ({
	page,
}) => {
	await serveFixture(page);
	await page.goto(DETAIL_URL);

	await expect(page.locator("h1")).toHaveText("Magang Data Analyst");

	const detailHost = page.locator(".mh-favorite-detail-host");
	await expect(detailHost).toHaveCount(1);
	await expect(detailHost).toHaveAttribute("data-filled", "false");

	const cluster = page.locator('div:has(> button[aria-label="Bagikan"])');
	await expect(cluster.locator("> .mh-favorite-detail-host")).toHaveCount(1);
});

test("no toggle is injected when the share cluster is gone, and health degrades", async ({
	page,
	context,
	extensionId,
}) => {

	await serveFixture(page, { detailFixture: "lowongan-detail-altered.html" });
	await page.goto(DETAIL_URL);

	await expect(page.locator("h1")).toHaveText("Magang Data Analyst");
	await expect(page.locator(".mh-favorite-detail-host")).toHaveCount(0);

	const popup = await openPopup(context, extensionId);
	await expect(popup.getByText(/butuh update/i)).toBeVisible();
});

test("Lowongan Serupa cards on the detail page get stars too", async ({
	page,
}) => {
	await serveFixture(page);
	await page.goto(DETAIL_URL);

	const serupaStars = page.locator(".mh-lowongan-card .mh-favorite-host");
	await expect(serupaStars).toHaveCount(2);
	await expect(serupaStars.first()).toHaveAttribute("data-filled", "false");

	await serupaStars.first().click();
	await expect(serupaStars.first()).toHaveAttribute("data-filled", "true");

	expect(page.url()).toContain("magang-data-analyst");
});

test("the detail toggle reflects a Lowongan already favorited from the list (state sync via storage)", async ({
	page,
}) => {
	await serveFixture(page);

	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();
	await expect(
		page.locator(".mh-lowongan-card .mh-favorite-host").first(),
	).toHaveAttribute("data-filled", "true");

	await page.goto(DETAIL_URL);
	await expect(page.locator(".mh-favorite-detail-host")).toHaveAttribute(
		"data-filled",
		"true",
	);
});

test("clicking the detail toggle unfavorites the same record the list star reads", async ({
	page,
}) => {
	await serveFixture(page);

	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();
	await expect(
		page.locator(".mh-lowongan-card .mh-favorite-host").first(),
	).toHaveAttribute("data-filled", "true");

	await page.goto(DETAIL_URL);
	const detailHost = page.locator(".mh-favorite-detail-host");
	await expect(detailHost).toHaveAttribute("data-filled", "true");

	await detailHost.click();
	await expect(detailHost).toHaveAttribute("data-filled", "false");

	await page.goto(LIST_URL);
	await expect(
		page.locator(".mh-lowongan-card .mh-favorite-host").first(),
	).toHaveAttribute("data-filled", "false");
});

test("favoriting from the detail page persists a snapshot the popup can render", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(DETAIL_URL);

	const detailHost = page.locator(".mh-favorite-detail-host");
	await expect(detailHost).toHaveAttribute("data-filled", "false");
	await detailHost.click();
	await expect(detailHost).toHaveAttribute("data-filled", "true");

	const popup = await openPopup(context, extensionId);
	await expect(popup.getByText("Magang Data Analyst")).toBeVisible();
	await expect(popup.getByText("PT Maju Bersama")).toBeVisible();

	await expect(popup.getByText("Jakarta, DKI Jakarta")).toBeVisible();

	const snapshot = await popup.evaluate(async () => {
		const all = await chrome.storage.local.get(null);
		const key = Object.keys(all).find((k) => k.startsWith("fav:"));
		return key
			? (all[key] as { savedSnapshot: Record<string, string | undefined> })
					.savedSnapshot
			: null;
	});
	expect(snapshot).toMatchObject({
		title: "Magang Data Analyst",
		organizer: "PT Maju Bersama",
		location: "Jakarta, DKI Jakarta",
		kuota: "50 orang",
		pelamar: "12 orang",

		logoUrl: "https://maganghub.kemnaker.go.id/logos/pt-maju.png",
	});
});

test("the stage card mounts as the last sidebar child only after the Lowongan is saved", async ({
	page,
}) => {

	await serveFixture(page);
	await page.goto(DETAIL_URL);

	const stageHost = page.locator(".mh-stage-card-host");
	await expect(stageHost).toHaveCount(1);

	await expect(stageHost).toHaveAttribute("data-visible", "false");
	await expect(stageHost).toBeHidden();

	const sidebar = page.locator("div.space-y-5:has(h3:text-is('Alur Lamaran'))");
	await expect(sidebar.locator("> .mh-stage-card-host")).toHaveCount(1);
	const lastChildIsStage = await sidebar.evaluate((el) => {
		const last = el.lastElementChild;
		return last?.classList.contains("mh-stage-card-host") ?? false;
	});
	expect(lastChildIsStage).toBe(true);

	await page.locator(".mh-favorite-detail-host").click();
	await expect(stageHost).toHaveAttribute("data-visible", "true");
	await expect(stageHost).toBeVisible();
	await expect(stageHost).toHaveAttribute(
		"data-stage-title",
		"Lamaranku · catatan pribadi",
	);
	await expect(stageHost).toHaveAttribute(
		"aria-label",
		/Bukan fitur MagangHub/i,
	);
	await expect(stageHost.getByLabel("Status Lamar")).toHaveValue("");
});

test("setting a stage on the detail card persists and syncs to the popup", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(DETAIL_URL);

	await page.locator(".mh-favorite-detail-host").click();
	const stageSelect = page.locator(".mh-stage-card-host").getByLabel("Status Lamar");
	await expect(stageSelect).toBeVisible();
	await stageSelect.selectOption("interview");
	await expect(stageSelect).toHaveValue("interview");

	const popup = await openPopup(context, extensionId);
	const card = await openCard(popup, FIRST_UUID);
	await expect(card.getByLabel("Status Lamar")).toHaveValue("interview");
	await expect(
		card.locator("span").filter({ hasText: "Interview" }),
	).toBeVisible();
});

test("picking a stage on an unsaved Lowongan saves it first", async ({
	page,
	context,
	extensionId,
}) => {

	await serveFixture(page);
	await page.goto(DETAIL_URL);

	const detailHost = page.locator(".mh-favorite-detail-host");
	await expect(detailHost).toHaveAttribute("data-filled", "false");

	await page.locator(".mh-stage-card-host select").evaluate((el) => {
		const select = el as HTMLSelectElement;
		select.value = "dilamar";
		select.dispatchEvent(new Event("change", { bubbles: true }));
	});

	await expect(detailHost).toHaveAttribute("data-filled", "true");
	const stageHost = page.locator(".mh-stage-card-host");
	await expect(stageHost).toHaveAttribute("data-visible", "true");
	await expect(stageHost.getByLabel("Status Lamar")).toHaveValue("dilamar");

	const popup = await openPopup(context, extensionId);
	const card = await openCard(popup, FIRST_UUID);
	await expect(card.getByLabel("Status Lamar")).toHaveValue("dilamar");
	await expect(popup.getByText("Magang Data Analyst")).toBeVisible();
});

test("missing stage sidebar reports degraded and stages stay settable in the popup", async ({
	page,
	context,
	extensionId,
}) => {

	await serveFixture(page, {
		detailFixture: "lowongan-detail-no-stage-sidebar.html",
	});
	await page.goto(DETAIL_URL);

	await expect(page.locator("h1")).toHaveText("Magang Data Analyst");

	await expect(page.locator(".mh-favorite-detail-host")).toHaveCount(1);
	await expect(page.locator(".mh-stage-card-host")).toHaveCount(0);

	await page.locator(".mh-favorite-detail-host").click();
	const popup = await openPopup(context, extensionId);
	await expect(popup.getByText(/butuh update/i)).toBeVisible();
	const card = await openCard(popup, FIRST_UUID);
	await card.getByLabel("Status Lamar").selectOption("ditolak");
	await expect(card.getByLabel("Status Lamar")).toHaveValue("ditolak");
	await expect(
		card.locator("span").filter({ hasText: "Ditolak" }),
	).toBeVisible();
});

test("editing Catatan and toggling Status Lamar persists across popup reopen", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);
	await page.locator(".mh-lowongan-card .mh-favorite-host").first().click();

	let popup = await openPopup(context, extensionId);
	const uuid = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
	const card = await openCard(popup, uuid);

	await card
		.getByPlaceholder("Kenapa lowongan ini?")
		.fill("alasan aku simpan ini");
	await card.getByPlaceholder("Kenapa lowongan ini?").blur();
	await expect(card.getByText("Tersimpan")).toBeVisible();

	const statusLamarSelect = card.getByLabel("Status Lamar");
	await expect(statusLamarSelect).toHaveValue("");
	await statusLamarSelect.selectOption("dilamar");
	await expect(statusLamarSelect).toHaveValue("dilamar");

	await expect(
		card.locator("span").filter({ hasText: "Dilamar" }),
	).toBeVisible();
	await popup.close();

	popup = await openPopup(context, extensionId);
	const reopenedCard = await openCard(popup, uuid);
	await expect(
		reopenedCard.getByPlaceholder("Kenapa lowongan ini?"),
	).toHaveValue("alasan aku simpan ini");
	await expect(reopenedCard.getByLabel("Status Lamar")).toHaveValue("dilamar");
	await expect(
		reopenedCard.locator("span").filter({ hasText: "Dilamar" }),
	).toBeVisible();

	await reopenedCard.getByLabel("Status Lamar").selectOption("");
	await popup.close();

	popup = await openPopup(context, extensionId);
	const clearedCard = await openCard(popup, uuid);
	await expect(clearedCard.getByLabel("Status Lamar")).toHaveValue("");

	await expect(
		clearedCard.locator("span").filter({ hasText: "Dilamar" }),
	).toHaveCount(0);
});
