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

/**
 * Content script for MagangHub Lowongan pages.
 *
 * `matches` is the whole MagangHub origin, not just `/magang-nasional/lowongan*`.
 * MagangHub is a Next.js SPA: clicking "Lowongan" from Beranda / Penyelenggara /
 * FAQ is a client-side route change, not a document load. Chrome only injects a
 * content script on a real navigation that matches — so a script scoped to the
 * Lowongan path never runs when the user arrives via in-app nav, and stars stay
 * missing until a hard reload. Matching the origin lets `main()` attach once;
 * `isLowonganSurface` then gates injection so we do nothing on Beranda etc.
 *
 * On a Lowongan surface, `main()` branches on whether the path carries a UUID
 * (list vs detail). Both surfaces inject a favorite toggle as plain DOM inside
 * a CLOSED Shadow DOM (ADR-0004: no framework runtime shipped to the page;
 * styles isolated from MagangHub's Tailwind). Clicking either toggle persists
 * the same Favorite record to chrome.storage.local keyed by the Lowongan UUID,
 * and a storage.onChanged listener keeps every injected toggle in sync with the
 * canonical storage state (issue #3: detail ↔ list state sync).
 */
export default defineContentScript({
	matches: ["https://maganghub.kemnaker.go.id/*"],
	main() {
		// Guarded like every later scan: a MagangHub redesign must never surface
		// as a console error in the user's page (issue #8).
		safeScan();
		watchForChanges();
		setupStorageSync();
	},
});

/**
 * True on the list (`/magang-nasional/lowongan`) and any detail page under it.
 * Everything else on the origin (Beranda, Penyelenggara, FAQ, login redirects)
 * is out of scope — the content script is loaded there only so SPA navigation
 * *into* Lowongan can still inject.
 */
function isLowonganSurface(pathname: string): boolean {
	return (
		pathname === "/magang-nasional/lowongan" ||
		pathname.startsWith("/magang-nasional/lowongan/")
	);
}

/** `scan()` that can never throw into the page. */
function safeScan(): void {
	try {
		scan();
	} catch {
		// Injection is best-effort against a site we don't control.
	}
}

/**
 * Inject whatever the current URL calls for, then report what we found.
 *
 * Re-entrant and idempotent: every injection point marks its target with
 * `STAR_INJECTED_ATTR`, so re-scanning the same DOM is a no-op. This is what
 * makes it safe to call on every mutation and every navigation.
 */
function scan(): void {
	pruneDetachedUpdaters();
	// Origin-wide match + path gate (see defineContentScript matches). On Beranda
	// etc. we stay silent: no inject, no health write. Health is a statement about
	// the Lowongan surface the user is looking at, not about MagangHub in general.
	if (!isLowonganSurface(location.pathname)) {
		removeSaveFilterHosts();
		return;
	}
	const pathUuid = extractUuidFromHref(location.pathname);
	const health = pathUuid ? scanDetail(pathUuid) : scanList();

	// Write only on a CHANGE. A scan runs on every re-render burst, and each
	// storage write wakes every storage.onChanged listener — including the
	// popup's, which re-reads the whole favorites list. Re-reporting "ok" onto
	// "ok" would turn ordinary scrolling into a write storm.
	if (health === lastReportedHealth) return;
	lastReportedHealth = health;
	void reportHealth(health).catch(() => {
		// Health reporting is best-effort; never let it break injection.
		lastReportedHealth = undefined;
	});
}

/** Last health written this page-load; skips redundant storage writes. */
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
	// A detail page also renders a "Lowongan Serupa" grid of the same
	// `.mh-lowongan-card` elements the list page uses (issue #10). They carry
	// UUID-bearing anchors, so they star exactly like list cards — a card that
	// looks identical but behaves differently would teach the user the star
	// can't be relied on. Health stays detail-only: an empty "Lowongan Serupa"
	// is not a broken page.
	injectStars();
	return assessDetailMarkup(document.body);
}

