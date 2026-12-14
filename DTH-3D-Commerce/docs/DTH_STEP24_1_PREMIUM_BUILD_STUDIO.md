# DTH Step 24.1 — Premium Build Studio 2.0

The active showroom remains `/shop?mode=build`. The branch at the start of work was `feat/story-shop-ultra-pc-20261026` at `12df868`; the uncommitted work for Steps 23.4B.0, 23.5A, 23.6 and 23.7 was already present. The prerequisite check passed 106/106 tests before implementation. No branch switch, reset, commit or push was made.

## Implementation audited

`DiscoveryPage` owns the shopping vehicle, catalog filters, current build configuration and Saved Build session/revision boundaries. It renders `BuildExperience23`, which lazy loads `VehicleStage23` → `VehicleStage233` → `createHotspotStage233`. This is a standalone Three.js renderer within the Build scene, with a separate part study mounted only while the vehicle stage is absent. It is independent of the R3F scenes used by other routes. `BuildCommerceReview237`, the StoreProvider cart, server quote, simulated checkout, orders and Saved Builds remain the existing implementations. No Part-Ready GLB is required.

The previous vehicle stage used real model bytes, a transparent WebGL canvas with antialiasing, neutral tone mapping, sRGB output, a PMREM `RoomEnvironment` and separate direct lights. It capped DPR at 1.75 or 1.25 depending on policy. The demand-driven renderer already disposed controls, GLB objects and GPU resources, and suspended work for hidden, offscreen or dialog-covered stages. Original GLB material definitions remain authoritative. Renderer memory counters represent resource counts; they are not a measure of VRAM bytes or GPU frame time.

Three.js 0.184.0 and GSAP 3.15.0 were verified in the installed tree. The implementation uses the existing dependencies. Frontend Design and UI/UX guidance informed the hierarchy and interaction; the scoped motion follows GSAP lifecycle and reduced motion guidance. The 3D work uses the existing loader, material, rendering and performance contracts. No asset conversion, dependency installation or WebGPU migration is involved.

## Art direction and layout

A large navy and slate vehicle bay is framed by pearl surfaces and one precise parts rail. Existing DTH typography carries the model name and estimate; candy blue identifies the selected version, active system and primary action. The design removes the redundant progress row and repeated group choices. Product rows keep the original catalog image, finish and current estimate visible, with clear selected, compatible or unavailable states and aligned Build and Details actions. The vehicle remains the primary visual surface, including on compact screens where the parts panel opens below it without taking over the viewport.

The existing confirmed-add dialog shows the selected part, exact selected motorcycle, updated count and draft estimate. It is centered on desktop and presented as a compact bottom sheet on mobile. It still requires the parent build selection to acknowledge the add/replace before appearing. Native dialog keyboard containment, Escape, and focus restoration remain in use. Continue Building closes the dialog; Review Build opens the existing comparison. This is a draft action; it does not save a cloud build, change the bag, or install a physical part.

`DiscoveryPage` lazy loads the Build interface so Shop and other storefront routes need not load the Build-specific UI at startup. The vehicle and the individual part study remain lazy, and there is never an extra renderer for the showroom effect.

## Scene, camera and evidence boundary

The showroom presentation is opt-in on the active Build route. The original GLB geometry, materials and textures are not edited. The camera and renderer remain owned by the existing scene; camera movement is finite and dialog/reduced-motion gates continue to apply. Focus is allowed only with an existing profile that validates the exact vehicle ID, URL, SHA-256, orientation and coordinate-space revision. No published focus profile was found in this checkout. On the real stock V2, choosing Suspension, Rims, Tires, Brakes or Exhausts filters the catalog and the camera retains the full-vehicle view. An unverified mounting overlay is never shown as an installed part.

- The full-vehicle camera starts at a low front three-quarter angle and fits the actual model bounds for the current viewport. With the camera parked, the engine does not reserve space for a continuous turntable sweep. The normal view renders on demand and the Rotate control explicitly gives the customer orbit, zoom and step controls.
- Focus and reset reuse the current pose and can replace an in-flight transition. Direct moves are bounded; paths near the model use the existing retreat/orbit/approach strategy with scene collision checks. Choosing a category without a calibrated point returns to the full view when needed. Reduced motion places the new pose directly and manual orbit can take over from a transition.
- Keep WebGL antialiasing, sRGB output and Neutral tone mapping. The showroom changes the balance and direction of the existing lights and the PMREM reflection intensity. It adds a single analytic ground-contact mesh with a 64 × 64 texture. There is no shadow map, extra render pass or postprocessing. The ground cue is for staging and is not a physical suspension simulation. Texture sampling and source materials are kept as loaded.
- The showroom caps DPR at 1.6 regular or 1.25 compact and also uses framebuffer area budgets of 1.75 and 0.9 megapixels respectively for normal stage sizes. Resizes update projection and buffer dimensions without recreating the canvas. The existing asset byte limits, aborts, stale-load guards and GPU cleanup are retained. There is no persistent decoded GLB cache. The contact texture, material and geometry are disposed with the stage.
- The new parts reveal uses a brief scoped GSAP transform/opacity transition. The scene entrance and confirmation use finite transitions; reduced motion, Save-Data for the Build presentation and existing document visibility gates still apply. Native scrolling continues. Spacing keeps the existing Support trigger clear of Build controls without moving it site-wide.

## Before and after measurements

The original stock NVX V2 file used for visual comparison was 129,837,080 bytes, SHA-256 `57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc`. Its single primitive contains 2,250,977 position vertices and 4,110,220 triangles. Chrome used software WebGL (SwiftShader) and emulated device pixel ratio 1.5. One vehicle canvas was observed at each viewport. These measurements describe viewport and framebuffer dimensions, not FPS.

