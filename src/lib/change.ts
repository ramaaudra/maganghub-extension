import type { LiveStatus, LiveStatusSample, StatusKuota } from "./types";

export function isSuccessfulSample(
	live: LiveStatus | undefined,
): live is LiveStatus & { lastChecked: string } {
	if (!live || !live.lastChecked) return false;
	return live.status !== "unknown";
}

export function toLiveStatusSample(live: LiveStatus): LiveStatusSample {
	const sample: LiveStatusSample = {
		at: live.lastChecked ?? new Date().toISOString(),
		status: live.status,
	};
	if (live.kuota !== undefined) sample.kuota = live.kuota;
	if (live.pelamar !== undefined) sample.pelamar = live.pelamar;
	return sample;
}

export function hasMeaningfulChange(
	current: Pick<LiveStatus, "status" | "kuota" | "pelamar"> | LiveStatus,
	previous: LiveStatusSample | undefined,
): boolean {
	if (!previous) return false;
	if (current.status === "unknown") return false;
	return (
		current.status !== previous.status ||
		current.kuota !== previous.kuota ||
		current.pelamar !== previous.pelamar
	);
}

function remaining(
	kuota: number | undefined,
	pelamar: number | undefined,
): number | undefined {
	if (kuota === undefined || pelamar === undefined) return undefined;
	return kuota - pelamar;
}

function isFull(
	kuota: number | undefined,
	pelamar: number | undefined,
): boolean {
	const left = remaining(kuota, pelamar);
	return left !== undefined && left <= 0;
}

export function formatChangeNotice(live: LiveStatus): string | null {
	const prev = live.previousSample;
	if (!prev) return null;
	if (!isSuccessfulSample(live)) return null;
	if (!hasMeaningfulChange(live, prev)) return null;

	const nowFull = isFull(live.kuota, live.pelamar);
	const wasFull = isFull(prev.kuota, prev.pelamar);
	if (nowFull && !wasFull) {
		return "penuh sejak terakhir dicek";
	}

	const nowLeft = remaining(live.kuota, live.pelamar);
	const prevLeft = remaining(prev.kuota, prev.pelamar);
	if (
		nowLeft !== undefined &&
		prevLeft !== undefined &&
		nowLeft !== prevLeft &&
		nowLeft > 0
	) {
		return `sisa ${nowLeft} kursi, tadinya ${prevLeft}`;
	}

	const before = describeSample(prev.status, prev.kuota, prev.pelamar);
	const after = describeSample(live.status, live.kuota, live.pelamar);
	if (before === after) return null;
	return `tadinya ${before}, sekarang ${after}`;
}

const STATUS_WORD: Record<Exclude<StatusKuota, "unknown">, string> = {
	belum_penuh: "kuota belum penuh",
	penuh: "kuota penuh",
};

function describeSample(
	status: StatusKuota,
	kuota: number | undefined,
	pelamar: number | undefined,
): string {
	const left = remaining(kuota, pelamar);
	if (left !== undefined) {
		if (left <= 0) return "penuh";
		return `sisa ${left} kursi`;
	}
	if (status === "unknown") return "tidak diketahui";
	return STATUS_WORD[status];
}