/**
 * Keep injecting as MagangHub's SPA reshapes the page (issue #8).
 *
 * MagangHub is Next.js: filters and pagination swap cards in place, and moving
 * list ↔ detail is a client-side route change. `main()` runs once per document
 * load, so without this every such interaction would silently drop the stars.
 *
 * The MutationObserver is the workhorse rather than a `history` patch: a
 * content script runs in an isolated world, so patching `history.pushState`
 * there cannot see the page's own router calling it. The DOM, by contrast, is
 * shared — every route change MagangHub makes has to touch it to render. We
 * still listen to `popstate` (a real event that does cross worlds, fired by
 * back/forward) and patch our own world's `history` for completeness, but
 * correctness rests on the observer.
 *
 * Scans are batched with requestAnimationFrame: a re-render fires hundreds of
 * records, and injecting is DOM work we do not want to repeat per record
 * (AC: "must not slow down MagangHub page loads").
 */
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

	// Back/forward. A real event, so it crosses into the isolated world.
	window.addEventListener("popstate", scheduleScan);

	// Chromium's Navigation API surfaces main-world pushState/replaceState
	// transitions even when the page doesn't mutate the DOM alongside them.
	const nav = (window as Window & { navigation?: EventTarget }).navigation;
	nav?.addEventListener("currententrychange", scheduleScan);

	// Same-world pushState/replaceState (e.g. a link we handle ourselves).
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
	/** True once the user has clicked this toggle; gates the initial reflect. */
	interacted: boolean;
}

/**
 * The updater payload: the full `Favorite | undefined`, not a boolean. Carrying
 * the whole record (not just "is it saved") is what lets on-page features read
 * `statusLamar` (A2), `catatan` (A3), and `liveStatus` (C2 detail card) without
 * each re-deriving them from storage. `undefined` = the Favorite was removed.
 */
type FavoriteUpdater = (favorite: Favorite | undefined) => void;

/**
 * A registered toggle: the updater to call on a storage change, plus the host
 * node it draws into. The host is what makes cleanup possible — once MagangHub
 * swaps a card out, its host is detached from the document and the updater is
 * dead weight (issue #8: "cleanup on card removal").
 */
interface Registration {
	update: FavoriteUpdater;
	host: HTMLElement;
}

/** Per-UUID updaters, fired by the storage.onChanged listener for live sync. */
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

/**
 * Drop registrations whose host has left the document.
 *
 * A filter change or pagination replaces the whole card list; without this the
 * map grows forever, each entry pinning a detached host + its shadow tree, and
 * every storage change repaints toggles nobody can see. Runs on each scan, so
 * cleanup rides the re-render that caused it.
 */
function pruneDetachedUpdaters(): void {
	for (const [uuid, set] of updaters) {
		for (const registration of set) {
			if (!registration.host.isConnected) set.delete(registration);
		}
		if (set.size === 0) updaters.delete(uuid);
	}
}

/**
 * Keep every injected toggle in sync with storage. Fires in this tab (a click
 * on one toggle updates the others) and across tabs (star on the list, detail
 * page open elsewhere → detail toggle flips) — the canonical state is always
 * chrome.storage.local (ADR-0001).
 */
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
			// Migrate the raw stored record to the current shape, the same as the
			// read paths in storage.ts. `newValue` is the persisted object (any past
			// schema version); `undefined` means the Favorite was removed.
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

// ───────────────────────── List page: star per card ─────────────────────────

/** Inject a star into every card on the page. Idempotent per card. */
function injectStars(): void {
	const cards = document.querySelectorAll<HTMLElement>(CARD_SELECTOR);
	for (const card of cards) {
		injectStarIntoCard(card);
	}
}

