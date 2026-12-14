# DTH — terminal Studio viewport and dark navigation

Date: 2026-12-01. Scope: the default customer `/` entry and its existing
black statement → Spatial25 carousel. Legacy Studio variants, Welcome/auth,
commerce routes, catalog data and original GLBs remain intact.

## Observed causes and changes

The prior default page appended a Suspension family grid and live-end links
after the showroom; the Store shell also supplied its normal banner, navigation
and footer. Natural down-scroll therefore exposed this content. The previous
panel-overflow compensation added tail space rather than guaranteeing the last
scene fit the visible viewport. On short landscape, legacy mobile hero padding
also imposed a 423 px floor inside a 320 px viewport.

The default Studio now ends at the native document end. Its grid/live-end DOM
and overflow-tail compensation are removed. Only this shell omits the old
banner/navigation/footer and their flow height. All parts retains the existing
searchable catalog dialog; Shop and product routes keep their existing data.

`terminalViewport25` calculates integer scroll geometry:

- `sceneHeight`: current visual viewport height at normal zoom, otherwise the
  layout viewport height; listeners handle visualViewport and window resize.
- `distance`: rounded sceneHeight × the existing statement scroll budget.
- `runwayHeight`: distance + layout scrollport height.

With no appended content or wrapper padding, the maximum document scroll is
exactly the final Studio endpoint. Additional vertical wheel/touch input stays
at this native end; upward scrolling returns to the statement. No wheel-to-slide
mapping, extra release pin or permanent body lock was introduced. Resize retains
normalized progress; pinch zoom keeps the layout scrollport contract.

Showroom layout and its real GLB bounds fitting now use the same measured header,
safe-area, information panel and remaining model rectangle. Headline, arrows,
All parts, counter/play control, price and product actions fit inside that budget.
The short viewport overrides remove legacy hero padding/border. Long product
details open in a native dialog with internal scrolling rather than lengthening
the section. The existing renderer, authored geometry/materials, carousel math,
product identities, prices and fitment rules are preserved.

## Navigation and modal ownership

The default entry has one fixed transparent DTH/Menu header. Its near-black
native dialog provides real Router links to Studio, Build, Shop and Story, and
the existing Choose vehicle, My DTH and Cart actions/state. Menu opens as a modal
immediately, uses a short scoped GSAP fade/10 px translation, and skips animation
for reduced motion. Tab containment, Escape/Close, trigger focus restoration,
internal overflow and immediate route-change cleanup are explicit. Menu teardown
restores the exact previous html/body overflow values and priorities.

The scene/input gate suspends background motion during dialogs. Closing Menu
preserves selected product, page position and manual Inspect orientation.
Changing identity/product or returning to intro retains its existing reset
rules. Inline Inspect locks only the root scrollport: locking body there would
create a different sticky ancestor and displace the underlying hero. Collection
owns its body lock; expanded Inspect retains its existing modal body owner. A
scoped saved-position guard prevents native focus/expanded-view wheel nudges
(observed as 26 px during browser testing). These listeners and locks are removed
when leaving interaction/unmounting. Vertical page scroll is available again on
the destination route.

## Files in this change

Frontend, relative to `frontend/src/`:

- `shop/StoreApp.jsx`: default-route shell adapter.
- `experience/spatial25/StudioTerminalNavigation25.jsx` (new),
  `terminalMenu25.logic.mjs` (new), `terminal-navigation25.css` (new).
- `experience/spatial25/terminal-scroll25.logic.mjs` (new),
  `useGalleryScroll25.js`, `gallery-motion25.css`.
- `experience/spatial25/StudioSpatial25.jsx`,
  `showroom-integration25.css`, `ShowroomCarousel25.jsx`,
  `showroom-carousel25.css`.
- `experience/studio25Preview/showroom-pose25.mjs`,
  `GalleryMotionDirector25.jsx`.

Tests:

