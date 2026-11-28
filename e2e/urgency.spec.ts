import {
	expect,
	FIRST_DETAIL_URL as DETAIL_URL,
	LIST_URL,
	serveFixture,
	test,
} from "./fixtures";

test("list cards carry no urgency band on the star", async ({ page }) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const hosts = page.locator(".mh-lowongan-card .mh-favorite-host");
	await expect(hosts).toHaveCount(3);

	for (const nth of [0, 1, 2]) {
		await expect(hosts.nth(nth)).not.toHaveAttribute("data-urgency", /.+/);

		await expect(hosts.nth(nth)).not.toHaveAttribute("title", /.+/);
		await expect(hosts.nth(nth)).not.toHaveAttribute("aria-label", /.+/);
	}
});

test("the star's saved state stays on the star, not the host", async ({
	page,
}) => {
	await serveFixture(page);
	await page.goto(LIST_URL);

	const host = page.locator(".mh-lowongan-card .mh-favorite-host").first();
	await expect(host).toBeVisible();
	await expect(host).toHaveAttribute("data-filled", "false");

	await host.click();
	await expect(host).toHaveAttribute("data-filled", "true");

	await expect(host).toHaveAttribute("data-star-title", "Hapus dari favorit");
	await expect(host).not.toHaveAttribute("title", /.+/);

	await host.click();
	await expect(host).toHaveAttribute("data-filled", "false");
	await expect(host).not.toHaveAttribute("data-star-title");
});

test("Lowongan Serupa cards carry no urgency band either", async ({ page }) => {
	await serveFixture(page);
	await page.goto(DETAIL_URL);

	const serupaHosts = page.locator(".mh-lowongan-card .mh-favorite-host");
	await expect(serupaHosts).toHaveCount(2);
	await expect(serupaHosts.nth(0)).not.toHaveAttribute("data-urgency", /.+/);
	await expect(serupaHosts.nth(1)).not.toHaveAttribute("data-urgency", /.+/);
});
