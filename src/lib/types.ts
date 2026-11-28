

export const UUID_REGEX =
	/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export const SCHEMA_VERSION = 6;

export type StatusLamar = "dilamar" | "interview" | "diterima" | "ditolak";

export type StatusKuota = "belum_penuh" | "penuh" | "unknown";

export function statusKuotaFromCounts(
	kuota: number | undefined,
	pelamar: number | undefined,
): StatusKuota {
	if (
		kuota === undefined ||
		pelamar === undefined ||
		kuota <= 0 ||
		pelamar < 0
	) {
		return "unknown";
	}
	return pelamar >= kuota ? "penuh" : "belum_penuh";
}

export interface LiveStatus {
	status: StatusKuota;
	kuota?: number;
	pelamar?: number;
	batch?: string;
	tunjangan?: string;

	lastChecked: string | null;

	lastError?: string;

	previousSample?: LiveStatusSample;

	changedAt?: string | null;
}

export interface LiveStatusSample {

	at: string;
	pelamar?: number;
	kuota?: number;
	status: StatusKuota;
}

export function initialLiveStatus(): LiveStatus {
	return { status: "unknown", lastChecked: null };
}

export interface LowonganSnapshot {
	title: string;

	organizer: string;
	organizerUuid?: string;
	logoUrl?: string;
	location: string;
	kuota?: string;
	pelamar?: string;

	capturedAt: string;
}

export interface Favorite {
	schemaVersion: number;
	uuid: string;

	detailUrl: string;
	savedSnapshot: LowonganSnapshot;

	catatan: string;

	statusLamar: StatusLamar | undefined;

	liveStatus: LiveStatus;

	savedAt: string;

	archivedAt: string | null;
}
