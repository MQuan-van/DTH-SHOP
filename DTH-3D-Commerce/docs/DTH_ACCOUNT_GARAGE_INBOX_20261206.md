# Account Garage and shared Admin Inbox — 2026-12-06

Implemented on the main application at `http://127.0.0.1:5173/account`. This is the user's requested extension of the integrated Account, not a new demo application. Existing running Vite/backend processes were reused; the backend is supervised by `node --watch server.mjs`. No production customer messages, Atlas writes, source GLB changes, provider calls, dependency changes, commits or deployments were performed for verification.

## Garage

The old vehicle title and chooser/actions had separate absolute top/bottom anchors. This created an approximately 123px desktop information/selector void and a much larger mobile model/control gap. Inherited mobile `order` rules also reordered the new groups until explicitly neutralized within the control column.

`GarageControls.jsx` is now a flow layout: vehicle name and Saved/Default state → version chooser → primary Build/secondary Shop → secondary garage management → Saved builds. The chooser uses a 12px gap; the following groups use 24px separation. There are no surrounding dashboard cards or individual corrective offsets. On mobile the controls remain together and the original vehicle stage follows in flow.

All mutations still use `useGarage` and its identity/revision guards. Preview does not change the saved default or shopping vehicle. Remove deletes the user's saved association; Clear default retains that association. Existing exact-vehicle Build/Shop handoff and Saved Builds are reused. Success feedback expires after 3.2s; errors and retry remain visible.

## Shared inbox architecture

`AccountIntegrated.jsx` mounts `AdminInboxWorkspace` for an admin in Messages; customers retain the existing `ChatThread`. The existing `/admin/inbox` entry, `InboxPro.jsx`, mounts that same workspace. Both use the existing support routes, IDs, history, `studioRequest`, `SupportProvider`, SSE hub and message transport. There is no iframe or second conversation store.

Desktop uses a 320px queue and the remaining width for the conversation. Account's Messages title is compact. Mobile displays the queue or the selected thread. Back restores the actual pre-navigation list position/focus, search/filter and per-thread draft. A reduced-height composer can scroll natively, including expanded reply templates and portrait-image previews, so Send remains reachable.

Settled browser review found an additional route-specific collision: legacy Admin styles reused `.dth-inbox` class names and stronger chat selectors, turning the shared log/composer/fields white and adding a cyan selected-row stripe. Scoped shared/`data-variant=admin` rules now isolate that workspace, including actual local Manrope assets, fields/placeholders, message metadata and Reply templates. Two selected-filter declarations deliberately match the legacy `!important` rules; global Admin styles and its outer shell were not changed. Same-tab return review also caught button resets and a legacy 6px status margin: these changed outlines, text size and row height despite a root/composer/queue-only comparison passing. The final check therefore compares 13 controls/row parts, including fonts, line heights, padding, margins, borders, colors, text and actual bounds, on both sides of the navigation. Mobile list/thread and all three semantic status colors are also explicitly checked. Account retains its own styling, not the Admin variant's palette.

The persistent vehicle Canvas yields its workspace and stops drawing in admin Messages. Its saved same-asset camera pose is restored on return to Garage. A separate GSAP yield value shares the existing DOM paint owner; it adds neither a renderer nor an animation loop. Original vehicle materials, geometry and per-version bindings remain intact.

### Search and response lifecycle

The real User schema currently supplies email, not a customer-name field; search is labelled **Search customer email**. No names are invented.

`GET /api/shop/chat/conversations` accepts `q`, `bucket` and `page`; the old `status=open|resolved` remains compatible. Authorized rows are joined to enabled customers and actual persisted Message evidence. Search/counting/filtering happens before 30-row paging. The previous 100-user preselection limit is removed.

| Group | Persisted evidence |
| --- | --- |
| All | All authorized, search-matched conversations |
| Waiting | Unresolved; latest customer sequence is greater than latest admin sequence |
| Active | Unresolved; an admin message exists, with no newer customer message |
| Resolved | Conversation status is resolved, overriding response classification |

