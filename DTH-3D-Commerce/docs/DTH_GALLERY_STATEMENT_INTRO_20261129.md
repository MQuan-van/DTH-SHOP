# Statement intro → existing Studio, 2026-11-29

Timing update, 2026-11-30: the fast arrival/rightward acceleration and fixed runway described below are superseded by [the model rhythm correction](DTH_GALLERY_RHYTHM_20261130.md). The statement, asset ownership and Studio architecture remain current; this document retains the earlier timing evidence.

This revision supersedes the earlier 270° → Ohlins hero choreography. The supplied video remains a motion reference; the latest written brief governs the sequence and exact sentence.

## Active implementation

The live home route still uses StudioEntry → HomePage → StudioSpatial25 → SpatialStage25. It retains the existing Canvas, owned GLB loader, validators, Admin presentation, product collection, dialogs and commerce links. No new Studio route or duplicate renderer is introduced.

The intro order is verified against the current catalog IDs AND exact canonical GLB bindings: `profender`, `x1r-gtr`, `x1r-red`, `ohlins`. Optional strict SHA-256 version queries preserve the existing published-binding contract. The four source files are unchanged. TTX is an ordinary fourth intro model; it has no 270° reveal gate or intervening hero scene.

The exact statement is:

> This project is a chance to learn, experiment and push my limits.

## One progress owner

`useGalleryScroll25.js` maps native document scroll into one reusable GSAP numeric scrub (0.18s, power2.out). This single smoothed progress supplies every model pose, word reveal, text fade, Studio handoff and theme. It does not automatically play a phase or sentence. A rapid seek has a short bounded catch-up; stopping settles to the exact native target. Reverse seeks use the same deterministic sampler.

CSS sticky owns pinning; no wheel sign reversal or page-wide preventDefault is introduced. Resize preserves native normalized progress. The controller pauses its scrub while dialogs/intro gates or a hidden tab suspend input and cleans up its tween, context, observer and listeners on unmount/StrictMode replay. R3F alone owns 3D rendering.

`gallery-motion25.logic.mjs` contains timings, word stagger, orbit dimensions, display radii and exit travel settings. With four models:

| Progress | Behavior |
| --- | --- |
| 0–48% | Overlapping introductions: quick left arrival, exact scroll hold, then gradual acceleration right onto the outer ellipse. Only the first half uses the central display region. |
| 25.09–43.09% | Statement begins after model 2 (`ceil(4/2)`) has vacated the centre; 12 words reveal in reading order, from faint/blurred to sharp. Remaining models enter only on the outer path. |
| 43.09–54% | The whole sentence is sharp, with room to read; all introductions finish before the common orbit starts. |
| 54–69% | The group follows a shared perspective ellipse with front/back depth. There is no TTX/270° gate. |
| 69–85% | Each model leaves through its own ordered spiral continuation; future models stay visible. |
| 85–91% | Only after the final model has left does the statement fade. |
| 91–100% | Existing Studio content and selected product enter on the same Canvas. The statement is already absent; Hyper Blue blends continuously into cold pearl. |

The midpoint derives from the actual model count, not half the document height. Controlled pure fixtures cover counts 1–8; the live sequence requires at least two verified assets. Missing bindings do not create fake models.

`GalleryMotionDirector25` applies measured, centred outer presentation transforms and the existing reviewed view direction. It preserves each original GLB's geometry/materials and inner authored presentation. Intro identities remain resident across reverse and handoff. The normal Studio selection/inspection stays functional after arrival; selecting another product delegates to the existing exclusive legacy director.

## Statement and background

`StatementIntro25` is presentation only: one complete accessible heading and aria-hidden visual word spans. Its imperative update consumes the shared sampled opacity, blur and tiny translation; it owns no timeline, ticker or second smoothing layer. Desktop has balanced 5/4/3 word lines; narrow viewports wrap naturally. Reduced motion removes blur/translation and uses restrained model poses while retaining readable content and access to Studio.

The existing StudioColorWash25 field stays mounted. Autonomous CSS pools keep drifting with an idle pointer; existing GSAP pointer deformation relaxes independently. Theme changes blend the same pools without resetting their phase. Background clipping remains separate from sticky ancestors.

