import { CARD_BADGE_LABELS } from "./constants";
import { readCardBadges } from "./extract";
import { NEAR_FULL_THRESHOLD, parseCount } from "./parse";

export type UrgencyBand = "calm" | "hampir_penuh" | "lewat_kuota";

export function urgencyBand(
	kuota: number | undefined,
	pelamar: number | undefined,
): UrgencyBand | undefined {
	if (kuota === undefined || pelamar === undefined) return undefined;
	if (kuota <= 0) return undefined;

	const remaining = kuota - pelamar;
	if (remaining <= 0) return "lewat_kuota";
	if (remaining <= 1 || pelamar >= kuota * NEAR_FULL_THRESHOLD) {
		return "hampir_penuh";
	}
	return "calm";
}

export function urgencyLabel(band: UrgencyBand): string {
	switch (band) {
		case "calm":
			return "Masih ada kursi";
		case "hampir_penuh":
			return "Hampir penuh";
		case "lewat_kuota":
			return "Lewat kuota";
	}
}

export function urgencyBandFromCard(card: ParentNode): UrgencyBand | undefined {
	const badges = readCardBadges(card);
	const kuota = parseCount(badges.get(CARD_BADGE_LABELS.kuota) ?? "");
	const pelamar = parseCount(badges.get(CARD_BADGE_LABELS.pelamar) ?? "");
	return urgencyBand(kuota, pelamar);
}
