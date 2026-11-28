export function composeStarTitle(
	label: string,
	catatan: string | undefined,
): string {
	return catatan ? `${label} — ${catatan}` : label;
}
