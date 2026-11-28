import { expect, LIST_URL, serveFixture, test } from "./fixtures";
import { openPopup } from "./pages/popup";

const ALTERED = { listFixture: "lowongan-list-altered.html" };
const INVENTED = { listFixture: "lowongan-list-invented-classes.html" };

test("the content script no-ops silently when MagangHub's markup changes", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});
	page.on("pageerror", (err) => errors.push(String(err)));

	await serveFixture(page, ALTERED);
	await page.goto(LIST_URL);

	await expect(page.locator(".vacancy-card-v2")).toHaveCount(2);

	await expect(page.locator(".mh-favorite-host")).toHaveCount(0);

	expect(errors).toEqual([]);
});

test("the popup shows a health indicator after a page it cannot inject into", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page, ALTERED);
	await page.goto(LIST_URL);
	await expect(page.locator(".vacancy-card-v2")).toHaveCount(2);

	const popup = await openPopup(context, extensionId);

	await expect(popup.getByText(/tampilan MagangHub berubah/i)).toBeVisible();
});

test("a healthy page shows no health indicator", async ({
	page,
	context,
	extensionId,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);
	await expect(page.locator(".mh-lowongan-card .mh-favorite-host")).toHaveCount(
		3,
	);

	const popup = await openPopup(context, extensionId);

	await expect(popup.getByText(/tampilan MagangHub berubah/i)).toHaveCount(0);
});

test("the health indicator clears once MagangHub renders normally again", async ({
	page,
	context,
	extensionId,
}) => {

	await serveFixture(page, ALTERED);
	await page.goto(LIST_URL);
	await expect(page.locator(".vacancy-card-v2")).toHaveCount(2);

	let popup = await openPopup(context, extensionId);
	await expect(popup.getByText(/tampilan MagangHub berubah/i)).toBeVisible();
	await popup.close();

	await page.unrouteAll({ behavior: "ignoreErrors" });
	await serveFixture(page);
	await page.goto(LIST_URL);
	await expect(page.locator(".mh-lowongan-card .mh-favorite-host")).toHaveCount(
		3,
	);

	popup = await openPopup(context, extensionId);
	await expect(popup.getByText(/tampilan MagangHub berubah/i)).toHaveCount(0);
});

test("a card whose inner fields are unreachable still stars, with what it can read", async ({
	page,
	context,
	extensionId,
}) => {

	const errors: string[] = [];
	page.on("pageerror", (err) => errors.push(String(err)));

	await serveFixture(page, INVENTED);
	await page.goto(LIST_URL);

	const hosts = page.locator(".mh-lowongan-card .mh-favorite-host");
	await expect(hosts).toHaveCount(3);
	await hosts.first().click();
	await expect(hosts.first()).toHaveAttribute("data-filled", "true");

	const popup = await openPopup(context, extensionId);

	await expect(popup.getByText("Magang Data Analyst")).toBeVisible();
	expect(errors).toEqual([]);
});

test("favorites saved before a MagangHub redesign are still listed", async ({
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

	await page.unrouteAll({ behavior: "ignoreErrors" });
	await serveFixture(page, ALTERED);
	await page.goto(LIST_URL);
	await expect(page.locator(".vacancy-card-v2")).toHaveCount(2);

	const popup = await openPopup(context, extensionId);
	await expect(popup.getByText("Magang Data Analyst")).toBeVisible();
	await expect(popup.getByText(/tampilan MagangHub berubah/i)).toBeVisible();
});
