# DTH-3D-Commerce — frontend product context

<!-- impeccable:product-schema 1 -->

Confirmed product context captured on 2026-12-04 for the `frontend/` web app. This is product truth and the user's binding brief, **not approval of the current Account UI or either existing Account demo**. Backend/shared modules remain the authority for business rules. Repository observations below describe implementation, not a new runtime certification.

## Platform

web

### Current acceptance scope — 2026-12-06

**Desktop and laptop only**, as explicitly confirmed by the user for this milestone and subsequent work. Required reference sizes are 1366×768 and 1920×1080, plus reasonable window narrowing or browser zoom. New design and acceptance checklists do not require mobile implementation or mobile testing. Preserve existing responsive code; change only CSS needed for the current desktop/laptop work. Earlier mobile screenshots/results below remain historical evidence, not an ongoing release requirement. The current checklist is `../docs/DTH_DESKTOP_LAPTOP_ACCEPTANCE.md`.

The current milestone includes the existing Admin order-processing screen as well as customer commerce/Account. The earlier init's exclusion of Admin applied only to that Account critique.

The completed 2026-12-06 order extension adds a guarded demo-only Admin status lifecycle and customer order refresh while retaining Account's visual world. Order processing and simulated payment remain separate; unknown/non-demo records stay read-only. Scope, exact APIs, isolated browser/Mongo evidence, checkout recovery limits and a manual replay guide are recorded in `../docs/DTH_DEMO_ORDER_LOOP_20261206.md`. No real transaction, stock reservation or notification capability is implied.

### Current delivery priority — functional flows and data

The user's subsequent 2026-12-06 instruction makes **functional correctness and data integrity the current priority**. Complete and verify bag → demo checkout → Account Orders → authorized Admin processing → customer state refresh before investing in visual upgrades. Buttons, forms, popups, validation, loading/error/retry, session/ownership boundaries, snapshots, persistence and duplicate-submit protection are acceptance requirements.

Keep the existing viewers, original models and visual implementation. Change 3D only to fix a demonstrated functional failure such as model loading, vehicle selection, supported part attachment, saving/restoring a configuration, or a canvas/overlay blocking controls. Missing verified mounting assets/mappings must remain explicit; this priority does not authorize invented fitment or fabricated replacement.

Complex animation, transition polish, cinematic camera motion, parallax, shaders and new 3D showcases are intentionally deferred. Missing visual effects and earlier pending motion-quality acceptance do **not** block this business milestone. Existing accessibility, reduced motion, input and cleanup behavior must remain usable. Major future redesigns still require the existing demo/approval process.

Implementation and acceptance remain **desktop/laptop only**. Deferred ideas are recorded in `../docs/DTH_VISUAL_3D_BACKLOG.md`; they are proposals, not approved work. Final milestone reports separate (1) completed/tested functional flows, (2) remaining functional defects or unverified limits, and (3) intentionally deferred visual/3D work.

The 2026-12-08 readiness milestone reconciles Authentication/Account/Garage, Build/Saved Builds, reviewed asset/product publication, demo Orders/Admin processing and Messages. The current status/evidence ledger is `../docs/DTH_DESKTOP_FUNCTIONAL_READINESS_20261208.md`; ordered setup and replay steps are `../docs/DTH_DESKTOP_DEMO_GUIDE_20261208.md`. Reuse still-applicable historical results and supplement changed, missing or failing paths rather than re-running visual acceptance or treating deferred effects as defects.

## Scope

### Functional desktop closeout — 2026-12-08

The subsequent desktop closeout explicitly requires editing personal details. Account now has a minimal self-profile editor for **display name and phone only**, with authenticated backend persistence, validation, profile-revision checks, duplicate no-op and retry/draft protection. Email, role, credentials and account deletion behavior stay separate. The profile update merges only personal fields into the same session; it does not reset the shopping vehicle, Garage, cart or Build. Earlier statements that Profile is entirely read-only are historical observations, superseded by this narrow authorized functional addition. This does not approve a new Account layout or an avatar/email editor.

The closeout connects actual Saved Build revisions to the order snapshot, confirms later Garage edits cannot rewrite that snapshot, and tests customer/Admin Messages in Account alongside the deposit/walk-in flow. Evidence and any remaining blockers are tracked in `../docs/DTH_DESKTOP_FINAL_ACCEPTANCE_20261208.md`; self-profile APIs and checks are in `../docs/DTH_PROFILE_SELF_UPDATE_20261208.md`. Payment remains TEST, mobile and decorative 3D upgrades remain deferred.

### Confirmed deposit/walk-in policy — 2026-12-08

