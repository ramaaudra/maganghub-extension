import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
	assessDetailMarkup,
	assessListMarkup,
	readHealth,
	reportHealth,
} from "@/lib/health";
import { exportFavorites } from "@/lib/io";
import { listFavorites } from "@/lib/storage";

beforeEach(() => {
	fakeBrowser.reset();
});

function markup(html: string): HTMLElement {
	const root = document.createElement("div");
	root.innerHTML = html;
	return root;
}

const CARD_WITH_FIELDS = `
	<a class="group block h-full" href="/magang-nasional/lowongan/magang-data-analyst-a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d">
		<div class="mh-lowongan-card">
			<h3>Magang Data Analyst</h3>
			<p class="text-sm font-medium text-foreground">PT Data Nusantara</p>
			<span class="flex items-center gap-1.5"><svg class="lucide lucide-map-pin"></svg>Kota Jakarta</span>
		</div>
	</a>`;

describe("assessListMarkup", () => {
	it("reports ok when a card with readable fields is found", () => {
		expect(assessListMarkup(markup(CARD_WITH_FIELDS))).toBe("ok");
	});

	it("reports ok when only one of organizer/location is empty — one blank field is real data, not breakage", () => {

		const noLocation = markup(`
			<a class="group block h-full" href="/magang-nasional/lowongan/magang-data-analyst-a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d">
				<div class="mh-lowongan-card">
					<h3>Magang Data Analyst</h3>
					<p class="text-sm font-medium text-foreground">PT Data Nusantara</p>
				</div>
			</a>`);

		expect(assessListMarkup(noLocation)).toBe("ok");
	});

	it("reports ok when only location is present and organizer is empty — the symmetric case", () => {

		const noOrganizer = markup(`
			<a class="group block h-full" href="/magang-nasional/lowongan/magang-data-analyst-a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d">
				<div class="mh-lowongan-card">
					<h3>Magang Data Analyst</h3>
					<span class="flex items-center gap-1.5"><svg class="lucide lucide-map-pin"></svg>Kota Jakarta</span>
				</div>
			</a>`);

		expect(assessListMarkup(noOrganizer)).toBe("ok");
	});

	it("reports degraded when the card wrapper survives but its inner fields are gone (P1b)", () => {

		const wrapperOnly = markup(`
			<a class="group block h-full" href="/magang-nasional/lowongan/magang-data-analyst-a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d">
				<div class="mh-lowongan-card"><h3>Magang Data Analyst</h3></div>
			</a>`);

		expect(assessListMarkup(wrapperOnly)).toBe("degraded");
	});

	it("reports ok for an empty result list — nothing to inject is not breakage", () => {

		const empty = markup(`
			<section class="grid"></section>
			<p>Tidak ada lowongan yang cocok dengan filter kamu.</p>`);

		expect(assessListMarkup(empty)).toBe("ok");
	});

	it("reports degraded when MagangHub renamed the card class out from under us", () => {

		const renamed = markup(`
			<a class="group block h-full" href="/magang-nasional/lowongan/magang-data-analyst-a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d">
				<div class="vacancy-card-v2"><h3>Magang Data Analyst</h3></div>
			</a>`);

		expect(assessListMarkup(renamed)).toBe("degraded");
	});
});

describe("assessDetailMarkup", () => {

	const detailPage = (inner: string) =>
		markup(
			`<div class="flex flex-col sm:flex-row items-start gap-5">${inner}</div>
			 <div class="space-y-5 order-1 lg:order-2"><button type="button">Lamar Sekarang</button></div>`,
		);

	it("reports ok when title, share cluster, and stage sidebar are all present", () => {
		const detail = detailPage(
			`<div class="flex-1"><h1>Magang Data Analyst</h1></div>
       <div class="flex gap-2 self-start"><button aria-label="Bagikan"></button></div>`,
		);

		expect(assessDetailMarkup(detail)).toBe("ok");
	});

	it("reports degraded when no title anchor is found", () => {
		const detail = detailPage(
			`<div class="flex-1"><div class="headline-v2">Magang Data Analyst</div></div>
       <div class="flex gap-2 self-start"><button aria-label="Bagikan"></button></div>`,
		);

		expect(assessDetailMarkup(detail)).toBe("degraded");
	});

	it("reports degraded when the share cluster the toggle mounts into is gone", () => {

		const detail = detailPage(
			`<div class="flex-1"><h1>Magang Data Analyst</h1></div>`,
		);

		expect(assessDetailMarkup(detail)).toBe("degraded");
	});

	it("reports degraded when the stage-card sidebar is gone (issue #20 / D4)", () => {

		const detail = markup(
			`<div class="flex flex-col sm:flex-row items-start gap-5">
				<div class="flex-1"><h1>Magang Data Analyst</h1></div>
				<div class="flex gap-2 self-start"><button aria-label="Bagikan"></button></div>
			 </div>`,
		);

		expect(assessDetailMarkup(detail)).toBe("degraded");
	});

	it("stays ok when the Lowongan Serupa section is empty", () => {

		const detail = detailPage(
			`<div class="flex-1"><h1>Magang Data Analyst</h1></div>
       <div class="flex gap-2 self-start"><button aria-label="Bagikan"></button></div>`,
		);

		expect(assessDetailMarkup(detail)).toBe("ok");
	});
});

describe("reportHealth / readHealth", () => {
	it("reads back ok before anything has been reported", async () => {
		expect(await readHealth()).toBe("ok");
	});

	it("surfaces a reported degraded signal", async () => {
		await reportHealth("degraded");

		expect(await readHealth()).toBe("degraded");
	});

	it("clears a stale degraded signal once a page injects cleanly again", async () => {

		await reportHealth("degraded");

		await reportHealth("ok");

		expect(await readHealth()).toBe("ok");
	});

	it("keeps the health signal out of the Favorites keyspace", async () => {
		await reportHealth("degraded");

		const stored = await browser.storage.local.get(null);
		const favoriteKeys = Object.keys(stored).filter((k) =>
			k.startsWith("fav:"),
		);
		expect(favoriteKeys).toEqual([]);
	});

	it("is not carried into an export or counted as a Favorite", async () => {

		await reportHealth("degraded");

		expect(await listFavorites()).toEqual([]);
		const file = await exportFavorites();
		expect(file.count).toBe(0);
		expect(file.favorites).toEqual([]);
	});
});
