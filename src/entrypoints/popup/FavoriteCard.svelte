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
	setCatatan,
	setStatusLamar,
	unarchiveFavorite,
} from "@/lib/storage";
import { resolveDetailUrl } from "@/lib/refresh";
import { favoriteSeats, seatLine, seatPressure } from "@/lib/seats";
import {
	isActiveStage as isInProgressStage,
	STAGE_LABEL,
	STAGE_SELECT_OPTIONS,
} from "@/lib/stage";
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
	/** Which list the card is rendered in: "aktif" shows Segarkan + Arsipkan;
	 *  "arsip" shows Pulihkan + Hapus permanen (no refresh — ADR-0010). */
	view?: "aktif" | "arsip";
	refreshing?: boolean;
	onrefresh?: () => void;
	ondelete?: (uuid: string) => void;
} = $props();

// ─── Collapse (readability rebuild) ─────────────────────────────────────────
// The card used to stack six always-visible bands — title, seat strip, change
// notice, Status Lamar select, action row, Catatan — at ~180px each. Two cards
// filled the 360×600 popup, so a shortlist of eight could not be compared
// without scrolling, which is the one thing a shortlist is for.
//
// Now the resting card is three lines of *reading* (title, Penyelenggara,
// seats) and every *control* lives behind one disclosure. Collapsed height is
// ~76px, so ~6 fit in the same viewport. The controls are one click away, not
// gone; the click is cheap because the decision the user is making at rest is
// "which of these do I care about", not "let me edit this one".
let expanded = $state(false);

/** Local editable Catatan draft, seeded from the persisted value and reset
 *  whenever the underlying record changes (e.g. from a cross-tab sync).
 *  $effect.pre (not $state's initializer) so it re-syncs on every change to
 *  `favorite`, not just the first render. */
const CATATAN_AUTOSAVE_MS = 300;
let catatanDraft = $state("");
let savedFlash = $state(false);
let saveFlashTimer: ReturnType<typeof setTimeout> | undefined;
let catatanSaveTimer: ReturnType<typeof setTimeout> | undefined;
/** True only after user input in this textarea until the latest edit revision
 *  finishes saving. Focusing without editing leaves this false so teardown
 *  never overwrites a newer Catatan saved from another popup view. */
let catatanEdited = $state(false);
let catatanRevision = 0;
let lastDispatchedRevision = 0;
let highestSavedRevision = 0;
let catatanWritesInFlight = $state(0);
let lastSyncedCatatan: string | undefined;
let deferredCatatan: string | undefined;
/** One-shot flash when live seats/status land after a refresh the user ran. */
let signalFlash = $state(false);
let signalFlashTimer: ReturnType<typeof setTimeout> | undefined;
// Bookkeeping stays non-reactive so the effect does not re-enter on its own writes.
let lastLiveKey: string | undefined;
let wasRefreshing = false;

$effect.pre(() => {
	// Reseed whenever a genuinely new persisted Catatan arrives, unless this card
	// has an unsaved local user edit or an in-flight write. Comparing against
	// `lastSyncedCatatan` prevents a local state flip (e.g. clearing `catatanEdited`
	// right before `storage.onChanged` echoes back) from clobbering `catatanDraft`,
	// while `deferredCatatan` retains newer storage updates that arrived during an
	// in-flight write so we can catch up once the write settles.
	const incoming = favorite.catatan;
	if (incoming === lastSyncedCatatan) return;
	lastSyncedCatatan = incoming;
	if (catatanEdited || catatanWritesInFlight > 0) {
		deferredCatatan = incoming;
		return;
	}
	deferredCatatan = undefined;
	catatanDraft = incoming;
});

const catatanDirty = $derived(
	catatanEdited &&
		(catatanDraft !== favorite.catatan || catatanWritesInFlight > 0),
);

function onCatatanInput(event: Event): void {
	const nextValue = (event.currentTarget as HTMLTextAreaElement).value;
	catatanDraft = nextValue;
	catatanRevision += 1;
	catatanEdited =
		nextValue !== favorite.catatan || catatanWritesInFlight > 0;
	clearTimeout(catatanSaveTimer);
	if (!catatanEdited) {
		catatanSaveTimer = undefined;
		deferredCatatan = undefined;
		return;
	}
	catatanSaveTimer = setTimeout(() => {
		catatanSaveTimer = undefined;
		void saveCatatan();
	}, CATATAN_AUTOSAVE_MS);
}

