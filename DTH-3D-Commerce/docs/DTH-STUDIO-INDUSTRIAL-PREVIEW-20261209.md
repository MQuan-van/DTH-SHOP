# Studio Industrial Futurism — design preview

Date: 09 December 2026. Status: **Preview for review; not approved or integrated into the live Studio.** Desktop/laptop only.

## Open

Use the normal frontend Vite development server on port 5173:

```powershell
npm run dev --workspace frontend -- --host 127.0.0.1
```

Reuse it if it is already running. The preview does not start a backend or database.

- Explicit dated-data preview: <http://127.0.0.1:5173/studio-industrial-preview.html?catalog=snapshot>
- Configured application catalog: <http://127.0.0.1:5173/studio-industrial-preview.html>

The second URL uses the existing `loadCatalog()` adapter and `VITE_STORE_MODE`. In API mode it requires the normal backend on port 5000. Failure is visible with Retry; it never silently switches to snapshot data. The snapshot URL reads `artifacts/demo-order-loop-20261206/catalog.json`, a dated catalog capture, and explicitly labels it. It loads the existing GLBs from `frontend/public/models/`; it does not create or modify models. Snapshot prices marked `demoOnly` remain labelled **Demo price**. Bundled illustrative products remain illustrative; UUIDs are not used to infer a provider job relationship.

## Direction and responsibility

Mode: Experience. The user's pinned direction is an open mechanical showroom with graphite `#05070D`, navy depth `#0A1224`, Hyper Blue `#005BFF`, and foreground `#E8EEF8`. A large authentic part leads; product information and navigation support it. This preview is an exploration of that direction, not a new approved design standard for Account, Shop or Build.

The left text band has the catalog name, short catalog description and **View details**. The right bay contains the model with neutral/cool light and a restrained blue separation light. Category selection stays above; manual previous/next and the real product count stay below. A right details panel holds longer text, source-backed finish/specifications, valid VND prices, demo disclosure and the matching **View in Shop** link. No invented engineering values or status telemetry.

Vehicle selection, build configuration, Add to Build, cart, checkout and deposit controls are absent from this preview. Their existing pages, handlers, APIs and data are untouched. The preview itself only issues reads.

Reference observations and DTH decisions:

