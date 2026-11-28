import { describe, expect, it } from "vitest";
import { NEAR_FULL_THRESHOLD } from "@/lib/parse";
import { urgencyBand } from "@/lib/urgency";

describe("urgencyBand", () => {
	it("returns calm when seats remain and the Lowongan is not near full", () => {
		expect(urgencyBand(5, 1)).toBe("calm");
		expect(urgencyBand(3, 0)).toBe("calm");
	});

	it("returns hampir_penuh when only one seat remains", () => {
		expect(urgencyBand(3, 2)).toBe("hampir_penuh");
		expect(urgencyBand(5, 4)).toBe("hampir_penuh");
	});

	it("returns hampir_penuh at the shared near-full threshold (80%)", () => {
		expect(NEAR_FULL_THRESHOLD).toBe(0.8);
		expect(urgencyBand(50, 40)).toBe("hampir_penuh");
	});

	it("returns hampir_penuh above the threshold while seats remain", () => {
		expect(urgencyBand(25, 20)).toBe("hampir_penuh");
		expect(urgencyBand(50, 39)).toBe("calm");
	});

	it("returns lewat_kuota when remaining is zero", () => {
		expect(urgencyBand(5, 5)).toBe("lewat_kuota");
	});

	it("returns lewat_kuota when remaining is negative (over-subscribed)", () => {
		expect(urgencyBand(2, 4)).toBe("lewat_kuota");
		expect(urgencyBand(5, 150)).toBe("lewat_kuota");
	});

	it("returns undefined when Kuota or Pelamar is missing", () => {
		expect(urgencyBand(undefined, 1)).toBeUndefined();
		expect(urgencyBand(5, undefined)).toBeUndefined();
		expect(urgencyBand(undefined, undefined)).toBeUndefined();
	});
});
