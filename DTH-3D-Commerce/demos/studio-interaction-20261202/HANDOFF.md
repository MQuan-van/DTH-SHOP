# DTH — Studio product actions / statement entry preview

Date: 2026-12-02, Asia/Saigon. Review URL: http://127.0.0.1:5187/

This is the requested isolated correction preview. The application on 5173 is
unchanged; these proposed patches have not been integrated or published.

## Confirmed causes

### Painted controls were inert, not covered by a misplaced decoration

On unchanged-source desktop and 390 px mobile baselines, ordinary wheel input
stopped at normalized progress .98, .99 and approximately .999. The product bar
was visibly painted; Details itself was not disabled. A normal coordinate click
hit Canvas and opened no dialog. Its `.showroom25` ancestor was `inert=true`.
At exact progress 1 the same control became clickable.

The chain in the existing application is:

- `frontend/src/experience/spatial25/useGalleryScroll25.js:37` requires `p>=1`.
- `StudioSpatial25.jsx:215` uses that exact-completion flag as action visibility.
- `ShowroomCarousel25.jsx:140` applies `inert={!visible}` to the entire surface.

The existing panel/button z-index 5, Canvas 2 and drag 3 ordering was already
correct. No global z-index escalation or disabling every Canvas was needed.
No backend/API failure caused this reproduced input loss.

### Route transforms polluted layout measurements

When returning from product details, `TransitionRoutes` applies the existing
translate/scale entrance animation. `useGalleryScroll25.js:65` measured the
runway using transformed `getBoundingClientRect()+scrollY` and retained start 29
instead of 0. With travel 2880 and native maxY 2880, progress became stuck around
.98993. Showroom's initial dimensions were also cached as 1413.6×892.8 inside a
1440×900 viewport, with panel 142.848 instead of CSS 144. An ancestor transform
settling does not guarantee a ResizeObserver size notification.

The preview measures native origin through offset-parent layout offsets, uses
clientWidth/clientHeight/offsetHeight for the action layout, and configures the
existing R3F Canvas `resize={{offsetSize:true}}`. That option is supported by
the installed react-use-measure implementation; no renderer/library upgrade is
involved. Browser Back now reaches native start 0, endpoint Y=2880 and progress 1.

### Product return had no selected-product continuity

The existing shell's `useShopReturnScroll253.js:20` resets non-Shop destinations
to 0; the carousel initializes its scalar/index at 0. The baseline proved Next →
Profender→View product→Browser Back returned to black intro/Ohlins.

The preview remembers only an ordinary primary product-link navigation, with
exact product ID, history entry, account/session epoch and shopping vehicle.
Restoration requires that verified context and current catalog membership.
Fresh/default login is not converted into a return. Browser Back and the
existing explicit Back to Studio link restore Profender and the showroom end.

Compatibility detail: the existing animated `<Routes location={shown}>` exposes
navigationType POP inside React Router even for a new explicit return Link.
The helper accepts the existing explicit `fromStudio` state only when backed
by a remembered same-scope visit. No router contract or library is changed.

## Proposed corrections

- Exact document completion remains separate from usable action readiness.
  One shared predicate enables the UI and camera controls after the statement
  is gone and the Studio handoff is 90% visible. Early intro remains inert;
  the original scroll/text/model entrance curves are unchanged.
- The same predicate gates renderer input and Inspect tool styling, avoiding
  a clickable-looking Inspect button whose camera handler still refuses input.
- Disabled Inspect has its current loading/error reason; existing Retry model
  performs a real asset reload, never regeneration.
- Partial-entry Details/All parts close restores exact scroll and trigger focus.
  Only explicit Tab navigation may bring the whole action row into view;
  passive focus return no longer completes the intro.
- Return restoration is one-shot and survives StrictMode replay. Changing
  reduced motion later preserves current normalized progress instead of
  replaying the saved return and jumping to Studio.
- Original loaders, GLB geometry/materials, one R3F Canvas, product routes,
  prices/fitment, vehicle/default distinction and autoplay ownership remain.

## Current button results

