<script lang="ts">
import { FilterIcon } from "@hugeicons/core-free-icons";
import { onDestroy, tick } from "svelte";
import {
	deleteFilterPreset,
	isMagangHubUrl,
	MAGANGHUB_LOWONGAN_URL,
	makeUniqueDefaultPresetName,
	type NormalizedLowonganFilter,
	normalizeLowonganFilterUrl,
	type SavedFilterPreset,
	saveFilterPreset,
	updateFilterPresetUrl,
} from "@/lib/filter-presets";
import { cn } from "@/lib/utils";
import { type ActiveWebpageTab, resolveActiveWebpageTab } from "./active-tab";
import EmptyState from "./EmptyState.svelte";
import FilterPresetCard from "./FilterPresetCard.svelte";

let {
	presets,
	onChanged,
}: {
	presets: SavedFilterPreset[];
	onChanged: () => Promise<void>;
} = $props();

let activeTab = $state<ActiveWebpageTab | null>(null);
let saveFormOpen = $state(false);
let saveName = $state("");
let saveError = $state<string | null>(null);
let saving = $state(false);
let saveTriggerButton = $state<HTMLButtonElement | null>(null);
let saveNameInput = $state<HTMLInputElement | null>(null);

let statusMessage = $state("");
let statusTimer: ReturnType<typeof setTimeout> | undefined;

const isMagangHubTab = $derived(isMagangHubUrl(activeTab?.url));

const activeFilter = $derived<NormalizedLowonganFilter | null>(
	activeTab?.url ? normalizeLowonganFilterUrl(activeTab.url) : null,
);

const matchingPreset = $derived<SavedFilterPreset | undefined>(
	activeFilter
		? presets.find(
				(preset) =>
					normalizeLowonganFilterUrl(preset.url)?.canonicalKey ===
					activeFilter.canonicalKey,
			)
		: undefined,
);

async function refreshActiveTab(): Promise<void> {
	activeTab = await resolveActiveWebpageTab();
}

function announceStatus(message: string): void {
	statusMessage = message;
	clearTimeout(statusTimer);
	statusTimer = setTimeout(() => {
		statusMessage = "";
	}, 5000);
}

$effect(() => {
	void refreshActiveTab();

	const onVisibilityOrFocus = (): void => {
		if (document.visibilityState === "visible") {
			void refreshActiveTab();
		}
	};
	const onTabChange = (): void => {
		void refreshActiveTab();
	};
	window.addEventListener("focus", onVisibilityOrFocus);
	document.addEventListener("visibilitychange", onVisibilityOrFocus);
	browser.tabs?.onActivated?.addListener(onTabChange);
	browser.tabs?.onUpdated?.addListener(onTabChange);
	browser.tabs?.onRemoved?.addListener(onTabChange);
	return () => {
		window.removeEventListener("focus", onVisibilityOrFocus);
		document.removeEventListener("visibilitychange", onVisibilityOrFocus);
		browser.tabs?.onActivated?.removeListener(onTabChange);
		browser.tabs?.onUpdated?.removeListener(onTabChange);
		browser.tabs?.onRemoved?.removeListener(onTabChange);
	};
});

$effect(() => {
	// If the active tab stops having an unsaved filter (e.g. saved from another
	// surface or navigated away), close the inline save form cleanly.
	if (!activeFilter || matchingPreset) {
		saveFormOpen = false;
		saveError = null;
	}
});

onDestroy(() => {
	clearTimeout(statusTimer);
});

async function openSaveForm(): Promise<void> {
	if (!activeFilter) return;
	saveName = makeUniqueDefaultPresetName(activeFilter.defaultName, presets);
	saveError = null;
	saveFormOpen = true;
	await tick();
	saveNameInput?.focus();
	saveNameInput?.select();
}

async function cancelSaveForm(): Promise<void> {
	saveFormOpen = false;
	saveError = null;
	await tick();
	saveTriggerButton?.focus();
}

