# DTH — Private Garage interactive design demo

Open **http://127.0.0.1:5186/** while the standalone demo server is running.
This is a separate Vite root. It does not replace or import the main app router,
change `/account`, import global app CSS or start a backend.

From the project root:

```powershell
node demos/private-garage-20261202/dev.mjs
```

The server uses strict port5186. If it is already running, reuse the URL instead
of starting a second instance. An occupied port produces an error; the launcher
does not kill another process or silently change ports. When running in your own
terminal, Ctrl+C closes this demo server. Main development ports5173/5000 are
separate and are not managed by this demo.

```powershell
node demos/private-garage-20261202/build.mjs
node --test demos/private-garage-20261202/state.test.mjs demos/private-garage-20261202/vehicleScene.test.mjs
```

The build goes to this directory's ignored `dist/`. It does not copy the original
public assets or modify them. For development, Vite serves the existing local
`frontend/public` assets read-only. No dependencies were added.

## Try the concept

- Change vehicle previews a saved/available version without changing shopping
  or default state. V1 has no supplied model and is explicitly unavailable in3D.
- Details exposes Save, Use, Set/Clear default and confirmed Remove as applicable.
  All changes are in memory and labelled as demo actions.
- Start a build works for an unsaved preview. Build preview shows the exact
  chosen vehicle; opening a saved build uses that specific fixture UUID.
- Inspect gives drag rotation, rotate/zoom buttons and Done/Escape. Wheel stays
  native. No hidden data view runs a heavy rendering loop.
- My DTH opens Garage, Saved builds, Orders and Profile individually.
- Menu links to the existing site's Studio/Build/Shop/Story in a new tab.
- Demo states selects standard, empty garage, no builds, slow loading,3D error or
  admin fixtures. Refresh resets this isolated session; no live persistence is
  implied. `?scenario=...` and `?view=builds|orders|profile` are directly accessible.

The hypothetical integration touches and UI/UX skill decisions are listed in
[DESIGN.md](./DESIGN.md). Nothing in this demo is approval to integrate or publish.

## Browser verification

The runner uses the existing installed Playwright and Chrome; no browser package
or external service is installed. Start the demo first, then run:

```powershell
$env:DTH_GARAGE_DEMO_URL = 'http://127.0.0.1:5186/'
node demos/private-garage-20261202/browser-check.mjs
```

It rejects application API requests and non-GET writes, verifies original GLB
hashes, tests real rendering/interactions and closes its own browser. It leaves
the independent demo server running for review. Final measured results and
screenshots are recorded in the handoff report after the browser pass.
