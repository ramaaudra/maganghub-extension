import { ArrowDown01Icon, StarIcon } from "@hugeicons/core-free-icons";
import {
	CARD_ANCHOR_SELECTOR,
	CARD_SELECTOR,
	DETAIL_HOST_CLASS,
	DETAIL_INJECTED_ATTR,
	SAVE_FILTER_HOST_CLASS,
	SAVE_FILTER_INJECTED_ATTR,
	STAGE_HOST_CLASS,
	STAGE_INJECTED_ATTR,
	STAR_HOST_CLASS,
	STAR_INJECTED_ATTR,
} from "@/lib/constants";
import {
	extractDetailSnapshot,
	extractDetailUrl,
	extractSnapshot,
	extractUuidFromHref,
	findDetailHeader,
	findResetFilterAnchor,
	findShareCluster,
	findStageSidebar,
} from "@/lib/extract";
import {
	FILTER_PRESETS_KEY,
	findPresetByUrl,
	normalizeLowonganFilterUrl,
	type SavedFilterPreset,
	saveFilterPreset,
} from "@/lib/filter-presets";
import {
	assessDetailMarkup,
	assessListMarkup,
	type HealthStatus,
	reportHealth,
} from "@/lib/health";
import { renderHugeiconDataUri, renderHugeiconSvg } from "@/lib/icon-svg";
import {
	type FavoriteV1,
	type FavoriteV2,
	type FavoriteV3,
	migrateFavorite,
} from "@/lib/migrations";
import { STAGE_SELECT_OPTIONS } from "@/lib/stage";
import { composeStarTitle } from "@/lib/star-title";
import {
	createFavorite,
	FAVORITE_KEY_PREFIX,
	getFavorite,
	isFavorited,
	removeFavorite,
	setFavorite,
	setStatusLamar,
} from "@/lib/storage";
import type { Favorite, StatusLamar } from "@/lib/types";
import routeMarkSvgRaw from "@/public/icon/route.svg?raw";

export default defineContentScript({
	matches: ["https://maganghub.kemnaker.go.id/*"],
	main() {

		safeScan();
		watchForChanges();
		setupStorageSync();
	},
});

function isLowonganSurface(pathname: string): boolean {
	return (
		pathname === "/magang-nasional/lowongan" ||
		pathname.startsWith("/magang-nasional/lowongan/")
	);
}

function safeScan(): void {
	try {
		scan();
	} catch {
	}
}

function scan(): void {
	pruneDetachedUpdaters();

	if (!isLowonganSurface(location.pathname)) {
		removeSaveFilterHosts();
		return;
	}
	const pathUuid = extractUuidFromHref(location.pathname);
	const health = pathUuid ? scanDetail(pathUuid) : scanList();

	if (health === lastReportedHealth) return;
	lastReportedHealth = health;
	void reportHealth(health).catch(() => {

		lastReportedHealth = undefined;
	});
}

let lastReportedHealth: HealthStatus | undefined;

function scanList(): HealthStatus {
	injectStars();
	syncSaveFilterButton();
	return assessListMarkup(document.body);
}

function scanDetail(uuid: string): HealthStatus {
	removeSaveFilterHosts();
	injectDetailToggle(uuid);
	injectStageCard(uuid);

	injectStars();
	return assessDetailMarkup(document.body);
}

function watchForChanges(): void {
	let scheduled = false;
	const scheduleScan = (): void => {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			safeScan();
		});
	};

	new MutationObserver(scheduleScan).observe(document.body, {
		childList: true,
		subtree: true,
	});

	window.addEventListener("popstate", scheduleScan);

	const nav = (window as Window & { navigation?: EventTarget }).navigation;
	nav?.addEventListener("currententrychange", scheduleScan);

	for (const method of ["pushState", "replaceState"] as const) {
		const original = history[method];
		history[method] = function patched(
			this: History,
			...args: Parameters<History["pushState"]>
		) {
			const result = original.apply(this, args);
			scheduleScan();
			return result;
		};
	}
}

interface StarState {

	interacted: boolean;
}

type FavoriteUpdater = (favorite: Favorite | undefined) => void;

interface Registration {
	update: FavoriteUpdater;
	host: HTMLElement;
}

const updaters = new Map<string, Set<Registration>>();

function registerUpdater(
	uuid: string,
	update: FavoriteUpdater,
	host: HTMLElement,
): () => void {
	let set = updaters.get(uuid);
	if (!set) {
		set = new Set();
		updaters.set(uuid, set);
	}
	const registration: Registration = { update, host };
	set.add(registration);
	return () => {
		set?.delete(registration);
		if (set && set.size === 0) updaters.delete(uuid);
	};
}

