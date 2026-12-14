# DTH — black statement entry to Studio

Date: 2026-12-01. Replaces the model choreography before the customer Studio.

## Entry and existing contracts

The customer default is now authentication success → `/` → `StudioEntry` →
`HomePage` → `StudioSpatial25`. The former automatic first-visit Story redirect
is removed from this entrance. Admin still defaults to `/admin`; validated
`return=` destinations keep their existing behavior. The real authentication
submit/session/identity handlers are unchanged. Shell's existing route/identity
scroll restoration remains the single once-per-entry owner; there is no
every-render reset.

The default Home statement mounts without waiting for published model metadata.
The actual catalog filter, exact asset bindings, price/fitment adapters,
product routes, vehicle chooser and carousel behavior remain authoritative.

## One reversible scroll sequence

`statement-intro25.logic.mjs` owns an asset-independent pure sampler:

| Normalized progress | Presentation |
| --- | --- |
| 0–.065 | Short black opening; statement hidden |
| .07–.42 | Statement rises from below into the reading center |
| .16–.48 | Words become clear in reading order with overlapping scroll offsets |
| .48–.66 | Entire sentence is sharp and stationary for reading |
| .66–.84 | Sentence rises out and fades completely |
| .86–1 | Existing Studio enters from below |

The exact sentence is: This project is a chance to learn, experiment and push my limits.

Travel is 3.2 viewport heights plus one pinned viewport, compared with the
retired four-model schedule's approximately 13.42 heights of travel. The
opening takes about .21 viewport height; the full reading hold takes about
.58. One scoped GSAP `quickTo` catches up over .18 seconds. Word offsets are
functions of scroll progress, not timers. Stopping settles briefly and stops;
reverse seeks replay the same samples. Native wheel/touch scrolling is retained.

Reduced motion uses 2.1 heights of travel, removes statement displacement/blur,
and fades Studio at its settled pose without a large entrance translation.

## Model/render lifecycle

No GLB or Canvas is needed for the black opening or statement. The existing
Studio Canvas first mounts after the Studio handoff becomes visible (> .86).
The scene receives only `intro={progress,sample}` and the carousel contract.
There is no model count, orbit-angle threshold or old intro product list.

Only nearest unique carousel products remain resident (three at rest, up to
four during travel); the four old intro instances are no longer retained.
Original GLBs, materials, geometry, Admin transforms, validators and loader
ownership remain intact. One R3F renderer/compositor and one camera owner are
reused for carousel and Inspect.

After reverse scroll, the Canvas stays mounted for reuse but is hidden and
suspended before the Studio phase. This prevents an old framebuffer from
remaining visible under the statement. Catalog/GLB errors cannot advance or
block the text sequence.

The old model choreography module is preserved solely as
`tests/fixtures/legacy-gallery-motion25.logic.mjs`; the application has no import
of it. Its historical math/browser fixtures remain clearly separate from the
new acceptance runner. The active gallery stylesheet was reduced to the short
statement runway and current Studio layout.

## Integration fixes verified during the change

- Removed the stale 30% Canvas left offset previously beaten by the old intro
  mode selector; the new scene explicitly fills its viewport.
- Natural panel overflow uses layout offsets rather than animated bounding
  rectangles. Studio's entrance translation cannot create an extra blank
  viewport after the intro.
- Existing keyboard focus/collection endpoint guards use the new shorter
  runway, retaining native reverse/page scrolling.
- Auth return routes and the source-model validators were retained.

## Source files

- Entry: `access181/access.logic.mjs`, `journey/StudioEntry.jsx`,
  `shop/home/HomePage.jsx`.
- Statement: `spatial25/statement-intro25.logic.mjs`, `useGalleryScroll25.js`,
  `StatementIntro25.jsx`, `statement-intro25.css`, `gallery-motion25.css`.
- Integration: `spatial25/StudioSpatial25.jsx`, `showroom-integration25.css`.
- Shared Studio: `studio25Preview/SpatialStage25.jsx`,
  `GalleryMotionDirector25.jsx`.
- Tests: new `tests/statement-intro25.test.mjs` and
  `tests/browser/statement-only-intro25.mjs`; updated auth/Studio wiring tests
  and the current carousel runner's reverse-statement expectation. Historical
  intro runners import the retired fixture rather than production code.

## Verification

Current logic/auth/Studio regression suite: 162/162 passed. This includes exact
text/order, opening/hold/exit budgets, continuous reversible samples, reduced
motion, invalid inputs, existing auth return handling and carousel/scene guards.
Historical model math fixtures are not counted as evidence for this new intro.

Real Chrome desktop verification passed with real local GLBs and isolated
catalog/auth responses: black RGB 0 opening, no GLB request through .85,
statement rise/reveal/read/exit, actual model rendering, Next, drag release,
Inspect/Escape, exact product route, keyboard and reverse statement rendering.
The final nine browser cases passed: default login, validated return route,
desktop, 390 px mobile viewport, reduced motion, slow GLBs, failed GLB with
navigation recovery, empty catalog, and recording. Fresh reduced-motion checks
at .94 confirmed a settled model pose with fade-only opacity. Real GLBs rendered
on installed Chrome 158 with NVIDIA RTX 4070 hardware; mobile was touch/viewport
emulation on that same machine. No physical-display FPS benchmark is claimed.

Natural overflow after the scene measured 97 px on desktop and 80 px on mobile,
not an extra blank viewport. Reverse scrolling restored visible text on black
while the retained Canvas was hidden and stopped drawing. All 20 original
catalog GLB SHA-256 hashes matched the earlier baseline and the start/end of
this run. Browser/Vite processes and their temporary ports were closed.

Production frontend build passed in 7.14 seconds after the final code changes.
`git diff --check` passed for the changed tracked files. No dependency or
lockfile update was required.

Final media: `final-statement-intro.mp4` (8,109,122 bytes),
`statement-1440.png`, `statement-390.png`, `studio-1440.png`, and
`final-video-contact-sheet.png`. The recording begins on black and shows text
rise, a stopped reading interval, the real carousel, Inspect and reverse scroll.
The decoded contact sheet and desktop/mobile statement screenshots were
visually reviewed.

Evidence directory:
`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/statement-intro-20261201/`.

The live backend had no listener on port 5000. Auth success/return behavior was
tested with browser-fulfilled API fixtures, not real credentials or a live
backend login. No Atlas/production data writer, Meshy job, GLB edit, commit,
push or deployment was performed. Physical mobile GPU performance is untested.
