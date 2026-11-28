<script lang="ts">
import { onDestroy, tick } from "svelte";
import { HugeiconsIcon } from "@hugeicons/svelte";
import {
	Archive02Icon,
	ArrowDown01Icon,
	Delete02Icon,
	Loading03Icon,
	Note01Icon,
} from "@hugeicons/core-free-icons";
import { formatChangeNotice } from "@/lib/change";
import { Card, CardContent } from "@/lib/components/ui/card";
import { Badge } from "@/lib/components/ui/badge";
import {
	archiveFavorite,
	removeFavorite,
	unarchiveFavorite,
} from "@/lib/storage";
import { resolveDetailUrl } from "@/lib/refresh";
import { favoriteSeats, seatLine, seatPressure } from "@/lib/seats";
import { STAGE_LABEL, STAGE_SELECT_OPTIONS } from "@/lib/stage";
import { setCatatan, setStatusLamar } from "@/lib/storage";
import { terakhirDicek } from "@/lib/time";
import { titleCase } from "@/lib/titlecase";
import type { Favorite, StatusKuota, StatusLamar } from "@/lib/types";
import { cn } from "@/lib/utils";

let {
	favorite,
	view = "aktif",
	refreshing = false,
	onrefresh = () => {},
	ondelete = () => {},
}: {
	favorite: Favorite;

	view?: "aktif" | "arsip";
	refreshing?: boolean;
	onrefresh?: () => void;
	ondelete?: (uuid: string) => void;
} = $props();

let expanded = $state(false);

let catatanDraft = $state("");
let savedFlash = $state(false);
let saveFlashTimer: ReturnType<typeof setTimeout> | undefined;

let catatanFocused = $state(false);

let signalFlash = $state(false);
let signalFlashTimer: ReturnType<typeof setTimeout> | undefined;

let lastLiveKey: string | undefined;
let wasRefreshing = false;

$effect.pre(() => {

	const incoming = favorite.catatan;
	if (catatanFocused) return;
	catatanDraft = incoming;
});

const catatanDirty = $derived(catatanDraft !== favorite.catatan);

function liveFingerprint(fav: Favorite): string {
	const l = fav.liveStatus;
	return [
		l.status,
		l.kuota ?? "",
		l.pelamar ?? "",
		l.batch ?? "",
		l.lastChecked ?? "",
		l.lastError ?? "",
	].join("|");
}

$effect(() => {
	const key = liveFingerprint(favorite);
	if (refreshing) {
		wasRefreshing = true;
		return;
	}
	if (wasRefreshing && lastLiveKey !== undefined && lastLiveKey !== key) {
		signalFlash = true;
		clearTimeout(signalFlashTimer);

		signalFlashTimer = setTimeout(() => {
			signalFlash = false;
		}, 240);
	}
	wasRefreshing = false;
	lastLiveKey = key;
});

async function saveCatatan(): Promise<void> {
	if (catatanDraft === favorite.catatan) return;
	await setCatatan(favorite.uuid, catatanDraft);
	savedFlash = true;
	clearTimeout(saveFlashTimer);
	saveFlashTimer = setTimeout(() => {
		savedFlash = false;
	}, 1500);
}

async function onStatusLamarChange(event: Event): Promise<void> {
	const value = (event.currentTarget as HTMLSelectElement).value;

	const stage = value === "" ? undefined : (value as StatusLamar);
	await setStatusLamar(favorite.uuid, stage);
}

let confirmDelete = $state(false);
let deleteTriggerButton = $state<HTMLButtonElement | null>(null);
let confirmDeleteButton = $state<HTMLButtonElement | null>(null);

async function beginDeleteConfirmation(): Promise<void> {
	confirmDelete = true;
	await tick();
	confirmDeleteButton?.focus();
}

async function cancelDeleteConfirmation(): Promise<void> {
	confirmDelete = false;
	await tick();
	deleteTriggerButton?.focus();
}

