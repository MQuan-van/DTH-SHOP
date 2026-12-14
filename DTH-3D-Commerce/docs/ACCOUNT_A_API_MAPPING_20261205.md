# Account A integration contract audit — 2026-12-05

This is a source/contract audit for adapting the approved isolated Account A presentation to `/account`. The audit changed no application code, server configuration, credentials, models, application database records or Git configuration. It did not send a support message. Source inspection is not a browser, GLB, FPS or integration-test pass.

## Verified function mapping

All HTTP paths below are relative to the existing `/api/shop` base. `frontend/src/shop/api.js` owns credentials, CSRF, timeouts and session generation; the layout should consume these existing functions.

| Account A surface | Existing frontend owner | Verified API / data contract | Integration consequence |
| --- | --- | --- | --- |
| Session/profile identity | `StoreProvider` / `AccountContent` / `MemberArea` in `frontend/src/shop/useStore.jsx` and `frontend/src/shop/account/AccountPage.jsx` | `GET /auth/me` via `currentUser()` returns `{user, csrf}`. `publicGarageUser()` exposes `id`, `email`, `role`, `savedVehicleId`, `garageVehicleIds`, `garageRevision`, `createdAt`. | Preserve checking-session, connection error/retry, PREVIEW/FLOW/API and keyed-owner lifetimes. |
| Profile details | Existing `ProfilePanel22A` and `member.store.user` | Read-only public user fields above. The inspected backend router/model/API adapter contains no profile name/phone/avatar update, email-change or password-change endpoint. | Do not import the demo profile reducer, delayed success, fictitious name/phone, or claim account edits were saved. Present existing verified account details and garage links. |
| Garage list | `useGarage()` | `loadAccountGarage()` → `GET /account/garage` returns `{user, garage:{vehicleIds, defaultVehicleId, revision}}`. Garage maximum is the three exact NVX IDs. | Reuse the hook rather than demo localStorage garage state. Catalog and loading/error states remain explicit. |
| Add/remove/default/clear default | `useGarage().mutate(action, vehicleId)` | `updateAccountGarage({action, vehicleId, revision})` → `POST /account/garage`; allowed actions are `add`, `remove`, `set-default`, `clear-default` (`vehicleId:''` for clear). Exact owner comes from session. Revision conflict returns 409. | Only the first saved vehicle automatically becomes default. Removal clears that default and does not select another. Preserve successful acknowledgement and conflict refresh. |
| Legacy vehicle preference | `saveAccountVehicle(vehicleId)` | `PUT /account/vehicle` uses the same garage service, atomically adds/makes default or clears default. | Available for existing compatibility callers; the new account should keep the revision-aware garage writer. |
| Preview and shopping vehicle | Local preview selection; `store.vehicleId`; `accountVehicleHref()` | `accountVehicleHref('build', id)` → `/shop?mode=build&vehicle=id`; shop adds `fit=match`. `readAccountVehicleHandoff()` validates exact supported NVX/catalog ID and distinct saved-build intent. | Preview, saved default and shopping vehicle are separate. Preview changes neither backend nor shopping state. Preserve normal anchor/new-tab navigation for Build/Shop handoff. |
| Saved builds | `SavedBuilds236({standalone=false})` | `listSavedBuilds`, `getSavedBuild`, `createSavedBuild`, `updateSavedBuild`, `deleteSavedBuild` use `GET/POST /account/builds` and `GET/PUT/DELETE /account/builds/:id`. UI rename `{name,revision}`; delete `{revision}`. Public record: `id,name,description,configuration,revision,createdAt,updatedAt`, optionally server `catalogReview`. | Reuse the existing owner-keyed library. It keeps current-price estimates and removed/inactive/incompatible-part warnings, and opens saved configurations through `savedBuildHref236()`. No demo sample-build count or vehicle-only preview substitutes for loading a saved build. |
| Orders list/search/pages | Existing `MemberArea` handlers, consumed by `OrdersPanel22A` | `loadAccountOrders({page,search})` → `GET /account/orders?page=…&q=…` returns `{data,total,page,pageSize}`. Backend page size 8; query max 64; literal escaped search over order ID and line name. | Use authoritative records and parent navigation/retry. Do not search only the loaded page then imply it is the whole history. |
| Order detail | Existing `OrderDetail` node / `OrderContent` | `loadAccountOrder(id)` → `GET /account/orders/:id`; authenticated owner lookup; foreign/missing order 404. Snapshot includes `id,lines,total,subtotal,delivery,currency,paymentStatus,status,demoOnly:true,createdAt,quotedAt,quoteFingerprint,checkout`. | Pass the existing order-detail node to the new presentation or retain its handlers and errors. Do not synthesize a receipt from a catalog row. |
| Payments | `orderPaymentSummary(order)` | Read-only order snapshot: `paymentStatus:'simulated'` maps to `Simulated — no charge`; `checkout.paymentMethod:'demo-cod'` maps to `Pay on delivery — demo only`; missing data is `Not provided`. No payment-method management or transaction endpoint was found. | A Payments view may present order facts. It cannot imply a paid state, bank charge, saved card or new financial action. |
| Customer messages | `SupportProvider`, `Support232`, original `ChatThread({conversationId,onMeta,composerTools})` | `POST /chat/conversations {}` opens the customer's single conversation. `GET .../:id/messages` supports `after`/`before`; `POST .../:id/messages` sends `{clientId,text,image}`. Other existing routes handle read sequence, typing, authenticated images and `/chat/events` SSE. | Reuse original messaging, retry and realtime handling. Remove demo conversation fixtures, message timers and fake acknowledgements. Do not send test messages to live staff during verification. |
| Administrator messages | `Support232` and existing admin routes | Customers open their own conversation; admin `POST /chat/conversations` is rejected with 403 and “Select a customer conversation from Inbox.” Admin support link is `/admin/inbox`. | Keep role-gated Inbox navigation. Do not create an admin/customer self-conversation. |
| Sign out | `member.signOut()` → `store.logout()` | `POST /auth/logout {}` invalidates the current session, disconnects its support stream, clears the cookie. Store cleanup clears account, bag, vehicle, last order and retained checkout state after acknowledgement. | Keep locking, pending label and `exitError`; do not replace this with a local demo reset. |
| Delete account | Existing parent `DeleteDialog` via `member.onDelete()` | `deleteAccount(password)` → `DELETE /auth/account {password}`. Backend verifies password, disables owner, disconnects support, purges support/messages/images, deletes sessions/orders/saved builds/user, clears cookie. | Preserve current-password entry, irreversible confirmation checkbox, busy lock, safe cancel focus and error state. Only a concrete user action may invoke deletion. |
| Admin catalog | Existing role link and server guards | Account exposes `/admin` only when `store.user.role === 'admin'`; API has independent authenticated/admin middleware. Public registration always creates a customer. | Keep existing role restrictions. No demo role selector or new authorization logic. |

