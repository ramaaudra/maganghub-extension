import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type BrowserContext, test as base, chromium } from "@playwright/test";

const pathToExtension = path.resolve(".output/chrome-mv3");

export const test = base.extend<{
	context: BrowserContext;
	extensionId: string;
}>({
	context: async ({}, use) => {
		const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "mh-ext-"));
		const context = await chromium.launchPersistentContext(profileDir, {

			channel: "chromium",
			headless: true,
			args: [
				`--disable-extensions-except=${pathToExtension}`,
				`--load-extension=${pathToExtension}`,
			],
		});
		await use(context);
		await context.close();
		fs.rmSync(profileDir, { recursive: true, force: true });
	},
	extensionId: async ({ context }, use) => {
		let background: { url(): string };
		[background] = context.serviceWorkers();
		if (!background) background = await context.waitForEvent("serviceworker");

		let extensionId: string;
		try {
			extensionId = new URL(background.url()).host;
		} catch {
			throw new Error(
				`Could not parse extension id from service worker url: ${background.url()}`,
			);
		}
		await use(extensionId);
	},
});

export const expect = test.expect;

import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

export const LIST_URL =
	"https://maganghub.kemnaker.go.id/magang-nasional/lowongan";

export const FIRST_UUID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

export const FIRST_DETAIL_URL = `https://maganghub.kemnaker.go.id/magang-nasional/lowongan/magang-data-analyst-${FIRST_UUID}`;

const readFixture = (name: string) =>
	readFileSync(path.join(process.cwd(), "test/fixtures", name), "utf8");

const listFixtureHtml = () => readFixture("lowongan-list.html");
const detailFixtureHtml = () => readFixture("lowongan-detail.html");

export async function serveFixture(
	page: Page,
	options: { listFixture?: string; detailFixture?: string } = {},
): Promise<void> {
	const listHtml = options.listFixture
		? () => readFixture(options.listFixture as string)
		: listFixtureHtml;
	const detailHtml = options.detailFixture
		? () => readFixture(options.detailFixture as string)
		: detailFixtureHtml;
	await page.route("https://maganghub.kemnaker.go.id/**", (route) => {
		const isDetail = route
			.request()
			.url()
			.includes("/magang-nasional/lowongan/");
		return route.fulfill({
			status: 200,
			contentType: "text/html; charset=utf-8",
			body: isDetail ? detailHtml() : listHtml(),
		});
	});
}
