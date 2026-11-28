import type { StatusLamar } from "./types";

export const STAGE_LABEL: Record<StatusLamar, string> = {
	dilamar: "Dilamar",
	interview: "Interview",
	diterima: "Diterima",
	ditolak: "Ditolak",
};

export function stageLabel(stage: StatusLamar | undefined): string | undefined {
	if (!stage) return undefined;
	return STAGE_LABEL[stage];
}

export const STAGE_SELECT_OPTIONS: ReadonlyArray<
	readonly [value: string, label: string]
> = [
	["", "Belum dilamar"],
	...(Object.keys(STAGE_LABEL) as StatusLamar[]).map(
		(stage) => [stage, STAGE_LABEL[stage]] as const,
	),
];
