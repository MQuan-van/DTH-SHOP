# Account workspace — verification handoff

Date: **2 December 2026**. Phase A only; current `/account` is not replaced.

## Results by evidence type

| Check | Result | Scope |
| --- | --- | --- |
| New state and camera logic | **14/14 PASS** | Reducer identity separation, no duplicate save/send, default removal, draft retention, exact original vehicle binding, camera fit/ambient limits and renderer activity gates. |
| Existing regression tests | **111/111 PASS** | `tests/garage16.test.mjs`, `tests/account.test.mjs`, `tests/saved-builds236.test.mjs`. Pure/in-memory fixtures, no MongoDB. |
| Panel structural render checks | **30 cases PASS** | Agent ran JSX/CSS bundling and static React rendering for sections/states/details/validation. Structural evidence only. |
| Isolated preview production build | **PASS** | `node demos/account-workspace-20261202/build.mjs`; existing dependencies only. The single demo JS chunk is approximately 1.345 MB (385 kB gzip), so Vite reports its chunk-size advisory. |
| Existing frontend build | **PASS** | `npm run build --workspace frontend`, 1001 modules transformed. Does not certify unrelated live functionality. |
| Actual Chrome / original GLB checks | **15 unique cases PASS after targeted reruns** | Details below. Earlier failed/interrupted runs remain in the evidence folder rather than being relabelled. |
| Video | **PASS** | Actual DTH demo interaction recording, not a design mockup or generated clip. See media paths in final evidence. |
| Real auth / cloud account persistence | **NOT RUN / NOT INTEGRATED** | Deliberately excluded from this isolated demo. |
| Physical mobile keyboard / native browser zoom | **NOT RUN** | Tested viewport/touch emulation and constrained-height / zoom-equivalent CSS viewport reflow instead. |
| FPS benchmark / low-power GPU | **NOT RUN** | Successful real draws are not a 60 FPS guarantee. |

## Real browser environment

- Installed Google Chrome **158.0.8127.107**, controlled by the existing bundled Playwright package. No test dependency installed.
- GPU reported by WebGL: **ANGLE / NVIDIA GeForce RTX 4070 Laptop GPU / Direct3D11**.
- Desktop **1440×900**, laptop **1366×768**, mobile/touch **390×844**, constrained mobile height **390×480**, reduced motion and **720×450** CSS reflow area (equivalent layout area to 200% zoom on 1440×900; native zoom itself not operated).
- Browser harness rejects `/api` requests, external requests and network writes. Completed cases observed no live API access, no mutation requests and no uncaught JavaScript failures.
- A real drawn mesh, exact selected/displayed version, finite projected whole-model bounds, one live Canvas identity and no detached-canvas draw calls were checked. Screenshots were also reviewed visually.

## Browser acceptance coverage

1. Desktop full flow: hero → Profile validation/edit/draft/Save/Cancel → Garage → Orders/detail → payment detail → Messages → Saved Builds → Inspect.
2. Laptop full flow, same controls and model containment.
3. Mobile full flow using Account menu and full workspace panels.
4. Mobile reduced motion: no autonomous scene draw work after settling.
5. Empty lists, correct V1 missing-source state and working metadata-only actions.
6. Loading states and eventual fixture data.
7. Data-loading error and explicit retry.
8. Controlled model-error state and Retry 3D.
9. Actual GLB HTTP 404, error handling and successful retry with the original file.
10. WebGL unavailable: explicit error and functional account tools.
11. Short mobile viewport: inner scrolling, reachable close and successful profile action.
12. Idle/pointer movement; typing parks model and background; rapid panels; interrupted close/reopen; delayed V2 load then rapid V3 reselect cannot show the wrong model.
13. Mock Save error preserves profile draft; message failure/retry uses the same client ID and retains an unrelated draft; an older failed row remains retryable after a newer send. No automatic fake admin response.
14. Menu Tab containment, Escape and visible focus return; zoom-equivalent reflow.
15. Clicking the last item of a scrolled Orders/Payments list starts its detail at the top with a visible Back action.

