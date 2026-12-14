# Step 23.6 — Saved Builds, Garage 2.0 and cross-device persistence

Saved Builds extends the existing Build Studio at `/shop?mode=build` and Garage at `/account?view=vehicle#my-builds`. It uses the existing API session and the configured MongoDB database. No new authentication flow, vehicle renderer, asset pipeline, or deployment is required. The current Saved Vehicles area is unchanged.

**2026-12-06 integration update:** the main Account/Build editing loop now has an independent editor vehicle, fresh Continue review, guarded unavailable-reference repair and optional idempotent PUT acknowledgement replay. [Current implementation and verification](DTH_SAVED_BUILD_LOOP_20261206.md) supersedes the earlier opening/save behavior below; the original Step 23.6 test counts are historical evidence, not a claim that those exact suites ran again today.

## Stored data and indexes

`store_saved_builds` stores a server-generated UUID v4 `id`, internal `userId` and owner `slot`, `name` (1–80 characters), optional `description` (up to 500 characters), `configuration`, server `revision`, `createdAt` and `updatedAt`. The owner and creation bookkeeping (`idempotencyKey`, `requestHash`, `pendingUntil`) are internal. The exact NVX ID is in `configuration.vehicleId`.

The configuration reuses Step 23.5A schema v1: `{ schemaVersion: 1, vehicleId, revision, selections: [{ productId, category }] }`. Persisted configuration revision is `0`; the enclosing saved record has its own revision for concurrent writes. One selection is allowed per valid category. The configuration validator rejects unsupported vehicles and schema versions, unrecognized fields, invalid IDs and duplicate selections. No prices, cart data, verified mount slots, asset bytes, or replacement claims are stored. There are no verified assembly slots in the active Build selection contract at this step.

| Index | Purpose |
| --- | --- |
| Unique `id` | Stable public record identity. |
| Unique `(userId, slot)` | Enforces 20 builds per owner even during concurrent creation. |
| Unique `(userId, idempotencyKey)` | Deduplicates retry of a create while the original record exists. |
| `(userId, updatedAt DESC, _id DESC)` | Owner list in recent-edit order. |
| TTL `pendingUntil`, `expireAfterSeconds: 0` | Cleans up interrupted, unpublished five-minute reservations. Expired owner reservations can also be reclaimed on create. |

The API provisions indexes on the first authorized create. Starting the backend does not provision this collection. The configured MongoDB user needs ordinary read/write and index creation permission for this collection. A reservation is only published if the owner is still enabled; account deletion disables the owner and purges that owner's builds, along with the existing account cleanup. This implementation works with MongoDB standalone and does not require a transaction or data migration.

## API and conflicts

All routes below are under `/api/shop/account/builds`. They require the existing session cookie. Writes use the existing Origin, CSRF and write-rate rules; JSON input is limited to 32 KB. All saved-record queries use the authenticated owner ID. A valid ID belonging to another account is treated as missing (`404`), including for admins.

| Method and path | Input and result |
| --- | --- |
| `GET /` | `{ data: [record, ...] }` with current catalog review. |
| `POST /` | `{ idempotencyKey, name, description?, configuration }`. Returns `201` with `{ data: record }`, or `200` with the existing record on an identical replay. A changed intent with the same key returns `409`. |
| `GET /:id` | `{ data: record }` with current catalog review. |
| `PUT /:id` | `{ revision, name?, description?, configuration?, idempotencyKey? }`. At least one editable field is required. An atomic update increments the server revision; an exact keyed replay acknowledges that operation without another increment. Other stale/changed intents return `409`. |
| `DELETE /:id` | `{ revision }`. Returns `{ data: { id } }`. A stale revision returns `409`. |

Create and configuration edits validate the exact NVX and every selected product against the server's current catalog. Rename and description edits can preserve historical selections. Read responses include `catalogReview`: whether the vehicle is published, product rows with `available`, `missing`, `inactive`, `incompatible` or `category-changed` status, and a current VND estimate when the full build can be priced. An incomplete estimate is shown as unavailable. Opening a saved build can show a separate estimate for eligible parts; unavailable parts remain named unresolved references in the editor and unchanged in the cloud record. Save/Copy require their explicit replacement or removal. No substitute product or alternate NVX version is selected automatically.

## Build to Garage

1. Sign in to the API-backed store, open Build and choose an NVX version. Add eligible parts, then use **Save build**, enter a name and confirm. Saving a stock-only configuration is allowed.
2. From **My DTH → Garage → Saved builds**, review the vehicle, parts, current estimate and catalog warnings. Use **Continue build** to fetch, review and adopt a record. If opening would replace the current draft or switch the active Build version, it asks first. Adoption binds the editor vehicle independently; it does not change the shopping preference, account's saved vehicles, default vehicle, or bag.
3. **Save changes** edits the open cloud record; **Save as new** creates an independent record. Garage supports metadata-only rename and explicit deletion confirmation. If the record changed on another device, reload its latest revision before confirming another update or deletion. An open Build can refresh the saved record directly or keep its draft and save a copy.
4. On a second device with the same API, configured database and account, open My Builds and fetch or refresh the list. On the first device, refresh the Garage list or use **Refresh saved build** in Build to retrieve the update. No WebSocket is needed. The existing API-mode sign-in gate prevents anonymous editing; the validated Saved Build deep link survives sign-in, and authenticated drafts are kept in memory and scoped to the identity and active NVX.

