# NVX Step 23.4B.0 — Asset-independent assembly integration

## Active routes and renderer

Customer Build opens at `/shop?mode=build`. `StoreApp` mounts `DiscoveryPage`, which owns vehicle selection, catalogue filtering and the page-local shortlist. Build renders `BuildExperience23` → the `VehicleStage23` re-export → `VehicleStage233` → `createHotspotStage233`. The last module owns the existing Three.js scene, canvas, camera, controls, decoders and render scheduler. The older `NVXBuildStudio` viewer is a separate legacy path. The individual product study still uses `ProductPresentationPreview21` and returns to the vehicle when closed.

`App` routes `/admin/*` through the existing `AdminLayout` role gate. Its `mount-calibration` module opens `MountCalibration242`, which edits and exports the schema-v2 visual calibration. The Build adapter consumes validated calibration data at the renderer boundary. There is no second Build route or calibration editor.

The audit started at `12df868` on `feat/story-shop-ultra-pc-20261026`, with a clean working tree and no local divergence from the recorded upstream ref. The Git root is the parent `DTH-SHOP` directory. Commands below are relative to the `DTH-3D-Commerce` app root.

## Assembly lifecycle and release gate

`createHotspotStage233` supplies a vehicle source frame and the GLTF parser's node associations to `createAssemblyLifecycle234b`. Vehicle selection already fetches and fingerprints the selected GLB. That measured identity, including the asset URL and rotation, is the controller's source of truth. The engine API is `attachAssembly({ mode, profile, productBinding })`, `removeAssembly()` and `assemblyState()`. `VehicleStage233` exposes status through the existing `apiRef`. The default Build constructor supplies no trusted stock-isolation records. The customer view reports replacement unavailable and its part study and shortlist remain available.

The controller reports `unavailable` until an approved V2 scene is bound, `stock` for a bound scene with no attachment, `loading` while a part is pending, and `attached` after committing an overlay or replacement. It also reports `error` for a failed load or attach and `disposed` after teardown. Its state carries the current attachment's product, slot and mode, including when a later attempt fails.

The stage loader fetches an independent original product scene for each attachment request. It reuses the calibration product GLB policy, checks the SHA-256 of the received bytes before parsing, and uses the existing Meshopt decoder for supported products. The 64 MiB product limit, embedded resources and geometry/texture checks apply. The controller receives an exclusively owned product scene with a disposer. Removing an attachment detaches that scene, restores each affected node's saved visibility and releases the part's resources. Vehicle change, unmount and disposal invalidate in-flight work. A late GLTF parse result is discarded and disposed rather than attached to the next vehicle. The stage keeps ownership of the vehicle and renderer. Assembly updates request a redraw on the existing loop.

`overlay` requires reviewed visual placement and keeps the stock visible. `replace` additionally requires an independent reviewed isolation record from trusted project configuration. `getReviewedStockIsolation(binding)` is the stage's injection point. The default yields no record. The record binds schema version `1`, the exact vehicle identity and orientation, `suspension-rear`, the coordinate/display revisions, unique glTF node indices and a review with reviewer, evidence and timestamp. It must match the reviewed schema-v2 profile's stock-node list. Names, Three.js UUIDs and the contents of an imported calibration alone cannot establish trusted isolation.

Before toggling visibility, the controller resolves the exact glTF node associations in the loaded vehicle, checks ancestry and refuses a set that could hide every renderable stock mesh. Invisible helpers cannot satisfy the remaining-vehicle check. A missing, duplicate, overlapping or foreign node blocks replacement. On successful replacement the controller records original visibility before hiding the validated subset. A failed candidate leaves the preceding assembly state intact. Load tickets and cancellation prevent superseded results from reaching the scene.

## Asset evidence and current blockers

The offline `node tools/audit-nvx-parts.mjs` audit read the current local GLB bytes. The default publication state path was absent. Build may load a revisioned API publication instead of the local vehicle, so the renderer's measured identity determines which profile can be used.

| Local asset | Size | SHA-256 | Scene structure |
| --- | ---: | --- | --- |
| `/models/nvx/nvx-v2.glb` | 129,837,080 bytes | `57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc` | One node, one mesh, one primitive for the entire visible bike |
| `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb` | 43,225,496 bytes | `79d2b2bdf8824a775e5cc8adffce313e2a687fb864fcef540c09eb084d536e98` | One node, one mesh, one primitive. Existing renders show both Öhlins TTX shocks in the same original asset |

