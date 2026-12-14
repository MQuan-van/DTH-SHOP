# Account A integration — 2026-12-05

Open **http://127.0.0.1:5173/account**, or **My DTH** from the shared navigation. Existing frontend and backend processes on 5173/5000 were reused. No iframe, redirect to 5190, demo state reducer, sample catalog fallback or demo localStorage namespace is used by the integrated component.

The user explicitly requested integration. This does not imply final approval of animation quality. Account A's near-black/Hyper Blue, local Manrope, off-centre real vehicle and one task workspace are carried into the actual route.

## Function mapping

| Existing capability | New location | Authoritative service | Result |
|---|---|---|---|
| Session and permissions | Existing access boundary / AccountPage | StoreProvider, authenticate, API session/CSRF/identity generation | Reused |
| Profile facts | Profile | Current authenticated public user | Read-only email/date/default/shopping facts |
| Edit name/phone/avatar | Not offered as a working save | No current schema or update endpoint | Unavailable; no fake success |
| Saved vehicles / default | Garage chooser and explicit save/remove/default actions | Existing useGarage, loadAccountGarage/updateAccountGarage | Reused owner/epoch/request/revision guards |
| Shopping / Build context | Start a build / Shop for this vehicle | accountVehicleHref and existing Discovery handoff | Explicit handoff only; preview never mutates it |
| Saved configurations | Saved builds in Garage | Existing SavedBuilds236 list/open/update/delete | Reused library, revision/conflict/error handling |
| Orders / receipt | Orders | MemberArea loadAccountOrders/loadAccountOrder | Existing pagination/search/deep links and owner checks |
| Payments | Payments inside Orders and receipt | orderPaymentSummary over order snapshots | Read-only simulated facts; no invented transaction history |
| Customer conversation | Messages | Existing ChatThread + SupportProvider/studioRequest | Real acknowledgements/retry IDs, retained task-switch draft |
| Admin messages / catalog | Messages / Account options, admin only | Existing /admin/inbox and /admin guards | Existing role checks retained |
| Sign out / account deletion | Account options / Profile | Existing logout and DeleteDialog/deleteAccount | Existing handlers retained |

Saved builds and saved vehicles remain different records. Missing catalog vehicles remain explicit and removable. Missing V1 geometry is never replaced with another version. Publication resolution keeps exact version/revision and authored orientation.

## Integration and motion

- The shared website header remains; the duplicate demo header and design-preview/sample/demo-controls labels are absent. Only authenticated integrated Account hides the redundant banner/footer; a concise real demonstrator disclosure remains.
- CSS is scoped to Account A or the Account route attribute. Adapter specificity is independent of eager/lazy stylesheet load order. Welcome, Studio, Shop and Build are not restyled.
- Account code/3D dependencies are loaded lazily. The main production JS entry is about 760.60kB minified; separate R3F/Three/Account chunks do not establish an FPS result.
- One persistent R3F Canvas owns rendering. Data views use demand mode for initial asset/resize draws, then park. Dialog/hidden/offscreen/context-loss gates stop rendering. Original GLB geometry/materials and shared validators are unchanged.
- GSAP owns the outer composition: 640ms open / 540ms return, `power2.out`, retargeting current progress. Content clears before replacement; work tabs use 90ms exit + 220ms entry, receipt 100ms + 220ms. No form scale or broad blur.
- Garage snapshots capture actual camera/target/quaternion/zoom/mode once on exit. Work-tab changes do not recapture; return restores the exact asset-bound pose.
- Persistent content retains draft/list state; epoch guards cancel old completions. Receipt Back restores the captured list scroll and row focus. Root navigation acknowledges new intent immediately.
- The original ChatThread receives an optional active flag so hidden work content cannot mark messages read. The floating support widget yields to inline Account Messages. Existing non-Account support behavior remains the default.

## Problems found during integration

1. Shared header styles overrode the new theme. Route-scoped specificity fixes the dark header and readable controls.
2. Eager adapter CSS could lose to lazy base CSS after refresh, causing Garage actions to overlap the chooser. Stronger Account-only selectors remove load-order dependence.
3. Parking R3F with `never` before its first draw prevented a direct Orders/Profile visit from showing the model. One-shot demand rendering now supports load/resize while keeping work views still.
4. Orders list hiding/refetch needed explicit scroll ownership. The adapter retains same-query records and restores scroll at the presence handoff/completion. A separate initial 280→222 test discrepancy was traced to Playwright locator autoscroll before the click; a real coordinate click preserved 280→280. That discrepancy is not claimed as confirmed Back data loss.
5. Profile demo editing had no corresponding API. It is replaced by verified read-only account facts rather than a local save illusion.
6. The independent finish review found inherited dark sent-message text on a blue bubble, a pale receipt CTA on white, and a decorative Unicode Send arrow. One scoped correction batch gives message text/status explicit readable foregrounds, treats the whole receipt CTA as a dark control, and uses plain Account chat action labels without changing transport handlers or other support surfaces' defaults.

