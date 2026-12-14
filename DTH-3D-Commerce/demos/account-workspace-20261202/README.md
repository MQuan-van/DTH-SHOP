# DTH Account workspace — Phase A

Isolated design preview prepared on 2 December 2026. **Not integrated into `/account`.**

## Open and run

- Live local preview: **http://127.0.0.1:5188/**
- Start from the project root: `node demos/account-workspace-20261202/dev.mjs`
- Preview build: `node demos/account-workspace-20261202/build.mjs`
- Logic tests: `node --test demos/account-workspace-20261202/state.test.mjs demos/account-workspace-20261202/scene.test.mjs`
- Browser checks: `node demos/account-workspace-20261202/browser-check.mjs` (see runner switches and `VERIFICATION.md`).

The server binds localhost only and fails if 5188 is occupied. It does not start another backend or use the normal API port. The build deliberately does not copy the large public asset directory.

## Review route

1. Open the hero and Inspect the original NVX V3. Drag to orbit; use the labelled zoom buttons, Reset view and Done.
2. Open Garage. Preview another version, Save, Use for build, Set/Clear default and Remove. Preview, saved list, default and shopping choice are independent.
3. Open Profile, Edit, enter an invalid value, correct and Save. Switch panels during a draft and return. Cancel explicitly discards it.
4. Open an order, then its demo payment, then return to the linked order. The panel scrolls internally.
5. Open Messages, type a draft, switch away and back, Send. Select **error** under Test state to test a failed send and retry of the same client ID.
6. Open Saved builds from Garage; rename, remove or open an exact example build. Start a build works without first saving a vehicle.
7. On mobile, use **Account** to choose a section. The panel fills the workspace and retains a reachable close button.

Test state options are `normal`, `empty`, `loading`, `error`, `model-error`. Query forms such as `?scenario=error` are equivalent. Error state simulates a first profile-save and message-send failure; retries are explicit. All changes are in memory and reset on reload.

## Real assets versus simulated data

| Area | What this preview actually does |
| --- | --- |
| Vehicle | Loads the existing original V2/V3 GLBs through a single R3F Canvas. Validates size, GLB metadata and self-contained resources. Never rewrites a model. |
| NVX V1 | Shows an explicit missing-model state. Never substitutes V3 geometry. Saving/using the version remains possible. |
| Garage | Uses the real pure `applyGarageCommand` rules, on isolated fixture state. No garage HTTP write. |
| Profile | Email/role reflect the existing public shape. Display name/phone are **proposed demo-only fields**, because there is no production profile-edit schema/API. |
| Orders | Explicit example orders shaped after the current order schema. No actual customer order is read or created. |
| Payments | Read-only summaries derived from those orders: `paymentStatus: simulated`, `paymentMethod: demo-cod`. No provider transaction, real receipt, refund or payment CRUD. |
| Messages | Sample history, simulated acknowledgement/failure and same-client-ID retry. No real admin inbox message or automatic admin response. Draft lives above panel unmounts. |
| Build | Shows the exact isolated handoff intent, with a stable example UUID where applicable. Does not pretend to create/open a real cloud build. |
| Navigation | Menu can open the existing application in another tab. No authentication, route guard or production navigation component is replaced. |

See [CAPABILITIES.md](./CAPABILITIES.md) for actual active routes, API contracts and integration gaps.

## Design and motion decisions

Near-black DTH navy, existing Hyper Blue accent, high-contrast copy, restrained borders, one visual focus and one content panel. No statistics-card dashboard. The hero has one primary action and two secondary actions. Account navigation is a small desktop rail and an explicit mobile menu.

The blue atmosphere has a slow transform-only CSS motion and mild pointer offset. It pauses while typing, while a menu is open, while the tab is hidden and under reduced motion. The model has bounded camera idle/parallax under the existing R3F frame loop. Panel movement is scoped GSAP; original geometry/materials are retained. Inspect has one camera owner. Hidden/mobile-covered scenes do not keep a heavy render loop running.

| Before review | After | Why |
| --- | --- | --- |
| Immediate panel unmount | Scoped 180 ms exit, guarded reopen | Visible close feedback and safe rapid switching. |
| Fixed guessed panel size | Scene uses actual panel width | Keep the whole vehicle inside the available rectangle. |
| Mobile return focus could use hidden rail | Restore a visible opener or Account | Keyboard focus remains reachable. |
| Message retry could clear a newer draft | Retry preserves unrelated draft and exact client ID | Do not lose unsent input or duplicate messages. |
| Failed message only had one global retry | Each failed row has its own retry | Later messages cannot strand an older failure. |
| Removal prompt could be above scroll position | Move/focus inline confirmation into view | Make the action and consequences visible. |

## Skills actually used

- Read local `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines` and relevant GSAP / Three.js / 3DViz guidance, including the project conventions.
- Executed the local UI/UX search script for an Account-workspace design system, form state and unsaved-input guidance. Its generic marketing layout and gold/white palette were not applied: the user brief and existing DTH palette govern this preview.
- Applied hierarchy, contrast, responsive panel reflow, focus restoration, scoped motion, one-renderer ownership and honest loading/error states.
- Read guidance is not a claim that a packaged audit ran. Actual pure, static, browser and build results are recorded separately in `VERIFICATION.md`.

No packages or lockfiles were added/upgraded for this preview. React 19.2.8, Three.js 0.184.0, R3F 9.8.1, GSAP 3.15.0 and Vite 6.4.3 match the installed workspace.

## Approval and integration boundary

Only files under this new demo directory are implementation changes for the current task. Production `/account`, global styles, backend, credentials, recovery data, GLBs and other demos stay intact. Nothing is committed, pushed or deployed.

After design approval and a separate request to integrate:

1. Replace the presentation in the active `AccountPage → Account23` path, retaining member lifecycle and identity epochs.
2. Connect Garage through `useGarage`, preserving revision/conflict guards and independent shopping/default states.
3. Connect existing Saved Builds, owned Orders and Support contracts. Never send the fixture UUIDs to production.
4. Agree the schema/API scope for proposed display-name/phone fields; do not post them to existing auth endpoints.
5. Keep payments order-derived until a genuine transaction contract exists.
6. Use the exact published vehicle manifest and original Admin presentation, with one active-renderer lease. This standalone demo uses existing checked local originals; it does not restore/change publication pointers.
7. Repeat authenticated API/ownership tests and real desktop/mobile GLB checks after wiring. The Phase A browser pass cannot certify that unimplemented integration.

**Stop here for design review. Phase B is not authorized by this task.**
