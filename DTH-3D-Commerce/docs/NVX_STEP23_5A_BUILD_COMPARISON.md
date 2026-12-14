# NVX Step 23.5A — Build configuration and comparison

## Existing Build route

`/shop?mode=build` still uses `DiscoveryPage` for the selected shopping vehicle, product filters and page-local configuration. `BuildExperience23` renders that data. `VehicleStage23` resolves to `VehicleStage233` and its existing Three.js renderer. The stock vehicle remains on that renderer during comparison. The separate product inspection still opens the individual product study.

The work started on `feat/story-shop-ultra-pc-20261026` at `12df868`, with the Step 23.4B.0 assembly integration present in the working tree. The pre-edit assembly, calibration, hotspot and Build confirmation regression run passed 179 tests. The earlier assembly report records the synthetic same-renderer test and the stock-only V2 GLB smoke check. [Step 23.4B.0 integration report](NVX_STEP23_4B0_ASSEMBLY_INTEGRATION.md)

## Configuration schema and lifecycle

The versioned configuration is a set of current catalog references. An example using a synthetic catalog record is shown below.

```json
{
  "schemaVersion": 1,
  "vehicleId": "yamaha-nvx-v2",
  "revision": 1,
  "selections": [{ "productId": "fixture-suspension", "category": "suspension" }]
}
```

| Field | Contract |
| --- | --- |
| `schemaVersion` | Exactly `1` |
| `vehicleId` | Supported NVX ID, or `null` for an empty configuration |
| `revision` | Nonnegative safe integer. Increments on selection edits and catalog reconciliation in the current vehicle context |
| `selections` | Stable product IDs with canonical category keys. Product IDs and categories are unique |

The existing one-per-category shortlist policy governs replacement within the draft. Mounting slots are a separate renderer concept and require verified bindings. Prices, product descriptions, availability, user identity and renderer state are resolved at runtime. The same contract can validate a future saved reference list independently of the user's session or storage mechanism.

The route holds one configuration plus the most recent changes for display. Adding another product in the same category replaces that selection. Removing and resetting affect the configuration. Reset keeps the chosen vehicle. Changing vehicle or the StoreProvider identity epoch starts an empty configuration with a new runtime scope. Stale handlers and confirmation receipts from an earlier context are ignored. A catalog update drops deleted, inactive, recategorized, or incompatible records before rendering the comparison. Search filters do not prune selections. A record that later becomes eligible requires an explicit new selection. The shopping bag and page configuration use their existing independent ownership.

## Comparison and presentation

**Stock** identifies the selected NVX and its original configuration. **Custom** lists the selected aftermarket products, categories, current prices, demo catalog compatibility and visual calibration availability. The estimated total uses current valid catalog prices. If any selected price is unavailable, the estimate is unavailable. The recent change list distinguishes additions, removals and changes within a category.

Comparison shares the existing Build page, header, vehicle canvas, product filters, detail links and shortlist receipt. Review opens the comparison inline and moves focus to the heading. The stock and custom columns sit side by side on desktop and stack on compact screens. Comparison uses the original vehicle stage, with visual replacement explicitly unavailable. The existing motion preference, input and modal gates still govern the scene.

## Part-Ready integration

`evaluateBuildReplacement235` defines the future capability check. The active renderer must supply a fresh runtime scope, current configuration revision, lifecycle support, exact vehicle and part bindings, reviewed schema-v2 quaternion profile and independent stock isolation. A changed catalog model URL, selected product, vehicle, hash, revision, renderer lifetime or unreviewed profile invalidates that capability. The caller must still wait for a successful replacement result before presenting an installed view. The shipped Build path presents stock and configuration data with the current GLB.

1. Follow the Part-Ready export and source-publication checklist for `nvx-v2-part-ready-v1.glb`. Review exact stock glTF node isolation and bind evidence to the final vehicle URL, SHA-256 and orientation.
2. Review the calibration for the selected product and those exact asset bytes. Bind any slot label to that evidence. Treat physical compatibility as a separate verification requirement.
3. Connect renderer approval to the current owner and revision, then call the existing assembly attach/remove lifecycle. Clear any stale attachment before displaying stock after reset, removal, vehicle switch, asset mismatch or attach failure. Verify the two approved GLBs together in-browser before enabling replacement.

The local preview catalog has no `ohlins` entry. The API catalog can offer Öhlins TTX in V2 Build when the active record is mapped to `yamaha-nvx-v2`. The browser fixture exercises that mapping in isolated test data. Real replacement remains gated pending the approved assets and reviews.

## Files and verification

| File | Change |
| --- | --- |
| `shared/build-configuration235.mjs` | Versioned references, actions, current-catalog review and prospective replacement capability |
| `frontend/src/shop/discovery174/DiscoveryPage.jsx` | Route ownership, identity lifecycle and catalog reconciliation |
| `frontend/src/experience/commerce23/BuildExperience23.jsx` | Build controls, inline comparison and focus behavior |
| `frontend/src/experience/commerce23/build-comparison235.css` | Scoped desktop and mobile comparison styles |
| `frontend/src/experience/refinement232/BuildFeedback232.jsx` | Session-scoped receipts resolved against the current selections |
| `tests/build-configuration235.test.mjs` | Configuration and renderer-capability cases |
| `tests/browser/build-comparison235.mjs` | Active route acceptance in isolated browser sessions |
| `docs/NVX_STEP23_5A_BUILD_COMPARISON.md` | Implementation and release requirements |

The focused Node run passed 282 cases, including 11 new configuration cases. `node tools/verify-premium24.mjs` passed its project checks, 1,691 regression tests and the Vite 6.4.3 production build. The Step 23.4B.0 Chromium fixture also passed on the updated Build route.

`node tests/browser/build-comparison235.mjs` launches local Vite and uses isolated, intercepted API responses. It needs Playwright and Chromium. `DTH_PLAYWRIGHT_MODULE` and `DTH_CHROMIUM_EXECUTABLE` can point to existing local installations. The `--real-stock-v2` flag serves the original local V2 GLB. Both runs passed V2 selection, adding TTX, current catalog totals, replacement within the shortlist, removal, reset confirmation, vehicle switching, session reload, Escape and focus restoration, reduced motion, the 390 px layout and shopping bag separation. Comparison kept a single vehicle canvas and requested zero aftermarket GLBs. In both runs the product mapping and prices came from the browser fixture. The local public product endpoint was unavailable for live mapping verification.

## Saved Builds and Garage next steps

1. Agree on Saved Build CRUD and revision semantics with the existing account APIs. Validate the schema and ownership on the server. Keep server revision, saved build ID, owner and timestamps outside the configuration payload.
2. On save and restore, resolve references against the current catalog. Return explicit statuses for deleted, inactive and incompatible references so the user can review before adopting the build. Calculate estimates from current prices.
3. Add an explicit Save and Load flow in the existing Garage. Confirm a vehicle change before restoring a build for another NVX. Apply it through the current configuration owner and protect late responses with the account identity epoch and saved build revision.
4. Add authorization, cross-session, conflict, and stale-catalog tests. Continue to keep saved configurations and the shopping bag independent. Re-evaluate renderer evidence whenever a saved configuration is opened.
