# DTH 3D Commerce

Independent academic baseline for a 3D parts storefront with synthetic vehicle compatibility and simulated checkout.

**Vietnamese setup guide:** [README_VI.md](README_VI.md)

**Windows PC handoff — 14/12/2026:** [clone, LFS, environment and private asset transfer](docs/WINDOWS_PC_HANDOFF_20261214.md). The Git root is `DTH-SHOP`; run npm inside its `DTH-3D-Commerce` subfolder. Do not seed or reset the existing Atlas database when moving machines.

**Desktop TEST closeout — 08/12/2026:** [final journey/status, evidence and replay steps](docs/DTH_DESKTOP_FINAL_ACCEPTANCE_20261208.md). Saved Build → deposit/walk-in → balance/handover, self-profile and Account Messages use the main application/API. Run the isolated demo with `node tools/run-desktop-test-api.mjs --payments`; no live bank transfers or booking.

**Verification — 09/12/2026:** [current source/GLB comparison and additional real-backend Garage proof](docs/DTH_DESKTOP_RECHECK_20261209.md). The accepted50 source files and3 main GLBs are unchanged; the08/12 end-to-end evidence is retained with its original date.

**Current desktop/laptop functional demo:** [run and demo guide](docs/DTH_DESKTOP_DEMO_GUIDE_20261208.md) · [scope/status and evidence](docs/DTH_DESKTOP_FUNCTIONAL_READINESS_20261208.md). Functional flows/data take priority; mobile is outside current scope and extra 3D presentation is deferred. Existing viewers/models are retained.

React + Vite + Three.js/React Three Fiber · Node.js + Express · MongoDB/Mongoose.

```sh
# Run from DTH-SHOP/DTH-3D-Commerce; use its committed workspace lockfile.
npm ci
npm run check
npm test
npm run dev
```

Preview: http://127.0.0.1:5173 — no database required for preview; no fake registration/server persistence.

For API mode, follow the current guide above. The normal application uses Vite at `127.0.0.1:5173` and the API at `127.0.0.1:5000`, with MongoDB and `VITE_STORE_MODE=api`. Reuse valid running services. Use an explicitly selected test database/accounts; do not seed, reset or migrate the existing catalog as a demo setup step. The baseline seed is only for an intentionally provisioned separate database and is not a copy of the current AI-product catalog.

This is not a production retailer, certified fitment database, completed FYP or verified full-stack build. Read [actual test coverage](docs/TEST_REPORT.md), [baseline changes](docs/BASELINE.md), [roadmap](docs/ROADMAP_VI.md) and [asset provenance](docs/ASSET_ATTRIBUTION.md).

The original repository is a reference, not a runtime dependency. This package does not create or modify a remote GitHub repository.
