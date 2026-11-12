import {
	hasMeaningfulChange,
	isSuccessfulSample,
	toLiveStatusSample,
} from "./change";
import type { ParsedDetail } from "./parse";
import type { LiveStatus } from "./types";

/**
 * Refresh message protocol (ADR-0005). The popup asks the background to refresh
 * one or all Favorites; the background ensures the offscreen document exists,
 * asks it to fetch + parse each detail page, then writes `liveStatus` to
 * storage. Messages are discriminated by `type` so each context's listener
 * only handles its own messages.
 *
 *   popup ──{refresh|refreshAll}──▶ background ──{fetchAndParse}──▶ offscreen
 *   popup ◀──{ok|error}──────────── background ◀──{parsed|error}────────── offscreen
 *
 * The popup never blocks on the per-favorite result: the background writes each
 * `liveStatus` to `chrome.storage.local` as it lands, and the popup's existing
 * `storage.onChanged` listener re-renders progressively.
 */

export const MAGANGHUB_ORIGIN = "https://maganghub.kemnaker.go.id";

/** Resolve a stored relative or absolute detail URL only when it stays on MagangHub. */
export function resolveDetailUrl(detailUrl: string): string | null {
	try {
		const url = new URL(detailUrl, `${MAGANGHUB_ORIGIN}/`);
		if (
			url.protocol !== "https:" ||
			url.origin !== MAGANGHUB_ORIGIN ||
			url.username !== "" ||
			url.password !== ""
		) {
			return null;
		}
		return url.href;
	} catch {
		return null;
	}
}

// ───────────────────────── popup ↔ background ─────────────────────────

export type RefreshRequest =
	| { type: "refresh"; uuid: string; detailUrl: string }
	| { type: "refreshAll" };

export type RefreshResponse = { ok: true } | { ok: false; error: string };

// ──────────────────────── background ↔ offscreen ────────────────────────

export type OffscreenRequest = {
	type: "fetchAndParse";
	uuid: string;
	url: string;
	/** E2E test seam: if present, the offscreen parses this body instead of
	 *  fetching `url`. Production never sets it. */
	testBody?: string;
	testStatus?: number;
};

export type OffscreenResponse =
	| { ok: true; uuid: string; parsed: ParsedDetail }
	| { ok: false; uuid: string; error: string; httpStatus?: number };

/**
 * Attach B1's one previous successful sample onto a newly built liveStatus.
 * Unchanged refreshes keep any existing previousSample so a later real change
 * still has something to compare against. Failed refreshes pass `recordChange:
 * false` and only preserve an existing previousSample.
 */
function withPreviousSample(
	live: LiveStatus,
	previous: LiveStatus | undefined,
	recordChange: boolean,
): LiveStatus {
	if (!recordChange) {
		if (previous?.previousSample) live.previousSample = previous.previousSample;
		// A failed refresh observes no change — keep the frozen change timestamp
		// so the toolbar badge does not re-count an already-seen change (#17).
		if (previous?.changedAt) live.changedAt = previous.changedAt;
		return live;
	}
	const priorSample = isSuccessfulSample(previous)
		? toLiveStatusSample(previous)
		: previous?.previousSample;
	if (priorSample && hasMeaningfulChange(live, priorSample)) {
		live.previousSample = priorSample;
		// `lastChecked` is `now` here — freeze the change moment so a later
		// no-change refresh (which advances `lastChecked` but not this) cannot
		// re-count the change as unseen (issue #17, story 42).
		live.changedAt = live.lastChecked;
	} else {
		if (previous?.previousSample) live.previousSample = previous.previousSample;
		// Unchanged successful refresh: keep the prior change timestamp frozen.
		if (previous?.changedAt) live.changedAt = previous.changedAt;
	}
	return live;
}

/**
 * Fold an offscreen response + the previous liveStatus into the liveStatus to
 * persist. On success, replace the live fields and, when the previous sample
 * was itself a successful refresh that differs in kuota/pelamar/status, keep
 * it on `previousSample` for B1's change notice (D5). Any failed refresh is
 * `unknown` and keeps the previous kuota/pelamar/batch/tunjangan so the popup
 * still shows the last-known numbers ("no data loss", issue #5 AC). A 404/410
 * is a fetch failure, not evidence that the registration window is closed.
 */
export function toLiveStatus(
	response: OffscreenResponse,
	previous: LiveStatus | undefined,
	now: string = new Date().toISOString(),
): LiveStatus {
	if (response.ok) {
		const parsed = response.parsed;
		const live: LiveStatus = {
			status: parsed.status,
			lastChecked: now,
		};
		if (parsed.kuota !== undefined) live.kuota = parsed.kuota;
		if (parsed.pelamar !== undefined) live.pelamar = parsed.pelamar;
		if (parsed.batch !== undefined) live.batch = parsed.batch;
		if (parsed.tunjangan !== undefined) live.tunjangan = parsed.tunjangan;
		return withPreviousSample(live, previous, true);
	}

	const live: LiveStatus = {
		status: "unknown",
		lastChecked: now,
		lastError: response.error,
		// Preserve last-known numbers on failure (no data loss).
		kuota: previous?.kuota,
		pelamar: previous?.pelamar,
		batch: previous?.batch,
		tunjangan: previous?.tunjangan,
	};
	return withPreviousSample(live, previous, false);
}

/**
 * Run an async mapper over `items` with at most `limit` in flight at once.
 * "Refresh all" uses this so refreshes don't hammer MagangHub (issue #5 AC:
 * throttled concurrency). Results are returned in input order; rejections are
 * captured as failed results so one bad fetch doesn't abort the batch.
 */
export async function runWithConcurrency<T, R>(
	items: readonly T[],
	limit: number,
	fn: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
	const results: PromiseSettledResult<R>[] = Array.from({
		length: items.length,
	});
	let cursor = 0;
	async function worker(): Promise<void> {
		while (true) {
			const index = cursor++;
			if (index >= items.length) return;
			try {
				results[index] = {
					status: "fulfilled",
					value: await fn(items[index], index),
				};
			} catch (reason) {
				results[index] = { status: "rejected", reason };
			}
		}
	}
	const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
		worker(),
	);
	await Promise.all(workers);
	return results;
}