## Changed files

- Shared/API: `shared/saved-builds236.mjs`, `backend/commerce/app.mjs`, `backend/commerce/models.mjs`, `backend/commerce/saved-builds/{model,service,routes}.mjs`, `frontend/src/shop/api.js`.
- Build: `frontend/src/experience/commerce23/{BuildExperience23.jsx,BuildPersistence236.jsx,build-persistence236.css}`, `frontend/src/shop/discovery174/{DiscoveryPage.jsx,useSavedBuildLoad236.js,savedBuildLoad236.logic.mjs}`, `frontend/src/experience/access181/access.logic.mjs`, `frontend/src/experience/refinement232/refinement232.css` (scope the existing missing-image fallback to its receipt tile).
- Garage: `frontend/src/experience/commerce23/Account23.jsx`, `frontend/src/shop/account/AccountPage.jsx`, `frontend/src/shop/account22a/{AccountPanels22A.jsx,account22a.css}`, `frontend/src/shop/account/member/{SavedBuilds236.jsx,saved-builds236.css}`. The account style fix confines missing product images to their recommendation tiles so they cannot cover My Builds actions.
- Tests: `tests/{saved-builds236,saved-builds236.backend,saved-builds236.mongo,build-saved-load236}.test.mjs`, `tests/browser/{saved-builds236,saved-builds-garage236}.mjs`.

## Verification

| Check | Result |
| --- | --- |
| `node tools/verify-premium24.mjs` | 1,691 existing regressions passed, including Account, Garage, Cart, Product, Admin and hotspot suites. |
| Saved Builds logic/HTTP fixtures, saved-build loading, Step 23.5A configuration and Step 23.4B.0 assembly suites | 42/42 passed. |
| Isolated real API and MongoDB, with browser acceptance enabled | 8/8 passed. Independent signed-in Chrome contexts at 1,366 px and 390 px exercised save, Garage-to-Build open, edit, PC conflict/reload, copy, rename, cancel/delete and unchanged shopping bags. |
| Garage browser fixture | Passed desktop and mobile layout, keyboard focus, empty state, refresh, network error and rename/delete conflict recovery with intercepted API responses. |
| Step 23.5A Build Comparison browser regression | Passed on a spare localhost port with synthetic GLBs and an intercepted catalog: one vehicle canvas, keyboard review, vehicle/session switching, mobile layout and unchanged bag. |
| `npm run build --workspace frontend` | Passed (6.56 s for the final build). |

The API integration test connects only to `127.0.0.1:27017` and uses a randomly named test database and test accounts. It verifies authentication, CSRF and Origin checks, validation, concurrent create retries, owner isolation, a two-session revision race, persistence across API restart, current prices, inactive product handling and account deletion cleanup. To run it on Windows with a local MongoDB instance:

```powershell
$env:DTH_SAVED_BUILDS236_LOCAL_TEST='1'
node --test tests/saved-builds236.mongo.test.mjs
```

Set `DTH_SAVED_BUILDS236_BROWSER=1` to add browser acceptance against that same local API and database. It requires Playwright and Chromium (or paths via `DTH_PLAYWRIGHT_MODULE` and `DTH_CHROMIUM_EXECUTABLE`) and local port `5236` free. This browser run blocks GLB requests so it verifies configuration persistence independently of rendering. The separate `node tests/browser/saved-builds-garage236.mjs` uses an intercepted API for responsive Garage, focus, errors and conflict coverage. Neither test uses the developer's existing server or live account.

## Current limits and Step 23.7 requirements

Cross-device sync shares saved configuration records. GLB files still follow the existing asset publication workflow. Prices and fitment are catalog estimates; neither verifies physical fit. Atlas and separate physical devices were not used for testing this step. No Atlas migration, seed, credentials change, GLB edit or Git commit is part of this step.

If PC and laptop run separate local checkouts, both need the Step 23.6 code. After the changes are reviewed and pushed on `feat/story-shop-ultra-pc-20261026`, a laptop already on that branch with a clean working tree can update with `git pull --ff-only`. Run the project's existing backend and frontend in API mode on each device, or connect both frontends to the same updated backend. The running backends must use the same configured MongoDB database; sign in separately on each device. A saved build then appears via My Builds refresh, without copying local storage, credentials, or GLBs between devices.

For future 3D replacement, publish `nvx-v2-part-ready-v1.glb` through the asset pipeline, prove stock-part isolation in that exact asset, and register its exact URL, SHA-256 and source-space revision. Review calibration against the exact vehicle and aftermarket identities, then pass the versioned quaternion profile through the existing Step 23.4B.0 binding checks. Confirm whether the aftermarket GLB already represents a pair before instantiating it. Keep placement and availability separate from commercial compatibility and prove attach/remove, stock restore and renderer ownership with the real assets before enabling replacement. A new persisted assembly claim would require its own validated contract and migration strategy; Step 23.6 stores none.