$effect.pre(() => {

	favorite.uuid;
	favorite.archivedAt;
	confirmDelete = false;
});

async function onArchive(): Promise<void> {
	await archiveFavorite(favorite.uuid);
}

async function onRestore(): Promise<void> {
	await unarchiveFavorite(favorite.uuid);
}

async function onDeletePermanent(): Promise<void> {
	ondelete(favorite.uuid);
	await removeFavorite(favorite.uuid);
}

const statusLamarValue = $derived(favorite.statusLamar ?? "");
const detailHref = $derived(resolveDetailUrl(favorite.detailUrl));
const stage = $derived(favorite.statusLamar);
const live = $derived(favorite.liveStatus);
const lastCheckedLabel = $derived(terakhirDicek(live.lastChecked));

const refreshFailed = $derived(live.status === "unknown" && !!live.lastError);

const changeNotice = $derived(formatChangeNotice(live));
const hasBeenChecked = $derived(!!live.lastChecked);

const displayTitle = $derived(
	titleCase(favorite.savedSnapshot.title || favorite.uuid),
);
const displayOrganizer = $derived(titleCase(favorite.savedSnapshot.organizer));

const seats = $derived(favoriteSeats(favorite));
const seatsText = $derived(seatLine(seats));
const pressure = $derived(seatPressure(seats));

const SEAT_CLASS: Record<string, string> = {
	none: "text-muted-foreground",
	calm: "text-muted-foreground",
	tight: "font-medium text-foreground",
	full: "font-medium text-foreground",
};

const hasCatatan = $derived(favorite.catatan.trim().length > 0);

const STATUS_LABEL: Record<StatusKuota, string> = {
	belum_penuh: "Kuota belum penuh",
	penuh: "Kuota penuh",
	unknown: "Kuota belum diketahui",
};

const STATUS_CLASS: Record<StatusKuota, string> = {
	belum_penuh: "text-emerald-600",
	penuh: "text-amber-600",
	unknown: "text-muted-foreground",
};

const STAGE_CLASS: Record<StatusLamar, string> = {
	dilamar: "text-primary",
	interview: "text-blue-600",
	diterima: "text-emerald-600",
	ditolak: "text-rose-600",
};

const ACTIVE_STAGES: ReadonlySet<StatusLamar> = new Set([
	"dilamar",
	"interview",
]);

const isActiveStage = $derived(!!stage && ACTIVE_STAGES.has(stage));

const toggleLabel = $derived(
	expanded ? `Tutup detail ${displayTitle}` : `Buka detail ${displayTitle}`,
);

onDestroy(() => {
	clearTimeout(saveFlashTimer);
	clearTimeout(signalFlashTimer);
	if (catatanDraft !== favorite.catatan) {
		void setCatatan(favorite.uuid, catatanDraft);
	}
});

const actionClass =
	"inline-flex min-h-7 min-w-0 max-w-full shrink-0 items-center justify-center gap-1.5 rounded-none border border-border bg-transparent px-2.5 py-1 text-center text-xs font-medium leading-tight text-foreground transition-colors hover:bg-muted outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";

const dangerActionClass =
	"inline-flex min-h-7 min-w-0 max-w-full items-center justify-center gap-1.5 rounded-none border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-center text-xs font-medium leading-tight text-destructive transition-colors hover:bg-destructive/20 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";
</script>

<Card
  class={cn(
	  'gap-0 py-0 border transition-[background-color,border-color] duration-200 ease-out',
	  isActiveStage
		  ? 'border-primary bg-primary/5 ring-primary/40 hover:border-primary'
		  : 'border-border shadow-sm hover:border-foreground/25',
  )}
  data-favorite-uuid={favorite.uuid}
  data-expanded={expanded}
