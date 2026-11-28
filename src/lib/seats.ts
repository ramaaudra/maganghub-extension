

import { NEAR_FULL_THRESHOLD, parseCount } from "./parse";
import type { Favorite, LiveStatus, LowonganSnapshot } from "./types";

export type SeatSource = "live" | "snapshot";

export interface Seats {
	source: SeatSource;
	kuota?: number;
	pelamar?: number;

	remaining?: number;

	empty: boolean;
}

const EMPTY: Seats = { source: "snapshot", empty: true };

function build(
	source: SeatSource,
	kuota: number | undefined,
	pelamar: number | undefined,
): Seats {
	if (kuota === undefined && pelamar === undefined) {
		return { source, empty: true };
	}
	const remaining =
		kuota !== undefined && pelamar !== undefined ? kuota - pelamar : undefined;
	return { source, kuota, pelamar, remaining, empty: false };
}

export function snapshotSeats(snap: LowonganSnapshot): Seats {
	return build(
		"snapshot",
		parseCount(snap.kuota ?? ""),
		parseCount(snap.pelamar ?? ""),
	);
}

export function liveSeats(live: LiveStatus): Seats {
	return build("live", live.kuota, live.pelamar);
}

export function favoriteSeats(fav: Favorite): Seats {
	if (fav.liveStatus.lastChecked) {
		const live = liveSeats(fav.liveStatus);
		if (!live.empty) return live;
	}
	const snap = snapshotSeats(fav.savedSnapshot);
	if (!snap.empty) return snap;
	return EMPTY;
}

export function seatLine(seats: Seats): string | null {
	if (seats.empty) return null;
	const { kuota, pelamar, remaining } = seats;
	if (remaining !== undefined && kuota !== undefined && pelamar !== undefined) {
		const head = remaining > 0 ? `sisa ${remaining} kursi` : "penuh";
		return `${head} · ${pelamar} dari ${kuota}`;
	}
	if (kuota !== undefined) return `${kuota} kuota`;
	if (pelamar !== undefined) return `${pelamar} pelamar`;
	return null;
}

export type SeatPressure = "none" | "calm" | "tight" | "full";

export function seatPressure(seats: Seats): SeatPressure {
	if (seats.empty) return "none";
	const { kuota, pelamar, remaining } = seats;
	if (remaining === undefined || kuota === undefined || pelamar === undefined) {
		return "none";
	}
	if (kuota <= 0) return "none";
	if (remaining <= 0) return "full";
	if (remaining <= 1 || pelamar >= kuota * NEAR_FULL_THRESHOLD) return "tight";
	return "calm";
}
