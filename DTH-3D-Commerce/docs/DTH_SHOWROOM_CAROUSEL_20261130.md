# DTH Studio — real GLB showroom carousel

Date: 2026-11-30. Presentation integration into the existing customer Studio.

## Active integration

`HomePage → StudioSpatial25 → SpatialStage25` remains the active route pipeline.
The new presentation appears only after the existing scroll model/statement
sequence. Its sampler, schedule and physical scroll budgets are unchanged.
Reversing native page scroll returns through the same intro.

The HalvenMotos specification and `Recording 2026-11-30 144326.mp4` were used
as visual references. The four-bike PNG, fictional brand/specifications,
standalone renderer and document-wide overflow lock were not imported.

## Behavior and data

- Slides come from the existing `spatialCatalog25` upload/published binding
  filter. `galleryPrice`, `href22H2`, category labels, fitment and vehicle picker
  remain authoritative. No product, compatibility or color variant is fabricated.
- One continuous carousel scalar controls model position, size, peripheral
  blur and presentation palette. Product identity commits on landing; product
  actions are guarded during travel. Automatic changes are not live-announced.
- Full transitions use 1400 ms and cubic-bezier(.51,0,0,.98). Settled autoplay
  waits 2000 ms. A drag release joins the inverse of the same curve without a
  position jump. A 5 px horizontal intent threshold leaves vertical page scroll
  and pinch zoom native; flick velocity uses a 90 ms trail and .45 CSS px/ms.
- Previous/Next retain one most recent queued step. A claimed drag clears that
  queue. Keyboard/manual interaction stops autoplay until explicit Play.
  Intro, offscreen, hidden document, dialogs, Inspect, Save-Data and system
  reduced motion gate playback. The timer and GSAP tween are cleaned up.
- Existing View product, Inspect, expanded inspection, vehicle chooser, family
  shelf and searchable collection are reused. Existing Studio has a Build
  entry link, rather than an Add-to-Build mutation handler; that existing route
  continues to `/shop?mode=build`.

## Rendering and reference adaptation

There is one React Three Fiber Canvas and one renderer. GalleryMotionDirector25
owns the camera and outer presentation poses across intro, carousel and Inspect.
The original GLB inner hierarchy, geometry, textures, materials and Admin
presentation are retained. No source asset was rewritten or optimized.

Shared `showroomReferenceLayout25` supplies DOM and scene geometry. At the
1440×810 reference size it preserves the word (22.5,159,1357,198.5), model frame
(center 710,427; width 762; ground 628), row step 776 and arrow centers
(229,433)/(1197.5,433). Short and portrait tiers use the reference formulas.
All eight oriented, authored GLB box corners constrain width AND height.
Narrow parts adapt peripheral spacing so an edge remains visible. Side scale
is .596774, with a shared vertical anchor and blur sigma 4.5 CSS pixels.

The light rounded panel contains real product information, which is taller
than the sample's fixed specification row. Its upper edge remains stable;
measured space below the intro runway lets the content scroll naturally on
small screens. The pinned Canvas/runway dimensions do not change at handoff.
RIDE OUT remains behind the models, with yellow controls and a blue-first
dark-to-light floor gradient. Background colors are presentation only.

The compositor uses the same renderer inside R3F's frame, with reused full-size
and two-thirds-size render targets. It isolates each original GLB, blurs only
peripheral passes, draws the sharp center last, and restores render target,
viewport, scissor, clear state and visibility in `finally`. Targets, quad and
shader are disposed on teardown. Four verified intro assets plus the nearest
unique carousel window retain at most eight decoded models; the existing raw
byte cache remains capped at two.

## Defects found during implementation

1. A collection choice could be dropped when a suspended scrub sat just below
   its exact endpoint. Explicit shelf/dialog selection now updates the local
   chosen ID independently of scene visibility, then uses the existing reveal
   scroll. Closing a collection opened at the endpoint restores that endpoint
   and returns focus after the controls leave their inert state. Programmatic
   endpoint scroll uses `Math.ceil` to avoid subpixel rounding below completion.
   Native Tab focus could also align an absolute control to an earlier point
   in the long sticky runway, disabling the whole visible UI. Focus retained
   inside the completed scene now prevents only this backward alignment below
   its endpoint; forward focus scrolling, Tab leaving the scene, wheel and
   PageUp/PageDown stay native. Camera/input gates still require the exact
   intro endpoint.
2. A queued arrow step survived an interrupted reverse drag. Drag ownership now
   clears the stale queue before calculating the user's release destination.
3. The new Inspect button is outside the Canvas wrapper. Escape handling moved
   to the shared hero so it also works with focus on that button or toolbar.
4. An old product's asynchronous error could flash after another ID committed.
   Error presentation now checks the current product identity.
5. Real mobile screenshots exposed a legacy Inspect toolbar rule retaining its
   bottom anchor alongside the new top anchor. The resulting large translucent
   box covered the model/panel. A scoped override clears the bottom anchor and
   positions the compact controls above the actual panel edge. Inactive
   carousel navigation/playback is hidden during manual inspection.

