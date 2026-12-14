# Desktop/laptop demo order completion — 2026-12-06

## Result and current scope

The main application's product → bag → demo checkout → Account order → Admin processing → customer refresh path is implemented and verified on desktop/laptop. Current acceptance is 1366×768, 1920×1080 and reasonable narrowing **or** native zoom; this run additionally checked 1100×768. Native browser zoom and mobile were not run. Existing responsive code is preserved.

Saved Builds was accepted from the preceding milestone's real evidence: `DTH_SAVED_BUILD_LOOP_20261206.md` and `artifacts/saved-build-loop-20261206/`. Those records verify save, reload, fresh Continue, edit and same-ID update, failures and ownership. No new Saved Builds redesign or redundant browser audit was needed.

## Reused foundations and actual gaps

Reused actual Studio product identities, Shop search/detail/GLB, vehicle selection, bag/review, backend quotes, owner-bound order idempotency, stored order snapshots, Account lifecycle and Admin routes. Catalog, assets, saved/default Garage choices and existing auth transport remain authoritative.

The Admin order module had GET list/detail but no status update endpoint; Admin and customer detail hardcoded “Demo confirmed.” Customer detail lacked a direct successful-state Refresh action. Checkout cleared the bag only if the entire revision still matched, which could leave already-ordered unchanged lines when other bag lines were edited. Its acknowledgement verifier accepted only `demo-confirmed`, so replay after an Admin status change could reject the original valid order. Form contact fields had no private in-memory recovery across the existing SPA session-expiry/sign-in flow. The completion page did not link directly to the exact Account order.

## Implemented behavior

- A minimal explicit **demo** lifecycle is shared by backend and both UIs: confirmed → processing → ready → completed; confirmed/processing may cancel; completed/cancelled are terminal. Unknown/historical/non-demo records stay read-only. These are simulated processing labels, not physical dispatch/delivery claims.
- Admin updates require Admin permission, CSRF/Origin checks and strict `{expectedStatus,status}` validation. An atomic comparison accepts one legal transition from the expected current status; stale, concurrent, invalid, terminal or extra-field writes fail. Only order status/timestamp changes; payment, lines, totals and contact snapshots remain untouched.
- Customer detail displays actual order status separately from simulated payment. Refresh fetches the exact order, retains its prior snapshot with a visible retry error on failure, and rejects mismatched identities. Long receipts scroll within the existing Account work region.
- Checkout consumes only submitted, unchanged line instances after a validated server acknowledgement. New/edited lines and remove/re-add incarnations survive. A cancelled replay keeps the bag. Failure never clears the bag. Receipt replay accepts recognized demo lifecycle states while retaining exact item/vehicle/quantity/price/total validation.
- A private memory-only contact draft is bound to owner, role and session epoch. Controlled expiry → actual SPA sign-in as the same owner restores form and bag; ordinary logout or another account clears the private form. No raw address/contact fields were added to Web Storage. This draft does **not** survive a hard reload; existing pending intent key/fingerprint and owner-scoped bag recovery remain unchanged.
- Receipt links to `/account?view=orders&order=<exact ID>`. API read failures are visible rather than presenting cached data as freshly confirmed.

Order creation still uses the existing unique owner/idempotency-key index and request hash. Current server quote checks remain: product state, exact selection, vehicle mapping, quantity, current VND prices, reviewed totals/fingerprint and indicative availability. The same key and intent replays the original order; a different intent conflicts. Stock is indicative demo availability: no inventory reservation/decrement or real shipment is claimed.

## Routes and APIs

| Surface | Existing route/API used |
| --- | --- |
| Studio/Shop/detail | `/`, `/shop`, `/products/:slug`; catalog `GET /api/shop/products`, `GET /api/shop/vehicles` |
| Bag and checkout | `/bag`, `/checkout`; `POST /api/shop/cart/quote`, `POST /api/shop/orders` |
| Receipt | `/order-complete?order=<ID>`; `GET /api/shop/orders/:id` |
| Account list/detail | `/account?view=orders&order=<ID>`; `GET /api/shop/account/orders`, `GET /api/shop/account/orders/:id` |
| Admin | `/admin/orders`, `/admin/orders/:id`; existing `GET /api/shop/admin/studio/orders` and `/:id` |
| Added Admin mutation | `PUT /api/shop/admin/studio/orders/:id/status` |

The new mutation remains behind the existing Admin/session/CSRF/Origin/rate middleware. Customers cannot use it; foreign customer order reads remain denied. Manual customer Refresh/reload is the synchronization mechanism; no order WebSocket service was added.

## Files created/modified for this milestone

