# Saved Build editing loop — 2026-12-06

Main application: `http://127.0.0.1:5173`. The existing dev servers are reused. This change completes the supported configuration round trip; it introduces no new renderer, authentication system, demo app or per-build GLB copy.

## Try the journey

1. Sign in, open `/account`, preview the desired NVX in Garage and choose **Start a build**.
2. The configurator is `/shop?mode=build`, implemented by `DiscoveryPage` → `BuildExperience23`. Studio is the product showroom, not this editor.
3. Select a category and an eligible part. Inspect opens its actual separate 3D preview. Return to the vehicle and use **Save build**, enter a name and confirm.
4. Open **My Builds**, or `/account?view=vehicle#my-builds`. Refresh the page or saved list. Each row contains the name, exact version, updated date, selected parts and **Continue build**. Rename and Delete are retained.
5. **Continue build** fetches a fresh backend record, even if the same ID is already open in memory. Review the current-catalog result, then use **Open saved build**. Confirm replacing an existing draft if prompted.
6. Replace/add/remove a supported selection, then **Save changes**. It updates the same record and retains its ID in the URL. Reopen from Account to confirm. **Save as new** remains the explicit copy operation.

Saved records survive refresh and a new authenticated session through the existing backend. Unsaved edits are in-memory and scoped to the account/editor lifetime; this is not an offline autosave implementation.

## Actual supported data and assets

Schema v1 remains `{schemaVersion:1, vehicleId, revision, selections:[{productId,category}]}`. A category is the existing logical selection group, not a verified physical mount. Exact product IDs identify the SKU/variant currently supported by the catalog. No active paint, independent color, physical-slot or custom viewer-option controls exist in this Build; unsupported fields are rejected, not silently invented or discarded.

Current public catalog data was read without mutation and copied into isolated test repositories:

| Role | Identity / actual asset |
| --- | --- |
| Vehicle | `yamaha-nvx-v2`; original `/models/nvx/nvx-v2.glb` via existing model resolver |
| Initial part | `ohlins` — Ohlins TTX, 25,000,000 VND; `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb` |
| Explicit replacement | `profender` — Profender X-Series, 8,500,000 VND; `/models/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb` |

The real catalog lists NVX V2 for both parts. This is catalog compatibility evidence, not physical fitment or calibrated mounting evidence. The vehicle remains the original model; the aftermarket part is previewed separately. No shock pair was duplicated, stock mesh hidden or assembly binding fabricated. Product/vehicle references resolve through existing assets; GLBs are not copied when saving.

## Reused systems and fixes

- Existing session/CSRF/Origin/rate rules, `StoreProvider`, Build draft provider, configuration validators, owner-scoped Saved Build service, 20-record capacity, create reservations/idempotency, revision CAS, Account library and existing 3D viewers are retained.
- PUT previously rejected an identical retry with 409 after an acknowledgement was lost. It now accepts an optional bounded `idempotencyKey`, using the same 8–80 character policy as POST. A private last-update receipt binds the key to owner, record, base revision and normalized editable payload in the same atomic write. Exact retries do not change the timestamp or revision. A changed payload, unrelated stale revision or superseded receipt still conflicts. Existing callers without a key retain their old concurrency contract.
- The frontend captures one immutable save intent and retains its key across failure/retry and verified same-account session resumption. A new target, base revision, owner or payload gets a new intent. Duplicate native Enter/clicks are guarded before state updates; success requires a validated backend acknowledgement. Late replies after leaving the editor cannot navigate or publish stale UI state.
- The editor vehicle is explicitly bound independently of the shopping preference. Start/Continue/version changes and accepted edits bind the editor; they do not write Garage default, saved associations or cart. A storefront action aimed at a different shopping vehicle cannot silently change that bound draft. Changing the editor version remains an explicit guarded action.
- Continue requests a fresh reviewed record. Ordinary renders do not repeatedly adopt it over edits. The exact saved identity remains in the URL after adoption/save so reload can retrieve that same record. Same-version Start keeps an existing editing identity rather than implicitly creating a new record.
- Previously, unavailable selections were filtered when loading and the next save could omit them; historical warnings could also reappear after dismissal. Merged local/server evidence is now retained as named unresolved references. Save and Copy stay blocked until explicit replacement/removal. The original saved record is unchanged until an acknowledged update. The old historical-warning union no longer overrides a deliberate repair. Reset also handles an unresolved-only draft; explicitly reselecting a moved SKU repairs that exact reference.
- Missing vehicle identity stays explicit and never borrows another NVX model. A missing part/asset does not cause a silent substitute. Existing viewer loading/error states remain authoritative.
- Continue wording and row IDs use the existing Account library. Its scoped dark tokens now cover secondary text, empty/error/unavailable states, fixing the light-theme muted text that was difficult to read on Account's dark background. No global theme or Account layout was redesigned.