An empty unresolved conversation is neither Waiting nor Active. Read receipts, typing and system events are not admin replies. Unread is independent. Active is not online presence. No status is promoted on a read or optimistic send; acknowledged server data/SSE reconciliation drives changes. A selected thread remains open when its successful reply removes it from Waiting.

The aggregation derives legacy response state without backfilling or writing on GET. The new compound Message index is `conversationId_1_senderRole_1_seq_-1`. Faceted counts and page data use the same authorized/search-matched set. Backend ACL checks continue to protect reads, sends, status, images and customer context.

### Drafts and retained features

Drafts are in memory, keyed by account owner and conversation ID. Identity changes dispose them. Thread/request/send guards prevent stale A responses or acknowledgements from changing B. A failed send keeps its client ID for idempotent retry. Reconnection reconciles a persisted message whose HTTP acknowledgement was lost without duplicating it.

Existing attachments, private image delivery/lightbox, Reply templates, Customer context, Resolve and Reopen remain available. Inactive views stop subscriptions/read/send activity. No fake replies, online indicators or customer success states were added.

## Files

| Area | Created or modified |
| --- | --- |
| Account | New `frontend/src/shop/account/accountA/GarageControls.jsx`; modified `AccountIntegrated.jsx`, `account-integrated.css`, `useAccountMotion.js` in that directory |
| Shared inbox UI | New `frontend/src/shop/support/AdminInboxWorkspace.jsx`, `useInbox.js`, `inbox.logic.mjs`, `admin-inbox.css`; modified `ChatThread.jsx` |
| Existing Admin entry | Modified `frontend/src/shop/admin/ops18b/InboxPro.jsx` |
| Backend | New `backend/commerce/support/inbox.mjs`, `shared/support-inbox.mjs`; modified support `routes.mjs`, `models.mjs` |
| Tests | New `tests/account-inbox.test.mjs`, `account-inbox.backend.test.mjs`, `account-inbox.mongo.test.mjs`, `tests/browser/account-inbox-20261206.mjs`; updated the existing Admin entry assertions in `admin-calm19b.test.mjs`, `admin-kinetic19c.test.mjs` |
| Evidence/context | This report; dated additions to `frontend/PRODUCT.md` and its Account surface brief; isolated harness, reports and captures under `artifacts/account-inbox-20261206/` and `artifacts/account-inbox-backend-20261206/` |

Existing unrelated working-tree changes were preserved. Before copies are in `artifacts/account-inbox-20261206/before/` and `artifacts/account-inbox-backend-20261206/before/`.

## Verification

| Check | Result and boundary |
| --- | --- |
| Existing Account/Garage/handoff/order/payment/support/Admin regressions plus inbox logic | 251/251 PASS; command/output in `../artifacts/account-inbox-20261206/logic-tests.txt` |
| New inbox HTTP/memory repository tests | 11/11 PASS; actual handlers, disposable repository |
| Real MongoDB HTTP/aggregation/index/lifecycle/ACL | 6/6 PASS on an owned MongoDB 8.2.5 process and unique local database, OS-assigned port; no `.env` or existing DB. 105 actual email users, 81 Waiting/14 Active/10 Resolved, 30-row pages. Compound index use confirmed by executionStats; GET made no writes. Process/data cleaned in finally. See `../artifacts/account-inbox-backend-20261206/mongo-verification.json` |
| Main-app Chrome acceptance | Five cases PASS: Garage, desktop inbox, mobile inbox, natural desktop clip, reduced motion. Actual React and original V2/V3 GLBs; disposable API state, not live customer state |
| Final shared-route CSS check | PASS: settled Admin incoming/outgoing messages, fields/placeholders, filters, Reply templates, font and zero selected-row stripe. Same-tab Admin → Account exactly matches the direct baseline for 13 controls/row parts and their bounds, including the original 1px outlines and 102.391px selected-row height. Mobile list/thread equivalent; Waiting/Active/Resolved hues explicitly confirmed across direct/Admin/return views. Supersedes the insufficient earlier root/composer/queue-only comparison. `../artifacts/account-inbox-20261206/admin-style-acceptance.json` |
| Viewports | 1440×900, 1280×720, 390×844 and reduced 390×520. No measured horizontal document overflow/control overlap |
| Renderer | Real foreground model pixels, one retained Canvas, exact same-asset camera restore, drawing suspended in admin Messages; no same-asset reload for that view switch |
| Contrast | Measured settled Start Build/Resolve 5.409:1; enabled Send 5.007:1 after scoping Hyper Blue tokens |
| Admin variant contrast | Final measured Send/Resolve 5.409:1; expanded Reply template option 13.230:1 |
| Frontend build | PASS with `npm run build --workspace frontend`; latest output `../artifacts/account-inbox-20261206/build.txt` |
| Impeccable detector | One run: 7 advisories (2 color, 5 font), 0 hard findings. This is separate from rendered review and browser acceptance |