$effect(() => {
	const flushOnTeardown = () => {
		void saveCatatan();
	};
	const onVisibilityChange = () => {
		if (document.visibilityState === "hidden") {
			void saveCatatan();
		}
	};
	window.addEventListener("pagehide", flushOnTeardown);
	window.addEventListener("blur", flushOnTeardown);
	document.addEventListener("visibilitychange", onVisibilityChange);
	return () => {
		window.removeEventListener("pagehide", flushOnTeardown);
		window.removeEventListener("blur", flushOnTeardown);
		document.removeEventListener("visibilitychange", onVisibilityChange);
	};
});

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

// Flash seats/status only after a refresh this card was waiting on, and only
// when the live sample actually changed — storage re-reads must not flicker.
$effect(() => {
	const key = liveFingerprint(favorite);
	if (refreshing) {
		wasRefreshing = true;
		return;
	}
	if (wasRefreshing && lastLiveKey !== undefined && lastLiveKey !== key) {
		signalFlash = true;
		clearTimeout(signalFlashTimer);
		// Match .mh-signal-flash hold — brief static wash, not a long paint tween.
		signalFlashTimer = setTimeout(() => {
			signalFlash = false;
		}, 240);
	}
	wasRefreshing = false;
	lastLiveKey = key;
});

async function saveCatatan(): Promise<void> {
	clearTimeout(catatanSaveTimer);
	catatanSaveTimer = undefined;
	if (!catatanEdited) return;
	const revision = catatanRevision;
	const draft = catatanDraft;
	if (draft === favorite.catatan && catatanWritesInFlight === 0) {
		catatanEdited = false;
		deferredCatatan = undefined;
		return;
	}
	if (revision === lastDispatchedRevision) return;
	const uuid = favorite.uuid;
	lastDispatchedRevision = revision;
	deferredCatatan = undefined;
	catatanWritesInFlight += 1;
	try {
		await setCatatan(uuid, draft);
		if (revision > highestSavedRevision) {
			highestSavedRevision = revision;
		}
	} catch (error) {
		if (lastDispatchedRevision === revision) {
			lastDispatchedRevision = 0;
		}
		throw error;
	} finally {
		catatanWritesInFlight -= 1;
		if (
			catatanWritesInFlight === 0 &&
			catatanEdited &&
			highestSavedRevision === catatanRevision
		) {
			catatanEdited = false;
			if (deferredCatatan !== undefined && deferredCatatan !== catatanDraft) {
				catatanDraft = deferredCatatan;
				deferredCatatan = undefined;
				savedFlash = false;
				clearTimeout(saveFlashTimer);
			} else {
				deferredCatatan = undefined;
				savedFlash = true;
				clearTimeout(saveFlashTimer);
				saveFlashTimer = setTimeout(() => {
					savedFlash = false;
				}, 1500);
			}
		}
	}
}

async function onStatusLamarChange(event: Event): Promise<void> {
	const value = (event.currentTarget as HTMLSelectElement).value;
	// "" = "Belum dilamar" → clear the stage back to no stage.
	const stage = value === "" ? undefined : (value as StatusLamar);
	await setStatusLamar(favorite.uuid, stage);
}

// ─── Archive / restore / delete (ADR-0010) ──────────────────────────────────
// Archive is a soft-hide: the record stays, the star on MagangHub stays filled,
// and storage.onChanged re-renders the popup so the card leaves the Aktif list.
// Restore returns it to Aktif and resets changedAt (see unarchiveFavorite).
// Delete is the one irreversible action here, so it is guarded by an inline
// confirm that the user must click again — no modal, no window.confirm, stays
// in the card's visual context.

/** Inline confirm state for "Hapus permanen". `true` swaps the action row for a
 *  "Yakin? [Ya, hapus] [Batal]" prompt. Reset on any storage sync that changes
 *  the underlying record, so a cross-tab write never leaves a stale confirm. */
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
	// Track the underlying record so a cross-tab sync (storage.onChanged → new
	// `favorite` prop) resets a dangling confirm. Reading `favorite.uuid` and
	// `favorite.archivedAt` ties the reset to identity + archive state.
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