| Control | Result | Verified behavior |
| --- | --- | --- |
| View product | PASS | Current real slug, including Profender; Browser Back and explicit Back to Studio restore that product/end position |
| Inspect | PASS | Correct selected GLB; rotate, zoom, reset, expanded view/close on the same Canvas |
| Details | PASS | Correct name/price/facts for Ohlins and the next product; Close/Escape/focus work |
| Choose your NVX | PASS | Existing picker selects NVX V2 for shopping; fixture account default remains unchanged |
| Previous | PASS | Model, committed ID, name/price/counter/actions agree |
| Next | PASS | Same identity consistency, including second product actions |
| Pause / Play | PASS | Play actually advances the committed model; panels freeze it; manual Pause survives close/repeated cycles |
| All parts | PASS | Existing searchable picker opens and selects the actual chosen product |

All control tests use ordinary Playwright click, coordinate mouse click, tap or
keyboard activation. No force click, dispatchEvent or direct handler invocation
is used to bypass hit-testing. Progress setup uses native wheel input, including
one pixel before the document end, rather than only seeking exact progress1.

## Intro verification and test boundaries

The inline request's black opening → exact statement → Studio already exists in
the application and is preserved. Fixture login verified opening at progress0
on black, scroll-linked statement with no pre-Studio GLB requests, then the
carousel at native progress 1. Reverse scroll returns to visible statement/black;
runtime reduced-motion changes do not replay the product-return restoration.
Validated auth return to Shop remains respected.

Pure tests: **36/36 PASS**, comprising 11 new preview regression tests and 25
unchanged shared statement/carousel/framing/terminal geometry tests. Preview
production build: **PASS**, Vite 6.4.3, 7.33 seconds. The build is the real frontend
with proposed modules substituted, not a different toolbar implementation.

Browser: **10/10 current-source cases PASS**. Flow checks cover desktop 1440×900,
mobile 390×844, reduced mobile, partial panel/focus cases, actual asset 503 and
404 failures with Retry, default fixture login and validated return. Missing
HTTP 404 and failed 503 both show
honest errors/disabled Inspect and recover through the existing Retry model.

Installed Chrome 158 uses ANGLE/NVIDIA RTX 4070 Laptop hardware. Mobile is
touch/viewport emulation; physical mobile, FPS and live authentication/database
persistence are **NOT RUN**. Intentional failure fixtures can emit handled
resource console diagnostics; they are distinct from blocking JavaScript errors.
The API catalog/session is isolated test data, and login POSTs are fulfilled in
memory. No real API/Atlas/Meshy writer is called. Original public GLBs are used
and hash-checked; no source asset is edited. All 24 raw catalog model records
retain their original SHA-256 values; 20 products qualify for the Studio list.
This focused run does not claim that all 20 were individually render-qualified.

## Preview files and approval boundary

`patches.json` maps the proposed files. Eight existing modules are copied with
small reviewed edits under `patches/`:

- `StudioSpatial25.jsx`, `ShowroomCarousel25.jsx`, `useGalleryScroll25.js`,
  `useShowroomCarousel25.js`.
- `gallery-motion25.css`, `showroom-integration25.css`.
- `GalleryMotionDirector25.jsx`, `SpatialStage25.jsx`.

Two new helpers: `studioInteraction25.logic.mjs`, `studioReturn25.logic.mjs`,
with their targeted tests. Supporting preview files: preview.mjs, patches.json,
catalog.fixture.json, source-baseline.json, browser-check.mjs, README.md and
this handoff. Package/lockfile and live frontend source are untouched.

Before any later approved integration, compare the recorded source hashes and
apply the small changes to the current files; do not overwrite intervening local
work with entire copied modules. Create the two helper modules in their mapped
source locations only as part of that approved integration. No auto-apply,
commit, push, reset or deployment was performed.

## Evidence

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/studio-interaction-20261202/`

Baseline: baseline-1440x900.json, baseline-390x844.json, baseline-p0999 screenshots.
Current runtime evidence: acceptance/partial/error/login JSON and screenshots.
`suite.json` contains all ten completed cases; `final-browser-results.json`
summarizes outcomes and limitations. The final 13.68-second H.264 recording
`studio-interaction-walkthrough.mp4` (10,812,277 bytes) shows black opening,
the full statement with a stopped reading interval, actual Ohlins/Profender,
working actions/Inspect, the real product route, restored Studio and reverse
scroll back to the statement. The decoded `recording-qc-contact.png`, Details
frame and final reverse frame were visually reviewed. The test browser is
closed; the isolated preview server remains running for approval.
