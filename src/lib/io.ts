

import type {
	FavoriteV1,
	FavoriteV2,
	FavoriteV3,
	FavoriteV4,
	FavoriteV5,
} from "./migrations";
import { migrateFavorite } from "./migrations";
import { resolveDetailUrl } from "./refresh";
import { getFavorite, listFavorites, setFavorite } from "./storage";
import type { Favorite } from "./types";
import { SCHEMA_VERSION } from "./types";

export interface ExportFile {

	schemaVersion: number;

	exportedAt: string;

	count: number;

	favorites: Array<
		Favorite | FavoriteV1 | FavoriteV2 | FavoriteV3 | FavoriteV4 | FavoriteV5
	>;
}

export interface ImportResult {

	imported: number;

	warnings: string[];
}

export async function exportFavorites(): Promise<ExportFile> {
	const favorites = await listFavorites();
	return {
		schemaVersion: SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		count: favorites.length,
		favorites,
	};
}

export async function importFavorites(file: ExportFile): Promise<ImportResult> {
	const warnings: string[] = [];

	if (typeof file.count === "number" && file.count !== file.favorites.length) {
		warnings.push(
			`Jumlah favorit di file (${file.count}) tidak cocok dengan isinya (${file.favorites.length}). Mengimpor yang ada.`,
		);
	}

	if (file.schemaVersion > SCHEMA_VERSION) {
		return {
			imported: 0,
			warnings: [
				`File berasal dari skema yang lebih baru (v${file.schemaVersion}) ` +
					`daripada extension ini (v${SCHEMA_VERSION}). ` +
					`Perbarui extension lalu impor ulang.`,
			],
		};
	}

	let imported = 0;
	for (const raw of file.favorites) {
		try {
			const migrated = migrateFavorite(raw);
			if (!resolveDetailUrl(migrated.detailUrl)) {
				warnings.push(
					"Lewati satu favorit dengan tautan yang bukan berasal dari MagangHub.",
				);
				continue;
			}
			const local = await getFavorite(migrated.uuid);

			if (!local) {

				await setFavorite(migrated);
				imported += 1;
				continue;
			}

			const fillCatatan = local.catatan === "" && migrated.catatan !== "";
			const fillStatusLamar =
				local.statusLamar === undefined && migrated.statusLamar !== undefined;
			const fillArchivedAt =
				local.archivedAt === null && migrated.archivedAt !== null;
			if (fillCatatan || fillStatusLamar || fillArchivedAt) {
				await setFavorite({
					...local,
					catatan: fillCatatan ? migrated.catatan : local.catatan,
					statusLamar: fillStatusLamar
						? migrated.statusLamar
						: local.statusLamar,
					archivedAt: fillArchivedAt ? migrated.archivedAt : local.archivedAt,
				});
				imported += 1;
			}
		} catch (err) {
			warnings.push(
				`Lewati satu favorit yang rusak: ${String(err instanceof Error ? err.message : err)}`,
			);
		}
	}

	return { imported, warnings };
}
