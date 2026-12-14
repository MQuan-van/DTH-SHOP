# Shop, Product Detail and Add to Build completion

Date: 2026-11-21

## Scope and actual entry points

- `StoreApp.jsx` uses `experience/commerce23/DTHNavigation23.jsx` as the active shared header.
- `/shop` uses `discovery174/DiscoveryPage.jsx`. Showcase remains `story214/ShopStoryPage214.jsx`; Catalog remains `catalog/ShopPage.jsx`.
- `/products/:slug` uses `product/ProductDecisionPage.jsx` and the existing `ProductMedia`/3D viewer.
- Shop, Detail and Build share the existing `BuildDraftProvider244A`, canonical `buildDraft244A.logic.mjs` and configuration contracts. No second Build system, cart operation or save API was introduced.

Welcome Hyper Blue, its typography/timeline, auth APIs, prices, catalog records, original assets, mounting bindings and Saved Build persistence were left unchanged by this work.

## Problems addressed

1. Catalog cards had no paired Details/Add to Build actions. Detail supplied inline confirmation without the requested centered success modal.
2. Legacy pearl styles overrode dark surfaces and text, including the active c23 header and fitment text. Styles now target the actual mounted header and are scoped to Shop/Detail; Build and Welcome retain their current styling.
3. The shell reset scroll on route changes. Detail return now retains the exact Shop query and restores browsing position, including after the lazy Catalog route mounts. Positions are held in memory and keyed to the current identity epoch.
4. Card media could be blank while 3D was loading or failed. The real product image now remains visible until the existing preview reports ready; no asset geometry/material was altered.
5. The selected-vehicle Showcase path threw `vehicleCaption is not defined`, producing a blank screen. Browser reproduction confirmed this; the missing import now uses the existing catalog vehicle-caption utility.
6. Showcase Jump could scroll and advance the GSAP proxy while leaving model/copy on the previous product. In an isolated browser reproduction, ScrollTrigger/tween reached 0.4 and proxy position 2, while copy remained on the first product; invoking the existing publish callback once updated the correct Ohlins chapter. Refresh can render that tween with callbacks suppressed. The existing director now publishes its current proxy after refresh and instant seeks; initial chapter scheduling is separate from resize refresh so a ResizeObserver cannot cancel it. The shared clock remains the sole scene/copy source. Shell browsing restoration is limited to Catalog so Showcase keeps chapter ownership and query-only Build interactions retain their viewport.

## Resulting behavior

- Dark navy surfaces, light typography and Hyper Blue primary/focus/selected states cover Shop, Detail, filters, search suggestions and relevant dialogs.
- Cards keep contained media, wrapping product names, consistent price/fitment placement and equal-height Details/Add actions.
- Vehicle selection uses existing motorcycle icons and the current catalog's NVX versions. Search, filter chips, sorting, counts, clearing filters, loading, empty states and retry use the existing query/data flow.
- Fitment labels distinguish catalog match, no catalog match, unknown compatibility and no selected vehicle. Unknown/incompatible products cannot be added to Build by these controls. Catalog fitment does not certify physical installation.
- Product Detail preserves original pricing, SKU/variant identity, image/GLB, viewer controls, error fallback and purchase validation. Narrow layouts place media before name/price and actions. The existing Fit & actions anchor now sits in the mobile top navigation so it remains reachable without scrolling through the viewer or overlapping Support.
- A centered native modal opens only after the canonical Build update is accepted and the current draft contains that exact product. It shows the selected part, motorcycle and estimate, with **Tiếp tục chọn phụ tùng** and **Xem bản build** actions.
- Selected actions are idempotent and remain focusable for focus restoration. Category replacement requires explicit confirmation against the existing selection/revision. Stale identity, vehicle or catalog offers remain rejected by the existing contract.
- Native dialog semantics supply inert background, focus containment, Escape/close and return focus. Existing scoped GSAP cleanup and system reduced motion are reused.

Add to Build updates the current shared draft synchronously. It is not represented as an API request or an account-saved configuration. Catalog API failure has an error/retry state; it cannot manufacture a successful Build receipt.

## Files changed for this work

Shared shell, receipt and browsing state:

- `frontend/src/shop/StoreApp.jsx`
- `frontend/src/shop/commerce-surface253.css` (new)
- `frontend/src/shop/catalog/useShopReturnScroll253.js` (new)
- `frontend/src/shop/discovery174/BuildDraft244A.jsx` (extended existing working-tree foundation)
- `frontend/src/shop/discovery174/BuildAddAction244A.jsx` (new)
- `frontend/src/shop/discovery174/build-feedback253.css` (new)
- `frontend/src/experience/refinement232/BuildFeedback232.jsx`

Shop and fitment presentation:

- `frontend/src/shop/discovery174/DiscoveryPage.jsx`
- `frontend/src/shop/discovery174/shop-dark.css` (new)
- `frontend/src/shop/catalog/ShopPage.jsx`
- `frontend/src/shop/catalog/ShopPage.module.css`
- `frontend/src/shop/catalog/catalog.logic.mjs` (display labels only)
- `frontend/src/shop/catalog/fitment/Fitment.module.css`
- `frontend/src/shop/catalog/search/SearchDiscovery.jsx`
- `frontend/src/shop/ux17/ShopProductCard.jsx`
- `frontend/src/shop/ux17/VehicleBar.jsx`
- `frontend/src/shop/story214/ShopStoryPage214.jsx`
- `frontend/src/shop/story214/useStoryScroll214.js`
- `frontend/src/shop/presentation21/ConfiguredCard21.jsx`

