import {
	hasMeaningfulChange,
	isSuccessfulSample,
	toLiveStatusSample,
} from "./change";
import type { ParsedDetail } from "./parse";
import type { LiveStatus } from "./types";

export const MAGANGHUB_ORIGIN = "https://maganghub.kemnaker.go.id";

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

export type RefreshRequest =
	| { type: "refresh"; uuid: string; detailUrl: string }
	| { type: "refreshAll" };

export type RefreshResponse = { ok: true } | { ok: false; error: string };

export type OffscreenRequest = {
	type: "fetchAndParse";
	uuid: string;
	url: string;

	testBody?: string;
	testStatus?: number;
};

export type OffscreenResponse =
	| { ok: true; uuid: string; parsed: ParsedDetail }
	| { ok: false; uuid: string; error: string; httpStatus?: number };

function withPreviousSample(
	live: LiveStatus,
	previous: LiveStatus | undefined,
	recordChange: boolean,
): LiveStatus {
	if (!recordChange) {
		if (previous?.previousSample) live.previousSample = previous.previousSample;

		if (previous?.changedAt) live.changedAt = previous.changedAt;
		return live;
	}
	const priorSample = isSuccessfulSample(previous)
		? toLiveStatusSample(previous)
		: previous?.previousSample;
	if (priorSample && hasMeaningfulChange(live, priorSample)) {
		live.previousSample = priorSample;

		live.changedAt = live.lastChecked;
	} else {
		if (previous?.previousSample) live.previousSample = previous.previousSample;

		if (previous?.changedAt) live.changedAt = previous.changedAt;
	}
	return live;
}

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

		kuota: previous?.kuota,
		pelamar: previous?.pelamar,
		batch: previous?.batch,
		tunjangan: previous?.tunjangan,
	};
	return withPreviousSample(live, previous, false);
}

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