function notifyUpdaters(uuid: string, favorite: Favorite | undefined): void {
	const set = updaters.get(uuid);
	if (!set) return;
	for (const { update } of set) update(favorite);
}

function pruneDetachedUpdaters(): void {
	for (const [uuid, set] of updaters) {
		for (const registration of set) {
			if (!registration.host.isConnected) set.delete(registration);
		}
		if (set.size === 0) updaters.delete(uuid);
	}
}

function setupStorageSync(): void {
	browser.storage.onChanged.addListener((changes, areaName) => {
		if (areaName !== "local") return;
		if (Object.hasOwn(changes, FILTER_PRESETS_KEY) && activeSaveFilter) {
			if (activeSaveFilter.host.isConnected) {
				void refreshSaveFilterState(activeSaveFilter, location.href);
			} else {
				removeSaveFilterHosts();
			}
		}
		for (const key of Object.keys(changes)) {
			if (!key.startsWith(FAVORITE_KEY_PREFIX)) continue;
			const uuid = key.slice(FAVORITE_KEY_PREFIX.length);

			const stored = changes[key].newValue as
				| Favorite
				| FavoriteV1
				| FavoriteV2
				| FavoriteV3
				| undefined;
			const favorite = stored ? migrateFavorite(stored) : undefined;
			notifyUpdaters(uuid, favorite);
		}
	});
}

function injectStars(): void {
	const cards = document.querySelectorAll<HTMLElement>(CARD_SELECTOR);
	for (const card of cards) {
		injectStarIntoCard(card);
	}
}

function injectStarIntoCard(card: HTMLElement): void {

	if (card.querySelector(`.${STAR_HOST_CLASS}`)) return;
	card.removeAttribute(STAR_INJECTED_ATTR);

	const anchor =
		card.closest<HTMLAnchorElement>("a[href]") ??
		card.querySelector<HTMLAnchorElement>(CARD_ANCHOR_SELECTOR);
	const href = anchor?.getAttribute("href") ?? null;
	const uuid = extractUuidFromHref(href);
	if (!uuid || !anchor) return;

	card.setAttribute(STAR_INJECTED_ATTR, uuid);
	if (window.getComputedStyle(card).position === "static") {
		card.style.position = "relative";
	}

	const host = document.createElement("div");
	host.className = STAR_HOST_CLASS;
	host.style.position = "absolute";
	host.style.right = "12px";
	host.style.bottom = "12px";
	host.style.zIndex = "5";
	host.setAttribute("data-filled", "false");
	const shadow = host.attachShadow({ mode: "closed" });
	const button = buildStarChrome(shadow);
	card.append(host);

	const state: StarState = { interacted: false };
	const apply = (favorite: Favorite | undefined) => {
		setFilled(host, button, Boolean(favorite), STAR_LABELS, favorite?.catatan);
	};
	void reflectState(uuid, apply, state);
	registerUpdater(uuid, apply, host);
	attachStarToggle(card, uuid, anchor, host, button, state);
}

const SAVE_FILTER_ATTRIBUTION = "SakuMagang";
const SAVE_FILTER_LABEL_UNSAVED = "Simpan filter";
const SAVE_FILTER_LABEL_SAVED = "Filter tersimpan";
const SAVE_FILTER_LABEL_FEEDBACK = "Tersimpan di SakuMagang";
const SAVE_FILTER_ARIA_UNSAVED = "Simpan filter ini ke SakuMagang";
const SAVE_FILTER_FEEDBACK_MS = 2000;

function prepareDecorativeRouteSvg(rawSvg: string): string {
	return rawSvg
		.replace(/<title>[\s\S]*?<\/title>\s*/i, "")
		.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
			const cleaned = attrs
				.replace(/\s+(?:width|height|aria-hidden|focusable)="[^"]*"/gi, "")
				.trim();
			return `<svg ${cleaned} width="14" height="14" aria-hidden="true" focusable="false">`;
		});
}

const SAKU_ROUTE_MARK_SVG = prepareDecorativeRouteSvg(routeMarkSvgRaw);

interface SaveFilterController {
	host: HTMLElement;
	container: HTMLElement;
	button: HTMLButtonElement;
	labelSpan: HTMLSpanElement;
	lastHref: string;
	saving: boolean;
	feedbackTimer: number | undefined;
	feedbackCanonicalKey: string | undefined;
	syncSeq: number;
}

