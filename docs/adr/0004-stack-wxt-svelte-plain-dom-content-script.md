# Stack: WXT + Svelte + shadcn-svelte, no framework runtime in the content script

The extension is built with **WXT** (Vite-based MV3 framework), **Svelte** + **shadcn-svelte** + **Tailwind** for the popup, and **plain DOM inside a Shadow DOM** for the star toggle injected into MagangHub pages. TypeScript throughout.

The non-obvious part is the split. The popup is a rich surface (favorites list, search/sort, refresh, export/import, notes editor, trust explainer) and benefits from a framework — Svelte is chosen over React for a smaller bundle. But the star toggle is a single button mounted into every Lowongan card on every MagangHub page load, so shipping a framework runtime to the page has a real, repeated cost. A plain-DOM element in a closed Shadow DOM keeps the content-script bundle near-zero and isolates styles from MagangHub's Tailwind (and vice-versa).

A future contributor may be tempted to "simplify" by using Svelte everywhere via WXT's `createShadowRootUi`. That is the rejected alternative: consistent, but it ships the Svelte runtime to MagangHub on every page load for the sake of one button. shadcn-svelte is used in the popup specifically to match MagangHub's own shadcn/Tailwind aesthetic so the popup feels native.

The injected star's native tooltip includes the Favorite's Catatan after the action label. This lets a filled star answer why it was saved without opening the popup; the composition preserves any note the user typed, including whitespace-only text.

Content-script injection is best-effort against host markup: missing anchors abort the affected injection and update scoped health rather than mounting controls at a guessed location (ADR-0006).

Injected controls use page-specific landmarks and mount only when those landmarks are found. Idempotency markers live on the node that actually receives the control, so a site re-render that removes an extension-owned child cannot leave a stale marker that blocks recovery on the next scan.

The content script matches the full MagangHub origin so it can observe client-side navigation from other pages into Lowongan; a path gate keeps injection and health reporting limited to Lowongan surfaces. Scans are best-effort against a host page the extension does not control, observe DOM replacement, and batch repeated mutations in `requestAnimationFrame`. The Navigation API and `popstate` listeners cover same-document entry changes, while an isolated-world History patch only observes calls made in that world.

Storage-driven on-page updates carry the complete Favorite record, not only a saved/unsaved flag, because the injected controls also render Status Lamar, Catatan, and live Status Kuota. Registrations retain their host node and are pruned after the host is detached, preventing stale controls from retaining detached card trees or receiving updates.

The injected star uses one ring for the saved state; urgency is communicated by MagangHub's own opportunity signal rather than a second ring with a competing meaning. On detail pages the toggle mirrors the neighboring `Bagikan` control's geometry. Feedback uses a short WAAPI motion that can retarget from the current frame, with a reduced-motion path that keeps state feedback in color and opacity.

The detail-page Status Lamar select remains in light DOM so browser automation and assistive technology can reach it without piercing the closed shadow root; the surrounding control uses the shadow root for style isolation. Its ownership label stays visually stronger than the compact field value, which is sized against the host page's inherited typography.

Lowongan extraction and injection share the same page landmarks: list-card fields use the confirmed card structure, detail snapshots take identity from the header and counts from sidebar rows, and controls mount beside the share action or after the application-flow sidebar card. Missing landmarks have no fallback placement; injection health reports the degraded surface instead of placing controls in a different semantic region.
