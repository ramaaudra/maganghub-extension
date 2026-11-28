import { statusKuotaFromCounts, type StatusKuota } from "./types";

export interface ParsedDetail {
	status: StatusKuota;
	kuota?: number;
	pelamar?: number;
	batch?: string;
	tunjangan?: string;
}

export class NotALowonganError extends Error {
	constructor(message = "not a Lowongan detail page") {
		super(message);
		this.name = "NotALowonganError";
	}
}

const INFO_ROW_SELECTOR = ".flex.items-center.justify-between.text-sm";

const LABEL_SELECTOR = ".text-muted-foreground";

const VALUE_SELECTOR = ".font-semibold";

const BATCH_BADGE_SELECTOR = ".mh-badge";

export const NEAR_FULL_THRESHOLD = 0.8;

export function parseCount(value: string): number | undefined {
	const digits = value.replace(/[^0-9]/g, "");
	if (!digits) return undefined;
	const n = Number.parseInt(digits, 10);
	return Number.isFinite(n) ? n : undefined;
}

function textOf(el: Element | null | undefined): string {
	return normalizeWhitespace(el?.textContent ?? "");
}

export function normalizeWhitespace(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

export function readInfoRows(root: ParentNode): Map<string, string> {
	const map = new Map<string, string>();
	for (const row of root.querySelectorAll<HTMLElement>(INFO_ROW_SELECTOR)) {
		const label = textOf(row.querySelector(LABEL_SELECTOR));
		const value = textOf(row.querySelector(VALUE_SELECTOR));
		if (label) map.set(label.toLowerCase(), value);
	}
	return map;
}

function readBatch(doc: Document): string | undefined {
	for (const badge of doc.querySelectorAll(BATCH_BADGE_SELECTOR)) {
		const text = textOf(badge);
		if (/batch/i.test(text)) return text;
	}
	return undefined;
}

function looksLikeLowonganPage(
	doc: Document,
	info: Map<string, string>,
	batch: string | undefined,
): boolean {
	return !!doc.querySelector("h1") || info.size > 0 || batch !== undefined;
}

export function parseDetailHtml(html: string): ParsedDetail {
	const doc = new DOMParser().parseFromString(html, "text/html");
	const info = readInfoRows(doc);
	const batch = readBatch(doc);

	if (!looksLikeLowonganPage(doc, info, batch)) {
		throw new NotALowonganError();
	}

	const kuota = parseCount(info.get("kuota") ?? "");
	const pelamar = parseCount(info.get("pelamar") ?? "");
	const tunjangan = info.get("tunjangan") || undefined;

	const status = statusKuotaFromCounts(kuota, pelamar);

	const result: ParsedDetail = { status };
	if (kuota !== undefined) result.kuota = kuota;
	if (pelamar !== undefined) result.pelamar = pelamar;
	if (batch) result.batch = batch;
	if (tunjangan) result.tunjangan = tunjangan;
	return result;
}