function injectStarIntoCard(card: HTMLElement): void {
	// Marker alone is not enough: MagangHub (React) can strip our foreign host
	// child while leaving the card element — and our `data-mh-star` on it —
	// intact. Treating the marker as proof of a live star then permanently
	// skips re-injection. Only a connected host child means "already done".
	if (card.querySelector(`.${STAR_HOST_CLASS}`)) return;
	card.removeAttribute(STAR_INJECTED_ATTR);

	const anchor =
		card.closest<HTMLAnchorElement>("a[href]") ??
		card.querySelector<HTMLAnchorElement>(CARD_ANCHOR_SELECTOR);
	const href = anchor?.getAttribute("href") ?? null;
	const uuid = extractUuidFromHref(href);
	if (!uuid || !anchor) return; // no stable id → no star (AC #15 lands in a later issue)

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

// ──────────── List page: "Simpan filter" beside "Reset Filter" ─────────────

const SAVE_FILTER_ATTRIBUTION = "SakuMagang";
const SAVE_FILTER_LABEL_UNSAVED = "Simpan filter";
const SAVE_FILTER_LABEL_SAVED = "Filter tersimpan";
const SAVE_FILTER_LABEL_FEEDBACK = "Tersimpan di SakuMagang";
const SAVE_FILTER_ARIA_UNSAVED = "Simpan filter ini ke SakuMagang";
const SAVE_FILTER_FEEDBACK_MS = 2000;

/**
 * Canonical SakuMagang Route mark (`src/public/icon/route.svg`) scaled to 14px
 * inline from the raw SVG asset so `route.svg` stays the single source of truth
 * and the injected button is unmistakably SakuMagang beside MagangHub's own
 * "Reset Filter" action (issue #24, DESIGN.md, ADR-0004/ADR-0009).
 */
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

/**
 * Idempotently sync SakuMagang's "Simpan filter" control beside MagangHub's
 * "Reset Filter" button on filtered Lowongan list pages (issue #24).
 *
 * Absent "Reset Filter" (unfiltered list or keyword-only search) simply removes
 * any stale host and never affects `assessListMarkup` health.
 */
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

/**
 * Star button inside a closed shadow.
 *
 * The star carries exactly one ring, and that ring means one thing: saved or
 * not saved. It used to carry two — its own 1px border plus a second, 2px
 * urgency band at `inset: -3px` — which rendered as a visible double border on
 * every card and spent amber on two unrelated meanings at once. MagangHub now
 * ships its own "Peluang" pill with a real percentage on the card, so the band
 * was also duplicating a signal the page states better (see `STAR_CSS`).
 */
function buildStarChrome(shadow: ShadowRoot): HTMLButtonElement {
	const style = document.createElement("style");
	style.textContent = STAR_CSS;
	const button = document.createElement("button");
	button.type = "button";
	button.className = "mh-star";
	button.setAttribute("aria-label", "Tandai sebagai favorit");
	button.setAttribute("aria-pressed", "false");
	// The SVG comes from Hugeicons core data so this plain-DOM content script
	// stays on the same icon system as the Svelte popup without shipping the
	// Svelte runtime into every MagangHub page.
	button.innerHTML = STAR_ICON_SVG;
	shadow.append(style, button);
	return button;
}

// ─────────────────────── Detail page: toggle near title ─────────────────────

/**
 * Inject a favorite toggle on a Lowongan detail page, into MagangHub's own
 * share cluster beside the "Bagikan" button (issue #10). The detail toggle
 * drives the SAME Favorite record as the list star (same UUID), so state stays
 * consistent across surfaces (issue #3).
 *
 * If the cluster can't be found, nothing is injected — there is deliberately no
 * fallback placement. `assessDetailMarkup` reports `degraded` for the same
 * condition, so the popup tells the user the extension needs an update instead
 * of the button silently vanishing.
 */
function injectDetailToggle(uuid: string): void {
	const cluster = findShareCluster(document.body);
	if (!cluster) return;
	// Same orphan-marker trap as the list star: React may drop the host child
	// while the share cluster (and `data-mh-favorite`) stays. Re-inject when the
	// host is gone, even if the marker remains.
	if (cluster.querySelector(`.${DETAIL_HOST_CLASS}`)) return;
	cluster.removeAttribute(DETAIL_INJECTED_ATTR);
	cluster.setAttribute(DETAIL_INJECTED_ATTR, uuid);

	const host = document.createElement("div");
	host.className = DETAIL_HOST_CLASS;
	host.setAttribute("data-filled", "false");
	const shadow = host.attachShadow({ mode: "closed" });
	const button = buildDetailButton(shadow);
	// Second child of the cluster: the toggle sits beside "Bagikan", in the slot
	// MagangHub already established for secondary actions on this page.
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
	// The label is icon-only, so `title` carries it for mouse users while
	// `aria-label` carries it for assistive tech.
	button.title = DETAIL_LABELS.labelOff;
	button.innerHTML = STAR_ICON_SVG;
	shadow.append(style, button);
	return button;
}

/**
 * Hugeicons `star`, inline. Shared by both toggles.
 *
 * On the detail page the neighbouring "Bagikan" button renders a lucide SVG at
 * stroke-width 2, so a font-rendered glyph beside it would sit at a visibly
 * different weight and baseline. The SVG centres on its own box and keeps both
 * extension surfaces on the same icon system.
 *
 * `fill` is driven by CSS: `none` when unsaved, `currentColor` when saved.
 */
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
				// The detail page itself is the canonical reference URL.
				detailUrl: location.pathname,
				// Two scopes: identity comes from the header block, the numbers from
				// the sidebar's info rows. See `extractDetailSnapshot`.
				savedSnapshot: extractDetailSnapshot(
					findDetailHeader(document.body),
					document,
				),
			});
			// re-read in case of a race, then persist only if still not favorited
			if (!(await isFavorited(uuid))) {
				await setFavorite(favorite);
				setFilled(host, button, true, DETAIL_LABELS);
				playFavoriteToggleMotion(button, true);
			}
		}
	});
}

