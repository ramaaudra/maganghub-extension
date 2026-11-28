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

export async function resolveActiveWebpageTab(): Promise<ActiveWebpageTab | null> {
	try {
		const activeTabs = await browser.tabs.query({
			active: true,
			currentWindow: true,
		});
		const activeTab = activeTabs[0] as TabLike | undefined;
		if (!activeTab) return null;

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