## API

All endpoints remain under `/api/shop/account/builds` with the current authenticated session. Private ownership is enforced server-side, including for admins accessing another account's saved build.

| Endpoint | Contract used |
| --- | --- |
| GET `/` | Current account's records with current catalog review |
| POST `/` | Existing `{idempotencyKey,name,description,configuration}`; identical replay acknowledges the original record |
| GET `/:id` | Exact owner-scoped record; foreign/unknown ID is 404 |
| PUT `/:id` | Existing `{revision,name?,description?,configuration?}` plus optional `idempotencyKey`; revision and intent must match |
| DELETE `/:id` | Existing revision-guarded deletion |

There is no route/public-response/configuration-schema/index migration. The optional private `lastUpdate` receipt is internal; older records work without it. Only the latest receipt is retained, so a retry superseded by a later edit correctly requires conflict recovery. Metadata-only rename preserves historical references. No production state was backfilled.

## Changed files

| Area | Files |
| --- | --- |
| Editor state/navigation | `frontend/src/shop/discovery174/BuildDraft244A.jsx`, `buildDraft244A.logic.mjs`, `DiscoveryPage.jsx`; new `savedBuildSave236.logic.mjs` |
| Existing Build UI | `frontend/src/experience/commerce23/BuildPersistence236.jsx`, `BuildExperience23.jsx`, `BuildCommerceReview237.jsx`, `build-persistence236.css` |
| Account library | `frontend/src/shop/account/member/SavedBuilds236.jsx`, `frontend/src/shop/account/accountA/account-integrated.css` |
| Shared/backend | `shared/saved-builds236.mjs`, `backend/commerce/saved-builds/model.mjs`, `service.mjs` |
| Tests | New `tests/saved-build-save-intent.test.mjs`, `tests/build-editor-scope-20261206.test.mjs`; updated `tests/saved-builds236.backend.test.mjs`, `tests/saved-builds236.mongo.test.mjs`; current browser harness/evidence under `tests/browser/` and `artifacts/saved-build-loop-20261206/` |
| Documentation | This report; dated updates to `docs/NVX_STEP23_6_SAVED_BUILDS.md`, `frontend/PRODUCT.md` and the Account surface brief |

`frontend/src/shop/api.js` and the Saved Build routes are reused unchanged. Unrelated working-tree changes are preserved. Root before copies are under `artifacts/saved-build-loop-20261206/before/`; backend before copies/evidence are under `artifacts/saved-builds-backend-20261206/`.

## Verification and scope

- Fresh main-app preflight: Garage's version/action separation remained correct; embedded admin inbox search/read stayed Waiting, and an acknowledged isolated reply moved it to Active while retaining the selected thread.
- **247/247** targeted regression/logic tests passed. This includes Build/configuration/identity/navigation, new save-intent and editor-scope cases, shopping/default isolation, Garage, inbox and existing product/commerce contracts. Output: `../artifacts/saved-build-loop-20261206/logic-tests.txt`.
- Backend run: **26/26** combined tests passed (10 HTTP/service, 5 Saved Build adapters, 11 configuration tests). Some overlap with the frontend regression set is intentional; these counts are not summed as unique tests.
- Real local MongoDB 8.2.5: **8/8** passed, including keyed concurrent PUT replay, API restart/relogin, stable replay timestamps/revision, later-edit conflict, rejected-save preservation, ownership/CSRF/Origin, historical references and cleanup. The test owns its Mongo process, OS-assigned port, workspace directory and random database. It no longer uses shared port 27017. See `../artifacts/saved-builds-backend-20261206/mongo-verification.json`.
- Main-app browser verification: **6/6 cases PASS**, covering prior-feature preflight, desktop, mobile, unavailable-reference repair, natural recording and Account readability states. Desktop/mobile save → Account/refresh → Continue → update → reopen, failed saves/retry, lost create/update acknowledgements, same-account reauthentication, foreign-account denial and real original GLB foreground pixels passed. All six had zero JavaScript errors; rendering cases retained one Canvas with no detached draws. [Exact report](../artifacts/saved-build-loop-20261206/VERIFICATION.md) and [acceptance](../artifacts/saved-build-loop-20261206/acceptance.json).
- Frontend build passed. The one mechanical detector scan of the Build/persistence changes reported no findings; rendered contrast and interaction checks are separate evidence, not consequences of compilation.

