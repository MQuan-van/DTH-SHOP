# DTH desktop functional readiness — 2026-12-08

## Scope and acceptance

Desktop/laptop only: 1366×768, 1920×1080 and usable narrowed windows. Mobile is outside current project scope. Complex 3D presentation, cinematic cameras, shaders, parallax and animation upgrades are intentionally deferred and do not block functional acceptance. Existing model loading, exact vehicle/part selection, supported attachment and build save/restore remain functional requirements. Keep source assets, validated AI recovery, data and existing working implementations intact.

This milestone reuses still-applicable evidence and adds representative cross-flow, publication and local-launch verification. Prior results are dated evidence, not new runs. A successful build alone is not runtime/GLB proof. The table records the supported desktop demo scope, not certification of every catalog model, physical fitting, production Atlas or the academic project as a whole.

## Status matrix

| Function | Status | Evidence | Remaining work/limit |
| --- | --- | --- | --- |
| Authentication/session/ACL | Đạt | Current actual UI Sign in/Sign out/private-route reload; source-region equivalence and current HTTP/real-Mongo launcher session/ACL checks | Normal backend/network must be available. No production-account mutation was used. |
| Account/Profile | Đạt | Current combined demo reaches actual email/member facts; retained Account/DeleteDialog contracts and prior Account API evidence | Existing Profile is read-only. Name/phone/avatar editing is not an established capability. |
| Garage state separation | Đạt | Preview V2 → Build V2 while saved/default V3 remains; current owner/handoff logic tests and combined browser assertions | Shopping vehicle is separate from preview/default/editor; only explicit shopping selection changes it. |
| Build/Saved Builds | Đạt | Current save→Account refresh→Continue→replace→same-ID update→reopen; real private Mongo launcher read/relogin/update; prior failure/idempotency/ACL cases reused | Supported schema stores exact vehicle/category/product references. No independent paint/physical-slot/camera editor is claimed. |
| Product/model loading | Đạt | Actual current V2/V3 and Ohlins render; original bytes/hashes preserved; cold Garage load and forced WebGL failure/Retry verified after the fix | V1 has no declared local GLB. Fitted replacement is not asserted; see asset prerequisites below. |
| Admin asset/product publication | Đạt | `publication/acceptance.json`: 9 grouped real-main-app checks and 9 regressions; exact reviewed GLB/poster export, hidden draft, explicit visibility, Product/Studio real rendering | Isolated synthetic job around existing real bytes, not restored historical provider metadata or public publication. |
| Bag/demo checkout/Orders | Đạt | Current combined 2×25M VND order/reload, current 35-case API/checkout suite; prior replay/503/expired-session/edited-bag cases retained | Memory-only raw contact draft does not survive hard reload. Payment remains demo. |
| Admin processing/customer refresh | Đạt | Current actual Admin UI transition and customer Refresh; current legal-transition/CAS/ACL tests and prior 8 real Mongo cases | Order status remains separate from payment; customer sync is Refresh/reload. |
| Customer/Admin Messages | Đạt | Current same-conversation customer/admin reply through Account, email search, Waiting→Active, owner denial; current Inbox API tests and prior 6 real Mongo cases | No fake online staff or provider notifications; fixture messages never target real customers. |
| Representative desktop demo | Đạt | Current 1366×768 and 1920×1080 combined journeys; raw 44s laptop clip; detailed `journey/acceptance.json` | Browser uses real handlers with isolated repository doubles. Mongo behavior is proved separately, not inferred from browser reload. |
| Reproducible main-app setup | Đạt | New opt-in real-Mongo test API: 6/6 tests; actual CLI5000→Vite5173 health/catalog smoke, `stop` exit0/closed port/removed owned roots | Needs installed local mongod; disposable data is removed at shutdown. No accounts/passwords are seeded. |
| Mobile | Ngoài phạm vi | User's current scope | Preserve existing code; no new implementation or acceptance work. |
| Extra 3D presentation | Chủ động làm sau | `DTH_VISUAL_3D_BACKLOG.md` | Not a functional blocker. |

## Environment and data boundaries

At the start no listener was present on normal ports 5000/5173. One main-application Vite server at 5173 was started and shared for verification. The documented disposable API was later smoke-tested on5000 with an owned local Mongo process, then stopped cleanly; it is not left occupying the development port. No Atlas connection or duplicate normal backend was started. Fresh browser checks use the actual app/current handlers with isolated test data; database behavior is reported separately. No real customer message/order, charge, Meshy generation, original GLB/recovered-state rewrite, public publication or reset/seed of the current catalog occurred.