The current functional extension is **deposit first, customer walks into the shop for installation**. No booking, calendar, appointment approval, time slot, scheduling reservation or no-show workflow is part of this milestone. Shop details supplied by the owner: **DTH WORK SHOP, 1159 Phạm Văn Bạch, Gò Vấp, 8h30–19h30**. Deposit is **50% of goods/parts subtotal**; installation labor is assessed at the shop and requires customer acceptance before adding liability or starting work. Initial unassessed labor is not free labor.

Order acceptance, verified deposit/full payment, physical installation/handover and digital Build release remain independent. Receiving the deposit means “Deposit received — Awaiting customer at shop,” not full settlement, reserved parts or immediate installation. Monetary truth comes from backend integer-VND quotes and verified collections minus executed refunds; proposals do not change the accepted total until the customer agrees. New ordered builds are read-only, versioned asset references, separate from editable Garage/Saved Builds.

Payment verification is currently an opt-in **TEST provider**, not live banking. Public shop/policy data is real owner-supplied configuration; test labor amounts, accounts and disposable order records are fixtures. Existing historical demo orders remain readable without rewriting them. Setup, APIs, boundaries and current evidence are in `../docs/DTH_DEPOSIT_WALK_IN_20261208.md`. Functional work is authorized here; the previously agreed design approval process still applies to major future visual changes.

The customer-facing React/Vite application in this directory: Welcome/auth, Studio, Build, Shop, Product Detail, Cart, demo Checkout and Account, together with the existing Admin modules needed for the current functional workflow. The earlier Account init/critique excluded Admin visual design; that historical exclusion does not remove Admin order processing, product publication or Messages from current functional acceptance. Backend implementation lives at `../backend`; shared domain contracts live at `../shared`.

## Users

- Customers/riders who explore motorcycle parts, inspect available 3D references, choose a vehicle, plan a build, keep configurations and review their demo orders.
- Returning customers who need their saved vehicles/builds, current shopping context, order/payment facts and support conversation to remain understandable across visits.
- Admins manage catalog/assets and reply through the existing inbox. Their permissions and workflows remain separate from customer Account.

These are roles evidenced by routes, schemas and the user's brief. Demographics, sales volume, real commercial fulfillment and device statistics have not been established.

## Product Purpose

DTH is a motorcycle-parts website with Studio, Build, Shop and Account using the project's actual 3D models. A successful customer journey is Account → choose a vehicle → Studio/Shop → Product Detail → Build or Cart → demo Checkout → Orders in Account, with consistent IDs and vehicle context and reloadable explicitly saved records.

Account's required destination capabilities are personal profile, saved/current vehicles, Saved Builds where supported, order history, payment history/detail supported by the actual data, and messaging with admin. It is a personal working space, not a sales-statistics dashboard.

## Positioning

The implemented mechanism combines a 3D parts showcase/reference viewer, vehicle-aware catalog choices, build planning and account-backed saved configurations with demonstrator commerce. Do not invent manufacturer fitment certification, ownership verification, endorsements, customer reviews, performance benchmarks or real payment capability.

## Operating Context

- Existing stack: React 19, React Router, Vite, Three.js 0.184 and GSAP; the lockfile governs exact installed versions. Preserve existing package versions unless a separate task authorizes a change.
- The actual default Account route is `src/shop/StoreApp.jsx` → `src/shop/account/AccountPage.jsx` → lazy `src/shop/account/accountA/AccountIntegrated.jsx` (the local alias is `AccountOne22A`). Earlier `Account23.jsx`, `account22a/AccountOne22A.jsx` and the `account=classic` fallback do not define the current default workspace.
- Main development frontend uses the current Vite configuration; the normal API uses the existing proxy/backend. Reuse valid running services rather than opening a duplicate API on port 5000.
- There are explicit API, preview and flow modes. A persisted simulated order in API mode is distinct from an in-memory fixture or local preview result. Never silently turn an API failure into fixture success.
- Ordinary unsaved Build drafts are in memory. Explicit Saved Builds use owner-scoped API records with stable UUIDs and revisions. A saved record is not an order and its selection is not proof of a fitted 3D replacement.

## Capabilities and Constraints

### Implemented business capabilities

- Garage supports previewing catalog vehicle versions, saving/removing them, setting/clearing a saved default, and explicitly using a version for shopping/build. Preview, saved list, default and shopping vehicle are separate states. Existing owner/identity/revision guards must be retained.
- Saved Builds have authenticated list/open/save/update/rename/delete contracts and catalog review. Reuse the current configuration schema and exact product/vehicle references.
- Orders are owner-scoped, searchable/paginated, and reloadable with stored lines/totals. Checkout remains a demonstrator: no real charge or shipping. Backend quote/stock rules and idempotent order creation remain authoritative.
- Payment information currently comes from order snapshots (`paymentStatus`, `checkout.paymentMethod`, total/currency/date). The current supported method is simulated `demo-cod`. There is no verified provider transaction history, stored payment method, bank receipt or refund API.
- Customer/admin messaging is implemented by the existing Support/ChatThread system and admin inbox. Preserve server acknowledgement, failed/pending sends, retry IDs, unread/read state and identity cleanup. Do not invent staff availability or automatic admin responses.
- Current Profile exposes email/member-since and vehicle context. The User schema/API does not currently provide reusable display-name/phone/avatar/addressbook editing. Demo-only profile proposals must not be presented as an existing backend feature.