let activeSaveFilter: SaveFilterController | null = null;

function clearSaveFilterFeedback(ctrl: SaveFilterController): void {
	if (ctrl.feedbackTimer !== undefined) {
		window.clearTimeout(ctrl.feedbackTimer);
		ctrl.feedbackTimer = undefined;
	}
	ctrl.feedbackCanonicalKey = undefined;
}

function removeSaveFilterHosts(): void {
	if (activeSaveFilter) {
		clearSaveFilterFeedback(activeSaveFilter);
		activeSaveFilter.container.removeAttribute(SAVE_FILTER_INJECTED_ATTR);
		activeSaveFilter.host.remove();
		activeSaveFilter = null;
	}
	for (const host of document.querySelectorAll(`.${SAVE_FILTER_HOST_CLASS}`)) {
		host.remove();
	}
	for (const marked of document.querySelectorAll(
		`[${SAVE_FILTER_INJECTED_ATTR}]`,
	)) {
		marked.removeAttribute(SAVE_FILTER_INJECTED_ATTR);
	}
}

function syncSaveFilterButton(): void {
	const href = location.href;
	const normalized = normalizeLowonganFilterUrl(href);
	const anchor = normalized ? findResetFilterAnchor(document.body) : null;
	if (!normalized || !anchor) {
		removeSaveFilterHosts();
		return;
	}

	if (
		activeSaveFilter?.host.isConnected &&
		activeSaveFilter.container === anchor.container &&
		anchor.container.contains(activeSaveFilter.host)
	) {
		for (const host of document.querySelectorAll(
			`.${SAVE_FILTER_HOST_CLASS}`,
		)) {
			if (host !== activeSaveFilter.host) host.remove();
		}
		if (anchor.resetButton.nextElementSibling !== activeSaveFilter.host) {
			anchor.resetButton.insertAdjacentElement(
				"afterend",
				activeSaveFilter.host,
			);
		}
		if (activeSaveFilter.lastHref !== href) {
			activeSaveFilter.lastHref = href;
			clearSaveFilterFeedback(activeSaveFilter);
			void refreshSaveFilterState(activeSaveFilter, href);
		}
		return;
	}

	removeSaveFilterHosts();
	anchor.container.setAttribute(SAVE_FILTER_INJECTED_ATTR, "true");

	const host = document.createElement("div");
	host.className = SAVE_FILTER_HOST_CLASS;
	host.setAttribute("data-saved", "false");
	host.setAttribute("data-attribution", SAVE_FILTER_ATTRIBUTION);
	host.setAttribute("data-label", SAVE_FILTER_LABEL_UNSAVED);
	host.setAttribute("data-aria-label", SAVE_FILTER_ARIA_UNSAVED);
	host.setAttribute("data-has-brand-icon", "true");

	const shadow = host.attachShadow({ mode: "closed" });
	const { button, labelSpan } = buildSaveFilterChrome(shadow);
	anchor.resetButton.insertAdjacentElement("afterend", host);

	const ctrl: SaveFilterController = {
		host,
		container: anchor.container,
		button,
		labelSpan,
		lastHref: href,
		saving: false,
		feedbackTimer: undefined,
		feedbackCanonicalKey: undefined,
		syncSeq: 0,
	};
	activeSaveFilter = ctrl;

	attachSaveFilterClick(ctrl);
	void refreshSaveFilterState(ctrl, href);
}

function buildSaveFilterChrome(shadow: ShadowRoot): {
	button: HTMLButtonElement;
	labelSpan: HTMLSpanElement;
} {
	const style = document.createElement("style");
	style.textContent = SAVE_FILTER_CSS;

	const button = document.createElement("button");
	button.type = "button";
	button.className = "mh-save-filter";
	button.setAttribute("aria-label", SAVE_FILTER_ARIA_UNSAVED);
	button.title = SAVE_FILTER_ARIA_UNSAVED;

	const iconWrap = document.createElement("span");
	iconWrap.className = "mh-save-filter-icon";
	iconWrap.setAttribute("aria-hidden", "true");
	iconWrap.innerHTML = SAKU_ROUTE_MARK_SVG;

	const labelSpan = document.createElement("span");
	labelSpan.className = "mh-save-filter-label";
	labelSpan.textContent = SAVE_FILTER_LABEL_UNSAVED;

	button.append(iconWrap, labelSpan);
	shadow.append(style, button);
	return { button, labelSpan };
}