## Verification and evidence

`artifacts/account-a-integration-20261205/acceptance.json`: **6/6 PASS**, 59 checks across guest, desktop, failure/identity, model error, mobile and reduced motion. This is the real main React app at 5173 with original GLBs, using unchanged Express handlers and schema-validated disposable in-memory model repositories on an owned OS-assigned loopback port. Only test browser API traffic is remapped; production app code contains no fixture adapter.

Covered: My DTH entry/direct refresh, authenticated and guest states, saved/default/shopping separation, garage reload, actual orbit/zoom/exact camera return, one Canvas/no section-switch GLB reload, direct Orders refresh, pagination/search/receipt/Back, simulated payment facts, Saved Builds rename/delete/reload and the exact Build Studio link, actual isolated ChatThread send acknowledgement, retained unsent draft, revoked session/other-owner denial, 503/delay/retry, original GLB failure/retry, missing V1, rapid last-intent switches and reduced motion.

Viewports: 1440×900, 1280×720, mobile 390×844 plus 390×520 visible-area emulation. All six final cases record zero JavaScript errors, detached draws and horizontal overflow. No request to 5190 was made; runtime source imports only shipping frontend files. The user's demo server was not stopped merely to demonstrate absence of a dependency.

Pure checks: **204/204 PASS** across account, garage, navigation, payment, support and scene contracts. Main frontend build: **PASS**. Logs are `logic-tests.txt` and `build.txt` in the evidence directory. Mongo integration test correctly refused to run without its explicitly disposable TEST_MONGO_URI; that guard was not bypassed.

Natural-speed evidence: `compact-main-account.webm` (16.720s), paired `compact-decoded/` 15 frames/sample times; full desktop/mobile recordings and actual rendered screenshots remain beside the acceptance report. Historical failed artifacts are retained separately. Static screenshots establish layout, not motion or frame rate.

After the finish review's one correction batch, `finish-fix-acceptance.json` records **4/4 PASS** for desktop, mobile, reduced motion and the compact journey. Settled computed contrast checks pass for sent-message text (**8.42:1**), its status (**10.28:1**) and the receipt CTA (**13.87:1**). Plain Account chat action labels and exactly one acknowledged message POST remain verified. The six-case baseline is preserved separately from this targeted retest.

`FINISH_REVIEW.md` preserves the initial **fix** report and appends **ship for the three scored fixes**, all resolved in the fresh captures. This is a bounded correction verdict, not final user animation acceptance or a frame-rate certification. New source-derived `DESIGN.md`/sidecar and the surface brief match the shipped presentation; earlier demo documentation remains separate.

Manual Impeccable detector ran once: **60 advisory findings, zero hard findings** (18 color, 40 font-size, 2 radius). Source-derived design documentation explains duplicate/inactive inherited demo values and selected active roles; no global ignore or second detector run was used to claim a clean score.

## Limits

- Production authenticated account mutations and Atlas writes were not used for testing. Live native-browser guest entry and existing backend health were separately observed. The full authenticated workflow used the isolated API repository.
- Memory reload verifies client/API behavior, not MongoDB durability. Live SSE delivery is not certified; HTTP chat acknowledgements and ownership are tested.
- Mobile is viewport/touch emulation, not a physical device or actual software keyboard. FPS and GPU performance were not benchmarked.
- No general Profile editor, real payment provider/history, real charge or shipment was added.
- No Meshy request, credit consumption, publication change, original GLB write, credential edit, dependency upgrade, commit, push or deployment was performed.

## Files

Modified existing application files: `frontend/src/shop/account/AccountPage.jsx`, `frontend/src/shop/StoreApp.jsx`, `frontend/src/shop/support/ChatThread.jsx`, `frontend/src/experience/refinement232/Support232.jsx`, `frontend/PRODUCT.md`.

New production folder `frontend/src/shop/account/accountA/`: `AccountIntegrated.jsx`, `VehicleScene.jsx`, `vehicleScene.logic.mjs`, `camera-pose.logic.mjs`, `useAccountMotion.js`, `account-a.css`, `account-motion.css`, `account-integrated.css`, `DESIGN.md`, `.impeccable/design.json`, and local Manrope files with OFL/source record.

Other new files: `frontend/.impeccable/surfaces/src-shop-account-accounta-accountintegrated-jsx.md`, `tests/account-a-scene-integration.test.mjs`, `tests/browser/account-a-integration.mjs`, `docs/ACCOUNT_A_API_MAPPING_20261205.md`, this report and the isolated evidence/harness directory.

Pre-edit copies of the four modified application files are preserved in `artifacts/account-a-integration-20261205/before/`. Demo source remains unchanged. Review a small reverse patch against those copies if rollback is needed; no automatic reset/overwrite is performed.