function onSaveKeydown(event: KeyboardEvent): void {
	if (event.key === "Escape") {
		event.preventDefault();
		void cancelSaveForm();
	}
}

async function submitSavePreset(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (!activeFilter || saving) return;
	saving = true;
	try {
		const result = await saveFilterPreset({
			name: saveName,
			url: activeFilter.url,
		});
		if (!result.ok) {
			saveError = result.message;
			await tick();
			saveNameInput?.focus();
			return;
		}
		saveFormOpen = false;
		saveError = null;
		await onChanged();
		announceStatus(`Preset "${result.preset.name}" tersimpan.`);
		await tick();
		const savedOpenButton = document.querySelector<HTMLButtonElement>(
			`[data-preset-id="${CSS.escape(result.preset.id)}"] [data-preset-open]`,
		);
		savedOpenButton?.focus();
	} finally {
		saving = false;
	}
}

async function handleOpenPreset(
	preset: SavedFilterPreset,
	event: MouseEvent,
): Promise<void> {
	const normalized = normalizeLowonganFilterUrl(preset.url);
	if (!normalized) return;

	const forceNewTab =
		event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1;
	const targetTab = (await resolveActiveWebpageTab()) ?? activeTab;

	if (
		!forceNewTab &&
		targetTab?.id !== undefined &&
		isMagangHubUrl(targetTab.url)
	) {
		await browser.tabs.update(targetTab.id, {
			url: normalized.url,
			active: true,
		});
	} else {
		await browser.tabs.create({ url: normalized.url });
	}
}

async function handlePresetRenamed(preset: SavedFilterPreset): Promise<void> {
	await onChanged();
	announceStatus(`Nama preset diubah menjadi "${preset.name}".`);
}

async function handlePresetUpdateFromTab(
	preset: SavedFilterPreset,
): Promise<string | null> {
	if (!activeFilter) return "Tab aktif tidak memiliki filter Lowongan.";
	const result = await updateFilterPresetUrl(preset.id, activeFilter.url);
	if (!result.ok) {
		return result.message;
	}
	await onChanged();
	announceStatus(`Preset "${result.preset.name}" diperbarui dari tab ini.`);
	return null;
}

async function handlePresetDelete(preset: SavedFilterPreset): Promise<void> {
	const index = presets.findIndex((item) => item.id === preset.id);
	const deleted = await deleteFilterPreset(preset.id);
	if (!deleted) return;
	await onChanged();
	announceStatus(`Preset "${preset.name}" dihapus.`);
	await tick();
	const openButtons =
		document.querySelectorAll<HTMLButtonElement>("[data-preset-open]");
	if (openButtons.length > 0) {
		const nextIndex = Math.min(Math.max(index, 0), openButtons.length - 1);
		openButtons[nextIndex]?.focus();
		return;
	}
	const fallback =
		document.querySelector<HTMLElement>("[data-open-save-preset]") ??
		document.querySelector<HTMLElement>("#tab-filter");
	fallback?.focus();
}

const outlineButtonClass =
	"inline-flex min-h-7 min-w-0 max-w-full items-center justify-center gap-1.5 rounded-none border border-border bg-transparent px-2.5 py-1 text-center text-xs font-medium leading-tight text-foreground transition-colors hover:bg-muted outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";
</script>