function applySaveFilterState(
	ctrl: SaveFilterController,
	preset: SavedFilterPreset | undefined,
	showFeedback: boolean,
): void {
	const saved = Boolean(preset);
	ctrl.host.setAttribute("data-saved", String(saved));
	ctrl.button.classList.toggle("is-saved", saved);
	ctrl.button.classList.toggle("is-feedback", saved && showFeedback);

	if (preset) {
		const label = showFeedback
			? SAVE_FILTER_LABEL_FEEDBACK
			: SAVE_FILTER_LABEL_SAVED;
		const ariaLabel = `Filter sudah tersimpan di SakuMagang (${preset.name})`;
		ctrl.labelSpan.textContent = label;
		ctrl.host.setAttribute("data-label", label);
		ctrl.host.setAttribute("data-preset-name", preset.name);
		ctrl.host.setAttribute("data-aria-label", ariaLabel);
		ctrl.button.setAttribute("aria-label", ariaLabel);
		ctrl.button.title = ariaLabel;
	} else {
		ctrl.labelSpan.textContent = SAVE_FILTER_LABEL_UNSAVED;
		ctrl.host.setAttribute("data-label", SAVE_FILTER_LABEL_UNSAVED);
		ctrl.host.removeAttribute("data-preset-name");
		ctrl.host.setAttribute("data-aria-label", SAVE_FILTER_ARIA_UNSAVED);
		ctrl.button.setAttribute("aria-label", SAVE_FILTER_ARIA_UNSAVED);
		ctrl.button.title = SAVE_FILTER_ARIA_UNSAVED;
	}
}

function showSaveFilterFeedback(
	ctrl: SaveFilterController,
	preset: SavedFilterPreset,
	canonicalKey: string,
): void {
	clearSaveFilterFeedback(ctrl);
	ctrl.feedbackCanonicalKey = canonicalKey;
	applySaveFilterState(ctrl, preset, true);
	ctrl.feedbackTimer = window.setTimeout(() => {
		ctrl.feedbackTimer = undefined;
		ctrl.feedbackCanonicalKey = undefined;
		if (activeSaveFilter !== ctrl || !ctrl.host.isConnected) return;
		void refreshSaveFilterState(ctrl, location.href);
	}, SAVE_FILTER_FEEDBACK_MS);
}

async function refreshSaveFilterState(
	ctrl: SaveFilterController,
	href: string,
): Promise<void> {
	const seq = ++ctrl.syncSeq;
	const normalized = normalizeLowonganFilterUrl(href);
	if (!normalized) {
		if (activeSaveFilter === ctrl) removeSaveFilterHosts();
		return;
	}
	const preset = await findPresetByUrl(href);
	if (
		activeSaveFilter !== ctrl ||
		!ctrl.host.isConnected ||
		ctrl.syncSeq !== seq
	) {
		return;
	}
	const keepFeedback = Boolean(
		preset &&
			ctrl.feedbackTimer !== undefined &&
			ctrl.feedbackCanonicalKey === normalized.canonicalKey,
	);
	if (!preset) {
		clearSaveFilterFeedback(ctrl);
	}
	applySaveFilterState(ctrl, preset, keepFeedback);
}

function attachSaveFilterClick(ctrl: SaveFilterController): void {
	ctrl.button.addEventListener("click", async (event) => {
		event.preventDefault();
		event.stopPropagation();
		if (ctrl.saving) return;

		const href = location.href;
		const normalized = normalizeLowonganFilterUrl(href);
		if (!normalized) {
			removeSaveFilterHosts();
			return;
		}

		ctrl.saving = true;
		try {
			const existing = await findPresetByUrl(href);
			if (activeSaveFilter !== ctrl || !ctrl.host.isConnected) return;
			if (existing) {
				ctrl.syncSeq += 1;
				showSaveFilterFeedback(ctrl, existing, normalized.canonicalKey);
				return;
			}

			const result = await saveFilterPreset({ url: href });
			if (activeSaveFilter !== ctrl || !ctrl.host.isConnected) return;
			if (result.ok) {
				ctrl.syncSeq += 1;
				showSaveFilterFeedback(ctrl, result.preset, normalized.canonicalKey);
			} else if (result.reason === "duplicate_url" && result.existing) {
				ctrl.syncSeq += 1;
				showSaveFilterFeedback(ctrl, result.existing, normalized.canonicalKey);
			}
		} finally {
			ctrl.saving = false;
		}
	});
}

