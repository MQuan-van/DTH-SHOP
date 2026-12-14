---
version: 1
slug: "src-shop-account-accounta-accountintegrated-jsx"
primary_target: "src/shop/account/accountA/AccountIntegrated.jsx"
related_targets: ["src/shop/account/AccountPage.jsx","src/shop/StoreApp.jsx","src/shop/account/accountA/VehicleScene.jsx","src/shop/account/accountA/useAccountMotion.js","src/shop/account/accountA/account-a.css","src/shop/account/accountA/account-motion.css","src/shop/account/accountA/account-integrated.css","src/shop/account/member/useGarage.js","src/shop/account/member/SavedBuilds236.jsx","src/shop/support/ChatThread.jsx"]
---

# Account A surface brief — main application integration

Date: 2026-12-05. Route: `/account`. Mode: **Operate**.

## Authority and approval

**seed: none (pinned)** — source-pinned to the selected Account A demo, with no new direction roll. User instruction: “Bắt đầu tích hợp giao diện Account mới từ demo vào trang /account của ứng dụng chính.”

The user's 2026-12-05 integration request authorizes moving Account A from `demos/account-a-20261204/` into the main application. It explicitly does **not** accept the current pop-in/pop-out quality. Integration is not permission to commit, publish or deploy. `frontend/PRODUCT.md` remains the product authority; the scoped visual record is `src/shop/account/accountA/DESIGN.md`.

This brief supersedes the earlier Account23 critique baseline for the new signed-in surface. It does not rewrite that historical review or the demo's approval record.

## Direction contract

**THESIS:** A personal working garage where a real off-centre NVX gives vehicle context and yields continuously to account tasks.

**OWN-WORLD:** Private Garage: near-black navy, Hyper Blue, cool white, locally hosted Manrope, open composition, real assets and sparse copy. This is the chosen Account direction, not a replacement identity for Welcome, Studio, Build or Shop.

**STORY:** Arrive in Garage; preview a version without changing saved/default/shopping state; take an explicit save/default/Build/Shop action or open Profile, Orders or Messages. Saved Builds is an existing owner-scoped library reached from Garage. Payments remains within Orders.

**FIRST VIEWPORT:** One shared website header, one written Garage / Profile / Orders / Messages row, vehicle identity/actions left, one meaningful NVX stage off-centre. Do not mount the standalone demo header or repeat a centred vehicle/right-drawer layout.

**FORM:** One principal stage, open separator rows and restrained navy fields. Long content scrolls in its appropriate working region; mobile tasks take full width. Avoid a statistics-card dashboard, decorative directional arrows and effects that obstruct the task.

**QUALITY BAR:** Reuse the chosen source direction in `demos/account-a-20261204/BRIEF.md`; it is the quality-bar reference, not a separate direction card. Integration and source documentation do not establish motion-quality acceptance.

## Feature adapter map

| Existing capability | Integrated location | Existing authority | Integration boundary |
| --- | --- | --- | --- |
| Account identity | Profile facts | Store session / MemberArea | Email, member-since and vehicle facts are read-only; no fake demo editing |
| Saved vehicles / default | Garage chooser and explicit actions | `useGarage`, revision/identity guards | Preview, save, default and shopping context stay distinct |
| Build / Shop handoff | Garage links | `accountVehicleHref` and existing route handlers | Explicit vehicle intent; no preview side effect |
| Saved Builds | Garage → Saved builds | `SavedBuilds236`, existing configuration API | Different records from saved vehicles; keep exact references |
| Order history / detail | Orders | MemberArea / existing order API | Reuse search, pages, receipt and error/retry handling |
| Supported payment facts | Orders → Payments | Order snapshots / `orderPaymentSummary` | Simulated method/status/amount only, no provider history |
| Customer messaging | Messages | `SupportProvider` / `ChatThread` | Preserve actual acknowledgement, retries and identity cleanup |
| Admin support | Messages / account options | Role check / existing inbox route | Admin inbox remains authoritative |
| Sign-out / delete account | Account options / Profile | Existing MemberArea handlers/dialogs | No replacement auth or deletion service |

The table records source connections, not successful live API tests.

## Interaction and motion contract

One R3F Canvas remains mounted across account sections. GSAP owns the scene wrapper and DOM presence; R3F owns camera/rendering. Garage/work base durations are 640/540ms; content clears for 140ms, then work enters for 300ms or Garage for 260ms. Work tabs use 90+220ms without moving the vehicle again. Orders list/detail uses 100+220ms; Back preserves list position and originating row focus. Account options uses 200/140ms.

Interrupted changes begin from their current pixels and latest intent wins. Closing/pending content is inert; no stale callback may reveal a previous panel. Forms are not scaled or blurred. Garage camera capture happens only on departure; valid same-asset snapshots restore exact pose/control state. Work-to-work changes keep that saved pose. Reduced motion makes major transitions immediate.

The scene retains original GLB material/geometry, exact per-version binding, saved published orientation/presentation and validators. Missing V1 is explicit. Startup, dialog/support overlay, hidden tab, typing and offscreen gates remain part of the implementation. These are source contracts to verify in the actual browser, not measured FPS or approved motion quality.

