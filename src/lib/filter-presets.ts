/**
 * Saved MagangHub Lowongan filter presets (issue #24, ADR-0014).
 *
 * Models each preset as a validated, canonical MagangHub Lowongan search URL
 * persisted locally in `chrome.storage.local` under a dedicated UI key outside
 * the `fav:` namespace so Favorites export/import and migrations never touch it.
 */

export const FILTER_PRESETS_KEY = "ui:filterPresets:v1";
export const FILTER_PRESET_NAME_MAX_LENGTH = 40;
export const MAGANGHUB_LOWONGAN_URL =
	"https://maganghub.kemnaker.go.id/magang-nasional/lowongan";

const MAGANGHUB_ORIGIN = "https://maganghub.kemnaker.go.id";
const MAGANGHUB_LOWONGAN_PATH = "/magang-nasional/lowongan";

const DISABILITY_PARAM_KEYS = new Set([
	"is_disability",
	"disability",
	"ramah_disabilitas",
]);

const FALSY_FLAG_VALUES = new Set(["0", "false", "no", "tidak"]);
const TRUTHY_FLAG_VALUES = new Set(["1", "true", "yes", "ya"]);

const SORT_PARAM_KEYS = new Set(["sort", "sort_by", "order_by", "order"]);
const DEFAULT_SORT_VALUES = new Set(["default", "peluang_terbesar"]);
const TRACKING_PARAM_KEYS = new Set(["fbclid", "gclid", "ref"]);

function isTrackingParam(lowerKey: string): boolean {
	return lowerKey.startsWith("utm_") || TRACKING_PARAM_KEYS.has(lowerKey);
}

const SORT_VALUE_LABELS: Readonly<Record<string, string>> = {
	newest: "Terbaru",
	latest: "Terbaru",
	terbaru: "Terbaru",
	oldest: "Terlama",
	terlama: "Terlama",
	most_applicants: "Pelamar terbanyak",
	pelamar_terbanyak: "Pelamar terbanyak",
	least_applicants: "Pelamar tersedikit",
	pelamar_tersedikit: "Pelamar tersedikit",
	quota_desc: "Kuota terbanyak",
	kuota_terbanyak: "Kuota terbanyak",
	quota_asc: "Kuota tersedikit",
	kuota_tersedikit: "Kuota tersedikit",
};

const FACET_LABEL_ORDER: readonly string[] = [
	"education_level",
	"city",
	"province",
	"study_program",
	"organizer_type",
	"interview_type",
];

const LABEL_PARAM_PATTERN = /^([^[\]]+)(?:\[(\d+)\])?\[label\]$/i;
const FALLBACK_SUMMARY_NAME = "Filter MagangHub";

export type SavedFilterPreset = {
	id: string;
	name: string;
	url: string;
	summary: string;
	createdAt: string;
	updatedAt: string;
};

export type NormalizedLowonganFilter = {
	url: string;
	canonicalKey: string;
	summary: string;
	defaultName: string;
};

export type PresetNameValidationResult =
	| { ok: true; normalized: string }
	| {
			ok: false;
			reason: "invalid_name" | "duplicate_name";
			message: string;
	  };

export type SaveFilterPresetResult =
	| { ok: true; preset: SavedFilterPreset }
	| {
			ok: false;
			reason:
				| "invalid_url"
				| "duplicate_url"
				| "invalid_name"
				| "duplicate_name";
			message: string;
			existing?: SavedFilterPreset;
	  };

export type RenameFilterPresetResult =
	| { ok: true; preset: SavedFilterPreset }
	| {
			ok: false;
			reason: "not_found" | "invalid_name" | "duplicate_name";
			message: string;
	  };

export type UpdateFilterPresetUrlResult =
	| { ok: true; preset: SavedFilterPreset }
	| {
			ok: false;
			reason: "not_found" | "invalid_url" | "duplicate_url";
			message: string;
			existing?: SavedFilterPreset;
	  };

/**
 * True iff `rawUrl` is a valid HTTPS URL on `https://maganghub.kemnaker.go.id`
 * (any path, default port). Used by the popup to decide whether clicking a
 * saved preset should update the active tab in place or open a new tab.
 */
export function isMagangHubUrl(rawUrl: string | undefined): boolean {
	if (!rawUrl) return false;
	try {
		const parsed = new URL(rawUrl);
		return parsed.protocol === "https:" && parsed.origin === MAGANGHUB_ORIGIN;
	} catch {
		return false;
	}
}