Browser `/api` calls are remapped to a test-owned loopback listener using the actual production handlers over schema-valid disposable repositories seeded from the public catalog. Original local GLBs load through the main dev server. This proves real React/browser/viewer behavior with isolated data, not use of production customer accounts or Atlas durability. The separate Mongo run proves actual persistence/query behavior locally. Test authentication setup may use actual fixture HTTP endpoints plus reload rather than the auth form; auth UI is not redesigned or re-certified here.

No real customer build, catalog, source GLB or published-model binding was changed for testing. No Meshy call, credit use, dependency upgrade, credentials change, commit, push or deployment was performed. Mobile is Chrome viewport/touch emulation at approximately 390px; a physical keyboard/device, separate physical laptop and FPS/GPU benchmark remain untested. Fitted replacement still requires independently verified part-ready vehicle bindings and calibration; this task does not enable it.

## Recorded results and media

The desktop fixture saved and updated the same ID `7cf526f5-710e-427c-8235-77d8e05c3450`, revision 0 → 1. Mobile used `599b9dbb-20fa-4045-b621-96558de1afd6`; the independent recording used `c0f721c9-ed05-4ae1-85c5-bcc26a46a391`. These are disposable test records, not the user's builds. Shopping/default V3 and the existing cart remained unchanged while editing V2.

- [30.2s natural Save → Account/refresh → Continue → replace → Save changes → reopen recording](../artifacts/saved-build-loop-20261206/saved-build-loop-clip.webm). SHA-256: `5a81aa9fbc27da238aa9864d17340d01dbc2df003bde7022975fa5049ba17816`. [Eleven decoded settled frames](../artifacts/saved-build-loop-20261206/saved-build-loop-clip-decoded/filmstrip.png). No application seeking/time scaling was used.
- [Account desktop](../artifacts/saved-build-loop-20261206/account-readability-desktop.png), [mobile](../artifacts/saved-build-loop-20261206/account-readability-mobile.png), [empty](../artifacts/saved-build-loop-20261206/account-readability-empty.png), [error](../artifacts/saved-build-loop-20261206/account-readability-error.png).
- [Restored Build](../artifacts/saved-build-loop-20261206/saved-build-loop-clip-restored.png), [updated/reopened Build](../artifacts/saved-build-loop-20261206/saved-build-loop-clip-updated-reopened.png), [mobile reopened Build](../artifacts/saved-build-loop-20261206/mobile-loop-updated-reopened.png).
- [Named unavailable reference with blocked Save/Copy and explicit removal](../artifacts/saved-build-loop-20261206/unavailable-reference-unresolved.png). The saved cloud record remains unchanged at this stage.

Final-state body/secondary text measurements include Account intro 10.284:1, part price 10.129:1 (mobile 9.704:1), empty text 10.214:1, unavailable text 13.807:1 and error text 14.363:1. Finish review found the shared light-theme secondary hover still affected Refresh; a scoped navy/pearl hover correction now measures **14.659:1** on desktop/mobile with a 44px target. Native Tab retains its solid 2px focus outline. A real isolated 503 → Refresh → 200 check cleared the error. [Hover/focus/retry acceptance](../artifacts/saved-build-loop-20261206/account-hover-capture-acceptance.json). These are measured rendered states, not physical-device coverage. Historical failed/probe captures are preserved separately and not presented as final acceptance.

The two exact mobile restore/reopen captures were additionally replaced after real GLB readiness: both full-page 390px images show the original NVX V2 and exact selected part, with revision 0 → 1 under the same saved identity. [Separate mobile recapture verification](../artifacts/saved-build-loop-20261206/mobile-restore-capture-acceptance.json). Initial loading screenshots are historical, not restoration/render proof.

The independent full finish review accepted the preserved layout/world and supported flow, with one secondary-hover contrast fix. The scoring-only follow-up returned **disposition: ship** for that resolved fix, with no observed fix-induced regressions. [Full review](../artifacts/saved-build-loop-20261206/FINISH_REVIEW.md) and [scored verdict](../artifacts/saved-build-loop-20261206/FINISH_VERDICT.md). This is not whole-surface user design/motion approval or physical-device/FPS certification. Existing DESIGN.md and sidecar were preserved; this is an ordinary functional extension.
