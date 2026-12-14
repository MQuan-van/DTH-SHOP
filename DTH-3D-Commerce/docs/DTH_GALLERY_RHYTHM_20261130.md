# Intro model rhythm correction — 2026-11-30

This change supersedes the earlier fast-arrival/rightward-acceleration direction. It changes the existing intro's motion rhythm, not its statement, product order, visual identity or Studio architecture. The timing table in `DTH_GALLERY_STATEMENT_INTRO_20261129.md` is historical; the ranges below are current.

## Confirmed cause

Source inspection and a before/after run of the actual React/GLB scene found two contributors:

- Arrival used cubic ease-out with a large offscreen margin. A normal wheel tick moved the first model nearly to the centre; most visible travel happened early.
- Central departure moved toward the peripheral ring while reducing the display radius. It never carried the full-size model completely through the right edge. The final spiral had the opposite problem: its destination was far outside the viewport, so only a small fraction of the allocated scroll showed a model on screen.

The disappearance was not caused by a material opacity fade or an intro asset unmount. Resident asset identities were retained. The new motion keeps the full-size central model until its conservative bounding sphere has cleared the right camera plane, then shrinks/repositions it while offscreen and brings the small model onto the existing peripheral ellipse. Final exits hide only after the complete bounding sphere is outside the camera frustum.

## Parameters and scroll allocation

`gallery-motion25.logic.mjs` is the single named configuration and pure deterministic sampler. Physical base units are normalized only after the complete schedule is assembled. `useGalleryScroll25.js` derives the native runway height from that schedule. Increasing model travel therefore does not steal scroll from the statement, reading hold, text fade or Studio handoff. CSS sticky/native document scroll remains the pinning mechanism; there is no ScrollTrigger start/end or wheel interception to adjust.

| Parameter | Previous | Current |
| --- | --- | --- |
| Entry scroll allocation | 1× | 2× (`arrivalStretch`) |
| Central departure allocation | 1× | 2× (`departureStretch`) |
| Group orbit allocation | 1× | 1.5× (`orbitStretch`) |
| Sequential exit flight | Old per-model slot | At least entry length; 2.48× the old flight with four models |
| Entry easing | Cubic ease-out | Sine ease-out; lower initial speed, zero speed at centre |
| Departure/exit easing | Earlier accelerated travel | Sine ease-in-out; gentle departure and final deceleration |
| Entry outside margin | 7 display units | 0.3 beyond the whole-sphere camera plane |
| Final exit destination | Full distant spiral tail | First whole-sphere clearance plus a small safety margin |
| Peripheral return after the central pass | Short cubic return with late concentrated travel | Longer offscreen settle, then a short direct sine-eased peripheral entry |
| Scroll catch-up | 0.18s | 0.18s, unchanged |
| Central reading pause | Existing allocation | Unchanged |
| Statement reveal/read/fade/Studio allocations | Existing allocation | Unchanged in physical scroll units |

At 1440×900, the native travel grew from 8,100px to about 12,076px. Entry is about 707px instead of 353px; full-size central departure is about 1,149px instead of 574px; each final exit flight is about 707px instead of 285px. Central pause remains about 177px. The statement reveal retains 1,458px, the minimum fully readable hold 486px, its fade 486px, and the existing Studio handoff 729px.

For the live four-model sequence, normalized ranges are now:

| Progress | Behavior |
| --- | --- |
| 0–41.39% | Introductions; first half crosses the centre with a pause, then passes fully through the right edge. Remaining introductions use the peripheral path. |
| 32.14–44.21% | Exact existing statement reveals after the midpoint model has vacated the centre. |
| 44.21–48.24% | Whole sentence remains clear to read. |
| 48.24–63.33% | Shared depth ellipse, with a longer scroll allocation. |
| 63.33–89.94% | Ordered individual exits with viewport-aware destinations. |
| 89.94–93.96% | Statement fades after the last model exits. |
| 93.96–100% | Same Studio content/model/Canvas handoff. |

Reduced motion retains restrained poses and a shorter native runway. The existing Hyper Blue autonomous drift and pointer relaxation are unchanged. One GSAP numeric scrub supplies every pose and word; R3F remains the renderer owner. Reverse scroll samples exactly the same path, without queued phase playback.

## Files in this correction

- `frontend/src/experience/spatial25/gallery-motion25.logic.mjs`: physical schedule, slower easing, offscreen-only scale change, conservative frustum clearance and cached exit solve.
- `frontend/src/experience/spatial25/useGalleryScroll25.js`: schedule-derived native runway; cleanup removes its CSS variable.
- `frontend/src/experience/spatial25/gallery-motion25.css`: runway height consumes that variable.
- `frontend/src/experience/studio25Preview/GalleryMotionDirector25.jsx`: test-only actual authored GLB box diagnostics for the browser checks; source assets and presentation are unchanged.
- `tests/gallery-motion25.test.mjs`: targeted rhythm, bounds, deterministic cache and physical-budget regressions.
- `tests/browser/gallery-rhythm25.mjs`: actual React/GLB wheel, stop/reverse and viewport acceptance/recording.
- This report. Existing local work remains intact; no Git commit or push.

