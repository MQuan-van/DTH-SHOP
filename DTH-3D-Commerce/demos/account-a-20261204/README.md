# DTH Account A — isolated interactive review

Open **http://127.0.0.1:5190/** while the demo server is running.

From the repository root:

```powershell
node demos/account-a-20261204/dev.mjs
```

No install, backend, login, `.env`, database or API proxy is required. Port 5190 is strict and local-only; an occupied port reports an error rather than silently choosing another one. Stop the demo with Ctrl+C. Its Vite server closes on SIGINT/SIGTERM.

This is the user's selected direction A **for design review**. It does not replace `/account` and is not approval to integrate, commit, publish or deploy.

## Try the flow

1. Garage: preview V2/V3, save/remove, set/clear default. Preview selection never changes saved/default/shopping state. V1 deliberately reports its missing model. Open Saved builds to preview a build's vehicle; build editing is outside this layout demo.
2. Explore 3D: drag/orbit, zoom, or use labelled keyboard-accessible rotation/zoom/reset buttons. Done returns to overview.
3. Profile: edit Name/Email/Phone, switch away/back to retain the draft, Save or Cancel. Browser reload preserves the separate demo record/draft.
4. Orders: search 24 varied sample orders, scroll the list, open a receipt, then Back. Payments is an Orders view with immutable simulated payment facts.
5. Messages: retain a draft across sections, Send test locally, then return to Garage with Close. No message reaches an admin; there are no automatic admin replies.
6. Demo controls: empty orders, fail the next profile save/message, force a model error/Retry, or pause ambient movement. These controls change only this demo.

Local sample state uses **`dth-account-a-demo-v1`**. No production storage key is read or changed. Order/payment fixtures are not accepted from stored state; Profile editing is a proposal, not an implemented live profile API. Customer auth, cart, orders, support APIs and production account data are untouched.

## Reused foundations

- Demo-owned R3F `VehicleScene.jsx`, copied from the existing workspace viewer and extended with exact asset-bound camera capture/restore. Its original scene math/validation helper is reused without modification. One persistent Canvas; tab changes move its outer wrapper instead of reloading the GLB. The earlier demo and production viewer remain unchanged.
- Original `/models/nvx/nvx-v2.glb` (129,837,080 bytes) and `/models/nvx/nvx-v3.glb` (56,563,680 bytes), served read-only from `frontend/public`. Geometry/materials are unchanged. V1 has no asset and no substitution.
- Existing installed React 19.2.8, Three 0.184.0, R3F 9.8.1, GSAP 3.15.0 and Vite 6.4.3. No dependencies were added or upgraded.
- Studio's Hyper Blue family `#2457ff`, `#1237ce`, `#06113a`; local CSS fields provide subtle idle/pointer response without a second WebGL renderer. Work/typing/hidden/reduced-motion gates quiet movement.

## Reference decisions

- [Codrops article](https://tympanus.net/codrops/2026/02/24/from-flat-to-spatial-creating-a-3d-product-grid-with-react-three-fiber/) and [Shoe Finder](https://shoe-finder-wine.vercel.app/): persistent object, changing focus, continuous return and retargeting. Their product grid/material shader was not copied.
- [Lusion Labs](https://labs.lusion.co/) and [official project introduction](https://lusion.co/projects/lusion_labs/): sparse dark spatial composition, quiet navigation, broad negative space, a luminous real subject, restrained typography. No assets or implementation were taken from those sites. Article/project text and actual desktop reference interactions were inspected; reference mobile/FPS were not benchmarked.

## Verification

```powershell
node --test demos/account-a-20261204/state.test.mjs demos/account-a-20261204/camera-pose.test.mjs demos/account-workspace-20261202/scene.test.mjs
node demos/account-a-20261204/build.mjs
npm run build --workspace frontend
node demos/account-a-20261204/browser-check.mjs
node demos/account-a-20261204/motion-browser-check.mjs
```

Browser scripts require the already available bundled Playwright and installed Chrome; they do not install packages. They block API/network writes and external requests, own temporary browser contexts and close them in `finally`. Set `DTH_ACCOUNT_A_URL` to override only the test target. The motion script records A/B at natural speed, actual camera drag/zoom/restore, mobile emulation and reduced motion.

## Motion refinement — awaiting user approval

The vehicle retreats in 640ms and returns in 540ms with `power2.out`. Task content starts after its outgoing surface clears (140ms) and overlaps the ongoing vehicle movement. Work-tab content hands off in 90ms + 220ms; the vehicle stays parked. Orders list/detail uses 100ms + 220ms, with row-related heading movement and Back focus/scroll restoration. The anchored demo menu opens/closes in 200ms/140ms. Content stays sharp and inputs never scale. Interrupted transitions retarget current progress without queueing or recapturing the Garage camera.

Desktop keeps the same vehicle at 62% scale as a substantial secondary subject. Mobile lets it recede out of the working area, while keeping its Canvas mounted and its Garage pose intact. Reduced motion removes the large spatial transitions.

See `MOTION_20261204.md` and `frontend/.impeccable/review/account-a-motion-20261204/` for before/after motion evidence and limits. Earlier `VERIFICATION.md` is a historical report of the first demo pass; its 700ms CSS timing is superseded by this refinement.

## Files added / context updated

- `AccountA.jsx`, `account-a.css`: isolated presentation, sections, forms, feedback, layout and background.
- `fixtures.mjs`, `state.mjs`, `state.test.mjs`: sample data, guarded browser-local state and regression checks.
- `main.jsx`, `index.html`, `vite.config.mjs`, `dev.mjs`, `build.mjs`, `.gitignore`: separate entry/build/server; no live-route registration.
- `browser-check.mjs`, `motion-setup.json`, `motion-exit-setup.json`: interaction and motion evidence tooling.
- `useAccountMotion.js`, `account-motion.css`: interruptible composition, single-paint content presence, receipt and popup transitions.
- `VehicleScene.jsx`, `camera-pose.logic.mjs`, `camera-pose.test.mjs`: demo-owned camera lifecycle and exact restore contract.
- `motion-browser-check.mjs`, `decode-motion-video.mjs`, `MOTION_20261204.md`: natural motion regression, recorded-video frame decoding and handoff.
- `assets/fonts/`: local Manrope subsets, OFL license and source record.
- `BRIEF.md`, `DESIGN.md`, `.impeccable/design.json`, `VERIFICATION.md`, this README: proposal contract, source-matched design and handoff.
- Context updates outside this demo: `frontend/PRODUCT.md` records the selected demo direction; root `.impeccable/surfaces/demos-account-a-20261204-accounta-jsx.md` registers its contract. Review screenshots/reports/video are under frontend `.impeccable/review/account-a-20261204/`.

No production UI, backend, package/lock file, existing demo or original GLB was edited.

Evidence: `../../frontend/.impeccable/review/account-a-20261204/`. `acceptance.json` records desktop 1440×900, mobile 390×844 and a short real-browser recording. Native IAB was additionally inspected at 1280×720/390×844. See `VERIFICATION.md` for scope, tool limitations and review verdicts.

## Future integration boundary

After user approval only: adapt this presentation to existing AccountPage/useGarage/SavedBuilds/Orders/Support ownership contracts. Do not ship fixture state or local demo Profile editing as a live API. Keep preview/default/shopping distinct, existing API revision guards, exact asset identities and original materials. This turn does not integrate that work.