| Area | Files |
| --- | --- |
| Backend/shared | New `shared/order-status.mjs`; modified `backend/commerce/admin/routes.mjs`, `backend/commerce/app.mjs` |
| Admin UI | Modified `frontend/src/shop/admin/Orders.jsx`; new scoped `frontend/src/shop/admin/orders.css` |
| Account UI | Modified `frontend/src/shop/account/AccountPage.jsx`, `AccountPage.module.css`, `accountA/AccountIntegrated.jsx` (shared status labels) |
| Checkout/cart | Modified `frontend/src/shop/cart/cartState.mjs`, `useCartState.js`, `frontend/src/shop/useStore.jsx`, `checkout/CheckoutPage.jsx`, `checkout/checkoutIntent.mjs`, `frontend/src/shop/StoreApp.jsx`; new `checkout/checkoutDraft.mjs` |
| Tests | New `tests/checkout-recovery-20261206.test.mjs`, `tests/demo-order-lifecycle.test.mjs`, `tests/demo-order-lifecycle.mongo.test.mjs`, `tests/browser/demo-order-loop-20261206.mjs`; extended `tests/order-payment.test.mjs` |
| Context/plan | Modified `frontend/PRODUCT.md`, `docs/DTH_STEP25_1_RELEASE_READINESS.md`, Account surface brief; new `docs/DTH_DESKTOP_LAPTOP_ACCEPTANCE.md` and this report |
| Evidence | `artifacts/demo-order-loop-20261206/`, `artifacts/demo-order-backend-20261206/`, `artifacts/demo-orders-frontend-20261206/`, including before copies, isolated harness, verification scripts, raw logs, screenshots and recording |

Unrelated existing working-tree edits were preserved. No dependency upgrade, renderer, GLB rewrite, published binding change, Atlas mutation, credential change, Meshy request, commit, push, reset, branch switch or deployment was performed.

## Verification actually run

| Layer | Result |
| --- | --- |
| Root checkout/cart/quote/vehicle/Build transfer/editor/payment regressions | **294/294 PASS**, `artifacts/demo-order-loop-20261206/logic-tests.txt` |
| Demo lifecycle/HTTP + existing quote/order tests | **83/83 PASS**, `artifacts/demo-order-backend-20261206/tests.txt` (overlaps the root run; do not sum) |
| Real isolated MongoDB 8.2.5 + actual HTTP handlers | **8/8 PASS**, `mongo-tests.txt` / `mongo-verification.json` in the backend evidence directory: concurrency/idempotency, snapshots, Admin CAS, ACL, restart/relogin, immutable payment, terminal/historical safety |
| Existing Account/Admin regression suites | **105/105** and **60/60 PASS**, frontend evidence report; overlap on payment checks |
| Frontend production build | **PASS**, 1015 modules, 9.65 s; `artifacts/demo-order-loop-20261206/build.txt` |
| Real Chrome main-app journey | **11/11 PASS**: 10 functional cases plus one recorded journey; see detailed `VERIFICATION.md` and `acceptance.json` |
| Final UI detector | One scoped scan, `detector.json` = `[]`; not a substitute for interaction/visual verification |
| Fresh finish review | **disposition: ship**, 16 required desktop/laptop/error/media captures reviewed; `artifacts/demo-order-loop-20261206/FINISH_REVIEW.md`. This verdict covers the narrow extension, not broader pending Account motion acceptance. |

Browser checks covered 1366×768 and 1920×1080 full round trips, narrowed 1100×768, Studio active-product link identity, real GLB render, quantity/removal/empty bag, 503 with retained form/bag, same-key lost acknowledgement after processing/cancellation, repeated Enter, in-flight bag edits, actual SPA expiry/sign-in recovery, foreign-order/Admin denials and a 20-line Account receipt (498 px work area, 3018 px scroll height). Final cases reported zero JavaScript page errors or detached canvas draws and no measured horizontal overflow above one pixel. No FPS or physical-device claim is made.

Browser and database evidence are distinct: browser requests use the current application handlers, unmodified by the fixture, plus schema-validated disposable in-memory repositories; Mongo tests use a separately owned local Mongo process/database. Reload persistence in the browser harness is not disk durability. Mongo restart/persistence is proved separately by the real Mongo test. All owned temporary API/Mongo/browser resources were stopped; the eleven browser API ports were confirmed closed. Existing development services were reused.

## Actual scenario and media

Public catalog was read only: 24 products and 3 vehicles. Product **`ohlins`**, Ohlins TTX, **Yellow - Black**, **25,000,000 VND**, vehicle **`yamaha-nvx-v2`**, quantity **2**, backend total **50,000,000 VND**. Actual availability is **pre-order**, estimated three days; the existing “Add pre-order to bag” flow was used. The fixture account's saved/default **NVX V3** stayed separate from shopping/order **NVX V2**.