## Verification

Pure math and ten relevant regression suites: **144/144 PASS**. Coverage includes counts 1–8, three aspect ratios, independent `THREE.Frustum` comparisons, unchanged content budgets, hero radius until whole-body clearance, no hiding while intersecting the frustum, continuous peripheral settle with offscreen-only shrink, and cached/fresh/reversed pose equivalence. These tests are not rendering proof.

Actual hardware Chrome before/after acceptance uses the unchanged four production GLB files and isolated API/session fixtures from a verified read-only local catalog snapshot. The normal-wheel comparison uses 240 CSS pixels every 320ms. Conservative projected boxes of the actual authored GLBs are reconstructed and cross-checked against renderer diagnostics; these measurements are not pixel-alpha silhouettes.

Measured desktop entry allocations are 2.00× previous, with on-screen box travel spans 2.35× and 2.50× for the first two central models. Both now pass completely through the right edge at full display size. The four final exits have 2.48× physical allocation; their on-screen spans grew 6.57–11.69× because the distant invisible spiral tail no longer consumes most of the flight. All four complete boxes are outside before `visible=false`.

An actual first browser iteration exposed a second burst during the small peripheral return: the cubic placed most inward travel in its last fraction. It was corrected before delivery. Offscreen settle now has 0.16 base units instead of 0.045, with the first 40% reserved for safe shrink/reposition and the remaining 60% for a direct eased return. The final actual trace widens that visible return from roughly 70–96px to 569–612px of scroll; peak screen travel drops from 6.81/8.55 to 1.21/1.14 screen pixels per scroll pixel. The four-model content/orbit/exit schedule remains unchanged by this additional correction because the settle still finishes before the complete statement is sharp.

Final frontend build: **PASS**, Vite 6.4.3, 991 modules, 8.22s. Dependency versions are unchanged. Scoped `git diff --check`: PASS. The existing frontend and public products API both return HTTP200; neither was replaced by a duplicate server.

| Actual browser check | Result |
| --- | --- |
| Desktop 1440×900 | PASS: both central holds, stop/reverse/return, full-size complete-box right clearance before shrink, slower peripheral return, four complete-box exits before hiding, statement reading order and same-Canvas Studio handoff. |
| Mobile 390×844 | PASS in Chrome mobile emulation: real GLBs render, native touch scroll advances/reverses, no horizontal overflow, centre/statement/Studio states remain readable. |
| Reduced-motion mobile | PASS: restrained poses, static ambient field, readable statement and usable Studio handoff. |
| Stopped progress/background | PASS: model and text poses stop; the normal ambient field continues drifting. |
| Resize/ownership | PASS: progress survives resize; same Canvas, background field, model UUIDs and asset cache through reverse/handoff; no extra model downloads. |
| Data/runtime | PASS: all four source GLB hashes unchanged; no JavaScript errors or API writes. API/session fixture results do not certify production auth or commerce. |

Evidence is in `C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/gallery-rhythm-20261130/`. Final acceptance lives in its separate `final/` subdirectory so stale captures from an earlier iteration cannot be confused with the delivered result. It includes `targeted-results.json`, the final actual wheel trace, `rhythm-comparison.json` and `target-1440-*` / `target-390-*` screenshots. Earlier iterations and the before trace are preserved separately.

The final recording is `final/dth-gallery-rhythm-final.webm`: **34.20s, 1440×900, actual NVIDIA RTX 4070 Laptop GPU / ANGLE / Direct3D11**. Browser decode PASS. It contains both exact centre pauses, normal native wheel reverse/forward during the second model's departure, a partial-statement pause, the readable orbit and four exits, Studio, reverse through the exits, then Studio restored. Preload/white preroll is trimmed; no debug UI is overlaid. `final/final-recording-contact-sheet.png` contains actual decoded frames reviewed by QA and the parent; `final/final-recording-metadata.json` records chapter times and GPU/decode evidence.

Browser harness modes: set `DTH_GALLERY_RHYTHM_EVIDENCE` to a new evidence directory, then run `node tests/browser/gallery-rhythm25.mjs --checks` for targeted desktop/mobile/reduced checks, or `--record` for the native-wheel recording. Catalog setup first tries read-only local API GET; offline runs can provide `DTH_GALLERY_CATALOG_SNAPSHOT` or a verified `catalog-readonly-snapshot.json` in the evidence directory. It uses an OS-assigned test port and closes its own browser/Vite server in `finally`; it does not take port 5000 or 5173. Existing Playwright/Chrome tooling is reused, without a dependency installation. Final `node --check` passes.

Final before/after SHA-256 verification confirms all four source GLBs are unchanged. Owned browser/Vite checks exited; the final process query found no remaining rhythm verification/recording process. No production data write, Meshy call, dependency upgrade, commit, push or deployment occurred.

Physical mobile GPU/thermal testing and universal FPS guarantees are not claimed. Scroll feel can still be tuned for a particular trackpad's delta profile; the bounded 0.18s catch-up and native reverse response remain unchanged.