## Changed files

- Modified: `frontend/src/experience/spatial25/gallery-motion25.logic.mjs`, `useGalleryScroll25.js`, `StudioSpatial25.jsx`, `gallery-motion25.css`.
- Modified: `frontend/src/experience/studio25Preview/GalleryMotionDirector25.jsx`, `SpatialStage25.jsx`.
- Added: `frontend/src/experience/spatial25/StatementIntro25.jsx`, `statement-intro25.css`.
- Updated tests: `tests/gallery-motion25.test.mjs`, `tests/studio-spatial25-live.test.mjs`; actual-browser acceptance in `tests/browser/gallery-statement-intro25.mjs`. The old browser entry point is a compatibility wrapper; legacy evidence paths use a `statement-current` subdirectory so historical results are preserved.

## Verification

Pure math, source ownership/cleanup contracts and existing regression suites: 137/137 PASS across ten relevant suites. This is not WebGL rendering proof.

Frontend build: PASS (Vite 6.4.3, 991 modules, final run 7.24s). React 19.2.8, Three 0.184.0, R3F 9.8.1 and GSAP 3.15.0 remain installed; no dependency change. Moving the existing spawn/exit distances into named config fields preserved all 1,616 checked samples exactly.

Actual Chrome 158.0.8127.37 browser acceptance uses the four original GLBs on ANGLE / NVIDIA GeForce RTX 4070 Laptop GPU / Direct3D11. Browser API/session responses are isolated using a verified read-only catalog snapshot; they are not production writes or an end-to-end backend-auth certification.

| Check | Result |
| --- | --- |
| Desktop 1440×900 | PASS: two central holds, ordinal statement midpoint, all 12 words, partial blur/reveal, fast seek, bounded scrub catch-up, stopped partial text, reverse seeks, full reading hold, shared depth orbit, four individual exits, fade after last exit, Studio handoff, resize and route remount/cleanup. |
| Mobile 390×844 with native Chrome touch input | PASS: readable wrapping, no model/word overlap, no horizontal overflow, native forward/reverse touch scrolling, same ordering and handoff. |
| Reduced-motion mobile | PASS: readable statement, static ambient field, restrained motion and usable Studio access. |
| Existing Studio | PASS: rotate, zoom, reset, Expand/Close, keyboard skip and pointer response/idle relaxation. |
| Ownership/data | PASS: one live Canvas, stable model UUIDs/cache/background identity, no extra GLB downloads during reverse/handoff, no detached draws, no JavaScript errors or API writes; all four GLB SHA-256 values unchanged. |

The measured normal scrub sample reaches its raw target in about 180ms and remains there. Model/word comparisons account for at most a native CSS-pixel scroll quantization difference after resize/remount; the pure sampler is exactly deterministic for the same progress. The field keeps drifting while model/text poses settle, and pointer deformation relaxes without moving the models.

Evidence is outside the repository under `C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/gallery-statement-20261129/`:

- `dth-gallery-statement-final.webm`: 44.48s, 1440×900, browser decode PASS. Contains centre pauses, a partial-text pause/reversal, full reading hold, exits, existing Studio and reverse into the intro.
- `recording-contact-sheet.png`: 15 actual decoded frames reviewed by parent and QA; clean blue start, no white pre-roll or debug UI.
- `statement-full-1440.png`, `statement-full-390.png`, `studio-1440.png`, `studio-390.png`.
- `acceptance-results.json`, `integration-results.json`, `recording-metadata.json` and source hash evidence.

The existing frontend and public catalog returned HTTP200 in a fresh read-only check; no duplicate backend was started. All owned browser/Vite test processes are closed after verification.

Intentional differences from the reference: this uses four real GLB models rather than the reference's image cards, the exact new sentence, DTH Hyper Blue, and the existing interactive Studio. Physical mobile GPU/memory/thermal testing, real screen-reader audio playback and universal FPS guarantees: NOT RUN/not claimed.

No Meshy request, GLB overwrite/optimization, catalog/Atlas change, auth/commerce contract change, commit, push or deployment is part of this task.