function buildStarChrome(shadow: ShadowRoot): HTMLButtonElement {
	const style = document.createElement("style");
	style.textContent = STAR_CSS;
	const button = document.createElement("button");
	button.type = "button";
	button.className = "mh-star";
	button.setAttribute("aria-label", "Tandai sebagai favorit");
	button.setAttribute("aria-pressed", "false");

	button.innerHTML = STAR_ICON_SVG;
	shadow.append(style, button);
	return button;
}

function injectDetailToggle(uuid: string): void {
	const cluster = findShareCluster(document.body);
	if (!cluster) return;

	if (cluster.querySelector(`.${DETAIL_HOST_CLASS}`)) return;
	cluster.removeAttribute(DETAIL_INJECTED_ATTR);
	cluster.setAttribute(DETAIL_INJECTED_ATTR, uuid);

	const host = document.createElement("div");
	host.className = DETAIL_HOST_CLASS;
	host.setAttribute("data-filled", "false");
	const shadow = host.attachShadow({ mode: "closed" });
	const button = buildDetailButton(shadow);

	cluster.append(host);

	const state: StarState = { interacted: false };
	const apply = (favorite: Favorite | undefined) =>
		setFilled(
			host,
			button,
			Boolean(favorite),
			DETAIL_LABELS,
			favorite?.catatan,
		);
	void reflectState(uuid, apply, state);
	registerUpdater(uuid, apply, host);
	attachDetailToggle(uuid, host, button, state);
}

function buildDetailButton(shadow: ShadowRoot): HTMLButtonElement {
	const style = document.createElement("style");
	style.textContent = DETAIL_CSS;
	const button = document.createElement("button");
	button.type = "button";
	button.className = "mh-favorite-detail";
	button.setAttribute("aria-label", DETAIL_LABELS.labelOff);
	button.setAttribute("aria-pressed", "false");

	button.title = DETAIL_LABELS.labelOff;
	button.innerHTML = STAR_ICON_SVG;
	shadow.append(style, button);
	return button;
}

const STAR_ICON_SVG = renderHugeiconSvg(StarIcon, {
	size: 16,
	strokeWidth: 2,
});
const STAGE_SELECT_CHEVRON_DATA_URI = renderHugeiconDataUri(ArrowDown01Icon, {
	size: 12,
	strokeWidth: 2,
	color: "#64748b",
});

function attachDetailToggle(
	uuid: string,
	host: HTMLElement,
	button: HTMLButtonElement,
	state: StarState,
): void {
	button.addEventListener("click", async (event) => {
		event.preventDefault();
		event.stopPropagation();
		state.interacted = true;
		const currentlyFavorited = await isFavorited(uuid);
		if (currentlyFavorited) {
			await removeFavorite(uuid);
			setFilled(host, button, false, DETAIL_LABELS);
			playFavoriteToggleMotion(button, false);
		} else {
			const favorite = createFavorite({
				uuid,

				detailUrl: location.pathname,

				savedSnapshot: extractDetailSnapshot(
					findDetailHeader(document.body),
					document,
				),
			});

			if (!(await isFavorited(uuid))) {
				await setFavorite(favorite);
				setFilled(host, button, true, DETAIL_LABELS);
				playFavoriteToggleMotion(button, true);
			}
		}
	});
}

function injectStageCard(uuid: string): void {
	const sidebar = findStageSidebar(document.body);
	if (!sidebar) return;
	if (sidebar.querySelector(`.${STAGE_HOST_CLASS}`)) return;
	sidebar.removeAttribute(STAGE_INJECTED_ATTR);
	sidebar.setAttribute(STAGE_INJECTED_ATTR, uuid);

	const host = document.createElement("div");
	host.className = STAGE_HOST_CLASS;
	host.setAttribute("data-visible", "false");

	host.setAttribute("data-stage-title", STAGE_CARD_TITLE);
	host.setAttribute(
		"aria-label",
		`${STAGE_CARD_TITLE}. ${STAGE_CARD_SUBTITLE}`,
	);
	host.hidden = true;

	const select = document.createElement("select");
	select.setAttribute("aria-label", "Status Lamar");
	select.dataset.stageSelect = "true";
	Object.assign(select.style, STAGE_SELECT_INLINE_STYLE);
	for (const [value, label] of STAGE_SELECT_OPTIONS) {
		const option = document.createElement("option");
		option.value = value;
		option.textContent = label;
		select.append(option);
	}
	host.append(select);

	const shadow = host.attachShadow({ mode: "closed" });
	const style = document.createElement("style");
	style.textContent = STAGE_CARD_CSS;
	const card = document.createElement("div");
	card.className = "mh-stage-card";
	card.innerHTML = `
		<p class="mh-stage-title">${STAGE_CARD_TITLE}</p>
		<p class="mh-stage-sub">${STAGE_CARD_SUBTITLE}</p>
		<label class="mh-stage-label">
			<span class="mh-stage-label-text">Status Lamar</span>
			<slot></slot>
		</label>
	`;
	shadow.append(style, card);

	sidebar.append(host);

	const state: StarState = { interacted: false };
	const apply = (favorite: Favorite | undefined) =>
		reflectStageCard(host, select, favorite);
	void reflectState(uuid, apply, state);
	registerUpdater(uuid, apply, host);
	attachStageSelect(uuid, select, state);
}