## Adapter and routing boundary

`AccountPage.jsx` imports the current layout as `AccountOne22A` from `experience/commerce23/Account23`. `MemberArea` is mounted with `key={store.user.id}` and supplies:

```js
{
  store, view, orderId, page, search, draft, setDraft,
  records, error, loggingOut, signOut, exitError,
  go, openOrder, heading,
  retry: () => setRetry(n => n + 1),
  onDelete: () => setRemove(true)
}
```

The layout also receives `orderDetail`, already built from `OrderDetail` with the existing back behavior. Existing URL views are `overview`, `vehicle`, `orders`, `security`; unknown `view` currently becomes `overview`. Preserve `/account?view=vehicle#my-builds`, `/account?view=orders`, detail `order`, paging `page`, search `q`, and `?account=classic` rollback. A local presentation-only Messages tab can consume the existing support contracts without inventing a new server route.

The outer `StoreProvider` → `AccessBoundary181` remains authoritative. `accessDecision()` guards store paths, shows session checking/errors/login, and does not turn PREVIEW into simulated authentication. Its sanitized return handling preserves validated account orders/build intents and role restrictions. The account layout must not bypass it.

## Identity, cancellation and revision requirements

- `api.js` uses `credentials:'include'`, the current CSRF token, and an `AbortController` with a default 15-second timeout. A failed API never silently enables FLOW. Authentication/logout/delete advance API `authGeneration`; garage and saved-build calls reject stale generations. Do not use demo delayed success as request acknowledgement.
- `StoreProvider.setUser()` advances the identity epoch; identity changes clear private last-order/cart/return state. `updateGarageProfile(next, expectedEpoch)` accepts only matching current owner, role and epoch, and merges only garage fields. It does not change epoch or shopping vehicle.
- `useGarage` owns `live`, request sequence, ready flag, write lock and revision. It verifies returned owner, exact identity epoch and latest request through `acceptGarageResponse()` / `verifyGarageEnvelope()`. Cleanup invalidates in-flight sequence; 401 signs out; 409 refreshes while preserving the conflict error. Visibility reconciliation skips writes in progress.
- Existing order list effects use `active` cleanup and owner/query key; details use `live` cleanup keyed by order and owner. `MemberArea` keyed-owner remount prevents results crossing owners.
- `SavedBuilds236` keys the private library by owner ID, permits one operation token, checks mounted/current operation before state writes, relies on API session-generation rejection, checks epoch before a 401 clears the user, and preserves 409 revision-review UI. It is explicitly API-only.
- `Support232` uses `contextKey = JSON.stringify([id,kind,epoch,path])`; opening/thread state is invalidated on context change and async conversation results verify that context. `ChatThread` is keyed by context plus conversation. Its live cleanup, stable `clientId` retry, persisted message acknowledgement, cursor merge and original send code must remain intact. `SupportProvider` keys SSE by user/role and calls guarded `endSupportSession()` on revocation.
- Account scene interaction must remain blocked for open dialogs and `.dth-support-panel`; current `Account23` uses a body observer for those states. The account controls separately gate catalog loading/errors and writes.

## CSS and shared shell

