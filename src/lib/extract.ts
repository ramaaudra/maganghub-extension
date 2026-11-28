import {
	ACTIVE_FILTER_ROW_SELECTOR,
	CARD_BADGE_LABELS,
	CARD_BADGE_SELECTOR,
	CARD_LOCATION_SELECTORS,
	CARD_SELECTOR,
	DETAIL_HEADER_SELECTORS,
	FIELD_SELECTORS,
	type FieldSelectors,
	INFO_ROW_LABELS,
	RESET_FILTER_BUTTON_TEXT,
	SAVE_FILTER_HOST_CLASS,
	SHARE_CLUSTER_SELECTORS,
	STAGE_SIDEBAR_LANDMARKS,
} from "./constants";
import { normalizeWhitespace, readInfoRows } from "./parse";
import { type LowonganSnapshot, UUID_REGEX } from "./types";

export function extractUuidFromHref(
	href: string | null | undefined,
): string | null {
	if (!href) return null;
	const match = href.match(UUID_REGEX);
	return match ? match[0] : null;
}

export function extractDetailUrl(anchor: HTMLAnchorElement): string {
	return anchor.getAttribute("href") ?? anchor.href;
}

export function queryFirst<T extends Element = Element>(
	root: ParentNode,
	selectors: readonly string[],
): T | null {
	for (const selector of selectors) {
		const el = root.querySelector<T>(selector);
		if (el) return el;
	}
	return null;
}

function textBySelector(
	root: HTMLElement,
	selectors: readonly string[],
): string {
	return normalizeWhitespace(queryFirst(root, selectors)?.textContent ?? "");
}

export function findCardLocation(card: ParentNode): string {
	for (const selector of CARD_LOCATION_SELECTORS) {
		const icon = card.querySelector(selector);
		const span = icon?.closest("span");
		if (span) return normalizeWhitespace(span.textContent ?? "");
	}
	return "";
}

export function readCardBadges(card: ParentNode): Map<string, string> {
	const badges = new Map<string, string>();
	for (const pill of card.querySelectorAll(CARD_BADGE_SELECTOR)) {
		const text = normalizeWhitespace(pill.textContent ?? "");
		const label = text.split(":")[0]?.trim().toLowerCase();

		if (label && label !== text.toLowerCase() && !badges.has(label)) {
			badges.set(label, text);
		}
	}
	return badges;
}

export function extractSnapshot(
	card: HTMLElement,
	selectors: FieldSelectors = FIELD_SELECTORS,
): LowonganSnapshot {
	const logo = queryFirst(card, selectors.logo) as HTMLImageElement | null;
	const logoUrl = logo?.getAttribute("src") ?? undefined;
	const badges = readCardBadges(card);
	return {
		title: textBySelector(card, selectors.title),
		organizer: textBySelector(card, selectors.organizer),
		location: findCardLocation(card),
		kuota: badges.get(CARD_BADGE_LABELS.kuota) || undefined,
		pelamar: badges.get(CARD_BADGE_LABELS.pelamar) || undefined,
		logoUrl,
		capturedAt: new Date().toISOString(),
	};
}

export function findDetailHeader(root: ParentNode): HTMLElement | null {
	const title = queryFirst<HTMLElement>(root, DETAIL_HEADER_SELECTORS.title);
	const block = title?.parentElement?.parentElement;
	if (block) return block;
	return queryFirst<HTMLElement>(root, DETAIL_HEADER_SELECTORS.block);
}

export function findShareCluster(root: ParentNode): HTMLElement | null {
	const [shareButton, clusterClass, shareIcon] = SHARE_CLUSTER_SELECTORS;

	const byLabel = root.querySelector<HTMLElement>(shareButton);
	if (byLabel?.parentElement) return byLabel.parentElement;

	const byClass = root.querySelector<HTMLElement>(clusterClass);
	if (byClass) return byClass;

	const byIcon = root.querySelector<SVGElement>(shareIcon);
	const iconButton = byIcon?.closest("button");
	return iconButton?.parentElement ?? null;
}