/** The popup's Status Lamar select reads/writes "" for the "no stage" option,
 *  so the select's value stays a plain string while the persisted field is a
 *  StatusLamar | undefined. */
const statusLamarValue = $derived(favorite.statusLamar ?? "");
const detailHref = $derived(resolveDetailUrl(favorite.detailUrl));
const stage = $derived(favorite.statusLamar);
const live = $derived(favorite.liveStatus);
const lastCheckedLabel = $derived(terakhirDicek(live.lastChecked));
// A failed refresh: status unknown AND we have a lastError recorded.
const refreshFailed = $derived(live.status === "unknown" && !!live.lastError);
// B1: one-line change notice when kuota/pelamar/status moved since last sample.
const changeNotice = $derived(formatChangeNotice(live));
const hasBeenChecked = $derived(!!live.lastChecked);

/** Display title/Penyelenggara: all-caps source strings are title-cased for
 *  readability. `savedSnapshot` itself is untouched (ADR-0002) and search still
 *  matches the raw text — this is a view repair only. */
const displayTitle = $derived(
	titleCase(favorite.savedSnapshot.title || favorite.uuid),
);
const displayOrganizer = $derived(titleCase(favorite.savedSnapshot.organizer));

/** Seats — live once refreshed, snapshot while cold. One line, one provenance. */
const seats = $derived(favoriteSeats(favorite));
const seatsText = $derived(seatLine(seats));
const pressure = $derived(seatPressure(seats));

/** Weight follows pressure: a Lowongan near its quota reads darker than one
 *  with room. Colour is not the carrier — the Status Kuota chip owns that —
 *  so this stays inside the ink palette. */
const SEAT_CLASS: Record<string, string> = {
	none: "text-muted-foreground",
	calm: "text-muted-foreground",
	tight: "font-medium text-foreground",
	full: "font-medium text-foreground",
};

/** Catatan presence is a resting-state signal: the note itself is behind the
 *  disclosure, but *that there is one* belongs on the collapsed row. */
const hasCatatan = $derived(favorite.catatan.trim().length > 0);

const STATUS_LABEL: Record<StatusKuota, string> = {
	belum_penuh: "Kuota belum penuh",
	penuh: "Kuota penuh",
	unknown: "Kuota belum diketahui",
};

/** Sera Badge is an uppercase text label with no fill; colour carries the
 *  semantic. A tiny leading dot makes the colour legible at 10px without
 *  reintroducing the pill shape the preset deliberately removes. */
const STATUS_CLASS: Record<StatusKuota, string> = {
	belum_penuh: "text-emerald-600",
	penuh: "text-amber-600",
	unknown: "text-muted-foreground",
};

/** Colour per stage (D2/D7). Words come from `STAGE_LABEL` in stage.ts so the
 *  on-card chip (A2) stays in lockstep. No stage → no chip. */

const STAGE_CLASS: Record<StatusLamar, string> = {
	dilamar: "text-primary",
	interview: "text-blue-600",
	diterima: "text-emerald-600",
	ditolak: "text-rose-600",
};

const isActiveStage = $derived(isInProgressStage(stage));

/** Accessible name for the disclosure — the title alone is ambiguous when a
 *  screen reader lands on N of these in a row. */
const toggleLabel = $derived(
	expanded ? `Tutup detail ${displayTitle}` : `Buka detail ${displayTitle}`,
);

onDestroy(() => {
	clearTimeout(saveFlashTimer);
	clearTimeout(signalFlashTimer);
	clearTimeout(catatanSaveTimer);
	void saveCatatan();
});

