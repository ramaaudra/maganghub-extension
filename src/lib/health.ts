import {
	CARD_ANCHOR_SELECTOR,
	CARD_SELECTOR,
	DETAIL_HEADER_SELECTORS,
} from "./constants";
import {
	extractSnapshot,
	findShareCluster,
	findStageSidebar,
	queryFirst,
} from "./extract";

export type HealthStatus = "ok" | "degraded";

export function assessListMarkup(root: ParentNode): HealthStatus {
	const card = root.querySelector<HTMLElement>(CARD_SELECTOR);
	if (!card) {

		return root.querySelector(CARD_ANCHOR_SELECTOR) ? "degraded" : "ok";
	}

	const { organizer, location } = extractSnapshot(card);
	return organizer === "" && location === "" ? "degraded" : "ok";
}

export function assessDetailMarkup(root: ParentNode): HealthStatus {
	const hasTitle = queryFirst(root, DETAIL_HEADER_SELECTORS.title) !== null;
	const hasShareCluster = findShareCluster(root) !== null;
	const hasStageSidebar = findStageSidebar(root) !== null;
	return hasTitle && hasShareCluster && hasStageSidebar ? "ok" : "degraded";
}

export const HEALTH_KEY = "__health";

export async function reportHealth(status: HealthStatus): Promise<void> {
	await browser.storage.local.set({ [HEALTH_KEY]: status });
}

export async function readHealth(): Promise<HealthStatus> {
	const stored = await browser.storage.local.get(HEALTH_KEY);
	return stored[HEALTH_KEY] === "degraded" ? "degraded" : "ok";
}