- [Lusion Gemini](https://v2.lusion.co/work/gemini/): the large artifact and spatial lighting establish the showroom before interface chrome. DTH applies the principle of an open display bay, without copying the light tunnel or changing product materials.
- [Nothing About](https://intl.nothing.tech/about): asymmetric composition, empty space and revealing construction inform a restrained product hierarchy. These are design inferences for DTH, not claims about either site's code.

## Implementation boundaries

Live Studio remains `/` → `StoreApp` → `StudioEntry` → `HomePage` → `StudioSpatial25`. The new standalone HTML/main entry is outside that route and imports only its scoped styles. No change to router, auth gates, shared navigation, commerce state, API handlers, source GLBs, publication pointers or validators.

The catalog adapter reuses `catalog22H2`, category normalization, the existing Suspension display policy, exact-URL published binding and `href22H2`. Missing model metadata is retained as a missing state for otherwise eligible products, not replaced with another asset. There are 20 eligible snapshot records: four supplied Suspension GLBs and the existing illustrative catalog models; Tires is empty.

One persistent R3F Canvas owns rendering across product changes. The existing `useProfiledModel` and presentation/profile math retain file/structure/external-resource/geometry/texture limits and original material/geometry. Only the new stage controls its camera. Model readiness is reported after a mesh draw, keyed to the current product. Old decode results cannot mark a new product ready. Manual drag rotates; explicit zoom/reset controls preserve native wheel scrolling. Rendering uses demand mode, suspends for the details panel and hidden tabs, and disposes decoded scenes on selection/unmount. No autoplay.

The details dialog supports close, Escape, focus containment/return and its own bounded scroll area. It does not set document/body overflow. Reduced motion disables the short opacity/position transitions. Existing self-hosted Manrope files and their existing license are reused. No dependency was added or upgraded.

## Checks

Validation commands:

```powershell
node --test tests/studio-industrial-preview.test.mjs
node tests/browser/studio-industrial-preview-20261209.mjs
npm run build --workspace frontend
npm run build --workspace frontend -- --config vite.studio-industrial-preview.config.mjs
```

The separate preview build is emitted under `artifacts/studio-industrial-preview-20261209/build`; it intentionally does not copy source GLBs. Use the normal Vite URL above for review, not a separate production preview server. Full browser evidence and final results are recorded below after verification.

### Verified results

| Check | Result and scope |
|---|---|
| New catalog/selection/readiness tests | **8/8 PASS**: exact product binding, category reset/wrap, empty/missing state, stale ready rejection, no catalog mutation, source-only facts/prices |
| Reused presentation and inspection contracts | **62/62 PASS**, combined run **70/70 PASS**; these are logic/API-contract tests, not FPS evidence |
| Main frontend build | **PASS**; live entry remains unchanged and its emitted CSS contains no `dth-industrial` selectors |
| Separate preview build | **PASS**, including the standalone HTML, local fonts and dated JSON; Vite warns about the Three.js bundle exceeding 950 kB, no limit/dependency change made |
| Real Chrome, 1366×768 and 1920×1080 | **23/23 browser checks PASS**, no uncaught JavaScript exceptions and no mutation requests |
| Actual GLB rendering | Ohlins and Profender source models drawn; Rims selection draws the existing illustrative Apex asset. Ready requires a mesh draw, not just a downloaded file or a visible button |
| Product/category controls | Both sizes: manual Next, same product ID/name/model, category change, real count, zoom/reset. Laptop additionally: drag changes rendered pixels, keyboard Previous, native wheel unprevented, empty Tires shows no substitute model, at most one attached Canvas |
| Details | Both sizes: open, settled opaque panel, scroll to Shop action, keyboard focus containment, Escape and focus return; no horizontal overflow or primary control clipping |
| Reduced motion | Real GLB still renders; manual selection works; no auto advance |
| Isolated failure cases | Browser-only 404 GLB, invalid GLB bytes, missing model metadata, API503 and unsupported WebGL; honest error/missing states. Retry loads and actually draws the original GLB after restoring the response/capability |
| Shop link | Actual click reaches `/products/ohlins` in the existing main app, preserving its access gate. **Destination product data/authentication: NOT RUN** because API5000 is unavailable; the main app shows its connection error. No fabricated login success or alternate Shop route |
| Current API catalog and published metadata | **Not certified** by the snapshot run. Default API failure is tested separately, without automatic fallback. No backend or MongoDB was started for this preview |
| Impeccable manual source detector | Completed once on the new preview folder: **0 findings**. This is a source check, not a substitute for browser review |
| Other pages | Router/shared component source untouched, normal application build PASS. No claim of fresh end-to-end Account/Build/checkout tests in this Studio-only task |

Runtime issue found and fixed: an effect in the initial Canvas fallback incorrectly marked WebGL unavailable even while a renderer existed. The fallback is now passive HTML; actual context-creation failures use the error boundary and actual context loss has a specific handler. A real unsupported-context fixture plus successful Retry verifies both paths. The details panel also stays opaque during entry so model pixels cannot interfere with text readability.

Browser evidence: [machine-readable report](../artifacts/studio-industrial-preview-20261209/browser-report.json), [interaction video](../artifacts/studio-industrial-preview-20261209/desktop-interactions.webm).

| State | Laptop | Desktop |
|---|---|---|
| Main | [1366×768](../artifacts/studio-industrial-preview-20261209/1366x768-main.png) | [1920×1080](../artifacts/studio-industrial-preview-20261209/1920x1080-main.png) |
| Details | [Panel](../artifacts/studio-industrial-preview-20261209/1366x768-details.png), [scrolled action](../artifacts/studio-industrial-preview-20261209/1366x768-details-bottom.png) | [Panel](../artifacts/studio-industrial-preview-20261209/1920x1080-details.png) |
| Next product | [Profender](../artifacts/studio-industrial-preview-20261209/1366x768-next.png) | [Profender](../artifacts/studio-industrial-preview-20261209/1920x1080-next.png) |
| Category change | [Rims](../artifacts/studio-industrial-preview-20261209/1366x768-category-rims.png) | [Rims](../artifacts/studio-industrial-preview-20261209/1920x1080-category-rims.png) |

### Files added for this task

- `frontend/studio-industrial-preview.html`: isolated development entry.
- `frontend/src/experience/studioIndustrialPreview/main.jsx`: StrictMode mount.
- `StudioIndustrialPreview.jsx`, `industrial-preview.css`: scoped layout, category navigation, manual selection and details dialog.
- `IndustrialProductStage.jsx`, `industrial-stage.css`: isolated bounded GLB viewer, framing, lights, native input and resource cleanup.
- `industrial.logic.mjs`: existing-policy catalog adapter, selection, safe Shop links and source-backed details.
- `frontend/vite.studio-industrial-preview.config.mjs`: separate build configuration; normal Vite config unchanged in this task.
- `tests/studio-industrial-preview.test.mjs`, `tests/browser/studio-industrial-preview-20261209.mjs`: focused regression and browser verification.
- This document and the dated evidence directory. No dependency changes.

### Review sequence

1. Open the explicit snapshot URL; check the visible source label and Ohlins model.
2. Drag the part, try zoom/reset, then Next to Profender. No slide changes while idle.
3. Select Rims, then Tires to see the honest empty state; return to Suspension.
4. Open View details, scroll inside the panel on a laptop, close with Escape and reopen.
5. Use View in Shop to enter the existing product route. Start the normal backend separately to check live Shop data; the preview does not bypass authentication or replace it.

Mobile, 60fps benchmarking and live-catalog publication verification are not part of the certified results. The preview is ready for visual/interaction review; replacing the live Studio still requires user approval.

## Approval boundary

Review this preview before replacing `/`. Integration is a later explicit action. No publish, commit, deploy, Meshy request or database change is part of this preview.
