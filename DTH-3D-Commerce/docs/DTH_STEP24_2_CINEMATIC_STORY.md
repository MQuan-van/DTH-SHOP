# Step 24.2 — Cinematic Story: Ride Journal

Implemented on the existing `/story` route. The active chain is `StoreApp` → `experience/story/StoryPage.jsx` (default re-export) → `experience/commerce23/Story23.jsx` → lazy `story22s/StoryStudyScene22S.jsx`. The legacy Story module is not a second active route. The starting branch was `feat/story-shop-ultra-pc-20261026`, HEAD `12df868`; existing local work was preserved. The pre-edit focused Story/Build test run passed 155/155.

## Audit before implementation

| Evidence | Observation → effect → change |
| --- | --- |
| Chrome, 1440 px | Dark overlay and large headline covered the nearest scooter; the first fold gave little NVX context. Separate daylight photography from the intro and place both reading and Build actions next to the headline. |
| Chrome, 390 px | The crop showed a lot of trees and wall, and Skip was not available. Reframe toward the front wheels and give Skip a separate visible row on small screens. |
| Chrome, 1440 px | Form used a large pale field, with the part occupying only a portion of it; some bottom copy met the floating Support trigger. Make the part field and product text a single readable spread; keep the disclaimer within the product information. |
| Chrome, 390 px | The Detail jump left most of the model above the visible stage. Position chapter copy above the same canvas on mobile; let the camera buttons change pose without scrolling the panel away. |
| Source and DOM | Form and Detail shared `#s22-study`, so a copied link could not restore the intended view. Add independent links, focus destinations and history behavior; retain the legacy hash. |

## Art direction

- **Ride Journal**, selected: use the existing bright street photos without text over the motorcycles. Follow the hero with a wide documentary strip, then a cooler product study, then a navy CTA chapter. The sequence makes the transition from complete bikes to a single part clear.
- **Night Workshop**, considered: an opening on a dark photo plate with illuminated technical type. Repeating the existing photo scrim would weaken the primary subject and reduce first-fold readability.
- Tokens: inherited DTH Manrope stack, pearl `#f5f7f8`, ink `#112e41`, navy `#0b2232`, action `#1557c5`, muted text `#466173`, rule `#cad8e1`. Outer spacing uses a responsive 14–88 px gutter; actions are square with a 2 px radius, a 3 px inset edge and a 1–2 px face movement over 160 ms. The action hit target stays put. The photo crop animates over 320 ms, and desktop camera scrub uses 0.55 s. Controls target at least 44 CSS px in height and width. No font or texture assets added.

| Chapter | Purpose and visual | Action / transition |
| --- | --- | --- |
| The ride | Introduce DTH as a Yamaha NVX parts studio with the existing diagonal lineup photograph. | Explore the story or open Build immediately. |
| The crew | Compare existing bikes in one wide strip; use a full frame or closer crop of the same photo. | Natural scroll from the street view toward the part. |
| The form | Show the whole published part at a measured distance and state its current catalog name and finish. | Select Overview or open the real product page. |
| The detail | Tighten the camera angle on the same part to inspect surface and edges. No inferred internal parts, mounting points or fitment. | Use Detail or its direct link, then continue to the closing chapter. |
| Your next | Quiet navy close and clear choices. | Build your NVX or Explore parts; no mandatory Story completion. |

## Applied skills

| Guidance actually used | Implementation |
| --- | --- |
| Frontend Design and UI/UX Pro Max | Staged visual hierarchy, original photography, shorter copy, distinct chapter layouts. Ran the local UI/UX search for sticky navigation and unobscured focus. |
| [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) and React Best Practices | Native links, visible focus, controlled touch targets, compact reading order, lazy scene, and state updates at chapter boundaries instead of every animation frame. No Next.js-specific recommendations applied. |
| GSAP Core, Timeline, React, ScrollTrigger and Performance; Animation Performance | One Story-owned camera progress source, scoped cleanup, transform/opacity on the chapter crossfade, no scroll capture or image clip-path animation. |
| Three.js / R3F, loaders, materials, lighting, performance and 3DViz | Existing asset validation, one demand-rendered canvas, retained published transforms/materials, measured frustum fitting, soft scene-level illumination and bounded canvas DPR. |
| Verification and installed Playwright/Chrome | Actual route, matching viewport screenshots, direct link/history, responsive and accessibility checks, model failure and recovery. No Figma work was requested. |

## Contracts and limits

`visitStory(MODE, store.user.id)`, catalog selection and product link contracts are unchanged. Chapter links can open `#s22-opening`, `#s22-riders`, `#s22-form`, `#s22-detail`, and `#s22-closing`; `#s22-study` remains an alias for Form. Chapter navigation moves focus to the chapter. Mobile or reduced motion uses the same director for direct camera views and normal page flow; the sticky runway only applies in the supported desktop motion mode. Hidden tabs and open overlays gate scene updates.

The existing GLTF loader, validation, byte limits and Admin-authored presentation are retained. A verified local catalog image can act as a labeled product image while loading or if 3D fails. If no approved image is available, the status and product or Shop link remain usable. Retry returns through the same loader. Photos are cropped in CSS; source bytes were not edited. The fixture uses the real local X1R GTR MONOSHOCK file (38,197,048 bytes; SHA-256 `d10bf8d005a9a648135e1b7a3cc2a2a2d3fcd7ed9da6102de98a3ae143acd0f0`) with an intercepted catalog record. This demonstrates visual rendering without claiming a live catalog record, physical fitment, or verified mounting. No Atlas, GLB, Blender, mounting profiles, authentication, cart, checkout, Admin, dependency or Git state changes were made.

## Files changed