/**
 * Validate and canonicalize a MagangHub Lowongan list URL with active filters.
 *
 * Rejects non-HTTPS URLs, foreign origins, detail/non-lowongan paths, and
 * unfiltered URLs (including pagination-only or blank-placeholder queries).
 * Strips transient `page` params and sorts remaining query pairs
 * deterministically so reordered parameters share the same canonical URL/key.
 */
export function normalizeLowonganFilterUrl(
	rawUrl: string,
): NormalizedLowonganFilter | null {
	let parsed: URL;
	try {
		parsed = new URL(rawUrl);
	} catch {
		return null;
	}

	if (parsed.protocol !== "https:" || parsed.origin !== MAGANGHUB_ORIGIN) {
		return null;
	}

	const normalizedPath = parsed.pathname.replace(/\/+$/, "");
	if (normalizedPath !== MAGANGHUB_LOWONGAN_PATH) {
		return null;
	}

	const meaningfulEntries: Array<[string, string]> = [];
	for (const [rawKey, rawValue] of parsed.searchParams.entries()) {
		const key = rawKey.trim();
		const value = rawValue.trim();
		if (!key || !value) continue;

		const lowerKey = key.toLowerCase();
		if (lowerKey === "page" || isTrackingParam(lowerKey)) continue;
		if (
			SORT_PARAM_KEYS.has(lowerKey) &&
			DEFAULT_SORT_VALUES.has(value.toLowerCase())
		) {
			continue;
		}
		if (
			DISABILITY_PARAM_KEYS.has(lowerKey) &&
			FALSY_FLAG_VALUES.has(value.toLowerCase())
		) {
			continue;
		}

		meaningfulEntries.push([key, value]);
	}

	if (meaningfulEntries.length === 0) {
		return null;
	}

	meaningfulEntries.sort(([ka, va], [kb, vb]) => {
		if (ka !== kb) return ka < kb ? -1 : 1;
		if (va !== vb) return va < vb ? -1 : 1;
		return 0;
	});

	const canonicalEntries: Array<[string, string]> = [];
	const canonicalParams = new URLSearchParams();
	let prevKey: string | undefined;
	let prevValue: string | undefined;
	for (const [key, value] of meaningfulEntries) {
		if (key === prevKey && value === prevValue) continue;
		canonicalParams.append(key, value);
		canonicalEntries.push([key, value]);
		prevKey = key;
		prevValue = value;
	}

	const canonicalKey = canonicalParams.toString();
	const url = `${MAGANGHUB_LOWONGAN_URL}?${canonicalKey}`;
	const { summary, defaultName } =
		buildFilterSummaryAndDefaultName(canonicalEntries);

	return {
		url,
		canonicalKey,
		summary,
		defaultName,
	};
}

/**
 * Re-derive the readable Indonesian summary from a saved Lowongan filter URL.
 */
export function summarizeFilterUrl(url: string): string {
	return normalizeLowonganFilterUrl(url)?.summary ?? FALLBACK_SUMMARY_NAME;
}

/**
 * Validate a user-entered preset name: trimmed 1–40 chars and unique
 * case-insensitively under Indonesian locale collation.
 */
export function validatePresetName(
	name: string,
	existing: readonly SavedFilterPreset[],
	excludeId?: string,
): PresetNameValidationResult {
	const normalized = name.trim();
	if (normalized.length === 0) {
		return {
			ok: false,
			reason: "invalid_name",
			message: `Masukkan nama preset (1–${FILTER_PRESET_NAME_MAX_LENGTH} karakter).`,
		};
	}
	if (normalized.length > FILTER_PRESET_NAME_MAX_LENGTH) {
		return {
			ok: false,
			reason: "invalid_name",
			message: `Nama preset maksimal ${FILTER_PRESET_NAME_MAX_LENGTH} karakter. Persingkat nama ini.`,
		};
	}

	const duplicate = existing.find(
		(preset) =>
			preset.id !== excludeId && isSamePresetName(preset.name, normalized),
	);
	if (duplicate) {
		return {
			ok: false,
			reason: "duplicate_name",
			message: "Nama preset sudah dipakai. Gunakan nama lain.",
		};
	}

	return { ok: true, normalized };
}