## Truth and failure states

Use the main signed-in session and API mode; never silently substitute demo fixtures. Keep loading, empty, network failure and retry states visible. Only a backend acknowledgement can establish save/send success. Profile editing is unavailable because no matching reusable backend contract is established. Payment facts disclose demonstrator scope. Do not send real admin messages or mutate active customer data solely for verification.

## Integration files

The presentation lives in `src/shop/account/accountA/` (JSX, scene/motion logic, scoped CSS and local fonts), mounted by the existing Account lifecycle owner and route shell. Existing MemberArea, garage, Saved Builds and support transport retain business responsibility. The old surface remains available through its existing classic path. The main app imports no standalone demo entry and requires no server on port 5190.

## Evidence and remaining acceptance

Documentation is extracted from current main-app source on 2026-12-05. Demo screenshots are historical fixture evidence. Main-app desktop/mobile captures, real model draw observations, API reload/identity/error checks and interrupted motion review belong to the integration QA record and were pending when this brief was written. Do not infer their completion from this document, pure logic tests or a successful build.

Compact metadata and inherited support/dialog styling need final rendered review; they are not new design standards. Motion acceptance remains explicitly open.

The integration QA baseline subsequently recorded six passing cases in `artifacts/account-a-integration-20261205/acceptance.json`, using the main React application and original GLBs against unchanged Express handlers with disposable in-memory data, without Mongo/Atlas. A later four-source correction (`account-integrated.css`, `AccountIntegrated.jsx`, `AccountPage.jsx`, `ChatThread.jsx`) explicitly scopes bubble text/status contrast, the receipt action and Account-only plain chat labels. `finish-fix-acceptance.json` in the same artifact directory records all four targeted desktop/mobile/reduced-motion/compact recaptures passing after that correction. Settled-state computed contrast is 8.42:1 for outgoing message paragraphs, 10.28:1 for message status and 13.87:1 for the receipt action. The final compact recording is 16.720s with 15 decoded review frames. Preserve this distinction from the baseline; no FPS, live SSE, Mongo persistence or user animation acceptance is claimed.

## Main-route extension — 2026-12-06

User-authorized narrow changes replace the absolute Garage control anchors with a contiguous flow column and the Admin Messages destination link with `AdminInboxWorkspace`. Garage uses a 12px chooser gap and 24px action/management/builds group separation. Remove is secondary; Start a build is primary. Saved/default/shopping/preview semantics are unchanged. No new card dashboard or visual world is introduced.

Admin Messages uses the full work stage with a 320px desktop queue, shared server search/counts and mobile list/thread navigation. The persistent vehicle yields entirely while the admin chat is active, stops drawing and restores its exact same-asset camera pose on return. This adds a GSAP yield value to the existing single DOM paint owner, not a new renderer. Customer chat remains the existing own-thread presentation. Both Account admin Messages and `/admin/inbox` share history/transport; response groups derive from persisted customer/admin messages, not unread or online state.

Current evidence is `artifacts/account-inbox-20261206/`: five passing main-app browser cases with original V2/V3 assets and isolated API state, actual SSE reconnect, drafts/retry/ACL/attachment/context checks, desktop and 390px reduced-height screens, plus a natural 12.2s reply recording. Separate real local MongoDB 8.2.5 tests passed 6/6 for aggregation/index/lifecycle/ACL. No production sends, Atlas writes, physical keyboard or FPS proof is implied. Full scope and file list: `docs/DTH_ACCOUNT_GARAGE_INBOX_20261206.md`. Historical baseline above remains dated evidence; this extension does not resolve the user's broader pending motion-quality acceptance.

## Saved builds connection — 2026-12-06

The existing Saved Builds library is retained inside Garage's work stage. Continue build now requests a fresh backend review, then opens the exact editor record for Save changes. Existing Rename/Delete remain. Scoped Saved Build color variables, empty and unavailable/error states use Account's established dark palette; this is a readability correction, not a new layout/world. Saved editor vehicle, shopping choice, Garage association/default and cart remain separate. Full supported-data contract, real-asset/isolated-test boundaries and evidence are in `docs/DTH_SAVED_BUILD_LOOP_20261206.md`.

## Demo order connection and acceptance scope — 2026-12-06

Current and future acceptance targets desktop/laptop only: 1366×768, 1920×1080 and reasonable narrowing or zoom. Existing mobile code and older evidence above remain intact; they are not a new mobile requirement. This functional extension preserves the Account layout, stage, fonts and motion. Orders now uses actual shared demo lifecycle labels independently of simulated payment; exact-order Refresh retains prior data with a visible retry error on failure. Receipt deep links select the exact order. Long content keeps native work-region scrolling. Admin processing stays in the existing `/admin/orders` module with a guarded demo-only status API. Evidence, limitations and full file/API list: `docs/DTH_DEMO_ORDER_LOOP_20261206.md`; no new visual world, concept roll or design comp is involved.

