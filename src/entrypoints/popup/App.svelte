<script lang="ts">
import {
	Archive02Icon,
	ArrowDown01Icon,
	Coffee02Icon,
	Loading03Icon,
	Search01Icon,
	StarIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/svelte";
import { onDestroy, tick } from "svelte";
import { markPopupOpened, syncToolbarBadge } from "@/lib/badge";
import { Alert, AlertDescription, AlertTitle } from "@/lib/components/ui/alert";
import { Button } from "@/lib/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/lib/components/ui/collapsible";
import { Input } from "@/lib/components/ui/input";
import { type SortKey, searchFavorites, sortFavorites } from "@/lib/filter";
import {
	listFilterPresets,
	type SavedFilterPreset,
} from "@/lib/filter-presets";
import {
	type GroupedItem,
	groupFavorites,
	shouldGroup,
	summaryText,
} from "@/lib/group";
import { type HealthStatus, readHealth } from "@/lib/health";
import { type ExportFile, exportFavorites, importFavorites } from "@/lib/io";
import { shouldRefreshPopupForStorageKey } from "@/lib/popup-state";
import type { RefreshRequest, RefreshResponse } from "@/lib/refresh";
import { STAGE_LABEL } from "@/lib/stage";
import { listFavorites } from "@/lib/storage";
import type { Favorite, StatusLamar } from "@/lib/types";
import { cn } from "@/lib/utils";
import EmptyState from "./EmptyState.svelte";
import FavoriteCard from "./FavoriteCard.svelte";
import FilterTab from "./FilterTab.svelte";

let favorites = $state<Favorite[]>([]);
let presets = $state<SavedFilterPreset[]>([]);
let loading = $state(true);

let refreshing = $state<Set<string>>(new Set());
let refreshingAll = $state(false);

let importMsg = $state<{ kind: "ok" | "warn"; text: string } | null>(null);
let importTimer: ReturnType<typeof setTimeout> | undefined;

let fileInput: HTMLInputElement | null = null;

let pendingDeleteFocusIndex: number | null = null;

let health = $state<HealthStatus>("ok");

async function refresh(markOpened = false): Promise<void> {
	[favorites, presets, health] = await Promise.all([
		listFavorites(),
		listFilterPresets(),
		readHealth(),
	]);
	loading = false;
	if (pendingDeleteFocusIndex !== null) {
		const targetIndex = pendingDeleteFocusIndex;
		pendingDeleteFocusIndex = null;
		await tick();
		const toggles = document.querySelectorAll<HTMLButtonElement>(
			"[data-favorite-toggle]",
		);
		const next = toggles[Math.min(targetIndex, toggles.length - 1)];
		(
			next ?? document.querySelector<HTMLInputElement>("[data-favorite-search]")
		)?.focus();
	}

	if (markOpened) await markPopupOpened();
	await syncToolbarBadge([], undefined);
}

function prepareDeleteFocus(uuid: string): void {
	const index = visible.findIndex((favorite) => favorite.uuid === uuid);
	pendingDeleteFocusIndex = Math.max(index, 0);
}

function onChanged(changes: Record<string, unknown>, areaName: string): void {
	if (areaName !== "local") return;
	if (Object.keys(changes).some(shouldRefreshPopupForStorageKey)) {
		void refresh();
	}
}

$effect(() => {
	void (async () => {

		const stored = await browser.storage.session.get(sortStorageKey("aktif"));
		const key = stored[sortStorageKey("aktif")] as SortKey | undefined;
		if (key) sortKey = key;
		void refresh(true);
	})();
	browser.storage.onChanged.addListener(onChanged);
	return () => browser.storage.onChanged.removeListener(onChanged);
});

async function refreshOne(fav: Favorite): Promise<void> {
	if (refreshing.has(fav.uuid) || refreshingAll) return;
	const next = new Set(refreshing);
	next.add(fav.uuid);
	refreshing = next;
	try {
		const request: RefreshRequest = {
			type: "refresh",
			uuid: fav.uuid,
			detailUrl: fav.detailUrl,
		};
		(await browser.runtime.sendMessage(request)) as RefreshResponse;
		await refresh();
	} finally {
		const done = new Set(refreshing);
		done.delete(fav.uuid);
		refreshing = done;
	}
}

async function refreshAll(): Promise<void> {
	if (refreshingAll || favorites.length === 0) return;
	refreshingAll = true;
	try {
		const request: RefreshRequest = { type: "refreshAll" };
		(await browser.runtime.sendMessage(request)) as RefreshResponse;
		await refresh();
	} finally {
		refreshingAll = false;
	}
}

let query = $state("");
let sortKey = $state<SortKey>("savedAt");

let stageFilter = $state<"" | StatusLamar>("");

const STAGE_FILTER_OPTIONS: ReadonlyArray<
	readonly [value: string, label: string]
> = [
	["", "Semua tahap"],
	...(Object.keys(STAGE_LABEL) as StatusLamar[]).map(
		(stage) => [stage, STAGE_LABEL[stage]] as const,
	),
];

function sortStorageKey(tab: "aktif" | "arsip"): string {
	return `ui:sortKey:${tab}`;
}

function persistSortKey(tab: "aktif" | "arsip", key: SortKey): void {
	void browser.storage.session.set({ [sortStorageKey(tab)]: key });
}

function onSortChange(event: Event): void {
	sortKey = (event.currentTarget as HTMLSelectElement).value as SortKey;
	if (tab === "aktif" || tab === "arsip") {
		persistSortKey(tab, sortKey);
	}
}

function onStageFilterChange(event: Event): void {
	const value = (event.currentTarget as HTMLSelectElement).value;
	stageFilter = value === "" ? "" : (value as StatusLamar);
}

type PopupTab = "aktif" | "arsip" | "filter";
const TAB_ORDER: readonly PopupTab[] = ["aktif", "arsip", "filter"];

let tab = $state<PopupTab>("aktif");
const activeFavorites = $derived(
	favorites.filter((f) => f.archivedAt === null),
);
const archivedFavorites = $derived(
	favorites.filter((f) => f.archivedAt !== null),
);
const archivedCount = $derived(archivedFavorites.length);
const presetCount = $derived(presets.length);
const tabFavorites = $derived(
	tab === "aktif" ? activeFavorites : archivedFavorites,
);

const refreshDisabled = $derived(refreshingAll || activeFavorites.length === 0);

async function selectTab(next: PopupTab): Promise<void> {
	tab = next;
	if (next === "filter") return;
	const stored = await browser.storage.session.get(sortStorageKey(next));
	const key = stored[sortStorageKey(next)] as SortKey | undefined;
	if (key) {

		sortKey = key === "archivedAt" && next === "aktif" ? "savedAt" : key;
	} else {
		sortKey = next === "arsip" ? "archivedAt" : "savedAt";
	}
}

function onTabKeydown(event: KeyboardEvent): void {
	const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
	if (!keys.includes(event.key)) return;
	event.preventDefault();
	const currentIndex = TAB_ORDER.indexOf(tab);
	const next: PopupTab =
		event.key === "Home"
			? TAB_ORDER[0]
			: event.key === "End"
				? TAB_ORDER[TAB_ORDER.length - 1]
				: event.key === "ArrowLeft"
					? TAB_ORDER[(currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length]
					: TAB_ORDER[(currentIndex + 1) % TAB_ORDER.length];
	void selectTab(next);

	queueMicrotask(() => {
		const el = document.querySelector<HTMLButtonElement>(
			`[data-tab="${next}"]`,
		);
		el?.focus();
	});
}

const tabStageFiltered = $derived(
	stageFilter === ""
		? tabFavorites
		: tabFavorites.filter((f) => f.statusLamar === stageFilter),
);

const visible = $derived(
	sortFavorites(searchFavorites(tabStageFiltered, query), sortKey),
);

const groups = $derived<GroupedItem[]>(
	shouldGroup(sortKey)
		? groupFavorites(visible)
		: visible.map((favorite) => ({ kind: "solo", favorite })),
);

let collapsed = $state<Set<string>>(new Set());

function toggleGroup(organizer: string): void {

	const next = new Set(collapsed);
	if (next.has(organizer)) next.delete(organizer);
	else next.add(organizer);
	collapsed = next;
}

function isCollapsed(organizer: string): boolean {
	return collapsed.has(organizer);
}

const noMatches = $derived(tabFavorites.length > 0 && visible.length === 0);

const sortIsCustom = $derived(
	sortKey !== (tab === "arsip" ? "archivedAt" : "savedAt"),
);

const tabEmpty = $derived(tabFavorites.length === 0);

const uncheckedVisible = $derived(
	tab === "aktif" ? visible.filter((f) => !f.liveStatus.lastChecked).length : 0,
);

async function onExport(): Promise<void> {
	const file = await exportFavorites();
	const blob = new Blob([JSON.stringify(file, null, 2)], {
		type: "application/json",
	});
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
	a.download = `maganghub-favorit-${stamp}.json`;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

async function onImportFile(event: Event): Promise<void> {
	const input = event.currentTarget as HTMLInputElement;
	const file = input.files?.[0];

	input.value = "";
	if (!file) return;
	try {
		const text = await file.text();
		const parsed = JSON.parse(text) as ExportFile;
		const result = await importFavorites(parsed);
		void refresh();
		const warn = result.warnings.length > 0;
		importMsg = {
			kind: warn ? "warn" : "ok",
			text: warn
				? result.warnings.join(" ")
				: `Berhasil mengimpor ${result.imported} favorit.`,
		};
	} catch (err) {
		importMsg = {
			kind: "warn",
			text: `Impor gagal: ${String(err instanceof Error ? err.message : err)}`,
		};
	} finally {
		clearTimeout(importTimer);
		importTimer = setTimeout(() => (importMsg = null), 6000);
	}
}

onDestroy(() => {
	clearTimeout(importTimer);
});

const controlClass =
	"h-8 rounded-none border border-border bg-muted px-2.5 text-xs md:text-xs text-foreground outline-none transition-[border-color] hover:border-foreground/30 focus-visible:border-ring";

const sortSelectClass =
	"min-w-0 max-w-full rounded-none border-0 border-b-2 border-transparent bg-transparent py-1 pl-0.5 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:border-b-ring focus-visible:text-foreground"; // impeccable-disable-line border-accent-on-rounded: --radius is 0rem system-wide (DESIGN.md "Sharp-Everywhere"), so there is no corner for this underline to clash with.

function tabClass(selected: boolean): string {
	return cn(
		// impeccable-disable-next-line border-accent-on-rounded: --radius is 0rem system-wide (DESIGN.md "Sharp-Everywhere"), so this 2px underline has no corner to clash with — it is a tab indicator, not a card edge.

		"rounded-none border-b-2 px-2 py-1.5 -mb-px text-xs transition-colors",
		selected
			? "border-primary font-medium text-foreground"
			: "border-transparent text-muted-foreground hover:text-foreground",
	);
}
</script>

<header class="border-b px-4 pt-3 pb-2">

  <div class="flex min-h-7 flex-wrap items-center justify-between gap-2">

    <div class="flex min-w-0 items-center gap-2">
      <img
        src="/icon/route.svg"
        width="24"
        height="24"
        class="size-6 shrink-0"
        alt=""
        aria-hidden="true"
        data-brand-icon
      />
      <h1 class="font-heading text-base font-semibold tracking-normal">SakuMagang</h1>
    </div>
    {#if tab === 'aktif'}
      <Button
        variant="outline"
        size="xs"
        class="min-w-[8.5rem] max-w-full justify-center"
        onclick={refreshAll}
        disabled={refreshDisabled}
        aria-busy={refreshingAll}
      >
        {#if refreshingAll}
          <HugeiconsIcon
            icon={Loading03Icon}
            strokeWidth={2}
            class="mh-spin size-3.5 shrink-0"
            aria-hidden="true"
            data-refresh-icon
          />
        {/if}
        {refreshingAll ? 'Memperbarui…' : 'Segarkan semua'}
      </Button>
    {/if}
  </div>

  <div
    class="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-0.5"
    role="tablist"
    aria-label="Navigasi SakuMagang"
  >

    <button
      type="button"
      role="tab"
      id="tab-aktif"
      aria-selected={tab === 'aktif'}
      aria-controls="panel-favorit"
      tabindex={tab === 'aktif' ? 0 : -1}
      class={tabClass(tab === 'aktif')}
      onclick={() => selectTab('aktif')}
      onkeydown={onTabKeydown}
      data-tab="aktif"
    >
      Aktif
    </button>
    <button
      type="button"
      role="tab"
      id="tab-arsip"
      aria-selected={tab === 'arsip'}
      aria-controls="panel-favorit"
      tabindex={tab === 'arsip' ? 0 : -1}
      class={tabClass(tab === 'arsip')}
      onclick={() => selectTab('arsip')}
      onkeydown={onTabKeydown}
      data-tab="arsip"
    >
      Arsip{#if archivedCount > 0} <span class="tabular-nums">({archivedCount})</span>{/if}
    </button>
    <button
      type="button"
      role="tab"
      id="tab-filter"
      aria-selected={tab === 'filter'}
      aria-controls="panel-favorit"
      tabindex={tab === 'filter' ? 0 : -1}
      class={tabClass(tab === 'filter')}
      onclick={() => selectTab('filter')}
      onkeydown={onTabKeydown}
      data-tab="filter"
    >
      Filter{#if presetCount > 0} <span class="tabular-nums">({presetCount})</span>{/if}
    </button>
  </div>

  {#if tab !== 'filter'}

    <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <select
        class={cn(sortSelectClass, sortIsCustom && 'text-foreground')}
        aria-label="Urutkan"
        value={sortKey}
        onchange={onSortChange}
      >
        {#if tab === 'arsip'}
        <option value="archivedAt" >Terbaru diarsip</option>
        {/if}
        <option value="savedAt">Terbaru disimpan</option>
        <option value="stageSeats">Urgensi</option>
        <option value="organizer">Penyelenggara</option>
        <option value="location">Lokasi</option>
      </select>

      <select
        class={cn(sortSelectClass, stageFilter !== '' && 'text-foreground')}
        aria-label="Tahap"
        value={stageFilter}
        onchange={onStageFilterChange}
      >
        {#each STAGE_FILTER_OPTIONS as [value, label]}
          <option value={value}>{label}</option>
        {/each}
      </select>
    </div>

    <Input
      type="search"
      class={controlClass + ' mt-1.5 min-w-0 w-full'}
      placeholder="Cari favorit..."
      aria-label="Cari favorit"
      data-favorite-search
      bind:value={query}
    />
  {/if}

  {#if health === 'degraded'}
    <div class="mh-rise-in mt-2">
      <Alert role="status">
        <AlertTitle>Extension mungkin butuh update</AlertTitle>
        <AlertDescription>Tampilan MagangHub berubah — data favorit kamu tetap aman.</AlertDescription>
      </Alert>
    </div>
  {/if}

  {#if importMsg}
    <div class="mh-rise-in mt-2">
      <Alert role="status" variant={importMsg.kind === 'warn' ? 'destructive' : 'default'}>
        <AlertDescription>{importMsg.text}</AlertDescription>
      </Alert>
    </div>
  {/if}
</header>

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<main
  class="space-y-2.5 p-3"
  id="panel-favorit"
  role="tabpanel"
  aria-labelledby={tab === 'aktif' ? 'tab-aktif' : tab === 'arsip' ? 'tab-arsip' : 'tab-filter'}
>

  {#if uncheckedVisible > 0 && !loading && !noMatches}
    <p class="text-xs text-muted-foreground" role="status" data-unchecked-coach>
      <span class="tabular-nums">{uncheckedVisible}</span> favorit belum dicek Status Kuota.
    </p>
  {/if}

  {#if loading}
    <div class="space-y-2.5" aria-hidden="true">
      <div class="h-[76px] rounded-none bg-muted"></div>
      <div class="h-[76px] rounded-none bg-muted"></div>
      <div class="h-[76px] rounded-none bg-muted/60"></div>
    </div>
  {:else if tab === 'filter'}
    <FilterTab {presets} onChanged={() => refresh()} />
  {:else if tabEmpty}

    {#if tab === 'aktif'}
      {#if archivedCount > 0}

        <EmptyState
          icon={Archive02Icon}
          title="Tidak ada favorit aktif"
          description="Semua favorit kamu sudah diarsip. Lihat tab Arsip untuk memulihkannya."
        />
      {:else}
        <EmptyState
          icon={StarIcon}
          title="Belum ada favorit"
          description="Bintangi Lowongan di MagangHub untuk menyimpannya di sini."
        />
      {/if}
    {:else}
      <EmptyState
        icon={Archive02Icon}
        title="Belum ada arsip"
        description="Favorit yang kamu arsipkan tampil di sini, tanpa terhapus."
      />
    {/if}
  {:else if noMatches}

    <EmptyState
      icon={Search01Icon}
      title="Tidak ada favorit yang cocok"
      description="Coba kata kunci lain atau ubah filter."
    />
  {:else}
    {#each groups as item (item.kind === "group" ? `group:${item.organizer}` : `solo:${item.favorite.uuid}`)}
      {#if item.kind === "solo"}
        <FavoriteCard
          favorite={item.favorite}
          view={tab}
          refreshing={refreshing.has(item.favorite.uuid) || refreshingAll}
          onrefresh={() => refreshOne(item.favorite)}
          ondelete={prepareDeleteFocus}
        />
      {:else}

        <section class="mh-group" data-group-organizer={item.organizer}>
          <button
            type="button"
            class="flex w-full items-center gap-2 rounded-none px-1 py-2 text-left"
            aria-expanded={!isCollapsed(item.organizer)}
            data-group-toggle
            onclick={() => toggleGroup(item.organizer)}
          >

            <HugeiconsIcon
              icon={ArrowDown01Icon}
              strokeWidth={2}
              class={cn(
                'size-3.5 shrink-0 self-center text-muted-foreground transition-transform duration-150 ease-out',
                !isCollapsed(item.organizer) && '-rotate-180',
              )}
              aria-hidden="true"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-semibold">{item.organizer}</span>
            </span>
            <span class="shrink-0 truncate text-xs text-muted-foreground" data-group-summary>{summaryText(item.summary) || `${item.favorites.length} favorit`}</span>
          </button>
          {#if !isCollapsed(item.organizer)}
            <div class="mt-2 space-y-2.5">
              {#each item.favorites as fav (fav.uuid)}
                <FavoriteCard
                  favorite={fav}
                  view={tab}
                  refreshing={refreshing.has(fav.uuid) || refreshingAll}
                  onrefresh={() => refreshOne(fav)}
                  ondelete={prepareDeleteFocus}
                />
              {/each}
            </div>
          {/if}
        </section>
      {/if}
    {/each}
  {/if}
</main>

<footer class="min-w-0 border-t px-4 py-2.5">

  <Collapsible class="min-w-0 w-full">
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="xs"
        class="max-w-full"
        onclick={onExport}
        disabled={favorites.length === 0}
        title="Unduh cadangan JSON favorit di browser ini"
      >
        Ekspor cadangan
      </Button>
      <Button
        variant="outline"
        size="xs"
        class="max-w-full"
        onclick={() => fileInput?.click()}
        title="Pulihkan favorit dari file JSON cadangan"
      >
        Impor
      </Button>
      <input
        bind:this={fileInput}
        type="file"
        accept="application/json,.json"
        class="sr-only"
        tabindex="-1"
        aria-label="Impor file favorit"
        onchange={onImportFile}
      />
    </div>

    <CollapsibleTrigger class="mt-1 flex min-h-7 w-full min-w-0 items-center justify-start text-start text-xs font-medium text-primary underline underline-offset-2 hover:decoration-primary/40">
      Kenapa SakuMagang tidak minta password?
    </CollapsibleTrigger>
    <CollapsibleContent>
      <p class="mt-2 text-xs leading-relaxed text-muted-foreground">
        Agar akun SiapKerja tetap aman, login dan melamar tetap dilakukan
        langsung di situs resmi MagangHub. SakuMagang tidak pernah meminta atau
        melihat password kamu.
      </p>
      <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        Favorite, Catatan, dan Status Lamar hanya disimpan di browser perangkat
        ini dan tidak dikirim ke mana pun.
      </p>
      <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        SakuMagang dibuat secara independen, bukan produk resmi MagangHub.
      </p>
    </CollapsibleContent>
  </Collapsible>

  <div class="mt-1.5 flex min-w-0 items-center justify-between gap-2">
    <a
      class="shrink-0 text-xs leading-snug text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      href="https://ramaaudra.vercel.app"
      target="_blank"
      rel="noopener noreferrer"
      data-creator-link
    >
      Created by @ramaaudra
    </a>
    <a
      class="inline-flex shrink-0 items-center gap-1 text-xs leading-snug text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      href="https://trakteer.id/rama%20audra"
      target="_blank"
      rel="noopener noreferrer"
      title="Traktir kopi di Trakteer"
      data-support-link
    >
      <HugeiconsIcon
        icon={Coffee02Icon}
        strokeWidth={2}
        class="size-3.5 shrink-0"
        aria-hidden="true"
      />
      <span>Traktir kopi</span>
    </a>
  </div>
</footer>