The local V2 has no independently addressable stock rear suspension. Its sole mesh is the whole bike. The Part-Ready file, reviewed transform for the new byte hash and reviewed stock isolation are still pending. The current Admin route reports `merged` for a one-primitive asset and `indeterminate` for other hierarchies. A node count or a node name can help find candidates during review. Reviewers must inspect exactly which geometry each selected node controls.

The existing Admin workspace binds the catalogue product ID `ohlins`, category `suspension`, and slot `suspension-rear`. The catalogue identity and product GLB must agree when the profile is prepared for release. The whole TTX pair uses one attachment instance. Existing details and audit limitations are in [23.4A part audit](NVX_STEP23_4A_PART_AUDIT.md) and [23.4A.2 calibration](NVX_STEP23_4A2_MOUNT_CALIBRATION.md).

## Coordinate and calibration contract

The renderer measures and frames the base vehicle. Orientation is XYZ in radians. Build rotates the source bounds, scales the longest oriented dimension to `4`, centers X/Z and grounds minimum Y. This display transform is `normalized-stage-4-v1`. The identity `vehicle-source-root-v1` frame lives below that display transform, above the original GLB scene and the aftermarket attachment.

```text
normalized display root
└── vehicle display orientation and uniform normalization
    └── identity vehicle source frame
        ├── original vehicle GLB scene (authored transforms)
        └── calibrated attachment (position, quaternion, uniform scale)
            └── original aftermarket GLB scene (authored transforms)
```

An attachment is authored in vehicle source scene units. It keeps the part's original source pivot and the original scene transform, then inherits the common vehicle display transform exactly once. Vehicle framing remains based on base-vehicle bounds. The fitted product viewer and its presentation transforms have a separate purpose and stay outside this assembly chain. A normalized display point or hotspot cannot supply a source-space mount coordinate by itself.

| Contract | Transform representation | Integration |
| --- | --- | --- |
| `mounting234`, schema 1 | Separate Euler XYZ `mountFrame` and `partTransform`, with uniform scale on the part | Existing authoring/controller contract. Composition order is `mountFrame × partTransform`. |
| `mount-calibration242`, schema 2 | Single source-space attachment with finite position, normalized quaternion `[x, y, z, w]` and positive uniform scale | The adapter validates this format explicitly and uses the quaternion in the source frame. `partInstance` describes one whole asset at `part-source-origin-v1`. |

`validateAssemblyContract234b` accepts reviewed Admin schema-v2 profiles and checks them against the runtime context. It rejects Euler schema v1 at this boundary. The calibration identity includes vehicle and product IDs, exact asset URLs and SHA-256 hashes, vehicle orientation, slot and source frame. It also includes `normalized-stage-4-v1` and `nvx-config-v1` display revisions. Visual calibration review and proof of isolation are separate requirements. Physical compatibility remains `not-assessed`. Display normalization supplies no physical dimensions.

## Requirements for `nvx-v2-part-ready-v1.glb`

1. Export an embedded GLB 2.0 for the real Yamaha NVX V2 under the new filename, with the whole bike visible in its selected scene. Preserve the original V2 file. Keep the vehicle source origin and axes stable or record the change and author against the new frame. The renderer and calibration workspace currently use a 128 MiB NVX byte limit. Check bounds, texture resources, decoder compatibility and performance on the intended devices.
2. Put only the original rear shocks and their agreed removable geometry in dedicated stock branches. Keep the frame, wheels, swingarm, body and every unrelated part outside those branches. Use clean node names to assist Blender inspection. After export, verify each node by its glTF index in the actual selected scene. Hiding the proposed nodes must remove exactly the intended stock geometry and leave the rest of the bike visible. Record the isolation review against the new vehicle SHA-256.
3. Audit the final bytes and record the exact public URL, SHA-256 and configured orientation. Review the actual published revision when that source takes precedence over local configuration. An export with reordered nodes or changed bytes requires a new identity and review. The audit command can inspect an additional asset without publishing it.

   ```powershell
   node tools/audit-nvx-parts.mjs --asset frontend/public/models/nvx/nvx-v2-part-ready-v1.glb
   ```

4. Choose the release URL before calibrating. Both Build and Admin must resolve that same URL and identical bytes.

   - **Revisioned publication.** Register the artifact through an approved publication workflow. Bind the profile to the actual manifest URL `/api/shop/ai-assets/models/v2.glb?rev=<revision>`. The current `aiAssets.service.mjs` publisher requires a confirmed existing job with a downloaded GLB. Direct import of a Blender export into that service was outside this step and remains unverified.
   - **Versioned local public path.** To serve `/models/nvx/nvx-v2-part-ready-v1.glb` directly, add the explicit V2 allowlist entry to `shared/mounting234.mjs` and `mountCalibration242/scene242.logic.mjs` in coordination with `NVX_MODELS` and the existing Admin source selector. Keep the original local V2 available. Account for the published manifest's precedence when choosing which source Build opens.

   Open the existing Admin workspace against the selected V2 source and the exact `ohlins` model. Visually align both shocks together at their original product source pivot. Save and review the quaternion transform for this exact vehicle/product pair. The profile must carry a review note and the current coordinate, normalization and orientation revisions.
