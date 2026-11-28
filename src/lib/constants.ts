
export const CARD_SELECTOR = ".mh-lowongan-card";

export const CARD_ANCHOR_SELECTOR = 'a[href*="/magang-nasional/lowongan/"]';

export type FieldSelectors = {
	readonly title: readonly string[];
	readonly organizer: readonly string[];
	readonly logo: readonly string[];
};

export const FIELD_SELECTORS: FieldSelectors = {
	title: ["h3", "h2"],
	organizer: ["h3 + p", "p.text-foreground", "p"],
	logo: ["img"],
};

export const CARD_LOCATION_SELECTORS = [
	"svg.lucide-map-pin",
	'svg[class*="map-pin"]',
] as const;

export const CARD_BADGE_SELECTOR = "div.rounded-full";

export const CARD_BADGE_LABELS = {
	kuota: "kuota",
	pelamar: "pelamar",
} as const;

export const DETAIL_HEADER_SELECTORS = {

	block: [
		'div[class*="items-start"][class*="gap-5"]',
		"div.flex.flex-col.items-start.gap-5",
	],
	title: ["h1"],

	organizer: ["p.text-muted-foreground", "p"],

	logo: ["img"],
} as const;

export const INFO_ROW_LABELS = {
	location: "lokasi magang",
	kuota: "kuota",
	pelamar: "pelamar",
} as const;

export const SHARE_CLUSTER_SELECTORS = [
	'button[aria-label="Bagikan"]',
	"div.flex.gap-2.self-start",
	"svg.lucide-share2",
] as const;

export const STAGE_SIDEBAR_LANDMARKS = {
	alurLamaranHeading: "Alur Lamaran",
	lamarSekarangButton: "Lamar Sekarang",
	penyelenggaraLink: "a.block.group",
} as const;

export const STAR_INJECTED_ATTR = "data-mh-star";

export const STAR_HOST_CLASS = "mh-favorite-host";

export const DETAIL_HOST_CLASS = "mh-favorite-detail-host";

export const STAGE_HOST_CLASS = "mh-stage-card-host";

export const DETAIL_INJECTED_ATTR = "data-mh-favorite";

export const STAGE_INJECTED_ATTR = "data-mh-stage";

export const RESET_FILTER_BUTTON_TEXT = "Reset Filter";

export const ACTIVE_FILTER_ROW_SELECTOR = "div.flex.flex-wrap";

export const SAVE_FILTER_HOST_CLASS = "mh-save-filter-host";

export const SAVE_FILTER_INJECTED_ATTR = "data-mh-save-filter";
