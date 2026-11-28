import { FILTER_PRESETS_KEY } from "./filter-presets";
import { HEALTH_KEY } from "./health";
import { FAVORITE_KEY_PREFIX } from "./storage";

export function shouldRefreshPopupForStorageKey(key: string): boolean {
	return (
		key.startsWith(FAVORITE_KEY_PREFIX) ||
		key === FILTER_PRESETS_KEY ||
		key === HEALTH_KEY
	);
}
