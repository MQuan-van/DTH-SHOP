# React Bits LiquidEther — DTH Welcome adaptation

Upstream: DavidHDev/react-bits, JavaScript + ordinary CSS.

Both source files were fetched from the same immutable commit:

`37f53df7efb61238b0fea9ea8be74e3cce62b959`

- [LiquidEther.jsx](https://github.com/DavidHDev/react-bits/blob/37f53df7efb61238b0fea9ea8be74e3cce62b959/src/content/Backgrounds/LiquidEther/LiquidEther.jsx)
- [LiquidEther.css](https://github.com/DavidHDev/react-bits/blob/37f53df7efb61238b0fea9ea8be74e3cce62b959/src/content/Backgrounds/LiquidEther/LiquidEther.css)
- [LICENSE.md](https://github.com/DavidHDev/react-bits/blob/37f53df7efb61238b0fea9ea8be74e3cce62b959/LICENSE.md)

Original downloaded SHA-256:

| File | SHA-256 |
| --- | --- |
| LiquidEther.jsx | `c195a723f3e5dbb80b8a7960ddf5f686645330824e8965a3bd5bfa5c29d9ee07` |
| LiquidEther.css | `073d2cccad1d3e4af7f9f58f33fc08609c3f233edc077fe2914dfb8642ab8818` |
| LICENSE.md | `4bdd1fa59a6b7d5954bc3b213dbc34e455c635a94bbcecf9293553797d0fad02` |

The full upstream MIT + Commons Clause notice is retained in `LICENSE.react-bits.md`.
This component is integrated into the DTH application; this directory is not offered as a standalone component product.

## Local adaptations

- Preserved the upstream WebGL2 fluid shaders/passes, palette generation and autonomous wander/sweep behavior. The source at this revision imports React and its CSS; it does not require an additional animation or shader library.
- Replaced the standalone canvas/context and requestAnimationFrame loop with a React Three Fiber adapter. It borrows the existing Workshop Canvas renderer/context. One positive-priority R3F `useFrame` renders a flat navy underlay, then composites fluid into the same default framebuffer, restoring Three renderer state afterward.
- R3F owns canvas dimensions and scheduling. The existing Workshop scheduler supplies frames; no additional renderer, context, RAF, interval, ResizeObserver or window-wide pointer input was introduced here.
- The same fluid field stays fully opaque through Welcome, Sign in and Create a new account, including reverse scrolling. Auth mode/phase does not recreate the engine or select a different shader. The previous warm auth shader and phase-dependent background fade have been removed. Typography, form visibility and scroll progress remain owned by the surrounding UI rather than this component.
- Scoped passive pointer handling to Workshop, ignored touch movement, and disabled click bursts. Pointer input never prevents default or captures input from scrolling, buttons or forms.
- Corrected idle detection to use time since actual pointer movement rather than require the pointer to leave the element. Auto flow resumes after 900 ms and ramps over 0.8 seconds.
- DTH navy/Hyper Blue palette: `#020617`, `#06113A`, `#0B1F6D`, `#1237CE`, `#2457FF`. Tuned broad cursor radius, moderate force and persistence for soft color motion. Display intensity is 6 and autonomous intensity 2.6: browser evidence showed that the initial 1.35/1.9 settings mapped normal autonomous velocities into the dark palette stops and made idle motion visually imperceptible. The palette and near-black base are retained.
- Bounded the simulation to 42,000 cells, 16 pressure iterations on desktop and 12 under 600 CSS px. The parent Canvas retains its own finite pixel budget. These are finite quality settings, not a performance certification.
- Added explicit framebuffer-completeness checks and cleanup for partially initialized resources. All fluid-owned textures, framebuffers, programs and vertex arrays are released on actual backdrop teardown, explicit suspension or initialization failure; the borrowed shared context is never destroyed. Switching auth mode leaves the engine and its simulation history intact.
- Added pure policy regression tests for autonomous startup, stationary-inside idle resumption, recent pointer input, paused/disabled states and continuous background opacity across all three stages.

## Dependency and integration contract

No package installation or version change is required. The adapter uses the application's existing React and `@react-three/fiber` packages, alongside the already-owned Three.js renderer.

Default component props: `backdropRef`, `rootRef`, optional `progressRef`, optional `paused`, `onFailure`. The Workshop backdrop does not pass phase-dependent pause or opacity. `paused` is reserved for genuine suspension, not Sign in/Register navigation.

`data-liquid-ether-ready="true"` appears only after a successful fluid draw. `data-liquid-ether-state` reports `intro`, `auto`, `pointer`, `paused` or `fallback`; these are presentation lifecycle markers, not an additional animation controller.

Reduced motion and CSS fallback are owned by the existing Workshop shell/backdrop. The fluid component is not mounted when system reduced motion requests a static background.

## Shared Welcome/auth update — 2026-11-29

The surrounding native scroll flow now uses this one navy/Hyper Blue field for all its stages. The palette, force, persistence, idle behavior, finite simulation budget and shared scheduler remain the same. The fallback CSS also applies to every stage, so unavailable WebGL and reduced motion cannot reveal the former warm palette.
