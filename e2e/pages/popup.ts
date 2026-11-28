import type { BrowserContext, Locator, Page } from "@playwright/test";

export async function openPopup(
	context: BrowserContext,
	extensionId: string,
): Promise<Page> {
	const page = await context.newPage();
	await page.goto(`chrome-extension://${extensionId}/popup.html`);
	await page.waitForSelector("header");
	return page;
}

export function favoriteCard(popup: Page, uuid: string): Locator {
	return popup.locator(`[data-favorite-uuid="${uuid}"]`);
}

export async function expandCard(card: Locator): Promise<void> {
	const toggle = card.locator("[data-favorite-toggle]");
	if ((await toggle.getAttribute("aria-expanded")) !== "true") {
		await toggle.click();
	}
}

export async function openCard(popup: Page, uuid: string): Promise<Locator> {
	const card = favoriteCard(popup, uuid);
	await expandCard(card);
	return card;
}

export async function openFirstCard(popup: Page): Promise<Locator> {
	const card = popup.locator("[data-favorite-uuid]").first();
	await expandCard(card);
	return card;
}
