# Uiverse auth submit placement correction — 2026-11-30

## Current placement and behavior

Uiverse now styles only the native submit inside the active Sign in or Create a new account form. The two Uiverse instances previously placed in the Welcome header are removed. Welcome's original plain **Enter** scroll action is restored, along with its existing focus return. Hyper Blue LiquidEther, DTH / WORKSHOP type, loader, intro timeline and native Welcome ↔ Sign in ↔ Register scroll remain unchanged.

`WelcomeAuthButton.jsx` / `welcome-auth-button.css` were renamed to `AuthSubmitButton.jsx` / `auth-submit-button.css`, with the `dth-auth-submit-button` namespace. The component always uses `type="submit"`, accepts no click handler, and invokes no API, scroll action, timer or secondary submit method. `AccessScreen181` keeps its existing keyed form and `onSubmit={submit}`. Sign in keeps **Sign in**; registration keeps the project's existing **Create account** label. Busy text remains **Signing in…** / **Creating account…**.

The existing validation, confirmation check, synchronous `lock.current` before `await`, identity epoch/serial guards, success callback, errors and live status are unchanged. The new component receives the existing disabled/busy state; disabled/busy controls remain visibly muted and cannot accept repeat activation. Help/retry buttons and auth mode headings retain their existing behavior/style.

## Visual adaptation

The original [Uiverse source](https://uiverse.io/gharsh11032000/loud-chicken-53), attribution headers and full MIT license remain preserved. The existing source-based two-arrow exchange, ±12px label shift, central circular spread, pill → 12px corner and 0.95 pressed scale are reused. Timing remains 0.6s / 0.8s with `cubic-bezier(0.23, 1, 0.32, 1)`.

The submit fills the form width. The square-aspect circle expands to `calc(100% + 4em)` so it covers the full button diagonal; it is not capped at the original 220px. DTH tokens supply navy, white-blue and Hyper Blue. Keyboard focus remains explicit; fine-pointer hover is gated, reduced motion removes travel/press scaling, and forced-colors mode has a real border/focus outline. New styles do not target the other `.workshop-submit` controls.

## Files changed

- `frontend/src/experience/workshop/AuthSubmitButton.jsx` (renamed from `WelcomeAuthButton.jsx`).
- `frontend/src/experience/workshop/auth-submit-button.css` (renamed from `welcome-auth-button.css`).
- `frontend/src/experience/access181/AccessScreen181.jsx`: import and submit JSX only; existing handlers remain intact.
- `frontend/src/experience/workshop/WorkshopShell.jsx`: remove misplaced header instances and their focus/target plumbing; restore plain Enter.
- `frontend/src/experience/workshop/workshop.css`: remove header-pair layout; restore Enter styles.
- `frontend/src/experience/workshop/LICENSE.uiverse.md`: update adaptation description; preserve license.
- `tests/browser/welcome-auth-buttons.mjs`: actual form-submit acceptance replaces header-CTA assertions.
- Restore original Enter selectors in `tests/browser/workshop-native-flow.mjs`, `workshop-auth.mjs`, `workshop-live-auth.mjs`, `welcome-liquidether.mjs`, `shop-build-completion.mjs`.
- This report and a superseded-placement notice in `docs/DTH_WELCOME_UIVERSE_AUTH_BUTTONS_20261130.md`.

No dependency, backend, credentials, database, catalog or asset change. Existing branch/local work is preserved; no commit, push or reset.

## Verification

- Auth/native-scroll/fluid logic: **78/78 PASS** with `node --test tests/workshop-navigation.test.mjs tests/login181.test.mjs tests/liquid-ether-policy.test.mjs`.
- Frontend build: **PASS**, Vite 6.4.3, 993 modules, 7.24s.
- Syntax checks of the five restored legacy browser selectors: **PASS**. Those complete legacy suites are not claimed as rerun in this scoped correction.
- Source review: no API/click submission path in the component; the original synchronous parent lock remains authoritative. No stale Welcome CTA imports/selectors remain in app source.

Actual Chrome acceptance with isolated API fixtures: **PASS**.

| Check | Result |
| --- | --- |
| Placement | Welcome has no Uiverse header controls; one Uiverse `type="submit"` is inside the single active auth form, below its fields. Auth headings/mode controls remain unchanged. |
| Validation | Invalid/missing fields and registration confirmation mismatch produce **0 auth POSTs** and retain field errors/focus. |
| Sign in submission | Button click **1 POST**; Enter from the password input **1 POST**. Existing email/password payload and login endpoint verified. |
| Register submission | Button click **1 POST**; Enter from confirmation input **1 POST**. Existing email/password payload and registration endpoint verified. |
| Pending/duplicate input | Both modes retain their pending label, disabled fields/button and busy state. Repeated mouse/Enter and forced `form.requestSubmit()` attempts while held still produce only the original **1 POST**. |
| API rejection | Existing error appears and controls are re-enabled after the controlled rejected response. |
| Successful response | Controlled login-click and register-Enter responses each produce one POST and reach the existing `/account?view=orders` return intent/session. This is fixture success, not production account creation. |
| Layout/input | Desktop 1440×900 and emulated-touch 390×844: no horizontal overflow, full-width button fits, native mode navigation/scroll reversal and visible keyboard focus pass. |
| Effect/coverage | Source radius/label/arrow/timing and 0.95 held-pointer scale pass. Desktop button is 438×64px; the expanded circle is 494×494px and covers its whole diagonal. All sampled interior edges are exact Hyper Blue; white text/arrows remain legible. |
| Reduced motion | Both modes remove transition travel/press scaling and retain usable controls/blue coverage. |

Browser evidence is stored separately from the earlier header-button result at:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/welcome-auth-submit-20261130/`

Actual browser checks use isolated API responses, including controlled delayed/rejected/successful auth responses. They must not be interpreted as real account creation or a production authentication certification. Physical mobile hardware/trackpad and GPU FPS are not claimed.

Full-resolution captures include `welcome-desktop.png`, `signin-desktop.png`, `register-desktop.png`, their 390px mobile counterparts, hover/pressed/focus, pending and rejection states. Parent review confirms the corrected positions and readable desktop/mobile layouts. `results.json` records request counts, geometry and computed animation states. No real backend/auth/database writes, Meshy calls or GLB requests occur in this acceptance setup.

The three-panel summaries are `auth-submit-placement-desktop.png` and `auth-submit-placement-mobile-390.png`; full-resolution originals remain beside them. All six browser groups (desktop/mobile/reduced/requests/success/states) finish with exit 0, zero JavaScript errors/unexpected endpoints/non-auth writes/GLB requests. Browser and temporary Vite servers are closed. Checked source hashes are retained in `source-hashes.json`. Scoped whitespace check passes; the reported LF→CRLF warning reflects the repository's Windows line-ending policy.
