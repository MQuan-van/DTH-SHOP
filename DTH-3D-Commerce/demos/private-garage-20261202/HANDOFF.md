# Private Garage demo — review handoff

Date: 2026-12-02, Asia/Saigon. Status: isolated interactive design preview,
awaiting the user's explicit design approval and integration request.

## Open and rerun

URL: http://127.0.0.1:5186/

From `E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce`:

```powershell
node demos/private-garage-20261202/dev.mjs
```

The demo was left running for review; reuse the URL rather than starting a
duplicate listener. README.md explains build, test and scenario commands.
The app at 5173 and backend at 5000 were not stopped or reconfigured.

## Delivered concept

Near-black/navy, quiet moving blue fields, a large GARAGE word behind a real
three-quarter NVX, and one main Start a build action. No persistent management
table, thumbnail strip or decorative statistics occupy the hero. My DTH opens
Garage/Saved builds/Orders/Profile individually. Short management content opens
in a side dialog on desktop or a bottom sheet on mobile; longer content uses
native inner/page scrolling.

The installed ui-ux-pro-max design-system and focused React/focus searches were
actually executed. DESIGN.md identifies the exact skill, commands, accepted
recommendations, rejected generic palettes/patterns, tokens and future touch
points. Its source is `.agents/skills/ui-ux-pro-max/SKILL.md`.

## Checks

- Demo logic: **7/7 PASS**, including parent vehicle-ID/spec mismatch rejection,
  exact saved-build intent and preview/saved/shopping/default independence.
- Demo production build: **PASS**, Vite 6.4.3, final CSS build 4.44 seconds.
- Existing frontend production build: **PASS**, 1001 modules. Main application
  source/router/global CSS were not edited for this demo.
- Browser: **15/15 PASS**: 13 full-flow cases in one fresh current-source suite,
  plus two final hover-color / real V2 responsive checks. The brief transient
  Chrome network-suspension run was interrupted and is not counted as a pass.
- Actual Chrome 158 with ANGLE/NVIDIA RTX 4070 Laptop hardware. Mobile is Chrome
  viewport/touch emulation. No physical-mobile or FPS benchmark is claimed.

Verified flows: Change vehicle, Details, My DTH/Menu, native dialog Escape/Tab/
focus restoration, Inspect rotate/zoom/Done, exact fixture build reopening,
Start without Save, explicit Use/default/remove, empty Garage/builds, slow
loading, actual failed GLB 503 → Retry, and forced unavailable WebGL. Account
information and Start remain usable without WebGL; Inspect cannot falsely
claim readiness. API requests and non-GET writes were blocked by the browser
runner; none were attempted by the demo.

Ten seconds without pointer input changed the blue background transforms; pointer
motion produced a soft response. Rapid V2→V3 switching retained the correct
identity. One Canvas persists through account data views, with drawing suspended
while hidden/blocked. On mobile Profile scrolled natively 0 → 89 px; a short Details
sheet scrolled internally 0 → 176 px while background identity/position stayed put.

NVX V3 rendered at 1440×900, 1366×768 and 390×844. NVX V2 also rendered/fitted at the
same three sizes, including the additional focused final captures. Whole model
bounds and CTA remain inside the reserved visible regions. V1 remains correctly
missing. Original geometry, materials and source bytes were preserved:

| Source | Bytes | SHA-256 |
| --- | ---: | --- |
| NVX V2 |129837080|57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc|
| NVX V3 |56563680|ac4f05734647df3f514fdf6c5753e3f0087ca062ce414666513c5bf93898ca99|

Normal text contrast calculations: white on primary #2457ff is 5.41:1, white on
demo hover #3565f3 is 4.88:1, muted #b4c4e0 on surface #08142e is 10.36:1. The final
hover colors were also measured from the actual browser. This is not
a claim of complete accessibility certification.

## Boundaries and remaining work

All account, saved-build and order records are explicit fixtures. Save/Use/
Default/Remove are memory-only. Build/Shop handoffs show a labelled demo outcome;
they do not modify a live configuration or imply real persistence. Main-site menu
links are real links opening existing routes in a new tab. No live auth, database,
Meshy, payment, product publish or AI Asset recovery operation was performed.

V2/V3 are heavy existing source meshes (about 123.82/53.94 MiB and 4.11M/1.70M
triangles). No optimization or geometry/material rewrite was authorized. Their
physical mobile memory/performance remains untested. The standalone build also
reports a 1.319 MB JavaScript chunk warning because the existing React/Three/GSAP
stack is bundled together; production integration should measure loading and
choose chunk boundaries without silently upgrading dependencies.

Files stay under `demos/private-garage-20261202/`. The only application guidance
edit is an additive demo-first approval section in AGENTS.md, as explicitly
requested. No commit, push, deployment or live `/account` integration was made.

After approval, the proposed integration list is in DESIGN.md: extract scoped
hero/dialog/navigation UI; adapt the reviewed scene; connect the existing
MemberArea/useGarage/useStore/SavedBuilds236/order/profile handlers; preserve
their identity, revision and permissions guards. Fixture state is not a
production API or migration.

## Evidence

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/private-garage-demo-20261202/`

Key screenshots: `hero-1440x900.png`, `hero-1366x768.png`, `hero-390x844.png`,
`change-vehicle-390x844.png`, `details-1440x900.png`, `hero-v2-1440x900.png`.
Raw current-source results: `suite.json` and `final-browser-results.json`, plus
the final focused evidence files. All 15 cases have zero blocking page errors,
API requests and network writes. Handled renderer/resource diagnostics in the
intentional error fixtures are recorded separately. The owned test browser was
closed; the demo server remains running for review.