/**
 * Return `baseName` (clamped <= 40 chars) if unique among `existing`, else
 * append ` (2)`, ` (3)`, ... while keeping the total length <= 40 chars.
 */
export function makeUniqueDefaultPresetName(
	baseName: string,
	existing: readonly SavedFilterPreset[],
): string {
	const trimmedBase = baseName.trim() || FALLBACK_SUMMARY_NAME;
	const clampedBase = truncatePresetText(
		trimmedBase,
		FILTER_PRESET_NAME_MAX_LENGTH,
	);
	if (validatePresetName(clampedBase, existing).ok) {
		return clampedBase;
	}

	for (let counter = 2; ; counter += 1) {
		const suffix = ` (${counter})`;
		const prefixBudget = Math.max(
			1,
			FILTER_PRESET_NAME_MAX_LENGTH - suffix.length,
		);
		const prefix = clampCodeUnits(trimmedBase, prefixBudget).replace(
			/[\s·]+$/u,
			"",
		);
		const candidate = `${prefix || FALLBACK_SUMMARY_NAME.slice(0, prefixBudget)}${suffix}`;
		if (validatePresetName(candidate, existing).ok) {
			return candidate;
		}
	}
}

function isSamePresetName(a: string, b: string): boolean {
	return (
		a.trim().localeCompare(b.trim(), "id", { sensitivity: "accent" }) === 0
	);
}

function clampCodeUnits(text: string, maxLength: number): string {
	if (text.length <= maxLength) return text;
	let acc = "";
	for (const ch of text) {
		if (acc.length + ch.length > maxLength) break;
		acc += ch;
	}
	return acc;
}

/**
 * List all saved filter presets from `browser.storage.local`, newest
 * `updatedAt` first (breaking ties by `createdAt` descending). Filters
 * malformed or invalid records defensively and re-derives `summary` from `url`.
 */
export async function listFilterPresets(): Promise<SavedFilterPreset[]> {
	const stored = await browser.storage.local.get(FILTER_PRESETS_KEY);
	const raw = stored[FILTER_PRESETS_KEY];
	if (!Array.isArray(raw)) return [];

	const seenIds = new Set<string>();
	const presets: SavedFilterPreset[] = [];
	for (const entry of raw) {
		const sanitized = sanitizeStoredPreset(entry);
		if (!sanitized || seenIds.has(sanitized.id)) continue;
		seenIds.add(sanitized.id);
		presets.push(sanitized);
	}

	return sortPresetsNewestFirst(presets);
}

/**
 * Find a saved preset matching `rawUrl` by canonical filter key.
 */
export async function findPresetByUrl(
	rawUrl: string,
	presets?: readonly SavedFilterPreset[],
): Promise<SavedFilterPreset | undefined> {
	const normalized = normalizeLowonganFilterUrl(rawUrl);
	if (!normalized) return undefined;
	const list = presets ?? (await listFilterPresets());
	return list.find(
		(preset) =>
			normalizeLowonganFilterUrl(preset.url)?.canonicalKey ===
			normalized.canonicalKey,
	);
}

/**
 * Serialized mutation RPC protocol between extension contexts (content scripts,
 * popup) and the single background service worker writer. Routing every write
 * through one promise queue in `background.ts` prevents lost updates and keeps
 * duplicate-URL / unique-name checks atomic across tabs and the popup.
 */
export type FilterPresetMutationRequest =
	| {
			type: "filterPresets:save";
			input: { name?: string; url: string; now?: string };
	  }
	| {
			type: "filterPresets:rename";
			id: string;
			name: string;
			now?: string;
	  }
	| {
			type: "filterPresets:updateUrl";
			id: string;
			rawUrl: string;
			now?: string;
	  }
	| {
			type: "filterPresets:delete";
			id: string;
	  };

export type FilterPresetMutationResult =
	| SaveFilterPresetResult
	| RenameFilterPresetResult
	| UpdateFilterPresetUrlResult
	| boolean;

export type FilterPresetMutationResponse =
	| { ok: true; result: FilterPresetMutationResult }
	| { ok: false; error: string };

let mutationQueue: Promise<void> = Promise.resolve();

function enqueuePresetMutation<T>(task: () => Promise<T>): Promise<T> {
	const run = mutationQueue.then(task, task);
	mutationQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
}