| Browser viewport | Before: canvas CSS px | After: canvas CSS px | Before: drawing buffer px | After: drawing buffer px |
| --- | --- | --- | --- | --- |
| 2560 × 1440 | 1196 × 702 | 1400 × 754 | 1794 × 1053 | 1750 × 942 |
| 1440 × 900 | 948 × 507 | 974 × 509 | 1422 × 760 | 1461 × 763 |
| 390 × 844 | 352 × 294 | 360 × 266 | 528 × 441 | 450 × 332 |

At 1440 px the stage starts at approximately y=235 rather than y=357. The motorcycle silhouette spans roughly 490 CSS pixels instead of 300. The 2560 drawing buffer has about 13% fewer pixels even though the CSS stage is larger; at 390 it has about 36% fewer pixels. The 1440 drawing buffer is slightly larger. One exploratory V2 click-to-ready sample was 1941 ms before and 1880 ms after; these individual samples cannot establish a faster load time or hardware FPS.

| Production JavaScript | Before | After |
| --- | --- | --- |
| Shared `index` | 826.34 kB / 273.20 kB gzip | 790.98 kB / 263.15 kB gzip |
| Lazy Build interface | Included in `index` | 37.11 kB / 11.72 kB gzip |
| Lazy `VehicleStage23` | 21.07 kB / 7.98 kB gzip | 21.43 kB / 8.13 kB gzip |

The shared JavaScript is smaller; the Build route also loads its own chunk. These are emitted Vite sizes, not a network trace or a claim that Build now transfers fewer total bytes.

The separate synthetic Chrome renderer fixture observed 38 submissions in a 350 ms legacy auto-orbit window and 0 in a settled 350 ms showroom window. The fixture also observed two draw calls including the floor cue, four antialiasing samples, and a compact buffer of 487 × 525 at DPR 1.25. These are controlled fixture observations, not production FPS or VRAM usage.

## Files and verification

- Active presentation: `frontend/src/shop/discovery174/DiscoveryPage.jsx`, `frontend/src/experience/commerce23/{BuildExperience23.jsx,build-studio241.css}`.
- Renderer and camera: `frontend/src/experience/hotspots233/{VehicleStage233.jsx,createHotspotStage233.mjs,hotspots233.css,showroom241.mjs}`.
- Existing Add to Build feedback: `frontend/src/experience/refinement232/{BuildFeedback232.jsx,build-receipt241.css}`.
- Verification: `tests/{spatial-commerce-23,build-showroom-camera241}.test.mjs` and `tests/browser/{premium-build-studio241,build-showroom-camera241}.mjs`.

The main project check passed 1,693 tests. The focused scene, camera, assembly and refinement check passed 134 tests. The final production frontend build (6.72 s) and `git diff --check` passed. No model files were listed as changed by Git.

The existing Step 23.5 comparison browser fixture passed with its synthetic GLBs. Step 23.7's independent Chrome + Express + disposable local MongoDB run passed 3/3, including Saved Build reopen, quote confirmation, transfer, simulated checkout, receipt/history and checkout retry/reauthentication. It did not use Atlas.

The active route acceptance used the real local stock V2 GLB at all three viewport sizes, an intercepted catalog/session API, and no external font requests. It verified one canvas through resizing and navigation inside Build, no horizontal overflow, selection, mobile Escape/focus, the confirmed-add receipt, Build Review, transfer into the existing bag, Saved Build reopen, manual orbit/reset and V1's explicit missing-model state. The final run reported no console errors or page exceptions. A request aborted when intentionally switching away from V2 was expected. Camera interruption, authored focus and reduced motion were also verified in a separate synthetic exact-binding fixture; no test coordinates were published.

A follow-up pass reran the active route with the same real V2 bytes and reproduced the canvas dimensions, single canvas, no overflow and zero console/page errors. It also found an unnecessary mesh intersection when the customer clicked with no visible hotspots. The synthetic Chrome fixture measured one raycast for that click before the fix and zero afterward. In authoring mode, clicking still casts one ray and returns the selected surface. After this change, the 134 focused tests and production build passed again.

Run the active-route visual check locally with an existing Playwright and Chromium installation:

```powershell
$env:DTH_STUDIO241_SCREENSHOTS = Join-Path $env:TEMP 'dth-step24-1'
node tests/browser/premium-build-studio241.mjs
node tests/browser/build-showroom-camera241.mjs
```

The scripts accept `DTH_PLAYWRIGHT_MODULE` and `DTH_CHROMIUM_EXECUTABLE` for existing local installations. The visual run serves the repository's unchanged stock V2 bytes on a private Vite instance. No real order or catalog edit is sent to the live app.

## Screenshots

Captured evidence is local to the Codex visualizations directory. Product names and prices shown in these screenshots come from the acceptance fixture.

| View | Before | After |
| --- | --- | --- |
| 2560 × 1440 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-before-2560.png>) | [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-after-2560.png>) |
| 1440 × 900 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-before-1440.png>) | [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-after-1440.png>) |
| 390 × 844 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-before-390.png>) | [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-after-390.png>) |
| Mobile receipt | — | [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step24-1-after-mobile-confirmation.png>) |

## Release notes

The next visual acceptance should measure hardware frame time and responsiveness on the target PC and laptop with the real production GLB and browser acceleration enabled. To enable the missing focus views, author and review a profile against the exact published GLB for each NVX version. Actual replacement additionally requires a verified Part-Ready asset, proven stock geometry isolation and a reviewed binding in the existing assembly engine. Saved configurations, commercial compatibility and any verified visual installation remain separate.