Prior source Git HEAD is `12df868`; the working tree contains many intentional existing edits and untracked milestone modules. This milestone preserves them and records targeted current-source/evidence checks rather than treating a dirty tree as an error.

## Evidence reused

- `DTH_ACCOUNT_A_INTEGRATION_20261205.md` and `artifacts/account-a-integration-20261205/`.
- `DTH_ACCOUNT_GARAGE_INBOX_20261206.md` and `artifacts/account-inbox-20261206/`, `artifacts/account-inbox-backend-20261206/`.
- `DTH_SAVED_BUILD_LOOP_20261206.md` and `artifacts/saved-build-loop-20261206/`, `artifacts/saved-builds-backend-20261206/`.
- `DTH_DEMO_ORDER_LOOP_20261206.md` and `artifacts/demo-order-loop-20261206/`, `artifacts/demo-order-backend-20261206/`.

Fresh evidence is under `artifacts/desktop-functional-20261208/`. The primary run/demo guide is [DTH_DESKTOP_DEMO_GUIDE_20261208.md](DTH_DESKTOP_DEMO_GUIDE_20261208.md).

## Confirmed functional defect fixed

`frontend/src/shop/account/accountA/VehicleScene.jsx` used a `CanvasUnavailable` component whose mount effect reported failure. Installed R3F9.8.1 mounts its Canvas fallback child even when WebGL is healthy. Cold login therefore briefly showed a false “Interactive 3D unavailable / Retry3D” before the real model overwrote it with ready. Baseline history showed loading→error→loading→ready while both WebGL2 context creations succeeded and no renderer exception occurred.

The fallback is now passive text; only actual renderer exceptions reach `SceneBoundary`. Existing real context-loss handling, Retry, loading/validation, original geometry/materials, camera and animation remain. Post-fix cold history is loading→ready with actual V3 foreground pixels; a controlled real `getContext` failure still produces the proper error, and restoring capability followed by UI Retry loads the real model. Source cause/before copy: `account-load/FUNCTIONAL_FIX.md`; browser history: `journey/probe/`. This is a functional loading-state correction, not visual upgrade work.

## Fresh verification

| Check | Actual result / evidence |
| --- | --- |
| Current A/B/E focused logic contracts | **23/23 PASS**, `evidence-contract-tests.txt`; four exact source regions match prior copies; 21-file current manifest is not fabricated historical equivalence |
| Current checkout/order/Saved Builds/Inbox service/HTTP regressions | **35/35 PASS**, `current-api-tests.txt` |
| Account scene regression after fix | **10/10 PASS**, `account-load-scene-tests.txt`; existing aspect-ratio math tests are not new mobile acceptance |
| Publication regression | **9/9 PASS**, `publication/publication-tests.txt` |
| Actual current main-app combined journey | **2/2 PASS**, 1366×768 with29 grouped checks and1920×1080 with31; final restored V2 is loaded; `journey/acceptance.json` and `journey/VERIFICATION.md` |
| Cold Garage load and genuine failure/Retry | **PASS**, `journey/probe/result.json`, `forced-result.json`; expected forced renderer error is not a normal-flow failure |
| Main-app publication / GLB | **9/9 grouped checks PASS**, `publication/acceptance.json`; actual Admin preview, exact source proof, Product and Studio render |
| Real local Mongo/current API launcher | **6/6 PASS**, `launcher-tests.txt`, `launcher/verification.json`; grant/revoke/ACL, build read/relogin/update, occupied port, interrupted startup and complete CLI exit |
| Documented normal proxy smoke | **PASS**, `manual-api-smoke.json`: main5173→API5000→ownedMongo, 24 products/3 vehicles; stop exit0, no5000 listener or owned run dirs |
| Frontend build after final source fix | **PASS**, 1015 modules,8.29s; `build.txt` |

Counts describe separate suites, not a claim of unique cumulative coverage with earlier runs. Prior 8 Saved Build Mongo,6 Inbox Mongo and8 order Mongo checks remain dated evidence; they were not all rerun. The new launcher Mongo tests supplement them. Original V2/V3/Ohlins hashes were checked before/after browser runs; no model was replaced to pass. Current fingerprints for39 source/dependency/test files are in `source-manifest.json` for future freshness comparisons.