export function isFilterPresetMutationRequest(
	value: unknown,
): value is FilterPresetMutationRequest {
	if (typeof value !== "object" || value === null || !("type" in value)) {
		return false;
	}
	const type = (value as { type: unknown }).type;
	return (
		type === "filterPresets:save" ||
		type === "filterPresets:rename" ||
		type === "filterPresets:updateUrl" ||
		type === "filterPresets:delete"
	);
}

/**
 * Execute a preset mutation locally inside this context's serialized queue.
 * Called directly by `background.ts` as the sole cross-context writer, and used
 * as the serialized fallback in unit tests where no background listener exists.
 */
export function executeFilterPresetMutation(
	request: FilterPresetMutationRequest,
): Promise<FilterPresetMutationResult> {
	return enqueuePresetMutation(async () => {
		switch (request.type) {
			case "filterPresets:save":
				return saveFilterPresetLocal(request.input);
			case "filterPresets:rename":
				return renameFilterPresetLocal(request.id, request.name, request.now);
			case "filterPresets:updateUrl":
				return updateFilterPresetUrlLocal(
					request.id,
					request.rawUrl,
					request.now,
				);
			case "filterPresets:delete":
				return deleteFilterPresetLocal(request.id);
		}
	});
}

function isServiceWorkerContext(): boolean {
	const ctor = (globalThis as { ServiceWorkerGlobalScope?: unknown })
		.ServiceWorkerGlobalScope;
	return (
		typeof ctor === "function" &&
		globalThis instanceof (ctor as new (...args: unknown[]) => unknown)
	);
}

function isMissingReceiverError(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error);
	return (
		message.includes("Receiving end does not exist") ||
		message.includes("Could not establish connection") ||
		message.includes("No listeners")
	);
}

async function dispatchPresetMutation<R extends FilterPresetMutationResult>(
	request: FilterPresetMutationRequest,
): Promise<R> {
	if (
		!isServiceWorkerContext() &&
		typeof browser.runtime?.sendMessage === "function"
	) {
		try {
			const response = (await browser.runtime.sendMessage(request)) as
				| FilterPresetMutationResponse
				| undefined;
			if (response && typeof response === "object" && "ok" in response) {
				if (response.ok) return response.result as R;
				throw new Error(response.error);
			}
			// `undefined` means no runtime listener handled the message (e.g. unit
			// tests running with fakeBrowser without background.ts registered).
		} catch (error) {
			if (!isMissingReceiverError(error)) {
				throw error;
			}
		}
	}
	return (await executeFilterPresetMutation(request)) as R;
}

/**
 * Save a new filter preset to `browser.storage.local`.
 * Validates and canonicalizes `url`, rejects duplicate canonical URLs, validates
 * an explicit `name` (or auto-generates a unique default name when omitted).
 */
export function saveFilterPreset(input: {
	name?: string;
	url: string;
	now?: string;
}): Promise<SaveFilterPresetResult> {
	return dispatchPresetMutation<SaveFilterPresetResult>({
		type: "filterPresets:save",
		input,
	});
}

async function saveFilterPresetLocal(input: {
	name?: string;
	url: string;
	now?: string;
}): Promise<SaveFilterPresetResult> {
	const normalized = normalizeLowonganFilterUrl(input.url);
	if (!normalized) {
		return {
			ok: false,
			reason: "invalid_url",
			message:
				"URL bukan halaman Lowongan MagangHub yang memiliki filter aktif.",
		};
	}

	const existing = await listFilterPresets();
	const duplicateUrl = await findPresetByUrl(normalized.url, existing);
	if (duplicateUrl) {
		return {
			ok: false,
			reason: "duplicate_url",
			message: `Filter ini sudah tersimpan sebagai "${duplicateUrl.name}".`,
			existing: duplicateUrl,
		};
	}

	let finalName: string;
	if (input.name !== undefined) {
		const nameCheck = validatePresetName(input.name, existing);
		if (!nameCheck.ok) {
			return {
				ok: false,
				reason: nameCheck.reason,
				message: nameCheck.message,
			};
		}
		finalName = nameCheck.normalized;
	} else {
		finalName = makeUniqueDefaultPresetName(normalized.defaultName, existing);
	}

	const timestamp = input.now ?? new Date().toISOString();
	const preset: SavedFilterPreset = {
		id: crypto.randomUUID(),
		name: finalName,
		url: normalized.url,
		summary: normalized.summary,
		createdAt: timestamp,
		updatedAt: timestamp,
	};

	await persistPresets([preset, ...existing]);
	return { ok: true, preset };
}

