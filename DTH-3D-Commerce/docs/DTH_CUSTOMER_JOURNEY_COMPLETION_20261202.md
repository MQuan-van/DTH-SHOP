# DTH — Customer journey completion, 2 December 2026

## Scope and actual entry points

This milestone repairs the existing application journey. It does **not** integrate the separately reviewable Account workspace at port 5188 or the older Studio interaction demo. No major layout redesign, new payment provider, API schema or physical assembly claim.

| Step | Active implementation | Actual persistence |
| --- | --- | --- |
| Account / Garage | `AccountPage` → `commerce23/Account23`, member lifecycle and `useGarage` | Owned `/account/garage` API with revision guards. Preview is local, default is account data, shopping is a separate preference. |
| Studio | `StudioEntry` → `StudioSpatial25` → `ShowroomCarousel25` | Current catalog + published presentation. Product navigation uses stable catalog IDs; no product write. |
| Shop | `DiscoveryPage` → current catalog page | API catalog, current vehicle and URL filters. |
| Product Detail | `ProductDecisionPage`, existing viewer and `BuildAddAction244A` | Exact SKU, real GLB and current fitment rules. Add to Build updates the shared draft; Add to Cart uses the existing validated cart buffer. |
| Build / Saved Builds | `BuildExperience23`, shared `BuildDraftProvider244A`, `BuildPersistence236` | Unsaved draft is in memory; cloud save uses owned `/account/builds` API with stable UUID/revisions and catalog review. |
| Cart | `useCartState`, Full Cart and Cart Quote | Local product/vehicle/quantity references, price/availability checked by backend quote. |
| Checkout | `CheckoutPage`, `checkoutIntent.mjs`, existing `/orders` | Actual backend creates a **demo** order with owner-scoped idempotency. No real charge/shipment. |
| Orders | `/order-complete?order=…` and `/account?view=orders&order=…` | Owner-scoped saved order snapshot and simulated payment facts, reloadable through the current API. |

The prior Account design demo uses isolated in-memory data and proposed editable name/phone fields. Those are still not production profile APIs. This milestone uses the existing backend-connected Account.

## Confirmed issues and minimal fixes

1. **Shopping vehicle changed on reload.** Store bootstrap preferred `savedVehicleId` over the already chosen shopping version. It now preserves a valid current shopping choice for the same account and records its owner separately. Guest/legacy choices may be adopted on sign-in; a known other account's selection is not carried over. Logout/session expiry clears owned context. Garage changes still do not rewrite cart lines.
2. **Saved Build identity disappeared after save/open.** The route deleted `savedBuild` after adoption, so hard reload had no cloud record to retrieve. Successful save/open now retains the exact validated UUID. The active record does not repeatedly reopen a load panel or overwrite current edits; explicit Refresh still reviews the server record. After hard reload, use the existing review/Open action to adopt the fetched configuration.
3. **Account links could open the wrong vehicle in another tab.** Start Build / Shop for this vehicle now carry a single validated `vehicle` intent. Discovery consumes it once against the actual NVX catalog, preserving filters and existing draft-change confirmation. A Saved Build's own vehicle remains authoritative. Safe auth return handling preserves only a valid intent.
4. **Studio's visible action bar could remain inert.** It required exact native scroll progress `1`, while rounded document geometry could stop fractionally below it. One shared readiness predicate now governs controls, Inspect and renderer gates after the statement is gone and Studio is sufficiently visible. Timeline choreography is unchanged.
5. **Route transition transforms polluted Studio measurements.** Layout origin uses native offsets and stable client/offset dimensions; the existing R3F Canvas uses offset-size measurement. No new renderer or animation loop was added.
6. **Returning from Product Detail restarted Studio.** Bounded tab memory now remembers the exact product and history entry for normal product visits. Browser Back or the existing Back to Studio link can restore the correct valid product and Studio position. It is scoped to account/auth epoch/shopping vehicle and clears on identity changes. Fresh sign-in still starts the intro. Invalid URLs/removed products do not restore. A real-browser follow-up found a second multi-visit bug: an old incoming product URL on a Studio history entry rejected its newer, valid product capture. Exact POP history-entry proof now takes priority; URL matching remains required for a new explicit return link. A multi-visit regression and real browser Back/link checks cover this.
7. **Account order detail omitted payment facts.** Added a small read-only status/method summary from the actual order snapshot. `simulated` is labelled “Simulated — no charge”; `demo-cod` is “Pay on delivery — demo only”. A confirmed order is never inferred to be a paid transaction.

