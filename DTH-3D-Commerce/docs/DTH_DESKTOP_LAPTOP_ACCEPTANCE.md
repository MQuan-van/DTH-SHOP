# Current implementation and acceptance scope — 2026-12-06

The user's current scope is **desktop and laptop only**. It supersedes mobile requirements in older plans/skill checklists for future work. Existing mobile/responsive code and historical results are preserved; neither new mobile layouts nor mobile test runs are required.

## Current delivery priority

Functional flows and data integrity come first. Accept the milestone on reachable buttons/forms/popups, accurate data, backend acknowledgement, ownership, persistence and reliable retry. Keep existing viewers/models; repair 3D only when a demonstrated error blocks loading, selection, supported attachment, save/restore or interaction. Missing visual polish, complex transitions or cinematic effects are not functional release blockers. Record those ideas in [the deferred visual/3D backlog](DTH_VISUAL_3D_BACKLOG.md), without implementing them during this phase.

Report completed/tested flows, remaining functional defects/unverified limits and deliberately deferred effects separately. Preserve existing reduced-motion, focus, cleanup and input behavior without adding new animation requirements.

The current cross-flow ledger and runnable setup are [desktop functional readiness,08/12/2026](DTH_DESKTOP_FUNCTIONAL_READINESS_20261208.md) and [the main-app demo guide](DTH_DESKTOP_DEMO_GUIDE_20261208.md). They include Authentication/Account, Build, publication, Orders/Admin and Messages; the older order milestone below remains dated evidence.

## Required desktop/laptop checks

- Main application at the existing dev-server URL, retaining current Account, Studio, Build and commerce contracts.
- Reference windows: 1366×768 and 1920×1080; also reasonable narrowing or browser zoom. Confirm critical forms/actions remain usable, no unintended horizontal overflow, and long content can scroll in its intended work region. This milestone uses an additional 1100×768 window; native browser zoom was not run.
- Native keyboard navigation/focus, loading/empty/error/retry, reduced motion and data/identity boundaries remain usable. Existing 3D canvas/animation/overlay layers must not intercept controls.
- Retain current design and assets. Only scoped desktop-related CSS fixes are part of functional integration; major redesigns still follow the user's review/approval convention.
- Relevant tests and frontend build are separate from actual-browser/GLB verification. Report measured results and unrun checks accurately; no inferred FPS, physical-device or production-data certification.

## Current milestone: demo order round trip

Verify product → detail → correct SKU/vehicle/quantity in bag → backend-priced demo checkout → Account order list/detail → admin authorized valid state change → customer refresh sees that state. Order lifecycle and simulated payment are separate. No real charge, shipping, notifications or customer-record mutation is used for testing.

Include empty bag, quantity/removal, API failure retaining data, repeated submit/lost acknowledgement, session expiry and foreign-order denial. Use disposable test accounts/data with production handlers, not real customer orders. Preserve historical order line/price/total snapshots when the catalog changes. Reference the actual stock policy without claiming a live inventory reservation if none exists.

## Prior Saved Builds gate

The prior step is complete based on its actual evidence, not UI presence: `DTH_SAVED_BUILD_LOOP_20261206.md`, six passing browser cases, separate loaded-GLB mobile recaptures, 247 regression tests, ten HTTP/service tests and eight isolated MongoDB tests. They verify save → Account/reload → Continue → edit/update under the same ID, retry/failure/ownership guards and original asset rendering. Its mobile results are historical; they do not extend the current desktop/laptop scope. Reopen that gate only if current work introduces a directly related regression.

Do not modify production data, assets, credentials, payment integrations, repository branch/history or deployment to make a test pass.