### Constraints for future work

- Keep auth, owner-scoped APIs, price/stock/quote/cart/checkout contracts and production data intact during visual work.
- Preserve original GLB bytes, materials/geometry, exact vehicle-version bindings and saved Admin presentation. Do not replace a missing V1 asset with V2/V3, fabricate mount positions or hide the whole vehicle to simulate part replacement.
- Fitted replacement requires separately verified stock-part isolation, exact asset hashes/coordinate revisions and reviewed calibration. The Ohlins source contains a pair; do not duplicate it to imply another pair.
- Keep primary actions reachable during loading/error/reduced-motion/keyboard states on desktop and laptop, including reasonable window narrowing/zoom. Clean up listeners, camera/animation ownership and render work when a view is hidden or left.
- Current implementation/acceptance targets desktop and laptop only. Preserve existing responsive code without extending the mobile scope. Physical-device/FPS claims require measurements; build success, fixtures or screenshots alone are not evidence of them.

## Brand Commitments

Confirmed by the user for the Account direction:

- DTH / Private Garage identity with a near-black background, Hyper Blue accents, real 3D depth, open composition and sparse default information.
- One principal Account workspace; long content opens and scrolls in an appropriate working region.
- Do **not** repeat the composition of a centered vehicle with every capability opening the same right-side panel.
- Do **not** use a dashboard of many square cards, excessive copy, or effects that obstruct tasks.
- Existing fonts/assets and DTH conventions are evidence to evaluate. The current Account implementation and previous demos are **not approved visual standards**. The older pearl/navy/candy-blue direction on other surfaces does not override this explicit Account brief.
- Major UI/interaction changes require a runnable isolated interactive demo, user review and an explicit integration request before replacing `/account`. Demo approval is not authorization to publish, commit or deploy.

These are binding constraints volunteered by the user, not a finalized palette/token system or a selected Account layout. No DESIGN.md is established by this init.

## Evidence on Hand

- Current implementation, API wrappers and schemas: `src/shop/account/`, `src/experience/commerce23/Account23.jsx`, `src/shop/account22a/AccountPanels22A.jsx`, `src/shop/support/`, `../backend/commerce/`, `../shared/`.
- Current vehicle pipeline: `AccountVehicleStage23.jsx`, `createAccountStage23.mjs`, per-version NVX configuration and the published-model resolver. V2/V3 have distinct local originals; missing model states must stay explicit.
- Existing product/vehicle GLBs and preview images are real local project assets. Their presence does not establish physical fitment or licensing for claims beyond existing metadata.
- `../docs/DTH_CUSTOMER_JOURNEY_COMPLETION_20261202.md` records earlier isolated API/Mongo/browser verification; it is dated evidence, not proof of today's visual quality.
- `../demos/private-garage-20261202/` and `../demos/account-workspace-20261202/` contain earlier isolated concepts. Their mock profile/order/payment/chat state does not define the live route's capabilities or approval status.

## Product Principles

1. Preserve the user's exact vehicle/product/build context; change saved or shopping state only through an explicit relevant action.
2. Show the truth of data, persistence, demo payment and 3D readiness; never manufacture success, fitment or provider records.
3. Let Account tasks govern the workspace while keeping the vehicle meaningful rather than making it obstruct routine work.
4. Prefer clear, reversible, accessible actions and understandable empty/error states over visual noise.
5. Test ambitious presentation in an isolated demo and obtain design approval before integrating it into the current customer route.

## Accessibility & Inclusion

Preserve visible focus, keyboard navigation, usable touch targets, reduced motion, native scroll where appropriate, readable content at narrow widths/zoom and correct dialog lifecycle. Do not rely on color, camera movement, a 3D model or a hover-only control to communicate an essential Account state.

## Confirmed Decisions and Open Decisions

**Confirmed:** product scope/roles, demonstrator commerce, actual API boundaries, Account capabilities requested by the user, black/Hyper Blue direction, one principal workspace, the rejected center-model/right-panel pattern and the demo-before-integration gate.

**Still open:** the next Account layout, which use cases receive the greatest space, precise surface typography/motion/tokens, any new editable profile schema, a future real transaction/payment contract and any added Account messaging presentation. These need a proposal/demo or separately reviewed API task; they must not be inferred from an incumbent component.

No standing comp-first/code-first default is set by this document. At init, the scope was documentation and critique only; the later demo decision below is a separate authorized step.