export function findStageSidebar(root: ParentNode): HTMLElement | null {

	for (const h3 of root.querySelectorAll("h3")) {
		if (
			normalizeWhitespace(h3.textContent ?? "") ===
			STAGE_SIDEBAR_LANDMARKS.alurLamaranHeading
		) {
			const sidebar = h3.closest<HTMLElement>("div.space-y-5");
			if (sidebar) return sidebar;
		}
	}

	for (const button of root.querySelectorAll("button")) {
		if (
			normalizeWhitespace(button.textContent ?? "") ===
			STAGE_SIDEBAR_LANDMARKS.lamarSekarangButton
		) {
			const sidebar = button.closest<HTMLElement>("div.space-y-5");
			if (sidebar) return sidebar;
		}
	}

	for (const link of root.querySelectorAll<HTMLAnchorElement>(
		STAGE_SIDEBAR_LANDMARKS.penyelenggaraLink,
	)) {
		if (link.querySelector(CARD_SELECTOR)) continue;
		const parent = link.parentElement;
		if (parent?.matches("div.space-y-5")) return parent;
	}

	return null;
}

export interface ResetFilterAnchor {
	container: HTMLElement;
	resetButton: HTMLButtonElement;
}

export function findResetFilterAnchor(
	root: ParentNode,
): ResetFilterAnchor | null {
	const targetText = RESET_FILTER_BUTTON_TEXT.toLowerCase();
	let fallback: ResetFilterAnchor | null = null;

	for (const button of root.querySelectorAll<HTMLButtonElement>("button")) {
		if (button.closest(`.${SAVE_FILTER_HOST_CLASS}`)) continue;
		if (isHiddenElement(button)) continue;

		const text = normalizeWhitespace(button.textContent ?? "").toLowerCase();
		if (text !== targetText) continue;

		const parent = button.parentElement;
		if (!parent) continue;

		if (parent.matches(ACTIVE_FILTER_ROW_SELECTOR)) {
			return { container: parent, resetButton: button };
		}
		if (!fallback) {
			fallback = { container: parent, resetButton: button };
		}
	}

	return fallback;
}

const RESPONSIVE_DISPLAY_CLASS_RE =
	/^(?:sm|md|lg|xl|2xl):(block|inline|inline-block|flex|inline-flex|grid|inline-grid|table|contents)$/;

function isHiddenElement(el: HTMLElement): boolean {
	if (el.hidden || el.getAttribute("aria-hidden") === "true") return true;
	if (el.closest("[hidden], [aria-hidden='true']")) return true;
	const view =
		el.ownerDocument?.defaultView ??
		(typeof window !== "undefined" && el.isConnected ? window : null);
	let current: HTMLElement | null = el;
	while (current) {
		if (
			current.style.display === "none" ||
			current.style.visibility === "hidden"
		) {
			return true;
		}
		if (view && current.isConnected) {
			const computed = view.getComputedStyle(current);
			if (computed.display === "none" || computed.visibility === "hidden") {
				return true;
			}
		}
		if (
			current.classList.contains("hidden") &&
			!Array.from(current.classList).some((cls) =>
				RESPONSIVE_DISPLAY_CLASS_RE.test(cls),
			)
		) {
			return true;
		}
		current = current.parentElement;
	}
	return false;
}

export function extractDetailSnapshot(
	header: HTMLElement | null,
	page: ParentNode,
): LowonganSnapshot {
	const logo = header
		? (queryFirst(
				header,
				DETAIL_HEADER_SELECTORS.logo,
			) as HTMLImageElement | null)
		: null;
	const info = readInfoRows(page);
	return {
		title: header ? textBySelector(header, DETAIL_HEADER_SELECTORS.title) : "",
		organizer: header
			? textBySelector(header, DETAIL_HEADER_SELECTORS.organizer)
			: "",
		location: info.get(INFO_ROW_LABELS.location) ?? "",
		kuota: info.get(INFO_ROW_LABELS.kuota) || undefined,
		pelamar: info.get(INFO_ROW_LABELS.pelamar) || undefined,
		logoUrl: logo?.getAttribute("src") ?? undefined,
		capturedAt: new Date().toISOString(),
	};
}