const STAGE_CARD_TITLE = "Lamaranku · catatan pribadi";
const STAGE_CARD_SUBTITLE = "Bukan fitur MagangHub — disimpan di browser kamu.";

function reflectStageCard(
	host: HTMLElement,
	select: HTMLSelectElement,
	favorite: Favorite | undefined,
): void {
	const visible = Boolean(favorite);
	const wasVisible = host.getAttribute("data-visible") === "true";
	host.setAttribute("data-visible", String(visible));
	if (visible) {

		host.hidden = false;
		if (!wasVisible) {

			host.classList.remove("is-entering");
			void host.offsetWidth;
			host.classList.add("is-entering");
		}
	} else {
		host.hidden = true;
		host.classList.remove("is-entering");
	}

	if (favorite) {
		select.value = favorite.statusLamar ?? "";
	}
}

function attachStageSelect(
	uuid: string,
	select: HTMLSelectElement,
	state: StarState,
): void {
	select.addEventListener("change", async () => {
		state.interacted = true;
		const stage =
			select.value === "" ? undefined : (select.value as StatusLamar);

		if (!(await isFavorited(uuid))) {
			const favorite = createFavorite({
				uuid,
				detailUrl: location.pathname,
				savedSnapshot: extractDetailSnapshot(
					findDetailHeader(document.body),
					document,
				),
			});
			favorite.statusLamar = stage;
			await setFavorite(favorite);
			return;
		}

		await setStatusLamar(uuid, stage);
	});
}

interface FilledLabels {
	labelOn: string;
	labelOff: string;
	textOn?: string;
	textOff?: string;
}

const STAR_LABELS: FilledLabels = {
	labelOn: "Hapus dari favorit",
	labelOff: "Tandai sebagai favorit",
};

const DETAIL_LABELS: FilledLabels = {
	labelOn: "Hapus dari favorit",
	labelOff: "Tandai sebagai favorit",
};

async function reflectState(
	uuid: string,
	apply: FavoriteUpdater,
	state: StarState,
): Promise<void> {
	const fav = await getFavorite(uuid);

	if (state.interacted) return;
	apply(fav);
}

function setFilled(
	host: HTMLElement,
	button: HTMLButtonElement,
	filled: boolean,
	labels: FilledLabels = STAR_LABELS,
	catatan?: string,
): void {
	host.setAttribute("data-filled", String(filled));
	button.classList.toggle("is-filled", filled);
	button.setAttribute("aria-pressed", String(filled));
	const label = filled ? labels.labelOn : labels.labelOff;
	button.setAttribute("aria-label", label);

	if (filled) {
		const title = composeStarTitle(label, catatan);
		button.title = title;
		host.setAttribute("data-star-title", title);
	} else {
		host.removeAttribute("data-star-title");
		if (labels === DETAIL_LABELS) button.title = label;
		else button.removeAttribute("title");
	}
	if (labels.textOn && labels.textOff) {
		button.textContent = filled ? labels.textOn : labels.textOff;
	}
}

const favoriteMotion = new WeakMap<HTMLButtonElement, Animation[]>();

