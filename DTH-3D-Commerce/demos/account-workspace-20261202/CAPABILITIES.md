# Account workspace — implementation capability audit

Audit date: 2026-12-02. Scope: local source inspection for the isolated Phase A design preview. No database, credentials, real chat, account mutation, Meshy operation or production state was accessed. This audit does not certify running APIs or real-account data.

## Capability table before demo implementation

All API paths below are mounted under `/api/shop`.

| Capability | Existing UI and actual contract | Phase A preview | Integration gap / constraint |
| --- | --- | --- | --- |
| Profile view | `AccountPage.jsx` owns the authenticated member lifecycle. `Account23.jsx` uses `ProfilePanel22A`, which shows email, member-since, saved default and shopping vehicle. Public user fields are `id`, `email`, `role`, `savedVehicleId`, `garageVehicleIds`, `garageRevision`, `createdAt`. | Fixture identity, read-only email and member-since. | No display-name, phone, avatar upload, addressbook or general profile-edit API/schema. |
| Profile Edit / Save / Cancel | No production profile update handler. Existing authentication only supports register, login, logout, session read and password-confirmed account deletion. | Explicit **proposed profile, preview only** fields may be edited in isolated memory with validation/save/cancel/pending/error states. This demonstrates the interaction, not an existing backend feature. Email remains read-only. | Phase B needs a reviewed schema/API decision before persisting any new field. Do not send proposed fields to the current auth endpoints. Checkout address snapshots are not a profile addressbook. |
| Garage | `useGarage.js` calls `GET /account/garage` and `POST /account/garage`. The write body is `{action,vehicleId,revision}`; actions are `add`, `remove`, `set-default`, `clear-default`. IDs are exact NVX V1/V2/V3 IDs. Legacy `PUT /account/vehicle` accepts `{vehicleId}`. | Use isolated fixture user and the existing pure `applyGarageCommand` contract. Track preview, saved list/default and shopping choice separately. | First saved vehicle becomes default. Adding another does not change default. Removing the default clears it without choosing a substitute. No duplicate saved versions, max three. Preserve owner/epoch/revision guards when integrating. |
| Use vehicle / Start build | `Account23.useVehicleForShopping` explicitly calls `store.setVehicle(selected.id)` on the ordinary link action. Existing destinations are `/shop?mode=build` and `/shop?mode=shop&fit=match`. | A fixture shopping choice and clear preview feedback. A route link may open the existing route without changing real account state. | Browsing/preview must not save a vehicle or change shopping/default. Do not require saving as a prerequisite to building. A fixture saved-build UUID must not be passed off as a real cloud build. |
| Saved Builds | `SavedBuilds236.jsx` lists, opens, renames and deletes. `BuildPersistence236.jsx` saves Build configurations. API has authenticated GET/POST `/account/builds` and GET/PUT/DELETE `/account/builds/:id`. | Fixture library may open in-panel details and simulate rename/delete. | Existing API mode only. Owner-bound versioned writes; stable UUID-v4 IDs. Current catalog review must retain missing/inactive/incompatible/category-changed states. Do not infer fitted preview from a saved configuration. |
| Orders | `OrdersPanel22A` uses existing `MemberArea` request handling. `GET /account/orders?page=1&q=...` returns `{data,total,page,pageSize}`, page size 8, descending date. `GET /account/orders/:id` returns owner-scoped detail. | Fixture order list and detail including actual supported line fields, totals and demo disclosure. Show loading, empty, error/retry states. | No customer cancellation or reorder API/UI handler was found. Do not expose these actions as functional production features. |
| Payments | Orders contain `paymentStatus`, `checkout.paymentMethod`, `total`, `currency`, `createdAt` and `demoOnly`. Current quote sets `paymentStatus:'simulated'`; checkout accepts only `paymentMethod:'demo-cod'`, `fulfillment:'demo-delivery'`. | **Simulated payment summaries derived from fixture orders**, with in-panel order-linked details. | No payment transaction model, transaction endpoint, provider reference, captured-payment timestamp, refund or receipt API. No invented real transaction IDs. Payment state is read-only, never edit/delete CRUD. |
| Messages | `Support232` + `ChatThread` + `SupportProvider` provide real support. `/admin/inbox` uses `InboxPro` with the same `ChatThread`. History, cursor pagination, send, pending/failed/retry, unread/read cursors, images, SSE reconnect and typing are implemented. | Sample conversation and isolated simulated sends; distinguish sending, failed and simulated-confirmed. Preserve draft when switching panels. No real chat request. | Existing `ChatThread` keeps draft in local component state; unmounting it loses the draft. Phase B must preserve or lift draft state without weakening identity cleanup. No fake live admin/automatic reply. |
| Vehicle 3D | Live Account entry is `AccountPage` → imported alias `AccountOne22A` → **`experience/commerce23/Account23.jsx`**, not the older `shop/account22a/AccountOne22A.jsx`. It uses `AccountVehicleStage23`, exact `modelSpec22A`, `NVX_MODELS` and `usePublishedNVXModels`. | One independent preview canvas, real local available vehicle GLB and explicit missing/error states. Parent scene audit verifies actual assets. | Keep original geometry/materials/published binding. V1 missing asset must not borrow V3. Preview selection is not asset ownership or physical fitment evidence. |

## Exact production contracts

### User and authentication

Sources: `backend/commerce/models.mjs`, `backend/commerce/app.mjs`, `shared/garage.mjs`, `frontend/src/shop/api.js`.

Stored User fields: `savedVehicleId`, `garageVehicleIds`, `garageRevision`, `email`, private `passwordHash`, `role`, `disabled`, timestamps. The schema has no reusable address or editable personal-profile fields. `publicGarageUser` exposes only the public subset listed above.

