import { describe, expect, it } from "vitest";
import {
	ACTIVE_STAGES,
	isActiveStage,
	isTerminalStage,
	STAGE_LABEL,
	stageLabel,
	TERMINAL_STAGES,
} from "../src/lib/stage";
import type { StatusLamar } from "../src/lib/types";

describe("stageLabel", () => {
	it("returns the MagangHub-shaped word for each stage", () => {
		const stages: StatusLamar[] = [
			"dilamar",
			"interview",
			"diterima",
			"ditolak",
		];
		for (const stage of stages) {
			expect(stageLabel(stage)).toBe(STAGE_LABEL[stage]);
		}
	});

	it("returns undefined when no stage is set", () => {
		expect(stageLabel(undefined)).toBeUndefined();
	});
});

describe("active vs terminal stage classification", () => {
	it("partitions every set Status Lamar into active or terminal without overlap", () => {
		const allStages = Object.keys(STAGE_LABEL) as StatusLamar[];
		for (const stage of allStages) {
			const active = isActiveStage(stage);
			const terminal = isTerminalStage(stage);
			expect(active !== terminal).toBe(true);
			expect(ACTIVE_STAGES.has(stage)).toBe(active);
			expect(TERMINAL_STAGES.has(stage)).toBe(terminal);
		}
	});

	it("classifies no stage, Dilamar, Interview, Diterima, and Ditolak consistently", () => {
		expect(isActiveStage(undefined)).toBe(false);
		expect(isTerminalStage(undefined)).toBe(false);

		expect(isActiveStage("dilamar")).toBe(true);
		expect(isTerminalStage("dilamar")).toBe(false);

		expect(isActiveStage("interview")).toBe(true);
		expect(isTerminalStage("interview")).toBe(false);

		expect(isActiveStage("diterima")).toBe(false);
		expect(isTerminalStage("diterima")).toBe(true);

		expect(isActiveStage("ditolak")).toBe(false);
		expect(isTerminalStage("ditolak")).toBe(true);
	});
});