function playFavoriteToggleMotion(
	button: HTMLButtonElement,
	filled: boolean,
): void {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

	const prior = favoriteMotion.get(button);
	if (prior) for (const anim of prior) anim.cancel();

	const ease = "cubic-bezier(0.23, 1, 0.32, 1)";
	const svg = button.querySelector("svg");

	const glyphBase = button.classList.contains("mh-star")
		? "translateY(0.5px) "
		: "";

	const anims: Animation[] = [];
	if (filled) {
		anims.push(
			button.animate(
				[
					{ transform: "scale(1)" },
					{ transform: "scale(1.06)", offset: 0.4 },
					{ transform: "scale(1)" },
				],
				{ duration: 180, easing: ease },
			),
		);
		if (svg) {
			anims.push(
				svg.animate(
					[
						{ transform: `${glyphBase}scale(0.94)` },
						{ transform: `${glyphBase}scale(1.08)`, offset: 0.45 },
						{ transform: `${glyphBase}scale(1)` },
					],
					{ duration: 180, easing: ease },
				),
			);
		}
	} else {
		anims.push(
			button.animate(
				[
					{ transform: "scale(1)" },
					{ transform: "scale(0.94)", offset: 0.45 },
					{ transform: "scale(1)" },
				],
				{ duration: 140, easing: ease },
			),
		);
		if (svg) {
			anims.push(
				svg.animate(
					[
						{ transform: `${glyphBase}scale(1)` },
						{ transform: `${glyphBase}scale(0.94)`, offset: 0.4 },
						{ transform: `${glyphBase}scale(1)` },
					],
					{ duration: 140, easing: ease },
				),
			);
		}
	}
	favoriteMotion.set(button, anims);
}

function attachStarToggle(
	card: HTMLElement,
	uuid: string,
	anchor: HTMLAnchorElement,
	host: HTMLElement,
	button: HTMLButtonElement,
	state: StarState,
): void {
	button.addEventListener("click", async (event) => {

		event.stopPropagation();
		event.preventDefault();
		state.interacted = true;
		const currentlyFavorited = await isFavorited(uuid);
		if (currentlyFavorited) {
			await removeFavorite(uuid);
			setFilled(host, button, false);
			playFavoriteToggleMotion(button, false);
		} else {
			const favorite = createFavorite({
				uuid,
				detailUrl: extractDetailUrl(anchor),
				savedSnapshot: extractSnapshot(card),
			});

			if (!(await isFavorited(uuid))) {
				await setFavorite(favorite);
				setFilled(host, button, true);
				playFavoriteToggleMotion(button, true);
			}
		}
	});
}

const STAR_CSS = `
  :host {
    all: initial;
    box-sizing: border-box;
    display: inline-block;
    width: 32px;
    height: 32px;
  }
  .mh-star {
    all: initial;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 9999px;
    border: 1px solid rgb(225,231,239);
    background: rgb(255,255,255);
    color: rgb(148,163,184);
    cursor: pointer;

    box-shadow: 0 1px 2px rgba(15,23,41,0.06), 0 1px 1px rgba(15,23,41,0.04);
    transition: color 120ms ease, border-color 120ms ease, box-shadow 120ms ease,
                transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .mh-star svg {
    width: 16px;
    height: 16px;
    fill: none;
    transform-origin: 50% 50%;

    transform: translateY(0.5px);
    transition: fill 120ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    .mh-star:hover {
      color: #f59e0b;
      border-color: rgba(245,158,11,0.5);
      transform: scale(1.06);
    }
    .mh-star.is-filled:hover { color: #d97706; border-color: rgba(217,119,6,0.7); }
  }
  .mh-star:hover {
    color: #f59e0b;
    border-color: rgba(245,158,11,0.5);
  }
  .mh-star:active { transform: scale(0.96); }
  .mh-star:focus-visible {
    outline: 2px solid #f59e0b;
    outline-offset: 2px;
  }
  .mh-star.is-filled {
    color: #f59e0b;
    border-color: rgba(245,158,11,0.6);
  }
  .mh-star.is-filled svg { fill: currentColor; }
  .mh-star.is-filled:hover { color: #d97706; border-color: rgba(217,119,6,0.7); }

  @media (prefers-reduced-motion: reduce) {
    .mh-star { transition: color 120ms ease, border-color 120ms ease; }
    .mh-star:hover, .mh-star:active { transform: none; }
  }
`;

