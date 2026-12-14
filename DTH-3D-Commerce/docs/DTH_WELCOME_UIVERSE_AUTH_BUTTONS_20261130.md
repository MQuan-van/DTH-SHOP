# Welcome Uiverse auth buttons — 2026-11-30

Superseded placement: the corrected brief moves Uiverse to the native submit button inside each auth form. The Welcome header pair described below has been removed and the original plain Enter action restored. See [the current submit integration](DTH_AUTH_UIVERSE_SUBMIT_20261130.md); this document and its evidence retain the earlier placement history.

## Integration

The active flow remains `AccessBoundary181 → AccessScreen181 → WorkshopShell`. The existing Welcome header CTA is now a group of two native buttons: **Sign in**, then **Create a new account**. Desktop keeps them adjacent; at 600px and below they stack across the available header width. Welcome typography, native scroll geometry, title timeline, loader, Hyper Blue LiquidEther backdrop and authentication handlers remain intact.

Both buttons use `WelcomeAuthButton.jsx`. They call the existing `selectSection('signIn' | 'register')`, which scrolls to the existing document anchors. There is no new route, direct session mutation, API payload or authentication timer. The current requested mode is remembered only to transfer focus to its matching auth nav control and restore focus to the matching Welcome CTA on return. Native reverse scrolling continues through Register → Sign in → Welcome.

## Source and styling

Adapted from [loud-chicken-53 by gharsh11032000](https://uiverse.io/gharsh11032000/loud-chicken-53). Full HTML/CSS was verified against the official [uiverse-io/galaxy source](https://github.com/uiverse-io/galaxy/blob/main/Buttons/gharsh11032000_loud-chicken-53.html), blob `57bf5b1efd178b2f352f1ae80435f139394c6695`. The requested attribution is at the top of both component and stylesheet; the complete MIT license is retained beside them.

The original pill → 12px radius, outgoing/incoming arrows, −12px → +12px label shift, central expanding circle and 0.95 pressed scale are retained. The root uses 0.6s and its children 0.8s, with `cubic-bezier(0.23, 1, 0.32, 1)`. Transitions name their properties instead of `all`. The supplied brief explicitly requests these two arrows.

Colors come from existing `--workshop-black`, `--workshop-ink` and `--workshop-accent` tokens. Current accent is `#2457ff`; white-blue text `#f4f7ff` has a calculated contrast ratio of **5.05:1** against the filled button. The original dark hover text is deliberately adapted to light text to retain contrast on DTH blue. No greenyellow remains.

The circle keeps a square aspect ratio and expands from 20px to `calc(100% + 4em)`, rather than a fixed 220px diameter. It stays circular and covers the long registration button, including when the group stretches on mobile. All selectors have the `dth-welcome-auth-button` namespace. Fine-pointer hover is gated; keyboard focus gets the same effect and a visible outline; native single-tap activation is immediate. Reduced motion removes transition travel and pressed scaling.

## Changed files

- Added `frontend/src/experience/workshop/WelcomeAuthButton.jsx` and `welcome-auth-button.css`.
- Added `frontend/src/experience/workshop/LICENSE.uiverse.md`.
- Updated `frontend/src/experience/workshop/WorkshopShell.jsx`: shared CTA component, existing anchor callbacks, destination-aware focus, target ID.
- Updated `frontend/src/experience/workshop/workshop.css`: header group layout; retired Enter-specific styles.
- Added `tests/browser/welcome-auth-buttons.mjs`: actual React/browser acceptance with isolated GET fixtures and writes blocked.
- Updated only the old Enter selectors in `tests/browser/workshop-native-flow.mjs`, `workshop-auth.mjs`, `workshop-live-auth.mjs`, `welcome-liquidether.mjs`, and `shop-build-completion.mjs`.
- Added this report. No dependency or backend/data/asset change; existing local edits and branch are preserved. No commit/push/reset.

## Validation

- `node --test tests/workshop-navigation.test.mjs tests/login181.test.mjs tests/liquid-ether-policy.test.mjs`: **78/78 PASS**.
- `npm run build --workspace frontend`: **PASS**, Vite 6.4.3, 993 modules, 8.11s.
- Syntax checks of the five updated legacy browser scripts: **PASS**. They were not rerun as complete commerce/auth journeys in this scoped task.
- Scoped `git diff --check`: **PASS**.
- Actual Chrome with SwiftShader, desktop 1440×900 and emulated-touch mobile 390×844: **PASS**. Both buttons reach the correct native anchor and exactly one matching active form. Reverse wheel restores Welcome and the appropriate CTA focus. Tab/Enter/Space, visible focus, long-label spacing, single taps, reduced motion and no horizontal overflow pass.
- Hover screenshots sample exact Hyper Blue `[36,87,255]` at all four interior edges of both buttons. Blue interior share is 96.3% / 95.6%; the remaining pixels include the contrasting text and arrow. This is actual browser pixel evidence, not a source-only coverage claim.
- Actual computed-state checks: **PASS** for 100px → 12px radius, −12px → +12px label offset, both 16px / −25% arrow positions exchanged, exact 0.6s / 0.8s source easing, a square expanded circle covering the complete button diagonal, and held-pointer scale **0.95**. Releasing outside cancels activation. `welcome-button-pressed.png` records the pressed state.

Evidence directory:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/welcome-auth-buttons-20261130/`

It contains `results.json`, checked source hashes, desktop/mobile Welcome and both form screenshots, keyboard-focus, hover and pressed captures, and `welcome-auth-buttons-final.webm`: **17.44s, 1440×900, Chrome decode/play PASS**. Only the initial 0.56s white app-load preroll was trimmed, at unchanged speed; the original 18.00s recording is preserved as `welcome-auth-buttons.webm`. The final eight-frame decoded contact sheet and `recording-contact-sheet.json` show both hover states, both active forms, reverse to Welcome and keyboard focus. Parent review confirms the real Welcome layout and the unchanged DTH / WORKSHOP typography are clear on desktop and mobile. Earlier `failure-*` images are retained diagnostic attempts, not delivered results.

Browser checks use the actual React application and gradient with isolated GET API fixtures. There are zero API writes, unexpected endpoints, GLB requests or JavaScript errors. They do not certify production login/registration success, a physical phone/trackpad or device GPU/FPS. Browser/Vite are owned by the test and closed in `finally` on an OS-assigned port; normal backend/frontend ports are not occupied by the test.

Rerun with `DTH_WELCOME_BUTTONS_EVIDENCE` set to an evidence directory and `node tests/browser/welcome-auth-buttons.mjs`; the existing installed Playwright/Chrome tooling is reused. Targeted flags include `--desktop`, `--mobile`, `--reduced`, `--states`, `--media`, and `--final-media`. Test browser/Vite processes finished with exit 0 and were closed.