<div class="space-y-2.5">
	<!-- Persistent polite live region for save/rename/update/delete confirmations. -->
	<div
		role="status"
		aria-live="polite"
		aria-atomic="true"
		class={statusMessage
			? "break-words border border-border bg-muted px-2.5 py-1.5 text-xs text-foreground"
			: "sr-only"}
		data-filter-status
	>
		{statusMessage}
	</div>

	{#if activeFilter && !matchingPreset}
		<section
			class="rounded-none border border-border bg-card p-3 shadow-sm"
			aria-label="Simpan filter dari tab aktif"
			data-active-filter-card
		>
			<p class="text-xs font-medium text-foreground">Filter aktif di tab ini</p>
			<p
				class="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground"
				data-active-filter-summary
			>
				{activeFilter.summary}
			</p>

			{#if !saveFormOpen}
				<div class="mt-2.5 flex flex-wrap items-center gap-2">
					<button
						type="button"
						class={outlineButtonClass}
						bind:this={saveTriggerButton}
						onclick={openSaveForm}
						data-open-save-preset
					>
						Simpan filter ini
					</button>
				</div>
			{:else}
				<form
					class="mt-2.5 space-y-2 border-t border-border/70 pt-2.5"
					novalidate
					onsubmit={submitSavePreset}
				>
					<div class="min-w-0">
						<label
							for="preset-save-name"
							class="mb-1 block text-xs font-medium text-muted-foreground"
						>
							Nama preset
						</label>
						<input
							id="preset-save-name"
							type="text"
							class={cn(
								"w-full min-w-0 rounded-none border-b bg-transparent px-0 py-1 text-xs text-foreground outline-none transition-[border-color] placeholder:text-muted-foreground focus-visible:border-b-ring",
								saveError ? "border-b-destructive" : "border-b-border",
							)}
							bind:this={saveNameInput}
							bind:value={saveName}
							aria-invalid={saveError ? "true" : undefined}
							aria-describedby={saveError ? "preset-save-error" : undefined}
							onkeydown={onSaveKeydown}
							data-save-name-input
						/>
						{#if saveError}
							<p
								id="preset-save-error"
								class="mt-1 break-words text-xs leading-snug text-destructive"
								role="alert"
								data-save-error
							>
								{saveError}
							</p>
						{/if}
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="submit"
							class={outlineButtonClass}
							disabled={saving}
							data-submit-save-preset
						>
							Simpan
						</button>
						<button
							type="button"
							class={outlineButtonClass}
							onclick={cancelSaveForm}
							data-cancel-save-preset
						>
							Batal
						</button>
					</div>
				</form>
			{/if}
		</section>
	{:else if activeFilter && matchingPreset}
		<p
			class="break-words text-xs leading-relaxed text-muted-foreground"
			data-already-saved-note
		>
			Filter tab ini sudah tersimpan sebagai "{matchingPreset.name}".
		</p>
	{:else if presets.length > 0}
		<div
			class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground"
			data-filter-guidance
		>
			<span>Buka Lowongan berfilter untuk menyimpan preset baru.</span>
			<a
				class="font-medium text-primary underline-offset-2 hover:underline"
				href={MAGANGHUB_LOWONGAN_URL}
				target="_blank"
				rel="noopener noreferrer"
			>
				Buka Lowongan MagangHub
			</a>
		</div>
	{/if}

	{#if presets.length === 0 && !activeFilter}
		<EmptyState
			icon={FilterIcon}
			title="Belum ada filter tersimpan"
			description="Aktifkan filter di halaman Lowongan MagangHub, lalu simpan dari tombol Simpan filter atau tab ini."
		>
			<a
				class="inline-flex min-h-7 items-center py-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
				href={MAGANGHUB_LOWONGAN_URL}
				target="_blank"
				rel="noopener noreferrer"
			>
				Buka Lowongan MagangHub
			</a>
		</EmptyState>
	{:else if presets.length > 0}
		<div class="space-y-2.5" data-preset-list>
			{#each presets as preset (preset.id)}
				<FilterPresetCard
					{preset}
					{isMagangHubTab}
					isActiveTab={matchingPreset?.id === preset.id}
					canUpdateFromTab={activeFilter !== null && !matchingPreset}
					onOpen={handleOpenPreset}
					onRenamed={handlePresetRenamed}
					onUpdateFromTab={handlePresetUpdateFromTab}
					onDelete={handlePresetDelete}
				/>
			{/each}
		</div>
	{/if}
</div>