const DETAIL_CSS = `
  :host { all: initial; display: inline-block; }
  .mh-favorite-detail {
    all: initial;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 14px;
    border: 1px solid rgb(225,231,239);
    background: rgb(255,255,255);
    color: rgb(15,23,41);
    cursor: pointer;

    transition: color 150ms ease, background 150ms ease, border-color 150ms ease,
                transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .mh-favorite-detail svg {
    width: 16px;
    height: 16px;
    fill: none;
    transform-origin: 50% 50%;
    transition: fill 120ms ease;
  }
  @media (hover: hover) and (pointer: fine) {
    .mh-favorite-detail:hover {
      color: #f59e0b;
      border-color: rgba(245,158,11,0.5);
      transform: scale(1.05);
    }
    .mh-favorite-detail.is-filled:hover {
      color: #d97706;
      border-color: rgba(217,119,6,0.7);
    }
  }
  .mh-favorite-detail:hover {
    color: #f59e0b;
    border-color: rgba(245,158,11,0.5);
  }
  .mh-favorite-detail:active { transform: scale(0.94); }
  .mh-favorite-detail:focus-visible {
    outline: 2px solid #f59e0b;
    outline-offset: 2px;
  }
  .mh-favorite-detail.is-filled {
    color: #f59e0b;
    border-color: rgba(245,158,11,0.6);
  }
  .mh-favorite-detail.is-filled svg { fill: currentColor; }
  .mh-favorite-detail.is-filled:hover {
    color: #d97706;
    border-color: rgba(217,119,6,0.7);
  }

  @media (prefers-reduced-motion: reduce) {
    .mh-favorite-detail {
      transition: color 120ms ease, background 120ms ease, border-color 120ms ease;
    }
    .mh-favorite-detail:hover,
    .mh-favorite-detail:active { transform: none; }
  }
`;

const STAGE_SELECT_INLINE_STYLE = {
	fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
	fontSize: "12px",
	fontWeight: "400",
	lineHeight: "1.35",
	color: "rgb(15, 23, 41)",
} as const;

const STAGE_CARD_CSS = `
  :host {
    all: initial;
    display: block;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  :host([hidden]) { display: none; }

  :host(.is-entering) .mh-stage-card {
    animation: mh-stage-enter 240ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  @keyframes mh-stage-enter {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes mh-stage-enter-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    :host(.is-entering) .mh-stage-card {
      animation: mh-stage-enter-fade 160ms ease;
    }
  }
  .mh-stage-card {
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: 16px 18px;
    border-radius: 16px;
    border: 1px solid rgb(203, 213, 225);
    background: rgb(248, 250, 252);
    color: rgb(15, 23, 41);
    box-sizing: border-box;
  }

  .mh-stage-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.3;
    color: rgb(51, 65, 85);
  }
  .mh-stage-sub {
    margin: 4px 0 0;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.4;
    color: rgb(100, 116, 139);
  }
  .mh-stage-label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 12px;
  }
  .mh-stage-label-text {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.3;
    color: rgb(100, 116, 139);
  }
  ::slotted(select) {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    box-sizing: border-box;
    border-radius: 6px;
    border: 1px solid rgb(203, 213, 225);
    background-color: rgb(255, 255, 255);

    background-image: url("${STAGE_SELECT_CHEVRON_DATA_URI}");
    background-repeat: no-repeat;
    background-position: right 8px center;
    background-size: 12px;
    color: rgb(15, 23, 41);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.35;
    padding: 6px 28px 6px 8px;
    cursor: pointer;
  }
  ::slotted(select:hover) {
    border-color: rgb(148, 163, 184);
  }
  ::slotted(select:focus) {
    outline: 2px solid rgb(100, 116, 139);
    outline-offset: 1px;
  }
`;

const SAVE_FILTER_CSS = `
  :host {
    all: initial;
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
  }
  .mh-save-filter {
    all: initial;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 26px;
    padding: 3px 9px 3px 6px;
    border-radius: 6px;
    border: 1px solid rgb(203, 213, 225);
    background: rgb(255, 255, 255);
    color: rgb(51, 65, 85);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.25;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease,
                color 140ms ease, transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .mh-save-filter-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
  .mh-save-filter-icon svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  .mh-save-filter-label {
    line-height: 1.25;
  }
  @media (hover: hover) and (pointer: fine) {
    .mh-save-filter:hover {
      border-color: rgb(148, 163, 184);
      background: rgb(248, 250, 252);
      color: rgb(15, 23, 41);
    }
    .mh-save-filter.is-saved:hover {
      border-color: rgb(148, 163, 184);
      background: rgb(241, 245, 249);
      color: rgb(15, 23, 41);
    }
  }
  .mh-save-filter:active {
    transform: scale(0.98);
  }
  .mh-save-filter:focus-visible {
    outline: 2px solid rgb(100, 116, 139);
    outline-offset: 2px;
  }
  .mh-save-filter.is-saved {
    border-color: rgb(148, 163, 184);
    background: rgb(248, 250, 252);
    color: rgb(15, 23, 41);
  }
  .mh-save-filter.is-feedback {
    border-color: rgb(100, 116, 139);
    background: rgb(241, 245, 249);
    color: rgb(15, 23, 41);
  }
  @media (prefers-reduced-motion: reduce) {
    .mh-save-filter {
      transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
    }
    .mh-save-filter:active {
      transform: none;
    }
  }
`;