`AccountContent` renders `.dth-container` plus its CSS-module root with `data-account-shell="one"` for signed-in users. Current `Account23` installs/restores `html[data-dth-account-one]`; `account22a.css` combines those flags to reset the outer width/padding. A replacement needs an equally scoped account-root reset or preservation of that lifecycle.

The current route already has one shared shell header: `DTHNavigation23` renders `.dth-header.c23-header.p24-nav` on `/account`, plus vehicle/account/cart callbacks. `StudioHeader26` is selected only for the default `/` studio. Header height is reported to `--dth-one-header-height`; root `data-dth23` and `data-dth-store` flags are installed/restored by their existing owners. The shell demo banner, footer, notices, cart and vehicle picker remain present. The demo's standalone header and demo controls should not become duplicate production navigation.

## Existing local-server check

Read-only checks on 2026-12-05:

| Probe | Observed |
| --- | --- |
| `GET http://127.0.0.1:5173/account` | HTTP 200, `text/html`, Vite React refresh script. Loopback listener PID 14268 (`node.exe`). |
| `GET http://127.0.0.1:5000/api/shop/health` | HTTP 200, JSON `{success:true,demoOnly:true,paymentMode:'simulation'}`. Loopback listener PID 8336 (`node.exe`). |

The first sandboxed socket probes were denied by socket access permissions; read-only escalated HTTP/netstat/Get-Process probes succeeded. This establishes reachability only, not React/WebGL rendering, authentication or database correctness. No new server was started and no existing server was restarted.

## Git parent-directory check

The nested workspace has no `.git`. The real repository root is `E:/Greenwich/Final-Project_GRE/DTH-SHOP`, with `.git` there. Ordinary sandbox `git status --short` reproduced `fatal: cannot change to 'E:/Greenwich/Final-Project_GRE/DTH-SHOP'`; the same read-only command with the parent visible succeeded, showing many existing modifications/untracked paths. No reset, checkout, permission edit, safe-directory change or global config edit was needed. Use read-only escalated status/diff when preservation review requires that parent repository.

## Isolated integration/browser fixtures

The strongest reusable fixture is `tests/fixtures/customer-journey-harness-20261202.mjs` → `startJourneyHarness()`. It never imports `backend/server.mjs` or reads `.env`. It starts a private `mongod.exe` with a fresh temporary data directory and random nonstandard loopback port, verifies its PID/bind/port/dbpath, imports the existing `makeApp()`, and starts private API plus API-mode Vite on random ports. It sets test-only asset paths, clears Meshy key/base, seeds its recorded catalog, and creates two fictitious customers. `C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe` exists (77,354,496 bytes).

Reusable handle:

```js
const harness = await startJourneyHarness();
try {
  // harness.origin, harness.api, harness.owner, harness.other, harness.password
  // await harness.request(path, { method, body, session })
  // await harness.records(harness.owner.id)
  // await harness.verifyAssets()
  // Browser traffic stays on harness.origin, never 5173/5000/Atlas.
} finally {
  await harness.close();
}
```

`tests/browser/customer-journey-complete-20261202.mjs` already consumes that harness and provides real Chrome login, desktop/mobile contexts, GLB byte/hash checks, rendered-foreground checks, detached-renderer accounting and screenshots. Its old account selectors (`.pg-*`, existing button names) need adaptation for Account A. `--probe` starts/probes/closes the private fixture without the full browser journey; `--desktop-only` and `--mobile-only` select flows. This audit did not execute it.

Other verified options:

| Existing check | Scope and limitation |
| --- | --- |
| `tests/saved-builds236.backend.test.mjs` | Real Express HTTP/session/CSRF routes with in-memory model mocks, no Mongo connection. Tests owner protections/revisions/deletion contract. This is not Mongo or WebGL proof. |
| `tests/customer-journey250a.mongo.test.mjs` | Private mongod/API acceptance, opt-in `DTH_CUSTOMER_JOURNEY250A_LOCAL_TEST=1`; optional browser/real-model/build switches. Uses the existing backend, private database and Meshy-disabled test paths. |
| `tests/browser/private-garage243.mjs` | Explicit network-intercept fixtures for error, identity, stale-request and UI scenarios. Useful for targeted presentation edge cases; not real backend persistence proof. |
| `tests/account.integration.test.mjs` | Real HTTP/Mongo test restricted to local `dth_account_test`, but calls `dropDatabase()`. Run only against a dedicated disposable local instance. Prefer the private harness for new browser acceptance. |
| `tests/support.integration.test.mjs` | Real HTTP/Mongo support/admin integration, guarded local `dth_*_test` database and destructive cleanup; exercises staff messages. Do not point it at the running application DB or use it for this no-admin-message browser audit. |
| `tests/browser/account22a_smoke.py` | Read-only local smoke with external private authentication state, but old `[data-one-header]`/`.aa22-*` selectors. No creates/deletes, yet may contain private screenshot data. Needs current-surface selector adaptation. |

No tests, build, browser interactions, GLB rendering or FPS measurements were executed by this audit. Keep source/logic tests, mocked-network browser checks, real private HTTP/Mongo checks, production build, desktop/mobile screenshots, GLB rendering and measured FPS results separate.