// ──────────────── Detail page: Status Lamar stage card (issue #20) ──────────

/**
 * Inject the user's Status Lamar stage tracker into the detail sidebar.
 *
 * Mounts as the LAST child of the sidebar — furthest from MagangHub's own
 * "Alur Lamaran" card — so it never reads as a second instance of the site's
 * pipeline (D3). Attribution copy is in the light DOM (title + footnote) so a
 * glance makes ownership unmistakable; the interactive control is also light
 * DOM (via a closed-shadow `<slot>`) so e2e and assistive tech can reach it
 * without piercing Shadow DOM, while styles stay isolated (ADR-0004).
 *
 * Visibility rule (issue #20): the card only renders for a saved Favorite.
 * Picking a stage on an unsaved Lowongan saves it first, then sets the stage —
 * a stage never exists without a Favorite to attach to. Unfavoriting (via the
 * share-cluster toggle or the popup) hides the card again via the storage sync.
 *
 * If the sidebar can't be found, nothing is injected — `assessDetailMarkup`
 * reports `degraded` for the same condition, and stages stay settable from the
 * popup (D4 safety net).
 */
function injectStageCard(uuid: string): void {
	const sidebar = findStageSidebar(document.body);
	if (!sidebar) return;
	if (sidebar.querySelector(`.${STAGE_HOST_CLASS}`)) return;
	sidebar.removeAttribute(STAGE_INJECTED_ATTR);
	sidebar.setAttribute(STAGE_INJECTED_ATTR, uuid);

	const host = document.createElement("div");
	host.className = STAGE_HOST_CLASS;
	host.setAttribute("data-visible", "false");
	// Ownership copy also rides on the host so e2e/AT can assert attribution
	// without piercing the closed shadow (same pattern as data-filled on the
	// star host). Visual title stays inside the shadow so MagangHub's Tailwind
	// cannot restyle it (ADR-0004).
	host.setAttribute("data-stage-title", STAGE_CARD_TITLE);
	host.setAttribute(
		"aria-label",
		`${STAGE_CARD_TITLE}. ${STAGE_CARD_SUBTITLE}`,
	);
	host.hidden = true;

	// Light-DOM control only: Playwright and AT reach the select without
	// piercing Shadow DOM. The shadow styles it via `::slotted(select)`.
	// Font metrics also land as inline styles: the select inherits MagangHub's
	// light-DOM cascade (often 16px body), and `::slotted` alone loses that fight
	// on some builds — the value then reads louder than the attribution title.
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

	// LAST child of the sidebar — away from "Alur Lamaran" (D3).
	sidebar.append(host);

	const state: StarState = { interacted: false };
	const apply = (favorite: Favorite | undefined) =>
		reflectStageCard(host, select, favorite);
	void reflectState(uuid, apply, state);
	registerUpdater(uuid, apply, host);
	attachStageSelect(uuid, select, state);
}