- New `tests/terminal-scroll25.test.mjs`,
  `tests/studio-terminal-menu25.test.mjs`,
  `tests/browser/terminal-studio25.mjs`.
- Updated `tests/showroom-pose25.test.mjs`,
  `tests/studio-spatial25-live.test.mjs`, `tests/studio25-wide.test.mjs`.

Preexisting dirty/untracked work was preserved. Git diff from HEAD includes
earlier Welcome/Studio work and is not an isolated diff for this task.

## Verification

Targeted logic and integration regressions: **119/119 PASS**. This includes
statement, carousel, measured model fitting, terminal geometry, menu lifecycle,
header/cart link conventions, shared scene ownership and existing native auth
navigation tests. Pure/source-contract tests are distinct from runtime checks.

Production frontend build: **PASS**, Vite 6.4.3, 7.66 seconds. No dependencies,
lockfile, credentials, production state, GLB bytes or backend APIs were changed.
Scoped tracked-file `git diff --check`: PASS (Git reported existing CRLF
conversion notices).

Real installed Chrome browser verification uses the current React source and
original local catalog GLBs, with isolated in-memory API/auth/catalog responses.
The full 20-product snapshot includes four uploaded GLBs and 16 existing bundled
catalog models; fixtures do not manufacture asset bytes. All 20 were rendered as
the selected product sequentially at both 1440×900 and 390×844, with one retained
Canvas, visible actions/prices, model bounds checks and no blocking JavaScript
errors. All 20 SHA-256 hashes match the previous baseline and run start/end.

Desktop, 1366×768, 1440×650, 390×844, 844×390 touch landscape and reduced-motion
mobile passed the complete flow. Additional 390×667 and 568×320 layout/interaction
runs passed. Checks cover ten extra down-wheels at the document end, native
upward return, arrows, horizontal drag/touch, Details, Inspect/expanded view,
menu focus/keyboard/internal scroll, vehicle picker and cart isolation. A failed
GLB request presents an error, disables Inspect and recovers on Next.

Shop, Build, Story, account, cart drawer → bag and the current product's exact
slug were tested. Menu closes/unlocks and destination native scroll remains
available. Account/cart records in these runs are fixtures, including a seeded
three-item cart for count verification; they are not production purchases.

The final read-only probe to `127.0.0.1:5000/api/shop/products` returned HTTP 200
JSON at 2026-12-01 09:05:40 Asia/Saigon; a separate elevated read-only check
confirmed the existing listener and response. Initial sandbox checks could not
access that socket, so they were not evidence of backend unavailability. No
production backend/writer was started or stopped by this verification. The
browser journey still uses fixtures: live authentication, persistence, MongoDB
and payments are **NOT RUN** for this task. Mobile uses Chrome touch and viewport
emulation, not a physical mobile browser. No FPS benchmark or physical mobile
safe-area/browser-chrome claim is made.

Evidence directory:
`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/terminal-studio-20261201/`.

Final browser outcome: **16 completed cases PASS across the latest runs**, plus
the additional 568×320 check. The full invocation reached the final recording
chapter and then timed out in its test-only chapter selector after navigating
to Shop. The recorder's missing-element bookkeeping was corrected and the
record-only rerun passed. This did not require a product-source change.
`final-browser-results.json` aggregates the completed cases and limitations.

`terminal-studio-walkthrough.mp4` is an 18.32-second H.264 1440×900 recording
(14,809,239 bytes). It shows black opening, native statement scroll, the actual
Studio GLBs, ten further down-wheels at unchanged Y=2880, Next/horizontal drag,
the dark menu and Shop's working native vertical scroll. Decoded contact sheet
`recording-qc-contact.png`, final frame `recording-qc-shop-end.png`, desktop/mobile
Studio, short landscape and expanded Inspect screenshots were visually reviewed.
The retained initial model-loading state is explicit rather than false readiness.

The runner's browser and temporary Vite server closed in `finally`; its final
temporary port 50931 has no listener. `node --check` passed for the browser runner.
No commit, push or deployment was performed.