Existing quote validation, checkout submission latch, owner-scoped idempotency, cart clearing only after verified confirmation, owned order reads, Saved Build review/CRUD and actual Product/Build controls are reused.

## Test data and environment

Public read-only GETs from the running localhost backend verified catalog product **`ohlins`**, slug **`ohlins`**, Ohlins TTX, **25,000,000 VND**, `preorder`, stock quantity `2`, current vehicle mappings including **`yamaha-nvx-v2`**. Model `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb` and its preview exist. The current public asset metadata contains an internal AI Asset source binding; this relationship was not guessed from its filename.

The test harness snapshots those public records plus related test products, then starts a verified private `mongod` on loopback, an actual `makeApp()` backend and Vite on temporary ports. It verifies process PID, dbpath and bind address before data writes. Test users/orders/price or availability changes exist only there. It never imports `server.mjs`, reads `.env`, connects to Atlas or calls Meshy. Finally closes browser, Vite, HTTP connections, support/AI services and its Mongo process, then removes its verified temporary directory. Production ports 5000/5173 and the design demos are not stopped or replaced.

Frontend/GLB checks use installed Chrome and the original local files. API/auth/quote/Saved Build/order responses in this lane come from the real isolated backend, not browser success fixtures. Real rendering is checked separately from DOM/build assertions.

## Automated commands

```powershell
node --test tests/shopping-vehicle-session.test.mjs tests/order-payment.test.mjs tests/account-vehicle-handoff.test.mjs tests/saved-build-navigation236.test.mjs tests/product-build-244a.test.mjs tests/build-saved-load236.test.mjs tests/checkout.test.mjs
npm run test:cart-quote
node --test tests/studio-actions25.test.mjs tests/studio-return25.test.mjs tests/showroom-carousel25.test.mjs tests/statement-intro25.test.mjs tests/product-decision.test.mjs
npm run build --workspace frontend
node tests/browser/customer-journey-complete-20261202.mjs --record
```

The final browser command is an isolated disposable test, not a command to create orders in the normal running database. Requires installed `mongod.exe`, Chrome and the bundled Playwright module (environment overrides are documented in the runner). Do not run source edits during the browser acceptance pass.

## Manual replay on the existing app

Use an appropriate test account and fictitious contact details:

1. Open `http://127.0.0.1:5173/account`, choose NVX V2 to preview. Check saved default/shopping labels. Preview alone must not save or set the default.
2. Click **Start a build** or **Shop for this vehicle**. Confirm NVX V2. Reload and check the shopping choice remains V2 even if the saved default is V3.
3. In Shop search **Ohlins TTX** and open its exact Product Detail; alternatively visit Studio, reach the carousel, and use **View product** for the selected part. Inspect and close it. Details/Choose vehicle must remain clickable after scrolling.
4. Add the part to Build. Verify the confirmation names the correct product/vehicle and the Build contains its stable ID. Duplicate selection must not duplicate a slot. Replace/remove through the existing controls.
5. Save a named Build. Its address retains `savedBuild=<UUID>`. Reload, review and open the exact cloud record. Confirm the chosen part/vehicle. You may also reopen it from Account → Garage → My Builds.
6. Review Build → Add Build to Bag → Confirm transfer, or use Product Detail → Add to Cart. Review the line's vehicle, quantity and backend quote; do not exceed current stock/quantity limits.
7. Continue to Checkout, use fictitious contact/address fields, acknowledge the demo and submit. Repeated clicks must not create duplicate orders. Keep the bag if confirmation fails; retry with the same details or inspect Orders.
8. Open **View my orders** and the just-created order. Check SKU, vehicle, quantity, backend total, “Simulated — no charge” and “Pay on delivery — demo only”. Reload the detail. The same saved order must still load for its owner.

Never use this replay as permission for live payment, real customer messaging, regeneration or asset publication.

## Remaining limits

