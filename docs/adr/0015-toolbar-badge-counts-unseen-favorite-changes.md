# Toolbar badge counts Favorite changes not yet seen in the popup

Date: 2026-11-28

Status: accepted

## Context

A successful Status Kuota refresh can reveal a change while the popup is closed. The card notice is useful when the user returns to a Favorite, but there was no signal that a closed popup had new information. The browser toolbar badge must summarize unseen changes without adding permissions or turning every refresh into a notification history.

## Decision

- Count active Favorites whose `liveStatus.changedAt` is newer than the last popup-open timestamp and whose current/previous sample produces a meaningful change notice. A missing timestamp means the user has not opened the popup yet, so all current changes count.
- Use `changedAt`, which advances only when the sample changes. `lastChecked` advances on every successful refresh and would make an already-seen change appear new again after an unchanged refresh.
- Exclude archived Favorites. The badge means a Lowongan the user is pursuing changed; archive suppresses the badge, and unarchive clears the old unseen marker.
- Paint the count with `browser.action.setBadgeText` and use amber only while the count is non-zero; an empty badge text clears it. This uses the existing extension action without a new permission.
- Record the popup-open timestamp once on an actual popup open. Storage-triggered refreshes may recompute and clear the badge, but must not rewrite the open timestamp observed by the same storage listener.
- The popup refresh boundary includes Favorite records, filter presets, and scoped page health. Popup bookkeeping keys such as the last-opened timestamp stay outside that boundary so opening the popup cannot trigger its own refresh loop.
- A refresh sample is successful only when it has `lastChecked` and a known status. A meaningful change requires a successful current sample and a previous sample, with a difference in `status`, `kuota`, or `pelamar`; failed and missing samples do not count.
- Keep the card notice to one line. A still-open seat decrease says `sisa N kursi, tadinya M`; a newly full position says `penuh sejak terakhir dicek`; other representable status or number shifts use `tadinya X, sekarang Y`.

## Consequences

- The card-level change notice remains visible until the change is superseded or archived; the toolbar badge tracks whether the user has seen it in the popup.
- Background refreshes and popup storage updates can safely recompute the badge from current Favorites and the last-opened marker.
