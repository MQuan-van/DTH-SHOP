# Live gallery → Ohlins TTX, 2026-11-29

> Historical implementation record. Superseded by `DTH_GALLERY_STATEMENT_INTRO_20261129.md`; the current intro centres on the requested statement and hands off to the existing Studio.

## Active integration

The production home route goes through StudioEntry → HomePage → StudioSpatial25. Its existing SpatialStage25 Canvas remains the renderer. This is not a separate HTML demo or a new route. Welcome, Shop, Product detail, Build, auth, API contracts, catalog records and original GLB bytes are unchanged by this task.

The supplied recording was inspected as a motion reference: sequential entries, a perspective ellipse with an empty centre, and sequential departures. The TTX reveal and cold pearl ending follow the newer written brief; they do not exist in that reference video.

## One reversible native-scroll sequence

| Native progress | Stage |
| --- | --- |
| 0–26% | Three supporting real models enter on separate cubic spatial paths, with a settling beat in each slot. |
| 26–38% | Gather into the perspective ellipse; settle before rotation starts. |
| 38–64% | Shared orbit progresses from exactly 0° to 270°. Local orientation is secondary. |
| 64–74% | Reveal the one TTX pair and its real catalog information. Both are hidden before the orbit completes. |
| 74–78% | Hold TTX fully visible, with the other models still present. |
| 78–94% | Supporting models exit one at a time; future parts wait, TTX stays resident. |
| 94–100% | TTX moves/grows into its responsive final position while the same field blends from navy/Hyper Blue to cold pearl. |

Configuration and deterministic pose sampling live in gallery-motion25.logic.mjs. useGalleryScroll25 supplies the sole progress from document scroll. CSS sticky pins the stage; wheel/touch are not intercepted. PageUp/PageDown, scrollbar dragging, reverse scroll and the keyboard-only Skip to collection link all use the same document progress. Reduced motion preserves ordering and the 270° semantic gate while removing flight/orbit motion and freezing ambient drift.

GalleryMotionDirector25 exclusively replaces the legacy camera director while the sequence owns the scene. It consumes the shared progress inside R3F's demand frame loop. Stopping scroll stops model/camera poses; CSS color pools continue independently. There is no second renderer or independent stage clock. Progress does not notify again at an unchanged clamped endpoint.

## Real assets and ownership

The current catalog supplies `profender`, `x1r-gtr`, `x1r-red`, and `ohlins`. TTX requires its exact product ID and canonical asset path, optionally carrying the existing validated SHA-256 version query. Similar names do not qualify. Supporting models are deduplicated by canonical URL and capped at three.

The four original GLBs total 161,196,660 bytes (about 153.7 MiB). Each remains one owned parsed model inside the same Canvas, including hidden TTX before reveal. Original geometry/materials and inner Admin presentation are preserved. Display roots use measured authored bounds; they are not mount transforms. Existing reviewed camera directions (including the exact GT4 side-view identity) are expressed as outer display orientation for the shared camera. TTX contains a pair and is instantiated once.

Assets stay resident through reverse scroll, reveal, departures, theme changes and expanded inspection. An explicit later collection selection delegates back to the existing product director, retaining the sequence roots for reversal and at most the existing two legacy residents. Route unmount uses the existing owned-loader disposal. Capture of shelf stills cannot compete with the scroll director. Failed loads have explicit retry, without a successful-looking fallback model.

## Confirmed runtime problems corrected

1. `store.css` gives both html and body `overflow-y:auto`, with no independent body scroll range. Actual Chrome geometry showed the pinned scene at y=-3070 after scrolling: body became the wrong sticky ancestor. A route-scoped body `overflow-y:visible` lets document scrolling own the pin; background clipping is confined to the fixed field.
2. The old mobile `.dsp25-callout` rule uses `position:relative`. Merely overriding its coordinates left the copy across TTX. The gallery callout explicitly uses absolute positioning; the mobile model is placed above the copy from reveal onward.
3. A fixed +Z camera made the original GT4 nearly end-on. The existing reviewed display direction is now retained without changing the asset.
4. The original final model was about 225px high on a 900px desktop capture. Responsive final framing increases it to about 380px and keeps the mobile model separate from the copy. Soft radial copy protection removes rectangular horizontal scrim edges.
5. Hiding the outer model root during preparation must not erase its authored mesh list. Surface collection ignores only that temporary outer visibility, preserving later Inspect behavior.
6. Showing final metadata with `display:none → block` shifted the name/price by about 24px on mobile and 34px on desktop. Hidden metadata now reserves its final space, with no invisible interactive targets.
7. Source review found a late asset notification could overwrite a fatal renderer error, and a multi-asset deadline incorrectly blamed the already-loaded selected TTX. Fatal status is preserved; deadlines/retry target only missing assets with their own attempt identities. UI completion and manual controls now both require the same exact p=1 endpoint. These adverse-path guards have static regression coverage; actual disk/network failures and hardware context loss were not simulated as a rendering certification.

