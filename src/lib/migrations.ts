import type {
	Favorite,
	LiveStatus,
	LiveStatusSample,
	LowonganSnapshot,
	StatusKuota,
} from "./types";
import { SCHEMA_VERSION, statusKuotaFromCounts } from "./types";

export interface FavoriteV1 {
	schemaVersion: 1;
	uuid: string;
	detailUrl: string;
	savedSnapshot: LowonganSnapshot;
	savedAt: string;
}

export interface FavoriteV2 {
	schemaVersion: 2;
	uuid: string;
	detailUrl: string;
	savedSnapshot: LowonganSnapshot;
	catatan: string;
	statusLamar: "not_applied" | "applied";
	savedAt: string;
}

export interface FavoriteV3 {
	schemaVersion: 3;
	uuid: string;
	detailUrl: string;
	savedSnapshot: LowonganSnapshot;
	catatan: string;
	statusLamar: "not_applied" | "applied";
	liveStatus: LegacyLiveStatus;
	savedAt: string;
}

export interface FavoriteV4 {
	schemaVersion: 4;
	uuid: string;
	detailUrl: string;
	savedSnapshot: LowonganSnapshot;
	catatan: string;
	statusLamar: Favorite["statusLamar"];
	liveStatus: LegacyLiveStatus;
	savedAt: string;
}

export type LegacyStatusLowongan = "open" | "filling" | "closed" | "unknown";

export interface LegacyLiveStatusSample {
	at: string;
	pelamar?: number;
	kuota?: number;
	status: LegacyStatusLowongan;
}

export interface LegacyLiveStatus {
	status: LegacyStatusLowongan;
	kuota?: number;
	pelamar?: number;
	batch?: string;
	tunjangan?: string;
	lastChecked: string | null;
	lastError?: string;
	previousSample?: LegacyLiveStatusSample;
	changedAt?: string | null;
}

export interface FavoriteV5 {
	schemaVersion: 5;
	uuid: string;
	detailUrl: string;
	savedSnapshot: LowonganSnapshot;
	catatan: string;
	statusLamar: Favorite["statusLamar"];
	liveStatus: LegacyLiveStatus;
	savedAt: string;
	archivedAt: string | null;
}

function migrateV1ToV2(record: FavoriteV1): FavoriteV2 {
	return {
		...record,
		schemaVersion: 2,
		catatan: "",
		statusLamar: "not_applied",
	};
}

function migrateV2ToV3(record: FavoriteV2): FavoriteV3 {
	return {
		...record,
		schemaVersion: 3,
		liveStatus: { status: "unknown", lastChecked: null },
	};
}

function migrateV3ToV4(record: FavoriteV3): FavoriteV4 {
	return {
		...record,
		schemaVersion: 4,
		statusLamar: record.statusLamar === "applied" ? "dilamar" : undefined,
	};
}

function migrateV4ToV5(record: FavoriteV4): FavoriteV5 {
	return {
		...record,
		schemaVersion: 5,
		archivedAt: null,
	};
}

function migrateLegacyStatus(
	status: LegacyStatusLowongan,
	kuota: number | undefined,
	pelamar: number | undefined,
): StatusKuota {

	if (status === "unknown") return "unknown";
	return statusKuotaFromCounts(kuota, pelamar);
}

function migrateLegacySample(sample: LegacyLiveStatusSample): LiveStatusSample {
	return {
		...sample,
		status: migrateLegacyStatus(sample.status, sample.kuota, sample.pelamar),
	};
}

function migrateLegacyLiveStatus(record: LegacyLiveStatus): LiveStatus {
	const { previousSample, ...rest } = record;
	const liveStatus: LiveStatus = {
		...rest,
		status: migrateLegacyStatus(record.status, record.kuota, record.pelamar),
	};
	if (previousSample) {
		liveStatus.previousSample = migrateLegacySample(previousSample);
	}
	return liveStatus;
}

function migrateV5ToV6(record: FavoriteV5): Favorite {
	return {
		...record,
		schemaVersion: 6,
		liveStatus: migrateLegacyLiveStatus(record.liveStatus),
	};
}

const MIGRATIONS: Record<number, (record: never) => Favorite> = {
	1: migrateV1ToV2 as unknown as (record: never) => Favorite,
	2: migrateV2ToV3 as unknown as (record: never) => Favorite,
	3: migrateV3ToV4 as unknown as (record: never) => Favorite,
	4: migrateV4ToV5 as unknown as (record: never) => Favorite,
	5: migrateV5ToV6 as unknown as (record: never) => Favorite,
};

export function migrateFavorite(
	record:
		| FavoriteV1
		| FavoriteV2
		| FavoriteV3
		| FavoriteV4
		| FavoriteV5
		| Favorite,
): Favorite {
	let current:
		| Favorite
		| FavoriteV1
		| FavoriteV2
		| FavoriteV3
		| FavoriteV4
		| FavoriteV5 = record;
	while (current.schemaVersion < SCHEMA_VERSION) {
		const step = MIGRATIONS[current.schemaVersion];
		if (!step) {
			throw new Error(
				`No migration registered from schemaVersion ${current.schemaVersion}`,
			);
		}
		current = step(current as never);
	}
	return current as Favorite;
}