## Account A demo decision — 2026-12-04

The user subsequently selected direction A: a labelled Garage / Profile / Orders / Messages navigation and one principal work stage, black/Hyper Blue, a real off-centre NVX that recedes continuously for data tasks. Payments lives within Orders. The approved next action is to **build and test an isolated interactive demo**, not integrate it into `/account`. Demo profile editing, orders/payment facts and chat use clearly labelled local sample state; they do not expand the live API contract. The implementation is under `../demos/account-a-20261204/`, and its proposed visual system is documented within that demo only. Production Account remains unapproved.

## Account A integration request — 2026-12-05

The user explicitly requested integrating the selected Account A demo into the main application's `/account`, using its real session, data and existing services. The user also explicitly withheld acceptance of the current pop-in/pop-out quality: the earlier motion requirements continue on the integrated route. This authorization supersedes the 2026-12-04 demo-only restriction for this integration work; it is not permission to commit, publish or deploy.

The current source mounts `src/shop/account/accountA/AccountIntegrated.jsx` through the existing `AccountPage.jsx` lifecycle owner. Shared navigation remains in `StoreApp.jsx` with a route-scoped dark treatment; the standalone demo header and sample controls are not mounted. The signed-out auth flow remains owned by the existing application. Account A's assets and imports live under the main frontend and do not depend on the preview server at port 5190.

The integrated presentation exposes Garage, Profile, Orders and Messages, with Saved Builds nested under Garage and supported payment facts nested under Orders. Garage reuses `useGarage` and its identity/revision handling. Saved Builds reuses `SavedBuilds236`. MemberArea remains responsible for orders, receipts, auth/sign-out and account deletion. Messages reuses `SupportProvider` and the original `ChatThread` transport; admins retain their existing Inbox destination. These are source connections, not a claim that every API path has passed current live verification.

Profile displays email/member-since and vehicle context as read-only and states that editing is unavailable. No reusable editable name/phone/avatar/address API has been introduced. Payments remains facts from stored order snapshots and simulated `demo-cod`; it does not provide real charges, stored cards, provider transactions or shipment. Preview vehicle, saved vehicle, saved default, shopping context and Saved Build remain distinct.

The chosen Account visual record is scoped to `src/shop/account/accountA/DESIGN.md` and its adjacent `.impeccable/design.json`; the integration surface brief is `.impeccable/surfaces/src-shop-account-accounta-accountintegrated-jsx.md`. These record the current code and established black/Hyper Blue direction. Current browser/GLB/API/mobile evidence, remaining adapter fixes and motion acceptance must be reported separately by integration QA. The earlier Account23 critique and isolated-demo records remain dated history.

## Account Garage and embedded Admin Inbox — 2026-12-06

The user explicitly requested this extension on the main `/account`: group Garage controls in flow and embed the real Admin Inbox directly in Messages. It preserves the established black/Hyper Blue world. This supersedes the earlier link-only Admin Messages presentation; it does not authorize a broader Account redesign, publication or deployment.

Garage information, version chooser, Build/Shop, saved/default management and Saved builds are separate ordered groups. Preview, saved association, default and shopping intent retain their existing distinct authorities. Admin Messages and `/admin/inbox` now mount one shared `AdminInboxWorkspace` with existing transport/history, server-side email search and evidence-derived Waiting/Active/Resolved groups. The User schema has no real customer-name field. Unread and response state are separate; Active is not online presence. Customer Messages retains the existing own-thread flow.

The main-app browser verification used original GLBs and disposable API/session state; a separate owned local MongoDB process verified actual aggregation, indexes and ACL without Atlas or existing databases. Mobile checks used emulation, not a physical keyboard. Details, changed files and evidence are in `../docs/DTH_ACCOUNT_GARAGE_INBOX_20261206.md`. This record is implementation evidence, not user acceptance of every visual or motion choice.

## Saved Build editing loop — 2026-12-06

The user requested the supported main-app Garage → Build → Save → Account Saved builds → Continue → edit → update journey, preserving the integrated Account and 3D presentation. `/shop?mode=build` is the editor; Studio remains the showroom. Schema v1 persists exact vehicle/product/category references, not prices, GLB copies, authored paint options or verified physical slots. The current editor has no independent color/slot controls to restore.

The editor vehicle is explicitly bound separately from shopping/default/cart state. Continue fetches a fresh owner-scoped record; its stable ID survives adoption/save. Save changes updates that record; Save as new is the explicit copy. Pending request intents support exact create/update acknowledgement replay. Missing references remain visible and block saving until explicit repair; no replacement model is guessed. Existing rename/delete remain available. This functional extension preserves the visual world and does not grant broad animation/design acceptance. Current test boundaries and remaining asset limits are documented in `../docs/DTH_SAVED_BUILD_LOOP_20261206.md`.