Impeccable context was run once for the actual Account component. The installed layout, clarify and adapt guidance informed the narrow refinement; reading those references is not presented as a script audit. The fresh finish review identified the Admin CSS collision above, which was corrected and recaptured with real incoming/outgoing fixture messages before final assessment. See `../artifacts/account-inbox-20261206/FINISH_REVIEW.md`.

The final independent five-section review returned **disposition: ship** after both the original Admin collision and the same-tab button/row regression were resolved. This is acceptance of the scored implementation fixes, not a substitute for user design/motion approval, physical-keyboard verification or an FPS benchmark.

The browser cases remap `/api` to a test-owned OS-assigned loopback Express listener using production handlers and schema-valid disposable repositories. Actual SSE is delivered through the production hub via a test-only EventSource URL adapter. Real-session authorization, message IDs, idempotent replies and file handling are exercised, but the browser repository is not Mongo persistence proof; the separate Mongo run supplies that evidence. All browser/listener/hub/timer resources close in finally. No live customers received messages.

Mobile verification is Chrome viewport/touch emulation, not a physical phone/software keyboard test. A 390×520 viewport confirms reduced-height reachability only; final same-tab verification reached a 44px Send at y=461–505 and received HTTP 201 in the isolated fixture. No FPS/GPU benchmark or user acceptance of the pre-existing pop-in/out quality is claimed. Existing external Google Fonts requests were blocked during fixtures; local/fallback fonts rendered.

## Screenshots and recording

- [Garage desktop](../artifacts/account-inbox-20261206/garage-1440.png), [1280px](../artifacts/account-inbox-20261206/garage-1280.png), [mobile](../artifacts/account-inbox-20261206/garage-390.png), [mobile full page/model](../artifacts/account-inbox-20261206/garage-390-full.png).
- [Account Messages](../artifacts/account-inbox-20261206/desktop-inbox-active.png), [shared Admin entry](../artifacts/account-inbox-20261206/desktop-inbox-admin-route.png), [mobile list](../artifacts/account-inbox-20261206/mobile-inbox-list.png), [mobile thread](../artifacts/account-inbox-20261206/mobile-inbox-thread.png).
- [12.2s Account search → Waiting → open → test reply → Active](../artifacts/account-inbox-20261206/account-messages-clip.webm). This is natural wall-clock footage, not animation seeking. [Decoded filmstrip](../artifacts/account-inbox-20261206/account-messages-clip-decoded/filmstrip.png).
- [Browser verification details](../artifacts/account-inbox-20261206/VERIFICATION.md) and [machine-readable acceptance](../artifacts/account-inbox-20261206/acceptance.json). Historical/intermediate captures are identified separately and are not final acceptance evidence.

## Replay

Open `/account` with the current session. In Garage, preview a different version and compare Saved/Default/Shopping before making an explicit action. Open Saved builds and return. For an admin, open Messages, search an existing email and apply Waiting. Open a thread, send only an intentional authorized reply, and observe it remain selected after moving to Active. `/admin/inbox` opens the same conversation/history. Use the isolated browser harness for test sends, retries, identity switches and ACL scenarios; do not test these against real customer records.
