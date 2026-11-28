/**
 * Active webpage tab resolution for the popup's Filter tab (issue #24).
 *
 * Uses only `browser.tabs.query` without the `"tabs"` permission: Chrome
 * automatically populates `tab.url` for tabs matching `host_permissions`
 * (`https://maganghub.kemnaker.go.id/*`) and leaves `url` undefined for all
 * other origins.
 */

export type ActiveWebpageTab = {
	id?: number;
	url?: string;
};

type TabLike = {
	id?: number;
	url?: string;
	index?: number;
	lastAccessed?: number;
};

function isExtensionPageUrl(url: string | undefined): boolean {
	if (!url) return false;
	return (
		url.startsWith("chrome-extension://") || url.startsWith("moz-extension://")
	);
}

/**
 * Pure selector used when `popup.html` itself is the active tab (for example,
 * opened in a regular tab during Playwright E2E tests or manual debugging).
 * Picks the most recently accessed non-extension tab in the current window.
 */
export function pickFallbackWebpageTab(
	windowTabs: readonly TabLike[],
	excludeTabId?: number,
): ActiveWebpageTab | null {
	const candidates = windowTabs.filter(
		(tab) =>
			tab.id !== excludeTabId &&
			tab.url !== undefined &&
			tab.url !== "" &&
			!isExtensionPageUrl(tab.url),
	);
	if (candidates.length === 0) return null;

	candidates.sort((a, b) => {
		const accessDiff = (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
		if (accessDiff !== 0) return accessDiff;
		return (b.index ?? 0) - (a.index ?? 0);
	});
	const target = candidates[0];
	return { id: target.id, url: target.url };
}

/**
 * Resolve the webpage tab the user is currently viewing.
 */
export async function resolveActiveWebpageTab(): Promise<ActiveWebpageTab | null> {
	try {
		const activeTabs = await browser.tabs.query({
			active: true,
			currentWindow: true,
		});
		const activeTab = activeTabs[0] as TabLike | undefined;
		if (!activeTab) return null;

		// Chrome may omit `url` when the extension cannot read the active tab's
		// origin. Treat that as unknown and fall back to another tab with a URL.
		if (activeTab.url && !isExtensionPageUrl(activeTab.url)) {
			return { id: activeTab.id, url: activeTab.url };
		}

		const windowTabs = (await browser.tabs.query({
			currentWindow: true,
		})) as TabLike[];
		return pickFallbackWebpageTab(windowTabs, activeTab.id);
	} catch {
		return null;
	}
}