## Files

New presentation/controller: `spatial25/ShowroomCarousel25.jsx`,
`showroom-carousel25.css`, `showroom-integration25.css`,
`useShowroomCarousel25.js`, `showroom-carousel25.logic.mjs`.

Integration/engine changes: `spatial25/StudioSpatial25.jsx`,
`studio25Preview/SpatialStage25.jsx`, `GalleryMotionDirector25.jsx`,
`ShowroomComposite25.jsx`, `showroom-pose25.mjs`.

Tests: `tests/showroom-carousel25.test.mjs`, `tests/showroom-pose25.test.mjs`,
`tests/browser/showroom-carousel25.mjs`. Existing source wiring assertions in
`studio-spatial25-live.test.mjs` and `studio25-wide.test.mjs` were updated for
the new presentation adapter while retaining business/ownership guards.

## Verification

Logic/regression: 96/96 passed across the carousel, fitting, intro, live Studio,
camera, preview, header, wide layout and shelf-capture test files.

Frontend production build passed after the final functional patch (7.45 s).
No package or lockfile dependency change was needed.

Real-browser main acceptance: 12 cases passed in installed Chrome on NVIDIA
RTX 4070 Laptop/D3D11. These include 1440×900 desktop, 390×844 mobile viewport,
system reduced motion, empty/single/two/three-record catalogs, injected GLB 503
recovery, 1366×768 laptop, 1440×650 short layout and 768×1024 portrait layout.
The 20 admitted catalog models wrapped and fitted their actual projected bounds.
Native emulated horizontal touch changes slides; vertical touch scrolls the page.
Inspect retains the current model/Canvas, and View product opens its exact slug.
No page, shader, FBO or GL error blocked these runs. All 20 GLB hashes matched
the pre-integration baseline; backend/API writes were zero.

Fresh targeted mobile screenshots after the last toolbar patch confirm a 44 px
toolbar, clear model/panel separation and unobstructed View product/Inspect.
The floating Support control had zero overlap with those CTA rectangles.

Performance is measured command/RAF cadence, not display FPS or GPU completion
time. A warmed transition from uploaded Ohlins to Profender used 3 product
passes, 6 draw calls and 3,360,604 triangles. At DPR 1, desktop raster
1425×837 showed median/p95 clear cadence 8.3/8.9 ms; the 390×788 mobile
emulation raster showed 8.3/9.9 ms. RAF median was 4.2 ms. No >33 ms cadence
sample or long task occurred in those bounded samples. This is NVIDIA desktop
hardware, including the mobile viewport; physical phone/integrated-GPU speed
and universal 60 FPS are NOT established.

Tests use the real application and StoreProvider with read-only catalog/session
API fixtures, not a standalone prototype. Source data is the verified local
catalog snapshot; assets are the actual local GLBs. The live API on port 5000
had no listener when probed, so live backend catalog/auth integration is NOT RUN
in this task. No backend or production data writer was started.

Fully offscreen rendering/autoplay gates were tested with native Intersection
Observer; a fixture-only tail spacer allowed the entire hero to leave view.
Dialog gates were exercised through the real vehicle picker without saving a
vehicle. Hidden-document input was tested synthetically in headless Chrome;
native tab visibility remains a separate verification item.

Evidence directory:
`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/showroom-carousel-20261130/`.
It contains `logic-tests.log`, `frontend-build.log`, `results.json`,
`performance-uploaded-1440.json`, `performance-uploaded-390.json`, reference
contact sheets and desktop/mobile captures.

Fresh native keyboard acceptance passed after the focus patch: pointer-open
collection → Escape → trigger focus; Tab → Build link; Shift+Tab → collection
trigger; Enter opens the dialog; Escape restores focus again. Scroll remains at
the exact endpoint, controls are not inert, and no API write occurs.

Final mobile evidence: `final-mobile-top.png`, `final-mobile-panel.png`,
`final-mobile-inspect.png`. Desktop evidence: `smoke-desktop.png` and
`mid-transition-1440.png`. The short recording shows intro handoff, Next/Previous,
drag/reverse drag, Inspect, the exact product route and native reverse scroll.
`final-showroom-carousel.mp4`: 14.76 s, 1440×900, H.264/yuv420p, about 8.77 MiB.
The 25 FPS value is the recording encoding rate, not an application benchmark.
Decoded recording frames were visually reviewed in `final-recording-contact.png`.
Owned test browsers/Vite servers and encoding processes were closed after checks.

Remaining differences/limits: existing DTH typography replaces Albert Sans;
real part silhouettes and authored product colors replace the superbike sheet;
the facts panel is taller and scrollable where needed. Native background-tab
visibility, physical mobile hardware and integrated-GPU performance remain
unverified. No successful live backend/API run is claimed.

No commit, push, deploy, backend state, Atlas, Meshy, publication or GLB change
was performed for this presentation task.