/** Attribution copy (D3) — ownership must be unmistakable. */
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
		// Show first so the enter animation can paint; hide stays instant so
		// e2e `toBeHidden` and AT never wait on an exit sequence.
		host.hidden = false;
		if (!wasVisible) {
			// Class drives `:host(.is-entering) .mh-stage-card` inside the closed
			// shadow — animationend does not cross that boundary, so we leave the
			// class on; the next hide/show cycle restarts it cleanly.
			host.classList.remove("is-entering");
			void host.offsetWidth;
			host.classList.add("is-entering");
		}
	} else {
		host.hidden = true;
		host.classList.remove("is-entering");
	}
	// "" = no stage. Only rewrite the select when a Favorite is present; when
	// hidden the value is irrelevant and rewriting would thrash focus.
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

		// A stage never exists without a Favorite. Picking one on an unsaved
		// Lowongan saves it first (issue #20 AC), then sets the stage.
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

// ───────────────────────────── Shared helpers ───────────────────────────────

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

// Icon-only, mirroring the "Bagikan" button beside it — no textOn/textOff, so
// `setFilled` leaves the inline SVG alone and only swaps colour + aria/title.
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
	// Don't clobber a click that landed before the initial read resolved.
	if (state.interacted) return;
	apply(fav);
}

/**
 * Mirror the toggle state onto the light-DOM host (data-filled) so it is
 * observable without piercing the closed Shadow DOM, and update the shadow
 * button's visual + aria-pressed. aria-pressed lives only on the interactive
 * button — the host is a non-interactive div where AT would ignore it.
 *
 * Catatan rides the native `title` (issue #18 / A3). Compose rather than
 * clobber: filled always writes the composed title (list stars gain a
 * tooltip on save); unfilled keeps the detail toggle's seeded off-label and
 * clears the list star so nothing residual lingers after unsave.
 * `data-star-title` on the host mirrors the same string for e2e without
 * piercing Shadow DOM. Urgency owns `host.title` separately — do not write
 * Catatan there.
 */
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
	// Filled: always write composed title (list stars gain a tooltip on save).
	// Unfilled: detail keeps its seeded title (off-label); list clears so a
	// previously-saved star does not leave a residual off-label tooltip.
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

/**
 * One-shot click feedback for the favorite toggle.
 *
 * Only the user's own click plays this — storage-driven `setFilled` never
 * calls it, so cross-tab sync does not bounce every star. WAAPI (not CSS
 * keyframes) so rapid re-clicks cancel and retarget from the current frame.
 * Budget: save ≤180ms, unsave ≤140ms; scale floor 0.94 — field-notebook, not
 * bounce. Color swap alone carries state under reduced motion.
 */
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
	// List star keeps a 0.5px optical nudge in CSS; preserve it on the glyph.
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
		// The card sits inside an <a>; don't navigate to the detail page on star click.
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
			// re-read in case of a race, then persist only if still not favorited
			if (!(await isFavorited(uuid))) {
				await setFavorite(favorite);
				setFilled(host, button, true);
				playFavoriteToggleMotion(button, true);
			}
		}
	});
}