/**
 * Rename an existing saved filter preset and bump its `updatedAt`.
 */
export function renameFilterPreset(
	id: string,
	name: string,
	now?: string,
): Promise<RenameFilterPresetResult> {
	return dispatchPresetMutation<RenameFilterPresetResult>({
		type: "filterPresets:rename",
		id,
		name,
		now,
	});
}

async function renameFilterPresetLocal(
	id: string,
	name: string,
	now?: string,
): Promise<RenameFilterPresetResult> {
	const existing = await listFilterPresets();
	const target = existing.find((preset) => preset.id === id);
	if (!target) {
		return {
			ok: false,
			reason: "not_found",
			message: "Preset filter tidak ditemukan.",
		};
	}

	const nameCheck = validatePresetName(name, existing, id);
	if (!nameCheck.ok) {
		return {
			ok: false,
			reason: nameCheck.reason,
			message: nameCheck.message,
		};
	}

	const updated: SavedFilterPreset = {
		...target,
		name: nameCheck.normalized,
		updatedAt: now ?? new Date().toISOString(),
	};
	await persistPresets(
		existing.map((preset) => (preset.id === id ? updated : preset)),
	);
	return { ok: true, preset: updated };
}

/**
 * Update an existing saved filter preset's URL, summary, and `updatedAt`.
 * Rejects if the normalized URL duplicates a different preset.
 */
export function updateFilterPresetUrl(
	id: string,
	rawUrl: string,
	now?: string,
): Promise<UpdateFilterPresetUrlResult> {
	return dispatchPresetMutation<UpdateFilterPresetUrlResult>({
		type: "filterPresets:updateUrl",
		id,
		rawUrl,
		now,
	});
}

async function updateFilterPresetUrlLocal(
	id: string,
	rawUrl: string,
	now?: string,
): Promise<UpdateFilterPresetUrlResult> {
	const existing = await listFilterPresets();
	const target = existing.find((preset) => preset.id === id);
	if (!target) {
		return {
			ok: false,
			reason: "not_found",
			message: "Preset filter tidak ditemukan.",
		};
	}

	const normalized = normalizeLowonganFilterUrl(rawUrl);
	if (!normalized) {
		return {
			ok: false,
			reason: "invalid_url",
			message:
				"URL bukan halaman Lowongan MagangHub yang memiliki filter aktif.",
		};
	}

	const duplicateOther = existing.find(
		(preset) =>
			preset.id !== id &&
			normalizeLowonganFilterUrl(preset.url)?.canonicalKey ===
				normalized.canonicalKey,
	);
	if (duplicateOther) {
		return {
			ok: false,
			reason: "duplicate_url",
			message: `Filter ini sudah tersimpan sebagai "${duplicateOther.name}".`,
			existing: duplicateOther,
		};
	}

	const updated: SavedFilterPreset = {
		...target,
		url: normalized.url,
		summary: normalized.summary,
		updatedAt: now ?? new Date().toISOString(),
	};
	await persistPresets(
		existing.map((preset) => (preset.id === id ? updated : preset)),
	);
	return { ok: true, preset: updated };
}

/**
 * Permanently delete a saved filter preset by `id`.
 * Returns `true` if a preset was removed, `false` if not found.
 */
export function deleteFilterPreset(id: string): Promise<boolean> {
	return dispatchPresetMutation<boolean>({
		type: "filterPresets:delete",
		id,
	});
}

async function deleteFilterPresetLocal(id: string): Promise<boolean> {
	const existing = await listFilterPresets();
	const remaining = existing.filter((preset) => preset.id !== id);
	if (remaining.length === existing.length) return false;
	await persistPresets(remaining);
	return true;
}

async function persistPresets(presets: SavedFilterPreset[]): Promise<void> {
	await browser.storage.local.set({
		[FILTER_PRESETS_KEY]: sortPresetsNewestFirst(presets),
	});
}

function sortPresetsNewestFirst(
	presets: readonly SavedFilterPreset[],
): SavedFilterPreset[] {
	return [...presets].sort((a, b) => {
		const byUpdated = b.updatedAt.localeCompare(a.updatedAt);
		if (byUpdated !== 0) return byUpdated;
		return b.createdAt.localeCompare(a.createdAt);
	});
}

