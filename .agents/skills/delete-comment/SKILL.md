---
name: delete-comment
description: Audit source-code comments, remove tautology and stale notes, move durable decisions into ADRs, and track workaround follow-ups.
---

# Delete Comment

Use this skill when auditing comments in source code or tests. Follow the requested scope; if none is named, audit first-party code in the repository.

## Workflow

1. Inventory comment-bearing files, including language directives and comments inside embedded scripts, styles, templates, test code, and first-party HTML fixtures. Exclude generated output and dependencies. In captured fixtures, preserve source DOM markers such as empty Next.js hydration comments as data, but audit and remove authored annotations.
2. Review every comment in the current source and classify it:
   - **Tautology:** repeats what the code, name, or assertion already shows. Delete it.
   - **Stale:** describes removed behavior or outdated implementation. Delete it.
   - **Excuse:** justifies a workaround or fragile implementation. Delete the comment and file a GitHub issue for the underlying fix unless the root cause is fixed in scope.
   - **Decision Record:** records an important non-obvious behavior or tradeoff. Move the durable rationale into the nearest relevant `docs/adr/` document, then delete the source comment.
3. Preserve executable directives such as `@ts-expect-error`, framework ignore directives, and linter suppressions only while the compiler or tool still requires them. Check whether the underlying issue can be fixed directly.
4. Treat a platform, vendor, dependency, or protocol claim as a HOLD until confirmed by primary documentation or source. Keep only the narrow constraint, and record where it was verified. If the claim is disproved or unnecessary, delete the comment.
5. For each Excuse, inspect the implementation and call sites enough to identify the smallest follow-up. Use the repository issue-tracker instructions (`docs/agents/issue-tracker.md`) to file or update the issue; link newly filed issues to the active task when supported.
6. Create or update the repository comment ratchet. It should reject additions while allowing existing comments to be removed gradually. Do not silently rewrite the baseline during normal lint runs.
7. Estimate comment-only physical lines removed and report the remaining HOLDs, directives, issues, ADR moves, and any incomplete scope.

## Repository conventions

- ADRs live in `docs/adr/`.
- GitHub is the issue tracker; follow `docs/agents/issue-tracker.md`.
- Keep comment scanning scoped to first-party code and test sources. Do not ban comments in ADRs or prose documentation.