Original model `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb`: **43,225,496 bytes**, SHA-256 `79d2b2bdf8824a775e5cc8adffce313e2a687fb864fcef540c09eb084d536e98`. Actual paired shocks rendered in Product Detail. Original Ohlins/V2/V3 hashes remained unchanged. This is not fitted replacement or a provenance inference from a filename.

Final raw recording: `artifacts/demo-order-loop-20261206/demo-order-loop-clip.webm`, **22.72 s**, **1366×768**, natural speed, SHA-256 `1ff1b1b0c06860da743580603a6025576c8ae68fb1fd70e35e881c90eb3c91cf`. Its recorded isolated order is **DTH-20261206-AC9313F3**. Role bootstrap uses actual fixture HTTP sessions, not manually entered credentials; the visible Admin update is a real UI PUT, followed by customer Refresh order. Offline decoded frames/filmstrip were reviewed. The isolated orders will not appear in the user's real Account.

Images: the final `demo-order-loop-clip-*.png` set is authoritative for 1366×768, including product, bag, checkout, confirmation, Account and Admin before/after; `desktop-order-loop-*.png` is 1920×1080. `laptop-order-loop-account-demo-processing.png` and `laptop-order-loop-1100-account.png` show the narrowed 1100×768 state. The detailed verification report and `image-index.json` name exact viewport and error-state captures; historical `*-failure.png` files are intermediate QA artifacts, not final acceptance.

## Quick manual replay

1. Open the existing `http://127.0.0.1:5173` app and sign in using your intended test customer. Keep the normal backend/database available; avoid starting a second backend on port 5000.
2. Choose the shopping vehicle explicitly, find Ohlins TTX in Shop (or the current Studio product), open Details, select quantity and use its truthful pre-order/add-to-bag action. Review exact vehicle, finish and server total in Bag.
3. Continue to Checkout, fill required fictional test details, acknowledge the demo and place the order once. After server confirmation choose **View order in Account** and note the exact order ID. Refresh the page to re-read it.
4. In a separate browser session/profile sign in as an authorized test Admin, open `/admin/orders`, search the exact ID, open it and choose a permitted next status, then **Update demo status**.
5. Return to the customer order and **Refresh order**. Order status changes; payment remains simulated. For isolated automated reproduction rather than real test-database writes, follow `artifacts/demo-order-loop-20261206/VERIFICATION.md`.

## Remaining limits

No blocking defect remained in the tested demo order path. Live use depends on the normal backend/database/network/session being available. No actual charge, fulfillment, notification or inventory reservation was added. A hard reload does not persist raw checkout contact fields. Native zoom, mobile, GPU/FPS and production Atlas acceptance were not run. Existing Account motion-quality acceptance and physical fitted-part prerequisites are separate from this functional milestone.

## Priority update and separated handoff — 2026-12-06

The user has confirmed functional/data completion first, existing viewers/models retained and desktop/laptop-only acceptance. This update changes project guidance and reporting, not application code, data or the recorded test results above. No additional browser/build run is claimed for this documentation update.

### Completed and tested functional flows

Product/Studio identity → correct vehicle/SKU/quantity in bag → backend-priced demo order → exact Account order → valid authorized Admin update → customer Refresh/reload is complete within the documented isolated environments. Existing evidence is 11/11 browser cases, 294/294 root regressions, 8/8 real isolated MongoDB tests and frontend build PASS; overlapping suites are listed above. Empty/removal, failure/retry, repeated submit/lost acknowledgement, expired-session recovery, edited bag preservation, immutable snapshots and foreign-order denial were verified. Saved Builds remains complete on its preceding evidence.

### Remaining functional defects and verification limits

No unresolved blocking functional defect was found in the tested path. Live Atlas/catalog mutation was deliberately excluded; live operation still depends on the normal backend/database/network/session. Raw contact-form recovery is memory-only across the supported SPA session flow, not a hard reload. These boundaries must not be presented as new tests or production certification. Simulated payment and indicative inventory remain the intended demo scope.

### Visual/3D work intentionally deferred

Complex animation, additional transition polish, cinematic cameras, parallax, shader/lighting/post-processing upgrades and new showcases are deferred to [DTH_VISUAL_3D_BACKLOG.md](DTH_VISUAL_3D_BACKLOG.md). Missing effects and prior pending motion-quality acceptance do not block this completed business milestone. Only demonstrated 3D failures that affect the supported functional flow should be fixed during this phase.