The first full browser pass encountered an HMR-interrupted laptop case while implementation was still changing. It also found a real menu focus-wrap issue. The latter was fixed; the laptop, mobile, menu/reflow, rapid-motion and detail-scroll cases then passed on frozen source. These are targeted reruns, not a claim that the earlier full-suite JSON was entirely green.

## Original GLB integrity

| Asset | Bytes | SHA-256 before/after browser runs |
| --- | ---: | --- |
| `frontend/public/models/nvx/nvx-v2.glb` | 129,837,080 | `57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc` — unchanged |
| `frontend/public/models/nvx/nvx-v3.glb` | 56,563,680 | `ac4f05734647df3f514fdf6c5753e3f0087ca062ce414666513c5bf93898ca99` — unchanged |

Both models were actually rendered. V1 has no source and was never replaced with V2/V3. Geometry, materials, original bytes and published manifests were not modified. Two original high-detail GLBs remain large; a browser pass on this GPU is not certification for all mobile devices.

## Evidence locations

Evidence directory:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/account-workspace-20261202/`

Key captures:

- `hero-1440x900.png`, `profile-1440x900.png`, `garage-v2-1440x900.png`
- `hero-1366x768.png`, `profile-1366x768.png`
- `hero-390x844.png`, `profile-390x844.png`, `order-detail-390x844.png`, `messages-390x844.png`
- `profile-mobile-height480.png`, `orders-mobile-height480-scroll.png`, `zoom-equivalent-720x450.png`
- `profile-save-error.png`, `message-send-error.png`, `message-retried.png`, `webgl-unavailable.png`
- `recording.json` includes the original recording path, actual chapter timestamps and scenario state.
- `account-workspace-review.mp4`: H.264, 1440×900, 28.56 seconds; full decode of 714 frames passed. Hero → Profile edit/save → Orders → payment → Garage → real V2 → close/expand → Inspect → hero.
- `video-contact-sheet.png`: frames from that actual recording, visually reviewed.
- `final-acceptance.json`: merges the latest result for each of the 15 cases, all PASS, with prior failure notes retained.
- Individual case JSONs include real draw counters, camera bounds, Canvas identity and network logs. Keep the older failure files for an honest history.

## Files and integration boundary

All current implementation files are in `demos/account-workspace-20261202/`:

- Workspace: `AccountWorkspace.jsx`, `account-workspace.css`.
- Panel contents: `WorkspacePanels.jsx`, `WorkspacePanels.css`.
- Scene: `VehicleScene.jsx`, `vehicleScene.logic.mjs`, `scene.test.mjs`.
- Isolated state: `fixtures.mjs`, `state.mjs`, `state.test.mjs`.
- Runnable entry/config: `index.html`, `main.jsx`, `vite.config.mjs`, `dev.mjs`, `build.mjs`, `.gitignore`.
- Acceptance harness: `browser-check.mjs`.
- Handoff: `CAPABILITIES.md`, `README.md`, this file.

No dependency/lockfile, production route, global application style, API, auth/session handler, credentials, Atlas, AI recovery state or GLB was changed by this implementation. Other previously created demos are preserved. The existing dirty working tree and current branch remain in place. No commit/push/deployment.

## Remaining Phase B decisions, ordered by impact

1. **Design approval first.** Do not import this demo into the live route until a separate integration request.
2. Keep current `MemberArea` and `useGarage` owner/epoch/revision guards when connecting the presentation to real account data.
3. Decide whether proposed display-name/phone fields should be added to a reviewed profile API/schema. Current endpoints cannot persist them.
4. Bind Orders and Support to existing owned contracts; preserve real server acknowledgement, retry and identity cleanup. Demo send success is simulated.
5. Keep Payments read-only and order-derived; no genuine transaction provider/history contract exists.
6. Connect exact current published vehicle bindings and Admin presentation. Supply a correct V1 GLB if its 3D preview is wanted.
7. Repeat authenticated real-account and low-resource device tests after integration. No fixture pass is a substitute for these checks.

**Phase A ready for user design review. Phase B not applied.**
