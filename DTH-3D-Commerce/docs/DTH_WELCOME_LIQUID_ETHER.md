# DTH Welcome — LiquidEther integration

Date: 2026-11-25

## CLI audit

Read the applicable root AGENTS.md; no nested frontend AGENTS.md was found.
Preserved the existing working tree and branch. No reset, checkout, commit or push.

Local npm logs record two `shadcn@latest add @react-bits/LiquidEther-JS-CSS` runs on
2026-11-24, first from the repository and then from frontend. Both exited 1.
The downloaded CLI was shadcn 4.23.0 in npm's temporary cache. No components.json,
Tailwind configuration, alias configuration or LiquidEther component currently
remained in the project from those runs. The logs do not prove that no transient
file ever existed. Frontend manifest and root lockfile had no Git changes; existing
root package-script and Vite changes predate the CLI and were preserved.

## Source and integration

The actual route is AccessBoundary181 → AccessScreen181 → WorkshopShell →
WorkshopBackdrop. It already owns one shared R3F Canvas for Welcome and auth.

JavaScript and ordinary CSS were downloaded from the same upstream commit
`37f53df7efb61238b0fea9ea8be74e3cce62b959`. The source at this revision implements
WebGL2 fluid passes and imports React/CSS, not a separate Three.js dependency.
The full MIT + Commons Clause license, original SHA-256 values, pinned links and
adaptation details are in `frontend/src/experience/workshop/liquidEther/SOURCE.md`
and `LICENSE.react-bits.md`.

LiquidEther now borrows the existing Canvas/context. The existing R3F scheduler
remains the only frame driver. The adapter renders the unchanged auth field, then
composites Welcome fluid over it, restoring Three's GL state around raw passes.
The existing intro progress supplies the final fade to auth. WorkshopShell's
typography, DOM layout, timeline, scroll controller and auth handlers were not edited.

The palette is navy/Hyper Blue: #020617, #06113A, #0B1F6D, #1237CE, #2457FF.
Initial browser inspection showed that low display intensity made the dark palette
nearly invisible despite active simulation. Display/auto intensity were tuned from
real pixel evidence, keeping the finite existing Canvas pixel budget and a 42k-cell
simulation cap with 16 desktop / 12 compact pressure iterations.

The upstream idle condition required the pointer to leave. Local policy instead
uses time since actual motion, so auto resumes after 900 ms even inside Welcome,
with an 800 ms force ramp. Pointer input is passive and scoped to Welcome's root;
touch movement is ignored and clicks/scroll/forms are not intercepted.

Owned fluid programs, textures, framebuffers and VAO are disposed on auth handoff,
unmount and failure. The shared Canvas remains for auth. CSS blue fallback remains
until the first successful fluid render, and the shell omits WebGL under reduced
motion. Background clipping stays inside the existing fixed backdrop/Canvas, not
on an ancestor of the title or scroll controller.

## Files

Modified:

- `frontend/src/experience/workshop/WorkshopBackdrop.jsx`
- `frontend/src/experience/workshop/WelcomeGradient.jsx`

Added:

- `frontend/src/experience/workshop/liquidEther/LiquidEther.jsx`
- `frontend/src/experience/workshop/liquidEther/LiquidEther.css`
- `frontend/src/experience/workshop/liquidEther/liquid-ether-policy.mjs`
- `frontend/src/experience/workshop/liquidEther/LICENSE.react-bits.md`
- `frontend/src/experience/workshop/liquidEther/SOURCE.md`
- `tests/liquid-ether-policy.test.mjs`
- `tests/browser/welcome-liquidether.mjs`
- `docs/DTH_WELCOME_LIQUID_ETHER.md`

No dependency was added or upgraded. No Tailwind, shadcn configuration or alias was
introduced. Existing `welcome-gradient.css` supplies the blue CSS fallback. The old
`welcome-gradient.mjs` is retained but is no longer imported by the active backdrop.

## Validation

- `node --test tests/workshop-navigation.test.mjs tests/login181.test.mjs tests/liquid-ether-policy.test.mjs`: 75/75 PASS.
- `npm.cmd run build --workspace frontend`: PASS.
- Browser evidence directory: `C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/liquidether-20261125/browser`.
- Final desktop browser run: real WebGL fluid, at least 10.3 s idle (10.8 s measured), pointer motion, stationary-inside auto, title rise/split/reversal/auth and form typing PASS. Sampled background pixels changed 22.73% during idle and 88.83% during the stationary-inside interval. These are temporal pixel checks, not FPS claims.
- One Canvas, one pointer listener and one demand timer during Welcome; auth retains its one material program after the seven fluid programs, six textures and five framebuffers are disposed.
- StrictMode, two Welcome/auth return cycles, hidden-document pause/resume and SPA route exit PASS. R3F defers final renderer disposal; a bounded wait verified the previous Canvas resources are released with no detached draws.
- Mobile-emulated 390 px: real fluid motion, Enter/form input and zero horizontal overflow PASS.
- Reduced motion and unavailable WebGL: zero Canvas, static navy/blue CSS fallback and Enter PASS. API-unavailable Welcome also continues to render and enter auth.
- `welcome-liquidether.webm`: 25.8 s, 1440×900; independently reopened in Chrome, decoded and played with advancing time and no media error.

Browser testing uses isolated API fixtures and the actual React route/source. It
does not submit real auth requests or change production data. Physical mobile and
hardware-GPU performance are not established by viewport emulation/SwiftShader.
See `browser/results.json` and `browser/welcome-liquidether.webm` in the evidence
directory for the detailed runtime results. No physical phone or hardware-GPU FPS
benchmark was run. Browser/Vite test instances are closed in the harness finally
block and use an OS-assigned test port rather than the normal API port.
