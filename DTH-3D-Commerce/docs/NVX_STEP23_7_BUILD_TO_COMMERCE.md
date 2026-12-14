# Step 23.7 — Build to Bag and simulated checkout

The active routes are `/shop?mode=build` (`DiscoveryPage` → `BuildExperience23`), `/bag` (`FullCartPage`), `/checkout` (`CheckoutPage`), `/order-complete?order=…` (`Completed`) and `/account?view=orders` (the existing Account history). Build still uses the Step 23.5A configuration schema and Step 23.6 Saved Builds. This milestone adds a transfer into the existing `StoreProvider` shopping bag. It adds no order, cart, authentication, or 3D replacement endpoint.

## Customer flow

1. In Build, choose the exact NVX version and select one catalog part per supported category. To continue from a cloud build, use **Garage → My Builds → Open in Build Studio** and confirm opening that configuration.
2. **Review build** shows the current configuration and product images, the selected NVX, the saved build name when present, and prices and compatibility from Cart Quote. Category describes the part's role; Step 23.7 assigns no unverified physical mount slot. Historical or newly unavailable references are shown separately.
3. **Add Build to Bag** shows the proposed change. Each missing product/vehicle pair contributes one unit. An exact pair already in the bag keeps its current quantity, including a quantity of 10. The same SKU on a different vehicle remains a separate line. A full bag or any invalid line is shown before commit; no lines are silently replaced or removed. Historically unavailable references that were excluded during load or catalog reconciliation require explicit acknowledgment before transferring remaining eligible parts.
4. **Confirm transfer** checks the current account, saved build revision (if applicable), selection quote and projected bag quote. If the bag, quote, or saved build changed, review the updated state before confirming again. Cancel closes the dialog without writing. A successful transfer opens the existing shopping bag. The Build draft and cloud record are unchanged.
5. Open the full bag and proceed to `/checkout` through the existing action. Review the current quote, including each line's vehicle and quantity. Complete the simulated form and acknowledge that no payment or shipment occurs. The confirmation shows the saved order reference, ordered lines, quantities, exact vehicle associations and confirmed total, and links to Account Orders.

## Quote and data integrity

- Step 23.7 calls the existing `POST /api/shop/cart/quote` via `requestCartQuote`. API mode verifies that every returned VND line matches the exact requested product, vehicle and quantity. The selected-parts quote covers one unit per selected reference. The proposed bag quote also validates pre-existing quantities and stock limits across vehicle mappings for the same SKU. The local preview and Flow modes keep their existing simulated adapters and do not fall back from API failure.
- Quoting creates no order or stock reservation. Only valid quotes can be confirmed. Fingerprints include the commercial facts the customer saw, and changes to price, compatibility, availability, quantities or total require another review. The cart buffer compares its live revision before replacing the bag in one operation, so overlapping clicks and intervening bag edits cannot add duplicate quantities.
- Transfer checks the active session and, for an opened cloud build, retrieves its current owner-scoped revision. A changed or deleted cloud record blocks transfer until the customer refreshes it or saves the draft as a separate build. Local changes to an opened build can be transferred without updating the cloud record if its server revision is still current.
- Existing `/orders` validation remains authoritative: session, Origin and CSRF, idempotency, exact item and quote fingerprint, current catalog checks and the immutable saved line snapshot. A simulated order never reads mutable Saved Builds for historical prices or item identity. No saved-build attribution is stored in the order.
- Checkout keeps the bag on failure and clears it after success only if the submitted bag is still current. A confirmed session expiry quarantines the current bag in memory during sign-in and restores it only for the same account; switching accounts or explicit logout drops it. This recovery works in the current tab without reloading it. The retry intent is scoped to the owner and stores the idempotency key, original reviewed quote facts and a signature of the submission, without storing raw contact or address fields. An interrupted request is retried with the same key and quote; changed checkout details require an explicit new-order decision.