Current auth endpoints:

- `GET /auth/me` — current session user and CSRF token.
- `POST /auth/register`, `POST /auth/login` — email/password contracts.
- `POST /auth/logout` — current authenticated session.
- `DELETE /auth/account` — current-password confirmation; destructive operation excluded from the isolated preview.

The frontend request client sends credentials and CSRF for authenticated mutations, has timeout handling and identity-generation protection. The demo must not import it merely to mimic success.

### Garage

Sources: `backend/commerce/garage/routes.mjs`, `backend/commerce/garage/service.mjs`, `shared/garage.mjs`, `frontend/src/shop/account/member/useGarage.js`, `garageClient.mjs`, `frontend/src/experience/commerce23/Account23.jsx`.

Response: `{user,garage:{vehicleIds,defaultVehicleId,revision}}`. Revisions are nonnegative safe integers; stale writes return a conflict. `clear-default` requires `vehicleId:''`. `set-default` requires the vehicle already saved. The hook deliberately does not change the cart or shopping vehicle on a garage mutation.

### Saved Builds

Sources: `backend/commerce/saved-builds/{routes,model,service}.mjs`, `shared/saved-builds236.mjs`, `frontend/src/shop/account/member/SavedBuilds236.jsx`, `frontend/src/experience/commerce23/BuildPersistence236.jsx`, `frontend/src/shop/api.js`.

Public record: `{id,name,description,configuration,revision,createdAt,updatedAt,catalogReview?}`. Configuration retains the existing Build version: `{schemaVersion,vehicleId,revision,selections:[{productId,category}]}`. Record revision is independent of draft revision. Max 20 cloud records; name max 80, description max 500 characters.

- Create: `{idempotencyKey,name,configuration,description?}`.
- Update: `{revision,name?,description?,configuration?}`; at least one actual change field.
- Delete: `{revision}`.
- Exact production reopen URL: `/shop?mode=build&savedBuild=<verified UUID-v4>`.
- Catalog review rows: `{productId,category,name,status,price}`; status is `available`, `missing`, `inactive`, `incompatible` or `category-changed`. Total may be `null` when unresolved.

### Orders and payment representation

Sources: `backend/commerce/models.mjs`, `backend/commerce/app.mjs`, `shared/account.mjs`, `shared/checkout.mjs`, `shared/cartQuote.mjs`, `frontend/src/shop/account/AccountPage.jsx` (`OrderDetail`/`OrderContent`), `frontend/src/shop/account22a/AccountPanels22A.jsx`.

Order view: `{id,lines,total,subtotal,delivery,currency,paymentStatus,status,demoOnly:true,createdAt,quotedAt,quoteFingerprint,checkout}`. Line fields: `{productId,vehicleId,name,vehicleLabel,quantity,unitPrice,lineTotal}`. Checkout snapshot fields: `{recipientName,phone,email,addressLine,city,note,fulfillment,paymentMethod,demoOnly}`. Default order status is `demo-confirmed`. These are demonstrator orders with simulated pay-on-delivery; not real paid transactions.

`GET /orders`, `GET /orders/:id` are also owner-scoped. `POST /orders` requires explicit demo acknowledgment, idempotency key, current backend quote validation and a consistent request hash. The design preview does not create orders.

### Support / Admin Inbox

Sources: `backend/commerce/support/{routes,models,hub}.mjs`, `shared/support.mjs`, `frontend/src/shop/support/{ChatThread.jsx,SupportProvider.jsx}`, `frontend/src/experience/refinement232/Support232.jsx`, `frontend/src/shop/admin/ops18b/InboxPro.jsx`.

- `GET /chat/events` — authenticated SSE connection.
- `GET /chat/conversations` — owner list, unread counts; admin list/search/status filtering.
- `POST /chat/conversations` — customer-only get-or-create one conversation.
- `GET /chat/conversations/:id/messages?before=<seq>` or `?after=<seq>` — history/reconcile; `{data,conversation,hasMore}`.
- `POST /chat/conversations/:id/messages` — `{clientId,text,image?}`; same clientId/sender/conversation is idempotent and conflicting payload is rejected.
- `GET /chat/conversations/:id/messages/:messageId/image` — authenticated image access.
- `POST /chat/conversations/:id/read` — `{seq}`, monotonic cursor.
- `POST /chat/conversations/:id/typing` — `{active:boolean}`.
- `PUT /chat/conversations/:id/status` — **admin only**, `open` / `resolved`.
- `GET /chat/conversations/:id/context` — **admin only**, customer/default-vehicle/recent demo-order context.

Message view: `{id,clientId,conversationId,seq,text,senderRole,createdAt,image}`. Conversation includes `customerReadSeq`, `staffReadSeq`, `lastMessageSeq`, `lastPreview`, `lastMessageAt`, `updatedAt`, computed `unread`. No message edit/delete endpoint was found. Frontend send retries preserve the same `clientId`; SSE receipt can reconcile a lost POST acknowledgment. Draft is not account-global persisted data in the current implementation.

## Phase A / Phase B boundary

This is an interaction/design preview with namespaced fixture state. It must not mount `StoreProvider` or `SupportProvider`, write a user/catalog/order, send a chat message, create auth/session data or imply a verified physical fitment. Current live routes/global styling remain intact. Phase B integration, profile/schema expansion and any real account persistence require the separately approved integration task.

Audit verification: local routes, frontend API wrappers, models, shared validators and active Account imports were read. No production API execution or real-data inspection was performed for this capability report.