- Real NVX fitted replacement is still unavailable without exact reviewed bindings, part-ready stock isolation, matching hashes/coordinate revisions and calibration. Build selection is not proof of physical fitment. The Ohlins source already contains a pair; it is not duplicated to fake assembly.
- New Account 3D redesign/profile expansion is a separate approval/integration step.
- Production Atlas/account writes, physical phone/keyboard/native zoom and GPU FPS are not certified by the isolated browser run.
- No credentials, original GLB, recovered AI state, published pointers, seed/migration, commit/push or deployment is changed.

## Measured results

| Verification | Result |
| --- | --- |
| Shopping-owner, payment, vehicle handoff, saved navigation, Build and checkout focused tests | **33/33 PASS** — `artifacts/journey-focused-20261202.log` |
| Existing cart/quote/checkout-boundary regression and isolated HTTP tests | **263/263 PASS** — `artifacts/journey-cart-quote-20261202.log` |
| Studio readiness/return, carousel, statement and Product regression | **99/99 PASS** — `artifacts/journey-studio-20261202.log` |
| Frontend production build | **PASS**, final build after POP fix — `artifacts/journey-build-20261202.log` |
| Scoped whitespace checks | **PASS**; existing Git CRLF conversion notices only |
| Desktop continuous journey | **PASS**, actual Chrome → real isolated API → verified private MongoDB |
| Studio default-motion product controls and real 3D | **PASS** |
| Mobile 390×844 complete journey and reload | **PASS**, browser/touch emulation |
| Multi-visit Studio return, non-default product | **PASS after targeted fix/rerun**, both browser Back and Back to Studio link restore Profender at the Studio endpoint |
| Production Atlas/account mutations, physical device/keyboard, GPU FPS | **NOT RUN** |

The 395 Node checks are separate from real browser/GLB evidence. An initial sandbox run of HTTP tests failed with loopback `EACCES`; the identical cart/quote suite passed after running with local-network permission. Early browser failures due to obsolete test selectors were corrected in the harness, not hidden as application fixes. The actual POP failure was fixed in source and rerun. Old failure artifacts remain for traceability.

### Actual scenarios verified

- **Desktop:** Account default V3 remains saved while preview V2 is used for Start Build. Both normal and authenticated new-tab navigation use V2. Hard reload preserves shopping V2. Search opens exact `ohlins` Product Detail; its real GLB orbits/zooms. Add to Build, duplicate prevention, explicit category replacement cancellation/confirmation, remove and re-add all use stable IDs.
- Cloud save retains a UUID in the route. Hard reload → review/Open loads the same V2/part configuration. Build-to-Bag adds one unit; Product-to-Bag merges a second unit into the exact product/V2 line. Backend quote is **50,000,000 VND**. Repeated submit creates **one POST/order**, and replay of the same key returns **HTTP 200 and the same ID**. Mongo contains exactly one owned order with `paymentStatus: simulated`, `paymentMethod: demo-cod`; Account detail reload keeps it. Another owner cannot read that order or build (**404**).
- **Studio:** Inspect, Escape, Details, View product and vehicle controls act on the committed current product. Real original GLBs are drawn. Closing dialogs leaves no open overlay or `overflow:hidden` lock. A non-default Profender survives both browser Back and explicit link return, without replaying the intro.
- **Mobile:** actual Profender model `profender`, **8,500,000 VND**, NVX V2 → Product/Inspect → Add to Build → Save/reload/Open → Bag quantity 2 then 1 → real server quote → fictitious demo checkout → Account owned order detail reload. No horizontal overflow or uncaught blocking JavaScript error.
- Original model SHA-256 hashes are checked before and after the fixture runs. Files and publication bindings are preserved; no GLB is replaced to make a test pass.

### Evidence