function sanitizeStoredPreset(value: unknown): SavedFilterPreset | null {
	if (typeof value !== "object" || value === null) return null;
	const record = value as Record<string, unknown>;
	if (
		typeof record.id !== "string" ||
		typeof record.name !== "string" ||
		typeof record.url !== "string" ||
		typeof record.createdAt !== "string" ||
		typeof record.updatedAt !== "string"
	) {
		return null;
	}

	const id = record.id.trim();
	const name = record.name.trim();
	const createdAt = record.createdAt.trim();
	const updatedAt = record.updatedAt.trim();
	if (!id || !name || !createdAt || !updatedAt) return null;

	const normalized = normalizeLowonganFilterUrl(record.url);
	if (!normalized) return null;

	return {
		id,
		name,
		url: normalized.url,
		summary: normalized.summary,
		createdAt,
		updatedAt,
	};
}

function buildFilterSummaryAndDefaultName(
	entries: ReadonlyArray<readonly [string, string]>,
): { summary: string; defaultName: string } {
	let keyword: string | undefined;
	let hasDisability = false;
	let sortLabel: string | undefined;
	const facetLabels: Array<{
		facet: string;
		index: number;
		label: string;
	}> = [];

	for (const [key, value] of entries) {
		const lowerKey = key.toLowerCase();
		if (lowerKey === "keyword") {
			if (!keyword) keyword = value;
			continue;
		}
		if (
			DISABILITY_PARAM_KEYS.has(lowerKey) &&
			TRUTHY_FLAG_VALUES.has(value.toLowerCase())
		) {
			hasDisability = true;
			continue;
		}
		if (SORT_PARAM_KEYS.has(lowerKey)) {
			if (!sortLabel) sortLabel = formatSortValue(value);
			continue;
		}
		const match = LABEL_PARAM_PATTERN.exec(key);
		if (match) {
			const facet = match[1].toLowerCase();
			const index = match[2] !== undefined ? Number(match[2]) : 0;
			facetLabels.push({ facet, index, label: value });
		}
	}

	facetLabels.sort((a, b) => {
		const rankA = facetRank(a.facet);
		const rankB = facetRank(b.facet);
		if (rankA !== rankB) return rankA - rankB;
		if (a.facet !== b.facet) return a.facet < b.facet ? -1 : 1;
		if (a.index !== b.index) return a.index - b.index;
		return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
	});

	const parts: string[] = [];
	const seen = new Set<string>();
	const pushUnique = (text: string) => {
		const fold = text.toLocaleLowerCase("id-ID");
		if (seen.has(fold)) return;
		seen.add(fold);
		parts.push(text);
	};

	if (keyword) {
		pushUnique(`"${keyword}"`);
	}
	for (const item of facetLabels) {
		pushUnique(item.label);
	}
	if (hasDisability) {
		pushUnique("Disabilitas");
	}
	if (sortLabel) {
		pushUnique(`Urut: ${sortLabel}`);
	}

	if (parts.length === 0) {
		return {
			summary: `${FALLBACK_SUMMARY_NAME} (${entries.length} parameter)`,
			defaultName: FALLBACK_SUMMARY_NAME,
		};
	}

	const summary = parts.join(" · ");
	return {
		summary,
		defaultName: truncatePresetText(summary, FILTER_PRESET_NAME_MAX_LENGTH),
	};
}

function facetRank(facet: string): number {
	const index = FACET_LABEL_ORDER.indexOf(facet);
	return index === -1 ? FACET_LABEL_ORDER.length : index;
}

function formatSortValue(rawValue: string): string {
	const normalized = rawValue.trim().toLowerCase();
	const mapped = SORT_VALUE_LABELS[normalized];
	if (mapped) return mapped;
	return rawValue.trim().replace(/[_-]+/g, " ");
}

/**
 * Truncate text to at most `maxLength` UTF-16 code units without splitting
 * surrogate pairs, appending `…` when clipped.
 */
function truncatePresetText(text: string, maxLength: number): string {
	const trimmed = text.trim();
	if (trimmed.length <= maxLength) return trimmed;
	if (maxLength <= 1) return "…".slice(0, maxLength);

	const clipped = clampCodeUnits(trimmed, maxLength - 1);
	const cleaned = clipped.replace(/[\s·]+$/u, "");
	return `${cleaned || clipped}…`;
}
