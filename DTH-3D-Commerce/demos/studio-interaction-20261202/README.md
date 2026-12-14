# DTH — Studio interaction correction preview

Review URL: **http://127.0.0.1:5187/**

From the project root:

```powershell
node demos/studio-interaction-20261202/preview.mjs
```

The preview is left running for review. Reuse that URL rather than starting a
second listener. Port 5187 is strict; this script does not kill unrelated
processes or start a backend. The existing app on5173 and Garage concept on5186
are separate.

## Same application, isolated correction

This runs the current frontend entry/router/Studio and original local GLBs.
`patches.json` supplies reviewed replacement module contents only inside this
Vite server. Their original module IDs are retained, so original relative
imports, shared renderer, validators, product routes and existing components are
used. It does not render a lookalike toolbar or call fake click handlers.

`patches/` is the proposed change. No file under the live `frontend/src` is
overwritten. `source-baseline.json` records hashes of the source paths; the two
new helper modules exist only virtually in this preview.

The server has local fixture responses instead of a backend proxy. Its catalog
is a prior read-only public snapshot with real product/vehicle identities and
existing asset URLs. The preview account is `studio.preview@example.test`.
Login, when exercised by the browser runner, is an in-memory fixture response,
not live authentication. Other non-GET application requests are rejected.
No MongoDB, Meshy, credits or production state are accessed.

## Run baseline or checks

```powershell
# Run only after stopping your own preview instance; same strict port.
node demos/studio-interaction-20261202/preview.mjs --baseline

# Production build of the proposed modules, in ignored demo/dist.
node demos/studio-interaction-20261202/preview.mjs --build

node --test demos/studio-interaction-20261202/patches/studioInteraction25.test.mjs demos/studio-interaction-20261202/patches/studioReturn25.test.mjs

node demos/studio-interaction-20261202/browser-check.mjs
```

`--baseline` serves the unchanged current application source, useful for comparing
the reproduced failure. Do not run it simultaneously with the patched preview.
Changing patch files requires restarting this dedicated preview; it deliberately
does not alter the production development server's module graph.

## Proposed behavior

- The black opening and exact scroll-linked statement remain unchanged. No old
  model-entry/orbit choreography is reintroduced before Studio.
- Readiness for visible actions is distinct from exact document-end completion.
  The shared UI/scene gate opens after the statement is gone and the Studio
  handoff has reached its usable action phase. Early intro remains inert.
- Scroll origin, panel sizes and Canvas framing use layout dimensions rather
  than ancestor route-animation transforms.
- View product records the exact current product and paused navigation intent.
  Browser Back and the existing explicit Back to Studio link restore only a
  verified same-account/session/vehicle history context. Fresh default entry
  still begins at the black intro. No new routes are introduced.
- Closing a partial-entry panel restores its scroll/focus. Explicit keyboard
  navigation can bring the complete action row into view; passive focus return
  does not finish the intro by itself.
- Existing manual Pause, actual autoplay, original GLB Inspect/Retry, vehicle
  chooser and collection selection remain authoritative.

See HANDOFF.md for measured causes, button results, evidence and approval scope.
This preview is not an approval to copy the patches into the live app, commit,
push or deploy.