All actual captures and JSON are under:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/customer-journey-complete-20261202/`

- `01-account-preview-v2.png`, `02-product-real-3d.png`
- `03-build-selected-product.png`, `03b-build-category-replaced.png`, `04-build-reloaded-cloud-configuration.png`
- `05-cart-real-product-two-items.png`, `06-checkout-server-total.png`, `07-demo-order-confirmed.png`, `08-account-order-reloaded.png`
- `09-studio-current-product-actions.png`, `09b-studio-browser-back-nondefault.png`, `09c-studio-link-back-nondefault.png`
- `10-mobile-product-3d.png`, `11-mobile-build-saved-reloaded.png`, `12-mobile-cart.png`, `13-mobile-checkout.png`, `14-mobile-account-order-reloaded.png`
- `desktop-journey.json`, `mobile-journey.json`, `studio-actions.json`: actual request status, quote/order/build IDs, render evidence and final database assertions. These IDs are from disposable tests, not orders to open in production.
- The original successful three-flow report is retained as `acceptance-full-three-flows.json`; final acceptance also includes the corrected targeted Studio return. Failure screenshots/JSON are retained rather than relabelled.

The recording is a real DTH browser session. Final review video **`dth-complete-journey-final.mp4`** is H.264, **1440×900, 28.76 seconds, 719 decoded frames PASS**. It includes short holds at checkpoints rather than changing application behaviour. `journey-final-contact-sheet.png` and `journey-final-video-last-frame.png` were visually reviewed; the latter shows the saved Account order detail. Original WebM and the earlier recording remain alongside it.

`final-acceptance.json` consolidates the latest three named flows, including the targeted corrected Studio return. Desktop's final isolated order is `DTH-20261202-84A53EAF`, build `f73fc3b7-310e-4a8c-97c1-313b0042f46c`; mobile order is `DTH-20261202-30837A7B`, build `e8f5eacd-7f09-49fb-b1bf-d07d2a4df40b`. These are evidence references from disposable test databases, not links to production records.

Final cleanup check found **zero remaining private journey mongod processes**. Existing listeners at 5000, 5173, 5187 and 5188 remain available; the main API catalog is checked using GET only.

## Files changed in this milestone

Existing dirty-source edits were patched in place and preserved. Studio originals were backed up at `artifacts/journey-studio-actions-20261202/baseline/`; Account handoff originals at `artifacts/journey-20261202/account-handoff-before-cc63873974d14084b4743e1734543ead/`.

| Area | Created / modified files |
| --- | --- |
| Shopping owner/session | Modified `frontend/src/shop/useStore.jsx`; created `frontend/src/shop/garage/shoppingVehicleSession.mjs`, `tests/shopping-vehicle-session.test.mjs` |
| Account vehicle navigation | Modified `frontend/src/experience/commerce23/Account23.jsx`, `frontend/src/experience/access181/access.logic.mjs`; created `frontend/src/shop/discovery174/accountVehicleHandoff.mjs`, `tests/account-vehicle-handoff.test.mjs` |
| Saved Build reload | Modified `frontend/src/shop/discovery174/DiscoveryPage.jsx`; created `savedBuildNavigation236.mjs` beside it and `tests/saved-build-navigation236.test.mjs` |
| Account payment snapshot | Modified `frontend/src/shop/account/AccountPage.jsx`, `AccountPage.module.css`; created `orderPayment.mjs` beside them and `tests/order-payment.test.mjs` |
| Studio actions / continuity | Modified `frontend/src/experience/spatial25/StudioSpatial25.jsx`, `ShowroomCarousel25.jsx`, `useGalleryScroll25.js`, `useShowroomCarousel25.js`, `gallery-motion25.css`, `showroom-integration25.css`; created `studioInteraction25.logic.mjs`, `studioReturn25.logic.mjs` in that directory |
| Existing renderer / return adapter | Modified `frontend/src/experience/studio25Preview/GalleryMotionDirector25.jsx`, `SpatialStage25.jsx`, `frontend/src/shop/product/productDecision.logic.mjs` |
| Studio tests | Created `tests/studio-actions25.test.mjs`, `tests/studio-return25.test.mjs`; updated the obsolete exact-endpoint source assertion in `tests/studio-spatial25-live.test.mjs` |
| Isolated real-backend/browser QA | Created `tests/browser/customer-journey-complete-20261202.mjs`, `tests/fixtures/customer-journey-harness-20261202.mjs`, `tests/fixtures/customer-journey-catalog-20261202.json` |
| Handoff | This document, test logs and real browser media/JSON |

No backend business handler, price, stock, catalog, auth payload, cart/checkout endpoint, original model, credential, recovery file, published pointer or dependency was modified. No commit/push/deploy.