5. Add the reviewed stock isolation to trusted project configuration for the same asset identity. Provide a controlled way for that reviewed context to reach the existing Admin export or a reviewed release step so the final schema-v2 profile carries `stock.classification: 'separable'`, reviewed stock evidence and the same node references. The current Admin workspace only authors `merged` or `indeterminate`, so a visual-only export from it does not complete this step. Confirm the deployment's registry and renderer use the exact file hash and identifiers. Keep the customer feature gated until the two real GLBs pass in-browser attach/remove, comparison against stock, visibility restoration, camera framing, vehicle switch during a slow part load, failed or mismatched asset handling, navigation cleanup and performance checks on target devices.
6. If physical compatibility is needed, obtain separate measurements and technical review of mounting points, dimensions, travel, clearance and hardware. This engine manages visual assembly in source units.

## Code and tests

| File | Purpose |
| --- | --- |
| `shared/assembly-contract234b.mjs` | Validate the reviewed quaternion profile against the loaded asset identities and the independent stock-isolation record. |
| `frontend/src/experience/mounting234/assemblyLifecycle234b.mjs` | Manage the owned attachment, restore stock visibility, and discard superseded work. |
| `frontend/src/experience/hotspots233/createHotspotStage233.mjs` | Connect assembly to the active scene, measured vehicle identity and validated owned product loader. |
| `frontend/src/experience/hotspots233/VehicleStage233.jsx` | Expose assembly status through the existing stage ref. |
| `frontend/src/experience/commerce23/BuildExperience23.jsx` | Surface the current unavailable replacement status. |
| `tests/assembly-contract234b.test.mjs` | Exercise schema, asset identity and trusted isolation gates. |
| `tests/assembly-lifecycle234b.test.mjs` | Exercise attachment, stock restoration, cancellation and disposal against synthetic Three.js scenes. |
| `tests/browser/assembly234b-fixture.mjs` | Exercise the active renderer through an isolated browser context with synthetic GLB responses. |
| `docs/NVX_STEP23_4B0_ASSEMBLY_INTEGRATION.md` | Record the audit, integration contract, verification and asset release requirements. |

```powershell
node --test tests/assembly-contract234b.test.mjs tests/assembly-lifecycle234b.test.mjs
node --test tests/mount-calibration242.test.mjs tests/mount-calibration242-scene.test.mjs tests/mount-calibration242-ui.test.mjs
node tools/verify-premium24.mjs
npm run build --workspace frontend
```

The targeted Node run passed 279 cases on Node 24.14.0 and Three.js r184, including 17 assembly cases and 49 Admin calibration cases. Synthetic fixtures cover source-space transform composition, overlay and replacement, exact stock visibility restoration, product and vehicle identity mismatches, malformed profiles, failed attach rollback, rapid switching and late disposal, and borrowed resource rejection.

The browser fixture passed with Chromium. The renderer blocked replacement without trusted isolation, rejected wrong response bytes and rendered a single attachment pair through the existing canvas. Removing the part restored stock draw calls without refetching the vehicle. Switching V2 to V3 kept the same canvas and cleared the assembly. The Build route passed V2 selection, orbit/reset, category selection and shortlist add/remove with no assembly request.

Run the browser fixture from the app root with `node tests/browser/assembly234b-fixture.mjs`. It starts and closes a local Vite instance in preview catalogue mode. A browser context supplies synthetic vehicle and part GLBs and blocks API requests. The runner needs Playwright with Chromium. Set `DTH_PLAYWRIGHT_MODULE` to a locally available Playwright module path or `DTH_CHROMIUM_EXECUTABLE` to an installed Chromium executable if required. The browser fixture exercised the actual renderer and route with synthetic bytes. Real NVX replacement still requires the release checks above.

A separate Chrome SwiftShader smoke check loaded the original local V2 GLB in the Build route with API access blocked. V2 selection, rotate/reset and the resize from 1366×850 to 390×844 kept the same canvas, the replacement status remained unavailable, and the page reported no uncaught errors. This smoke check covered the stock vehicle.

`node tools/verify-premium24.mjs` passed its project checks, 1,691 regression tests and frontend build. The standalone frontend production build passed on Vite 6.4.3 with 978 modules transformed.