/** Shared action-button classes — one vocabulary for every control in the
 *  expanded tray (DESIGN.md: outline only, sharp, 12px label). */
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
  <!--
    The whole resting card is the disclosure control. A 360px row with a
    separate 24px chevron target wastes the width and invites mis-clicks; the
    row itself is the affordance, and the chevron is its state readout.

    Hover feedback lives on the Card's hairline (hover:border-foreground/25)
    instead of a row fill — the box IS the unit (Cards line language), so the
    box edge darkens rather than the row washing to Field.

    Focus ring is solid `ring-ring`, not `ring-ring/30`: at 30% alpha Field Blue
    composites to 1.58:1 against the card — under the 3:1 WCAG 2.4.11 floor for
    a non-text focus indicator. At full opacity it is 5.85:1.
  -->
  <button
    type="button"
    class="w-full cursor-default rounded-none px-4 py-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    aria-expanded={expanded}
    aria-label={toggleLabel}
    data-favorite-toggle
    onclick={() => (expanded = !expanded)}
  >
    <!-- Line 1: title + stage. Stage rides the title line because it is the
         user's own annotation and belongs with the thing it annotates. -->
    <div class="flex items-start justify-between gap-2">
      <p
        class="min-w-0 flex-1 text-sm font-medium leading-snug text-balance"
        data-favorite-title
      >{displayTitle}</p>
      {#if stage}
        <Badge
          class={cn('mt-px shrink-0', STAGE_CLASS[stage])}
          aria-label="Status Lamar: {STAGE_LABEL[stage]}"
          title="Status Lamar: {STAGE_LABEL[stage]}"
          data-stage-badge={stage}
        >
          <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
          {STAGE_LABEL[stage]}
        </Badge>
      {/if}
    </div>

    <!-- Line 2: Penyelenggara · Lokasi — context, one line, truncated.
         The separator is an expression, not literal markup: Svelte trims the
         whitespace around a text node between tags, which rendered it as
         "Koesnadi·Bondowoso" with the words jammed against the dot. -->
    <p class="mt-0.5 truncate text-xs text-muted-foreground">
      {displayOrganizer}{#if favorite.savedSnapshot.location}<span aria-hidden="true">{' · '}</span>{favorite.savedSnapshot.location}{/if}
    </p>

    <!-- Line 3: the decision line — seats, status, disclosure. Provenance is
         NOT here: the Status Kuota chip already distinguishes a checked
         reading from an unchecked one, and the expanded tray states it in
         words. Repeating "saat disimpan" beside a chip reading "Belum dicek"
         said the same thing twice and wrapped the seat count onto a second
         line, which made cards uneven in height. -->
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
    <!-- Outside the disclosure: a seat that moved since last check is news the
         user must not have to open the card to see. -->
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
      <!-- Keep the label and control on shared columns. The select gets all
           remaining inline space and can wrap to its own row at the tray's
           narrowest supported width. -->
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
          value={catatanDraft}
          oninput={onCatatanInput}
          onblur={() => {
            void saveCatatan();
          }}
        ></textarea>
        {#if savedFlash && !catatanDirty}
          <p class="text-xs text-muted-foreground" role="status" data-catatan-status="saved">Tersimpan</p>
        {:else if catatanDirty}
          <p class="text-xs text-muted-foreground" role="status" data-catatan-status="dirty">Menyimpan otomatis…</p>
        {/if}
      </div>

      <!-- Actions — composition depends on the list the card is in (ADR-0010):
           • aktif: [Segarkan] [Arsipkan] ……… [Buka di MagangHub]
           • arsip: [Pulihkan] [Hapus permanen] ……… [Buka di MagangHub]
           Arsip cards have no Segarkan (archived records are skipped by refresh).
           "Hapus permanen" is irreversible, so it is guarded by an inline
           confirm that replaces the row with "Yakin? [Ya, hapus] [Batal]". -->
      <!-- Keep every action in one flow. The official link remains a text link
           per DESIGN.md; flex-wrap keeps it beside the buttons when the card
           has room and moves it to the next line only when the content breaks. -->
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
          <!-- Inline confirm: the destructive action swaps the row for a
               two-button prompt in the card's own context. -->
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

      <!-- Provenance last: it explains the numbers above, so it reads after
           them, in the quietest voice on the card. On a cold Favorite this is
           where "saat disimpan" is stated in full — the resting row leaves it
           to the "Belum dicek" chip rather than repeating it in two places. -->
      <!-- Reserve the cold reading's two-line height. After a successful
           refresh the provenance becomes shorter; keeping this box stable
           prevents the expanded card and the popup footer from jumping. -->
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