## Representative data, recording and reproduction

The browser catalog is the explicitly dated read-only Dec6 snapshot:24 products/3 NVX vehicles. Ohlins productID `ohlins`, Yellow-Black,25,000,000VND, actual preorder; shopping/order V2 quantity2 → backend50,000,000VND. Saved defaultV3 stays distinct. Build starts with Ohlins, reopens, replaces with supported Profender and saves the same record/revision. These references are not inferred from asset names or provider status.

Main raw video: `journey/desktop-demo-laptop.webm`,44s,1366×768, SHA-256 `a230249e7f66613b78aa31b4544ec54f066ff33fe3d6e2c8132581be6e1eb252`. It includes actual customer Sign in, Garage, real models, Save/Account/reopen/update, order, actual Admin processing, customer refresh, Account customer/Admin Messages and Sign out. Admin role bootstrap uses real fixture HTTP sessions; it is not a recording of manually typing Admin credentials. Exact IDs/revisions are in the acceptance JSON. Offline frames/filmstrip were reviewed; animation clocks or live app state were not sought or accelerated.

Supplementary publication video: `publication/publication-main-app.webm`,16.52s,1366×768, SHA-256 `6b60eff1188243c49659e0c27c12751f6fb67b025c06f5132ed0d9d734735566`. It uses existing40,150,392-byte GLB hash `1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5` around a clearly synthetic test job. No historical provider task ID/job recovery is invented. Source, poster and private state hashes remain unchanged. Test product publication stays inside isolated files/catalog; no NVX published pointers change.

The guide's default-port setup was exercised, not just documented. Register test users at the actual UI using a dedicated browser profile; terminal-only `grant-admin` can promote only an existing `@dth.test` user in the owned temporary database, revoking its sessions. There is no public role-grant endpoint or seeded password. Stop cleanup was verified. Full steps, required executable/runtime and environment failures are in the guide.

## Files created or changed

- **Application:** modified only `frontend/src/shop/account/accountA/VehicleScene.jsx` in this milestone; other business/viewer/source modules remain intact.
- **Local test setup:** new `tools/run-desktop-test-api.mjs`, `tests/desktop-test-api.test.mjs`.
- **Browser verification:** new `tests/browser/desktop-functional-20261208.mjs`, `tests/browser/desktop-publication-20261208.mjs`; isolated harness/catalog, probes, media decoders/verification, source manifest and logs in the artifact directory.
- **Docs/context:** this ledger, new `DTH_DESKTOP_DEMO_GUIDE_20261208.md`; updated `README.md`, `ROADMAP_VI.md`, `DTH_DESKTOP_LAPTOP_ACCEPTANCE.md`, `frontend/PRODUCT.md`.
- Before copy of the one application edit is under `account-load/before/`. Existing working-tree edits, lockfile versions, credentials, source GLBs, recovered AI state, catalog and publication bindings are preserved. No branch/reset/commit/push/deploy.

## Remaining functional defects, limits and deferred work

**No unresolved blocking functional defect remains in the tested, supported desktop representative scope.** Profile is deliberately read-only for the facts/API currently supported. Normal use still needs its backend/database/network. Raw checkout contact recovery is memory-only across the supported SPA session flow, not hard reload. Local test records are disposable at shutdown; browser repository-double persistence is not Mongo durability. Physical Windows Ctrl+C, native zoom, production Atlas and GPU/FPS were not certified; normal stop/abort and complete CLI exit were checked.

**Asset prerequisites, not deferred aesthetics:** local V1 GLB is not declared; demo uses actual V2/V3. Real fitted replacement is unavailable until part-ready geometry/stock isolation, exact model hashes/coordinate-space bindings and reviewed calibration exist. Current Build config and separate part preview are verified; no mesh hiding, guessed transforms, duplicated shock pair or another vehicle's geometry simulates replacement. This milestone does not certify live production published-model overrides or every catalog asset.

**Outside scope / deliberately later:** mobile; complex animation/transition polish, cinematic cameras, parallax, shaders, lighting/post-processing upgrades and new 3D showcases. These remain in `DTH_VISUAL_3D_BACKLOG.md` and do not block this business-flow milestone. A new required model-load/select/save/restore failure would remain an eligible functional defect, not be put into that backlog.