/**
 * List-card star.
 *
 * ONE ring, ONE meaning. The button's own 1px border is the only ring on this
 * control, and it says exactly one thing: saved or not saved. Anything that
 * needs a second concentric ring here is a second meaning competing for the
 * same 32px, which is what the removed urgency band was.
 */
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
    /* Offset + blur, so the star lifts off the card instead of wearing a halo.
       The card underneath is white; without this the button dissolves into it. */
    box-shadow: 0 1px 2px rgba(15,23,41,0.06), 0 1px 1px rgba(15,23,41,0.04);
    transition: color 120ms ease, border-color 120ms ease, box-shadow 120ms ease,
                transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .mh-star svg {
    width: 16px;
    height: 16px;
    fill: none;
    transform-origin: 50% 50%;
    /* The star glyph's optical centre sits above its bounding-box centre — the
       two lower points are longer than the top one. Nudge it back down. */
    transform: translateY(0.5px);
    transition: fill 120ms ease;
  }
  /* Hover scale only on fine pointers — touch sticky-hover is worse than none. */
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
  /* Click catch/release is WAAPI in playFavoriteToggleMotion — no keyframes. */
  @media (prefers-reduced-motion: reduce) {
    .mh-star { transition: color 120ms ease, border-color 120ms ease; }
    .mh-star:hover, .mh-star:active { transform: none; }
  }
`;

/**
 * Mirrors the "Bagikan" button it sits beside (measured on the live page,
 * issue #10): 40×40, 14px radius, 1px #e1e7ef border, white background.
 * Matching those numbers is the whole point of the placement — a differently
 * shaped button in a two-button cluster reads as something bolted on.
 */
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
    /* Geometry still mirrors Bagikan (40×40 / 14px); motion is the missing
       acknowledgment that a color swap alone never gave. */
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
  /* Click catch/release is WAAPI in playFavoriteToggleMotion — no keyframes. */
  @media (prefers-reduced-motion: reduce) {
    .mh-favorite-detail {
      transition: color 120ms ease, background 120ms ease, border-color 120ms ease;
    }
    .mh-favorite-detail:hover,
    .mh-favorite-detail:active { transform: none; }
  }
`;

/**
 * Stage card styles (issue #20 / D3).
 *
 * Deliberate visual distance from MagangHub's "Alur Lamaran" card:
 *  - no numbered discs, no primary colour accents
 *  - slate border/background instead of pure white + primary chips
 *  - still uses the site's 16px radius / 20px padding so it doesn't look bolted on
 * Attribution lives in the title + subtitle, not a colour alone.
 *
 * Type ramp (Operate, dense sidebar instrument — not a second page heading):
 *  title 14/600 → caption 12/400 → field label 12/500 → value 12/400.
 * Hierarchy is weight + tone, not size bloat. The value must never outrank
 * the ownership title; popup Status Lamar is `text-xs` (12px), and this
 * control matches that role across surfaces. Sizes stay on the 12/14 steps
 * shared with DESIGN.md even though the content script ships no Geist.
 */
// Inline on the light-DOM select so MagangHub's `font: inherit` / body scale
// cannot inflate the value past the card's type ramp. Keep in lockstep with
// the `::slotted(select)` block below.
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
  /* Save → card appears: short rise so the causal link is visible. */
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
  /* PRM keeps opacity feedback; drops the translate. */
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
  /* Title + trust note sit as one attribution block; control sits below. */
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
    /* Chevron drawn so we can drop UA appearance bloat without losing the
       affordance. Right padding keeps the value clear of the glyph. */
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

/**
 * On-page "Simpan filter" button (issue #24).
 *
 * Compact inline button matching the baseline and height of MagangHub's
 * "Reset Filter" link in the active-filter chip row. Uses MagangHub-native
 * neutral slate tokens matching `STAGE_CARD_CSS` (respecting the ADR-0008
 * surface boundary: Field-Notebook Paper/Blue stay inside the popup) while the
 * canonical 14px SakuMagang Route mark icon provides unmistakable attribution.
 */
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