>

  <button
    type="button"
    class="w-full cursor-default rounded-none px-4 py-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    aria-expanded={expanded}
    aria-label={toggleLabel}
    data-favorite-toggle
    onclick={() => (expanded = !expanded)}
  >

    <div class="flex items-start justify-between gap-2">
      <p
        class="min-w-0 flex-1 text-sm font-medium leading-snug text-balance"
        data-favorite-title
      >{displayTitle}</p>
      {#if stage}

        <Badge
          class={cn('mt-px shrink-0', STAGE_CLASS[stage])}
          title="Status Lamar: {STAGE_LABEL[stage]}"
        >
          <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
          {STAGE_LABEL[stage]}
        </Badge>
      {/if}
    </div>

    <p class="mt-0.5 truncate text-xs text-muted-foreground">
      {displayOrganizer}{#if favorite.savedSnapshot.location}<span aria-hidden="true">{' · '}</span>{favorite.savedSnapshot.location}{/if}
    </p>

    <div
      class={cn(
        'mt-1.5 flex min-w-0 items-center gap-1.5 text-xs',
        signalFlash && 'mh-signal-flash',
      )}
      data-signal-strip
    >
      {#if seatsText}
        <span class={cn('min-w-0 flex-1 truncate whitespace-nowrap tabular-nums', SEAT_CLASS[pressure])}>{seatsText}</span>
      {:else}
        <span class="min-w-0 flex-1 truncate text-muted-foreground">Kuota belum diketahui</span>
      {/if}

      <span class="ms-auto flex shrink-0 items-center gap-1 pe-1">
        {#if hasCatatan}
          <HugeiconsIcon
            icon={Note01Icon}
            strokeWidth={2}
            class="size-3.5 text-muted-foreground"
            data-catatan-mark
            aria-label="Punya Catatan"
          />
        {/if}
        {#if hasBeenChecked}
          <Badge
            class={cn(
              'min-w-[8.5rem] justify-center',
              refreshFailed ? 'text-rose-600' : STATUS_CLASS[live.status],
              signalFlash && 'mh-signal-flash',
            )}
            title="Status Kuota: {refreshFailed ? 'Refresh gagal' : STATUS_LABEL[live.status]}"
          >
            <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
            {refreshFailed ? 'Refresh gagal' : STATUS_LABEL[live.status]}
          </Badge>
        {:else}
          <Badge
            class="min-w-[8.5rem] justify-center text-muted-foreground"
            title="Status Kuota: Belum dicek"
          >
            <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
            Belum dicek
          </Badge>
        {/if}
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          strokeWidth={2}
          class={cn(
            'size-3.5 text-muted-foreground transition-transform duration-150 ease-out',
            expanded && '-rotate-180',
          )}
          aria-hidden="true"
        />
      </span>
    </div>
  </button>

  {#if changeNotice}

    {#key changeNotice}
      <p
        class="mh-rise-in px-4 pb-2 text-xs text-amber-700"
        data-change-notice
        role="status"
      >
        {changeNotice}
      </p>
    {/key}
  {/if}

  {#if expanded}
    <CardContent
      class="mh-favorite-tray mh-rise-in space-y-3 border-t border-border/70 px-4 pt-3 pb-2"
      data-favorite-tray
    >

      <label
        class="mh-status-field grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 text-xs"
        data-status-field
      >
        <span class="shrink-0 text-muted-foreground">Status Lamar</span>
        <select
          class="min-w-0 flex-1 rounded-none border-b border-border bg-transparent px-0 py-0.5 text-xs text-foreground outline-none transition-[border-color] hover:border-b-foreground/40 focus-visible:border-b-ring"
          value={statusLamarValue}
          onchange={onStatusLamarChange}
          aria-label="Status Lamar"
        >
          {#each STAGE_SELECT_OPTIONS as [value, label]}
            <option {value}>{label}</option>
          {/each}
        </select>
      </label>

      <div class="min-w-0" data-catatan-field>
        <label
          class="mb-1 block text-xs font-medium text-muted-foreground"
          for="catatan-{favorite.uuid}"
        >Catatan</label>
        <textarea
          id="catatan-{favorite.uuid}"
          class="min-h-10 w-full resize-none rounded-none border-b border-border bg-transparent px-0 py-1 text-xs leading-snug text-foreground outline-none transition-[border-color] placeholder:text-muted-foreground focus-visible:border-b-ring"
          placeholder="Kenapa lowongan ini?"
          rows={2}
          bind:value={catatanDraft}
          onfocus={() => (catatanFocused = true)}
          onblur={() => {
            catatanFocused = false;
            void saveCatatan();
          }}
        ></textarea>
        {#if savedFlash}
          <p class="text-xs text-muted-foreground" role="status" data-catatan-status="saved">Tersimpan</p>
        {:else if catatanDirty}

          <p class="text-xs text-muted-foreground" role="status" data-catatan-status="dirty">Lepas fokus untuk menyimpan</p>
        {/if}
      </div>

      <div class="flex min-w-0 flex-wrap items-center gap-2" data-action-zone>
        {#if view === 'aktif'}
          <button
            type="button"
            class={cn(actionClass, 'min-w-[4.75rem] flex-none whitespace-nowrap')}
            onclick={onrefresh}
            disabled={refreshing}
            aria-label="Segarkan Status Kuota"
            aria-busy={refreshing}
          >
            {#if refreshing}
              <HugeiconsIcon
                icon={Loading03Icon}
                strokeWidth={2}
                class="mh-spin size-3.5 shrink-0"
                aria-hidden="true"
                data-refresh-icon
              />
              <span class="sr-only">Memperbarui…</span>
            {:else}
              Segarkan
            {/if}
          </button>
          <button
            type="button"
            class={actionClass}
            onclick={onArchive}
            aria-label="Arsipkan"
            title="Arsipkan — sembunyikan tanpa menghapus"
            data-archive-button
          >
            <HugeiconsIcon icon={Archive02Icon} strokeWidth={2} class="size-3.5" />
            Arsipkan
          </button>
        {:else if confirmDelete}

          <span class="text-xs text-muted-foreground" data-delete-confirm>Yakin?</span>
          <button
            type="button"
            class={dangerActionClass}
            bind:this={confirmDeleteButton}
            onclick={onDeletePermanent}
            aria-label="Ya, hapus permanen"
            data-confirm-delete
          >
            Ya, hapus
          </button>
          <button
            type="button"
            class={actionClass}
            onclick={cancelDeleteConfirmation}
            aria-label="Batal hapus"
            data-cancel-delete
          >
            Batal
          </button>
        {:else}
          <button
            type="button"
            class={actionClass}
            onclick={onRestore}
            aria-label="Pulihkan ke daftar aktif"
            data-restore-button
          >
            Pulihkan
          </button>
          <button
            type="button"
            class={cn(
              actionClass,
              'border-transparent bg-transparent px-2 text-destructive hover:bg-destructive/10',
            )}
            bind:this={deleteTriggerButton}
            onclick={beginDeleteConfirmation}
            aria-label="Hapus permanen"
            title="Hapus permanen — tidak bisa dikembalikan"
            data-delete-button
          >
            <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} class="size-3.5" />
            Hapus permanen
          </button>
        {/if}
        {#if detailHref}
          <a
            class="inline-flex min-h-7 max-w-full shrink-0 items-center py-1 text-start text-xs font-medium leading-tight text-primary underline-offset-2 hover:underline"
            href={detailHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buka di MagangHub"
          >
            Buka di MagangHub
          </a>
        {/if}
      </div>

      <p class="min-h-8 text-xs text-muted-foreground" data-provenance>
        {#if hasBeenChecked && lastCheckedLabel}
          {lastCheckedLabel}{#if live.batch}<span aria-hidden="true">{' · '}</span>{live.batch}{/if}
        {:else if !seats.empty}
          Kuota &amp; Pelamar saat disimpan — tekan Segarkan untuk angka terkini.
        {:else}
          Belum pernah dicek — tekan Segarkan untuk Kuota &amp; Pelamar.
        {/if}
      </p>
    </CardContent>
  {/if}
</Card>