## Files

Modified: StudioSpatial25.jsx, SpatialStage25.jsx, StudioColorWash25.jsx, studio-color-wash25.css, tests/studio-spatial25-live.test.mjs.

Added: gallery-motion25.logic.mjs, useGalleryScroll25.js, gallery-motion25.css, GalleryMotionDirector25.jsx, tests/gallery-motion25.test.mjs, tests/browser/gallery-motion-completion.mjs, and this report.

## Verification

Pure math, source wiring and existing regression suites: 133/133 PASS across ten targeted suites. These checks are not evidence of WebGL rendering.

Frontend build: PASS (Vite 6.4.3, 989 modules, final run 10.64s). No dependencies were installed or upgraded.

Real Chrome smoke: PASS at desktop 1440×900 and mobile 390×844 with the four actual GLBs, isolated API/session responses, and no catalog/Atlas writes. The desktop/mobile images were inspected and used to correct the sticky, mobile overlap, original view direction and framing issues above.

Full Chrome 158.0.8127.37 acceptance with actual GLBs and isolated catalog/session API responses:

| Configuration | Result |
| --- | --- |
| 1440×900 desktop, SwiftShader | PASS, 13 checks: all stages, exact gate, reverse seeks, real wheel, Ctrl+wheel, idle/pointer, rotate/zoom/reset, same-Canvas Expand/Close, another collection product → rewind → original TTX, navigation cleanup. |
| 390×844 mobile emulation, SwiftShader | PASS, 8 checks including actual Chrome touchStart/move/end scrolling both directions, all stage poses, no horizontal overflow, and stationary-model/ambient-field separation. |
| 390×844 reduced-motion emulation | PASS, 8 checks including native touch, semantic stage ordering, static ambient field and no automatic model drift. |

All three cases: one live gallery Canvas, zero detached draws, zero JavaScript errors, zero API writes, no unexpected API endpoints. Four source GLB SHA-256 values are unchanged. TTX retains its root UUID and Canvas identity through the sequence and reverse, with no extra GLB request during those transitions.

The 10-second dark-field idle samples kept model/camera poses exact while mean RGB pixel difference changed by 7.08 (desktop) and 8.18 (mobile); reduced motion was 0. Final white-field idle also changes while its model/camera remain exact. This measures actual image differences, not merely an enabled animation label.

Final CSS polish was checked separately on desktop/mobile: name and price rectangles at p=.999 and p=1 are identical; intermediate-theme screenshots at p=.967/.975 remain readable. The fixed background field keeps its DOM identity throughout.

Additional final desktop polish/recording uses real hardware WebGL: ANGLE / NVIDIA GeForce RTX 4070 Laptop GPU / Direct3D11. The owned Canvas's recorded `gl.clear` submission cadence during the scroll tour had median 4.2ms and P95 4.5ms. This is a local renderer-submission observation, not GPU execution time or a universal FPS guarantee. The intentional stationary hold has no repeated model draws.

Physical mobile GPU/memory/thermal testing and actual hardware context-loss/slow-network fault injection: NOT RUN. Controlled adverse-path guards are covered by the static contracts above. Normal actual-GLB rendering, input, inspection, cleanup and desktop hardware tour were run.

The existing development frontend (5173) and public catalog (5000) both returned HTTP200; no duplicate server was started. The real public home configuration currently returns data:null, which the existing hook resolves to the enabled bundled default and active Spatial25 route. Test API/session overrides are isolated from that live catalog.

Evidence directory: `C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/gallery-motion-20261129/`.

Final artifacts: `dth-gallery-down-up-final.webm` (37.76s, 1440×900, 25fps recording, browser decode PASS), `recording-contact-sheet.png` (reviewed: empty start, one/two/three entries, gather, orbit without TTX, reveal/hold, individual exits, white final, reverse), desktop/mobile `after-final-polished-1440.png` / `after-final-polished-390.png`, `acceptance-results.json`, `polish-results.json`, `hardware-cadence.json`, `recording-metadata.json`, and `source-glb-hashes-after.json`.

All owned verification Node/Vite/Chrome processes were closed after checks; the existing development servers were reused and left running. The local changes are intentionally uncommitted.

No Meshy call, regeneration, asset optimization, DB update, publish, commit, push, reset or deployment was performed.
