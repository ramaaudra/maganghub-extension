<script lang="ts">
import {
	ArrowRight01Icon,
	ArrowUpRight01Icon,
	Delete02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/svelte";
import { tick } from "svelte";
import { Badge } from "@/lib/components/ui/badge";
import { Card } from "@/lib/components/ui/card";
import {
	renameFilterPreset,
	type SavedFilterPreset,
} from "@/lib/filter-presets";
import { cn } from "@/lib/utils";

let {
	preset,
	isMagangHubTab = false,
	isActiveTab = false,
	canUpdateFromTab = false,
	onOpen,
	onRenamed,
	onUpdateFromTab,
	onDelete,
}: {
	preset: SavedFilterPreset;
	isMagangHubTab?: boolean;
	isActiveTab?: boolean;
	canUpdateFromTab?: boolean;
	onOpen: (preset: SavedFilterPreset, event: MouseEvent) => void;
	onRenamed: (preset: SavedFilterPreset) => Promise<void>;
	onUpdateFromTab: (preset: SavedFilterPreset) => Promise<string | null>;
	onDelete: (preset: SavedFilterPreset) => Promise<void>;
} = $props();

let openButton = $state<HTMLButtonElement | null>(null);
let renaming = $state(false);
let renameDraft = $state("");
let renameError = $state<string | null>(null);
let submittingRename = $state(false);
let renameTriggerButton = $state<HTMLButtonElement | null>(null);
let renameInput = $state<HTMLInputElement | null>(null);

let updatingUrl = $state(false);
let updateError = $state<string | null>(null);

let confirmDelete = $state(false);
let deleting = $state(false);
let deleteTriggerButton = $state<HTMLButtonElement | null>(null);
let confirmDeleteButton = $state<HTMLButtonElement | null>(null);

$effect.pre(() => {
	// Reset transient confirmation/error states if the card's identity changes.
	preset.id;
	confirmDelete = false;
	updateError = null;
});

async function beginRename(): Promise<void> {
	confirmDelete = false;
	updateError = null;
	renameDraft = preset.name;
	renameError = null;
	renaming = true;
	await tick();
	renameInput?.focus();
	renameInput?.select();
}

async function cancelRename(): Promise<void> {
	renaming = false;
	renameError = null;
	await tick();
	renameTriggerButton?.focus();
}

function onRenameKeydown(event: KeyboardEvent): void {
	if (event.key === "Escape") {
		event.preventDefault();
		void cancelRename();
	}
}

async function submitRename(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (submittingRename) return;
	submittingRename = true;
	try {
		const result = await renameFilterPreset(preset.id, renameDraft);
		if (!result.ok) {
			renameError = result.message;
			await tick();
			renameInput?.focus();
			return;
		}
		renaming = false;
		renameError = null;
		await onRenamed(result.preset);
		await tick();
		renameTriggerButton?.focus();
	} finally {
		submittingRename = false;
	}
}

async function handleUpdateUrl(): Promise<void> {
	if (updatingUrl) return;
	updatingUrl = true;
	updateError = null;
	try {
		const error = await onUpdateFromTab(preset);
		if (error) {
			updateError = error;
			return;
		}
		await tick();
		openButton?.focus();
	} finally {
		updatingUrl = false;
	}
}

async function beginDeleteConfirmation(): Promise<void> {
	renaming = false;
	renameError = null;
	updateError = null;
	confirmDelete = true;
	await tick();
	confirmDeleteButton?.focus();
}

async function cancelDeleteConfirmation(): Promise<void> {
	confirmDelete = false;
	await tick();
	deleteTriggerButton?.focus();
}

function onDeleteConfirmKeydown(event: KeyboardEvent): void {
	if (event.key === "Escape") {
		event.preventDefault();
		void cancelDeleteConfirmation();
	}
}

async function confirmDeletePreset(): Promise<void> {
	if (deleting) return;
	deleting = true;
	try {
		await onDelete(preset);
	} finally {
		deleting = false;
	}
}

const openLabel = $derived(isMagangHubTab ? "Terapkan" : "Buka filter");
const openAriaLabel = $derived(
	isMagangHubTab
		? `Terapkan preset ${preset.name} di MagangHub`
		: `Buka filter ${preset.name} di MagangHub`,
);
const openTitle = $derived(
	isMagangHubTab
		? "Terapkan filter di tab MagangHub ini (Ctrl/Cmd+klik untuk tab baru)"
		: "Buka filter di tab baru MagangHub",
);

const actionClass =
	"inline-flex min-h-7 min-w-0 max-w-full items-center justify-center gap-1 rounded-none border border-border bg-transparent px-2 py-1 text-center text-xs font-medium leading-tight text-foreground transition-colors hover:bg-muted outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";

const openActionClass =
	"inline-flex min-h-7 min-w-0 max-w-full cursor-pointer items-center justify-center gap-1 rounded-none border border-primary/50 bg-transparent px-2 py-1 text-center text-xs font-medium leading-tight text-primary transition-colors hover:bg-primary/10 outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";

const dangerActionClass =
	"inline-flex min-h-7 min-w-0 max-w-full items-center justify-center gap-1 rounded-none border border-destructive/40 bg-destructive/10 px-2 py-1 text-center text-xs font-medium leading-tight text-destructive transition-colors hover:bg-destructive/20 outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring";
</script>

<Card
	class={cn(
		"gap-0 py-0 border transition-[background-color,border-color] duration-200 ease-out",
		isActiveTab
			? "border-primary bg-primary/5 ring-primary/40 hover:border-primary"
			: "border-border shadow-sm hover:border-foreground/25",
	)}
	data-preset-id={preset.id}
	data-preset-active={isActiveTab ? "true" : "false"}
>
	<div class="px-3.5 py-2.5" data-preset-body>
		<div class="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
			<span
				class="min-w-0 flex-1 break-words text-sm font-medium leading-snug text-foreground"
				data-preset-name
			>
				{preset.name}
			</span>
			{#if isActiveTab}
				<Badge class="mt-px shrink-0 text-primary" data-preset-active-badge>
					<span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
					Aktif di tab ini
				</Badge>
			{/if}
		</div>
		<p
			class="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground"
			data-preset-summary
		>
			{preset.summary}
		</p>
	</div>

	<div
		class="border-t border-border/70 px-3.5 py-2"
		data-preset-actions
	>
		{#if renaming}
			<form class="space-y-2" novalidate onsubmit={submitRename}>
				<div class="min-w-0">
					<label
						for={`preset-rename-${preset.id}`}
						class="mb-1 block text-xs font-medium text-muted-foreground"
					>
						Nama preset
					</label>
					<input
						id={`preset-rename-${preset.id}`}
						type="text"
						class={cn(
							"w-full min-w-0 rounded-none border-b bg-transparent px-0 py-1 text-xs text-foreground outline-none transition-[border-color] placeholder:text-muted-foreground focus-visible:border-b-ring",
							renameError ? "border-b-destructive" : "border-b-border",
						)}
						bind:this={renameInput}
						bind:value={renameDraft}
						aria-invalid={renameError ? "true" : undefined}
						aria-describedby={renameError ? `preset-rename-error-${preset.id}` : undefined}
						onkeydown={onRenameKeydown}
						data-rename-input
					/>
					{#if renameError}
						<p
							id={`preset-rename-error-${preset.id}`}
							class="mt-1 break-words text-xs leading-snug text-destructive"
							role="alert"
							data-rename-error
						>
							{renameError}
						</p>
					{/if}
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<button
						type="submit"
						class={actionClass}
						disabled={submittingRename}
						data-submit-rename
					>
						Simpan
					</button>
					<button
						type="button"
						class={actionClass}
						onclick={cancelRename}
						data-cancel-rename
					>
						Batal
					</button>
				</div>
			</form>
		{:else if confirmDelete}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="flex flex-wrap items-center gap-2"
				onkeydown={onDeleteConfirmKeydown}
			>
				<span class="text-xs text-muted-foreground" data-delete-confirm>Yakin?</span>
				<button
					type="button"
					class={dangerActionClass}
					bind:this={confirmDeleteButton}
					onclick={confirmDeletePreset}
					disabled={deleting}
					aria-label={`Ya, hapus preset ${preset.name}`}
					data-confirm-delete
				>
					Ya, hapus
				</button>
				<button
					type="button"
					class={actionClass}
					onclick={cancelDeleteConfirmation}
					aria-label={`Batal hapus preset ${preset.name}`}
					data-cancel-delete
				>
					Batal
				</button>
			</div>
		{:else}
			<div class="flex flex-wrap items-center gap-1.5">
				<button
					type="button"
					class={openActionClass}
					bind:this={openButton}
					onclick={(event) => onOpen(preset, event)}
					onauxclick={(event) => {
						if (event.button === 1) {
							event.preventDefault();
							onOpen(preset, event);
						}
					}}
					aria-label={openAriaLabel}
					title={openTitle}
					data-preset-open
				>
					{openLabel}
					<HugeiconsIcon
						icon={isMagangHubTab ? ArrowRight01Icon : ArrowUpRight01Icon}
						strokeWidth={2}
						class="size-3.5 shrink-0"
						aria-hidden="true"
					/>
				</button>
				<button
					type="button"
					class={actionClass}
					bind:this={renameTriggerButton}
					onclick={beginRename}
					aria-label={`Ubah nama preset ${preset.name}`}
					data-preset-rename-trigger
				>
					Ubah nama
				</button>
				{#if canUpdateFromTab}
					<button
						type="button"
						class={actionClass}
						onclick={handleUpdateUrl}
						disabled={updatingUrl}
						aria-label={`Perbarui ${preset.name} dari tab ini`}
						data-preset-update-url
					>
						Perbarui dari tab ini
					</button>
				{/if}
				<button
					type="button"
					class={cn(
						actionClass,
						"border-transparent bg-transparent px-1.5 text-destructive hover:bg-destructive/10",
					)}
					bind:this={deleteTriggerButton}
					onclick={beginDeleteConfirmation}
					aria-label={`Hapus preset ${preset.name}`}
					title="Hapus preset — tidak bisa dikembalikan"
					data-preset-delete-trigger
				>
					<HugeiconsIcon icon={Delete02Icon} strokeWidth={2} class="size-3.5 shrink-0" />
					Hapus
				</button>
			</div>
			{#if updateError}
				<p
					class="mt-1.5 break-words text-xs leading-snug text-destructive"
					role="alert"
					data-update-error
				>
					{updateError}
				</p>
			{/if}
		{/if}
	</div>
</Card>