| File | Purpose |
| --- | --- |
| `frontend/src/experience/commerce23/Story23.jsx` | Active route: chapters, navigation, product actions and scene integration. |
| `frontend/src/experience/commerce23/story-cinematic242.css` | Route-scoped layout, tokens, focus, responsive crop and button treatment. |
| `frontend/src/experience/story22s/useStoryMotion22S.js` | Opts this route into the cinematic director; retains the old behavior for other callers. |
| `frontend/src/experience/story22s/cinematicStoryMotion.js` | Shared chapter state, URL and focus, camera progress and cleanup. |
| `frontend/src/experience/story22s/StoryStudyScene22S.jsx` | Single 3D scene, view poses, loading and recovery. |
| `frontend/src/experience/story22s/storyStudy242.logic.mjs` | Framing math, render budgets and fallback policy. |
| `frontend/src/experience/story22s/storyStudy242.css` | Scene controls and states scoped to the new presentation. |
| `tests/story-study-24-2.test.mjs` | Framing and fallback logic regression coverage. |
| `tests/browser/cinematic-story242.mjs` | Reproducible browser acceptance and screenshots with the local original GLB. |
| `docs/DTH_STEP24_2_CINEMATIC_STORY.md` | Design decisions, evidence, contracts and verification. |

## Verification

- **PASS** — `node tools/verify-premium24.mjs`: 1,693 tests. The final focused Story/Build run passed 157/157, including the new scene logic. `git diff --check` passed.
- **PASS** — `npm run build --workspace frontend`: Vite 6.4.3 production build (6.71 seconds). The build used the existing React 19.2.8, Three.js 0.184.0, React Three Fiber 9.8.1 and GSAP 3.15.0. No dependency changes.
- **PASS** — Chrome/Playwright, current `/story`, 1440 × 900, 390 × 844 and 2560 × 1440: no horizontal overflow; same canvas across Form and Detail; original GLB HTTP 200 at all three sizes; no page, console, or unexpected network errors in the normal flow. Mobile Detail clears the sticky chapter bar and keeps the part in view. Native wheel scrolling over the desktop canvas switched chapters. The browser run also caught and verified corrections to mobile chapter alignment and the chapter indicator near the bottom of a tall desktop viewport.
- **PASS** — Chapter links by keyboard, visible focus, direct Detail, Back/Forward, Overview/Detail without moving the page in reduced motion, crop control, Skip to Shop, Build CTA and real product link. The shared mobile menu closed with Escape and returned focus. Fixture cart and selected vehicle persisted. A separate test injected GLB HTTP 503; the labeled product image and product CTA remained usable, then `Retry 3D` returned HTTP 200 and restored the live canvas.
- **PASS** — Chrome browser zoom at 200% (720 × 450 CSS px in a 1440 × 900 viewport; DPR 3, no pinch scaling): Opening and Detail fit without horizontal scrolling; the focused Detail title clears the sticky navigation. Native vertical scrolling brings the entire model into view, and the camera buttons work by keyboard.
- **NOT RUN** — Live Atlas session, physical-device GPU, FPS or cold-load benchmark, and a full accessibility conformance audit. Playwright used a synthetic session and catalog, original local media, Chrome SwiftShader and an emulated DPR of 1.5 before the app's own caps. External fonts were isolated consistently in both runs. The numbers below are the canvas pixel budget in the same fixture, not frame-rate or memory measurements.

| Viewport | Canvas CSS px before → after | Drawing buffer px before → after | Buffer area change |
| --- | --- | --- | --- |
| 1440 × 900 | 765 × 646 → 829 × 589 | 1147 × 969 → 1244 × 883 | −1.2% |
| 390 × 844 | 342 × 410 → 352 × 304 | 461 × 553 → 440 × 379 | −34.6% |
| 2560 × 1440 | 1441 × 1186 → 1161 × 620 | 2161 × 1779 → 1740 × 930 | −57.9% |

### Browser evidence

These files are local review artifacts outside Git. The Before and After runs used the same route, fixture catalog, original GLB and viewport sizes.

| Viewport | Opening | 3D Detail |
| --- | --- | --- |
| 1440 × 900 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-opening-1440.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-opening-1440.png>) | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-detail-1440.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-detail-1440.png>) |
| 390 × 844 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-opening-390.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-opening-390.png>) | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-detail-390.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-detail-390.png>) |
| 2560 × 1440 | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-opening-2560.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-opening-2560.png>) | [Before](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-before-detail-2560.png>) · [After](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-detail-2560.png>) |

[503 fallback](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-fallback-1440.png>) · 200% zoom: [Detail and focus](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-zoom200-detail.png>), [model](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-zoom200-model.png>) and [controls](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-zoom200-controls.png>) · [After metrics](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/story242/step24-2-after-metrics.json>)

### Reproduce

With the existing development frontend running, open [Story](http://127.0.0.1:5173/story) or [Detail](http://127.0.0.1:5173/story#s22-detail). Start the frontend from the repository root with `npm run dev --workspace frontend` only if it is stopped. The API-mode app uses the existing backend/session setup; the browser fixture runs an isolated Vite server and does not require Atlas. For the fixture, use an existing Playwright installation, set `DTH_STORY242_SCREENSHOTS` to a writable local evidence directory, and run `node tests/browser/cinematic-story242.mjs`. If needed, point `DTH_PLAYWRIGHT_MODULE` and `DTH_CHROMIUM_EXECUTABLE` at an existing Playwright module and Chrome executable. `--before` is for measuring the original code snapshot only.

Next: review the deployed catalog selection and image fallback with the user's existing session on the PC and laptop, then measure real GPU frame times and cold-load timings before changing the render budget or adding scene effects.
