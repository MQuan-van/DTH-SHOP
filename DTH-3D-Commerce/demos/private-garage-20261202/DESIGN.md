# DTH Private Garage — one interactive design proposal

This is an isolated React/Vite demo for review. It is not imported by `/account`.

## Skill and source audit

Read the complete local skill at `.agents/skills/ui-ux-pro-max/SKILL.md`, plus
frontend-design, web-design-guidelines and the relevant GSAP and Three/R3F
guidance. Source packages are React19.2.8, Vite6.4.3, Three0.184.0,
R3F9.8.1 and GSAP3.15.0. No package/lockfile changes were made.

Executed the installed skill's Python search tool:

- `motorcycle private garage minimal --design-system`: returned Minimalism &
  Swiss Style but a parking/conversion funnel and red/orange/green palette.
  The funnel and palette are unsuitable for this account brief and are rejected.
- One narrower retry, `motorcycle showroom dark minimal --design-system`:
  retained minimal spacious hierarchy and useful contrast/reduced-motion checks.
  Its generic marketing sections, gold/light palette and Outfit/Work Sans pairing
  are not applied. DTH's actual identity takes precedence.
- `dialog focus restoration --domain ux` and the narrower
  `modal dialog focus trap --domain ux`: verified visible focus guidance;
  these results do not themselves describe a complete trapping/restoration
  implementation. The existing native-modal session helper and browser checks
  supply that implementation.
- `effects cleanup state --stack react`: effect cleanup, direct derived data
  and event-owned state; matches the actual React19.2 stack.

No claim is made that reading a skill equals running a visual audit.

## Visual direction and local tokens

One remembered image: the real NVX in three-quarter view, in front of a very
large, restrained GARAGE word. The vehicle is the foreground; no persistent
right-side table, thumbnail strip, dashboard statistics or marketing sections.

| Local semantic token | Proposal | Basis |
| --- | --- | --- |
| Background | #020617 | Existing Welcome black/navy |
| Surface | #08142e | Existing Welcome surface |
| Foreground | #f4f7ff | Existing Welcome ink |
| Muted | #b4c4e0 | Existing Welcome readable secondary |
| Primary | #2457ff | Existing Hyper Blue |
| Focus | #8fb5ff | Demo-local lighter focus proposal |

These values live in `.gd-app` only. No global theme is changed.
Manrope / Segoe UI follows DTH's existing type stack. The demo does not add a
font dependency/request; an installed Manrope is used when available, otherwise
the existing system fallback. Hero name36–68px, data title42–80px, body16px,
compact actions13–15px. Demo-only fixture controls are deliberately subordinate.

Desktop composition:

```text
DTH                                           My DTH     Menu
                     G A R A G E
                    real NVX, 3/4

Yamaha                                           Start a build
NVX V3                            Change vehicle  Details  Inspect
Saved / Default
Design preview                                     Demo states
```

Mobile uses a wider full-bleed vehicle rectangle above the name and one full-width
CTA. Secondary actions stay one row with touch-sized targets. Details/vehicle
choices become bottom sheets. Account data replaces the hero with its own normal
scrollable view. Desktop details use a short side dialog.

## Interaction contracts

The active Account implementation is `/account` → AccountPage → MemberArea →
commerce23/Account23 (the import alias remains AccountOne22A). useGarage's owner,
epoch, revision and mutation contracts remain untouched. Real Start a build uses
the exact preview vehicle and does not require saving first. An existing saved
build requires its exact stable UUID. The demo models those rules with independent
`previewId`, `shoppingId`, `{vehicleIds,defaultVehicleId,revision}` and build intent.
It reuses `shared/garage.mjs::applyGarageCommand`, not a rewritten persistence API.

All account/build/order records here are fictional fixtures marked as design
preview. No MongoDB, auth, Meshy or application API module is imported. Save/Use/
Default/Remove mutate memory only. Build/Shop handoff opens an explicit demo
outcome; it does not claim to update the live Build. Main website menu links open
the existing localhost5173 routes in another tab. Profile does not invent email
or password editing; deletion remains explicitly unavailable in this demo.

The original local NVX V2/V3 sources are whitelisted. V1 has no GLB and gets an
honest missing-model state; it never borrows V3. One R3F Canvas remains mounted
across data views and is suspended while hidden/blocked. Original geometry and
materials remain intact. Bounds-based framing uses the supplied remaining model
rectangle. Inspect has explicit Done, Escape, rotate/zoom controls; wheel remains
native. The background uses large CSS gradient fields and transform-only drift
plus scoped GSAP pointer easing, avoiding a second WebGL renderer.

All listeners, modal overflow/focus ownership, GSAP contexts, loaders and owned
scene resources clean up. Prefers-reduced-motion removes drift/pointer movement
and spatial transitions. Switching vehicles retains the old source while the
next loads, then uses a short staged fade with a soft landing.

## Files for a future integration, only after approval

- Proposed reusable UI: GarageDemo shell/hero, scoped CSS/tokens, Modal and
  Atmosphere; adapt under the existing Account23/AccountPanels surfaces.
- Proposed scene: VehicleScene + vehicleScene.logic, after deciding whether to
  keep the current Account engine or adopt the isolated R3F adapter.
- Replace demo state with existing MemberArea/useGarage/useStore and exact saved
  build handlers; never copy fixture records/reducer into production persistence.
- Reconnect My DTH views to existing SavedBuilds236, OrdersPanel22A,
  ProfilePanel22A, order details, admin permission and session handlers.
- Adapt the existing shared shell conditionally for Account; do not route this
  standalone demo into the main application as-is.

The only current change outside this directory is the additive demo-first
approval rule in AGENTS.md, explicitly requested in the brief.