## Implementation files

- Build: `frontend/src/shop/discovery174/DiscoveryPage.jsx`, `frontend/src/experience/commerce23/{BuildExperience23.jsx,BuildCommerceReview237.jsx,build-commerce-review237.css}`, and the dismissal callback in `frontend/src/experience/refinement232/Modal232.jsx`. The existing camera, vehicle canvas, assembly checks and comparison remain in place.
- Cart: `frontend/src/shop/cart/buildTransfer237.mjs`, `cartState.mjs`, `useCartState.js`, and `frontend/src/shop/useStore.jsx`.
- Checkout and orders: `frontend/src/shop/checkout/{CheckoutPage.jsx,CheckoutPage.module.css,checkoutIntent.mjs}`, `frontend/src/shop/StoreApp.jsx`, and `frontend/src/shop/account/AccountPage.jsx`.
- Tests: `tests/{build-transfer237,checkout,build-commerce237.mongo}.test.mjs` and `tests/browser/{build-commerce237,build-comparison235}.mjs`.

## Verification

- Before editing, the Step 23.4B, 23.5A and 23.6 prerequisite check passed 42/42 on `feat/story-shop-ultra-pc-20261026` (HEAD `12df868`); the local prerequisite work was present and left in place.
- Main project verification passed 1,693/1,693, and the final frontend production build passed (7.72 s). The focused Step 23.7 transfer, Saved Builds, assembly and Cart Quote suites passed 155/155. `git diff --check` passed.
- The Step 23.6 local Mongo/Chrome regression passed 8/8, including the two independent sessions sharing a saved build and handling revision conflicts.
- The Step 23.7 local Mongo/Chrome acceptance passed 3/3. It exercised saving and reopening the NVX V2 build, canceling and double-clicking a transfer, confirming a changed price, and preserving NVX V2/V3 quantities. At checkout it verified a stale quote (`409`), a lost response after order creation (`201`), and an identical replay (`200`) after a further price change. It read the confirmation and Account order detail, verified one saved order with the original price, confirmed the saved build was unchanged, and checked cross-account access and logout. It also verified that a real expired session (`401`) hides the bag until the same account signs in again, then restores the exact pending product and vehicle.
- The existing Build Comparison Chrome fixture passed at 1,366 px and 390 px, with synthetic GLBs and intercepted catalog/quote responses. This is regression evidence for the existing comparison and canvas lifecycle, independent of real NVX rendering quality.
- The opt-in real API/Mongo test fixes its connection to `127.0.0.1:27017`, creates a randomly named test database with synthetic catalog records and test accounts, and cleans up that database. The browser phase proxies the real app only to this test API and blocks GLB requests. This verifies the customer workflow independently of actual NVX asset replacement or rendering.

```powershell
$env:DTH_BUILD_COMMERCE237_LOCAL_TEST='1'
$env:DTH_BUILD_COMMERCE237_BROWSER='1'
node --test tests/build-commerce237.mongo.test.mjs
```

The browser phase requires local Playwright and Chromium and free local port `5237`; `DTH_PLAYWRIGHT_MODULE` and `DTH_CHROMIUM_EXECUTABLE` can point to existing installations. Leave the browser flag unset for the local API/Mongo phase alone.

## Release preparation

Use the same project API mode and configured database on each device if testing Saved Builds across devices. Release checks should verify the actual Ohlins TTX catalog entry and its exact NVX mapping in the target deployment, then review the transfer on desktop and mobile with an authorized demo account. Keep shared Atlas catalog records untouched during automation. Sync code to the other checkout only after a reviewed Git commit and normal push; a clean laptop checkout on the same branch can then update with `git pull --ff-only`.

The Part-Ready GLB is independent of this release. The current merged NVX V2 geometry is not evidence of a replaceable stock suspension. This milestone does not certify physical fit, reserve stock, promise fulfillment, or accept real payment credentials.