Product Detail:

- `frontend/src/shop/product/ProductDecisionPage.jsx`
- `frontend/src/shop/product/ProductDecision.module.css`
- `frontend/src/shop/product/recommendations/ProductRecommendations.module.css`

Acceptance and handoff:

- `tests/browser/product-decision244a.mjs` (extended existing working-tree browser suite)
- `tests/story-shop-21-4.test.mjs` (existing copy assertion updated from View details to the requested Details label)
- `docs/DTH_SHOP_PRODUCT_BUILD253.md`

The repository has substantial earlier local work. This list describes the scoped work, not every file reported by `git status` or the complete diff against HEAD.

## Validation

### Logic and build

332/332 PASS:

```powershell
node --test tests/product-decision.test.mjs tests/product-build-244a.test.mjs tests/product-profile.test.mjs tests/product-recommendations.test.mjs tests/shop17.test.mjs tests/shop-fitment.test.mjs tests/refinement-23-2.test.mjs tests/build-configuration235.test.mjs
```

`npm.cmd run build --workspace frontend`: PASS. No dependency upgrade.

Additional Showcase, vertical scroll, Shop motion and search regression checks: 142/142 PASS (`story-shop-21-4`, `vertical-story-21-5`, `shop-motion`, `shop-discovery`). Total across these distinct logic suites: **474/474 PASS**. One old source-copy assertion expected View details; it was updated to the requested Details label. Runtime Showcase coverage is in the browser suite rather than treating that source assertion as proof of rendering.

### Running environment and real asset

Reused the current project's Vite at `127.0.0.1:5173` and existing backend at port `5000`. No duplicate backend, port change or database reset.

End-of-session environment change: both original listeners were later absent. Frontend was restarted outside the sandbox on the same port 5173 and HTTP 200 was verified (one Vite listener). The task's earlier sandboxed Vite process was identified and stopped individually before this restart. Backend startup in the sandbox failed DNS lookup (`ETIMEOUT`); a separate unsandboxed startup resolved DNS but failed MongoDB TLS negotiation (`MongooseServerSelectionError`, `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR`) before HTTP listen. Consequently no live backend listener on 5000 was restored. These are fresh environment failures, separate from the successful earlier read-only catalog inspection and isolated browser acceptance. Credentials, Atlas settings and connection validation were not changed or bypassed. Live catalog access currently requires that Atlas connection to be restored.

Read-only API inspection returned 24 products and 3 vehicles. The primary browser case uses the actual GET catalog snapshot, product ID/slug `ohlins`, price 25,000,000 VND and selected vehicle `yamaha-nvx-v2`. Its catalog mapping lists that exact vehicle. Asset:

- `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb`
- `/previews/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.webp`

Chrome loaded this actual local GLB. Desktop rotation and zoom changed rendered pixels. This is real product rendering, not fixture geometry. Browser automation used SwiftShader and viewport emulation; it does not establish physical mobile or hardware-GPU performance.

The browser harness isolates auth/session/helper responses and negative cases. It reads the live catalog and real asset bytes for the primary journey, but does not create production records or write catalog/Atlas data. Build vehicle GLB loading is skipped in the focused handoff case; the assertion checks the exact selected product in the existing Build review. No fitted installation or NVX mesh isolation is claimed.

### Browser acceptance

Desktop 1440 and mobile-emulated 390 px checks cover vehicle/category/sort, equal card action rows, actual Detail GLB, return query/vehicle/scroll, Add receipt, Build review, Escape/focus, duplicate prevention and horizontal overflow. Controlled fixtures cover long names, missing compatibility, no vehicle, zero results/reset, catalog failure/retry and model failure/image fallback. The existing commerce check also passes cancellation/confirmation of category replacement, retention of unrelated selections and bag contents, and the mobile Fit & actions anchor.

The primary visual check uses reduced motion to compare GLB pixels consistently. A separate no-preference run verified the animated receipt opens/closes in the center. Evidence includes the complete Shop-to-Build WebM and a shorter normal-motion modal WebM; both were reopened in Chrome and decoded/played successfully.

Showcase acceptance also passes with normal motion and reduced motion, using the actual catalog and Ohlins GLB: initial chapter, Jump, native wheel changing the product, Details/Back restoring category/chapter, active Add action and centered receipt. The successful tests use only UI input, without manual engine callbacks. The mobile commerce regression additionally verifies that a Build query change preserves the viewport.

The final isolated layout check at 1440/390 confirms that Showcase chapter buttons clear Support, category buttons retain readable text widths, and document horizontal overflow is zero. This final check uses fixture catalog identities and is explicitly marked `layoutOnly`; it is not additional real-GLB evidence.

Final evidence and exact measured results are recorded beside screenshots in `after-browser-checks.json` under:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-product-build-20261121/`

Physical mobile hardware, independent GPU/FPS benchmarking, new fitted assembly, Saved Build persistence and checkout are outside this focused acceptance. No Meshy call, asset rewrite, publishing, credential change, commit or push was performed.
