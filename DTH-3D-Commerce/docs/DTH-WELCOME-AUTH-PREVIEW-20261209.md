# Welcome / Account access — isolated preview

> Visual revision after user feedback: [Welcome/Auth — depth and continuous form transition](DTH-WELCOME-AUTH-DEPTH-20261209.md). The evidence below describes the earlier version; use the revision report for the current preview.

09 December 2026. **Design review only; the live Welcome/Auth skin and controller have not been replaced.** Desktop/laptop: 1366×768 and 1920×1080.

## Open and review

Use the normal frontend dev server (reuse an existing instance on 5173):

```powershell
npm run dev --workspace frontend -- --host 127.0.0.1
```

Preview: <http://127.0.0.1:5173/welcome-auth-preview.html>

Optional existing validated return destination, useful only after a real successful test login:
<http://127.0.0.1:5173/welcome-auth-preview.html?return=%2Faccount%3Fview%3Dorders>

The preview starts at Welcome independently of the live welcome-entry sessionStorage flag. Scroll down to Sign in, use a fresh deliberate gesture to continue to Create account, and scroll back in the reverse order. Enter, the left mode controls and Back to Welcome retarget the same director. Use a test account. The preview's environment note states whether the configured authentication API is available; Retry connection bootstraps the existing session/CSRF API again. API failure does not disable Welcome motion or fabricate authentication success.

Review composition, input feel and the transitions directly at the preview URL; still images cannot certify the feel of a physical mouse/trackpad.

## What the current source actually does

The active live path is `StoreApp` → `AccessBoundary181` → `AccessScreen181` → `WorkshopShell`. Older Access243/245 surfaces are not the active entry.

The original shell reads native **document** `window.scrollY`, feeds `workshopScrollState()` and seeks one paused GSAP timeline. It has no Lenis, ScrollTrigger or wheel interception. Its existing order is title rise at intro0–0.35, split at0.35–0.95, Auth reveal at0.80–1. Original distances are intro=max(640,1.35H), hold=max(180,0.4H), transition=max(360,0.8H). It seeks raw scroll directly, so it has no authored settling tail. Its hold/hysteresis prevents boundary jitter but does not bound one inertia burst to a single section. Mode changes are not gated by focused inputs. The original form stage has a500px minimum height and170ms/4px entrance.

Those are source observations, not claims that every device produced the same symptom.

## New preview controller

The isolated preview has a native overflow scroller with its own scrollbar, a track and a sticky viewport. It never locks body/window scroll. Native `scrollTop` is the sole target; one displayed scalar follows it. That scalar drives the same ordered title timeline, active phase/mode and heading emphasis. No browser smooth-scroll tween, Lenis or second smoothing layer is added.

| Setting | Implemented value |
|---|---|
| Existing geometry multiplier | **1.28** (+28%) for intro, hold and transition |
| Exponential follow time constant | **120ms** |
| Settle threshold | **3px**; snaps the final imperceptible gap and stops the frame loop |
| Starting tail | Approximately0.5–0.8s for normal/section-sized stable targets, tested mathematically and through browser state measurements |
| Wheel gesture quiet classification | **280ms**, only to identify a fresh gesture; it does not delay movement or queue an animation |
| Form entrance | **380ms**,12px and opacity, interruptible by replacing the active keyed form |
| Reduced motion | Direct progress updates; UI entrance/hover transitions disabled |

At768px height: Sign in1327px, hold393px, transition787px, Create account2507px. At1080px: Sign in1866px, hold553px, transition1106px, Create account3525px.

A wheel burst is bounded at the next semantic section, so one continuing inertia sequence cannot skip Sign in. Reversal or an explicit button immediately changes the destination from the currently displayed position. Typing/focus discards residual motion. The form's own native scrolling has priority. Keyboard/scrollbar navigation is intentional and releases the wheel latch; Ctrl/Meta/Alt+wheel is left alone. The open access-help dialog gates background progress while retaining its own native scroll. Listeners, observers, frames and scoped GSAP context clean up on unmount/StrictMode replay.

## Preview design and reuse

Confirmed brief: dark graphite/navy, Hyper Blue, Sign in/Create account modes at left and a single active form at right, no bike photo or model. The proposed skin uses a content-height440–520px panel,28–32px padding, two cut decorative corners,54px inputs,20–22px field spacing and a compact mode heading. Focus outlines and hit areas are not clipped. The existing Hyper Blue gradient renderer is reused without shader changes; forms do not move with the pointer.

The original Uiverse submit component is imported intact, including its source/license comments. Overrides stay scoped to the preview. There is one active keyed form; email/password drafts stay in React memory and password visibility resets on mode changes.

One small shared-source seam extracts `AccessScreen181View` from the existing component. The default export still calls `useStore()` and renders that view with the default `WorkshopShell`, preserving the live UI and handler behavior. The preview supplies its isolated shell and a minimal presentation context; it does **not** mount StoreProvider's cart/vehicle persistence, support stream or catalog effects.

The submit body, `authenticate`, `validateRegistration`,12–128-character rule, confirmation check, loading lock, serial/mounted/identity guards and API error handling remain the existing implementation. Initial `currentUser()` obtains real CSRF/session state. On verified success the standalone preview loads `accessDestination()` through `location.assign`; the normal application rechecks its actual cookie. No fixture user is published into the live store and no success timer owns navigation. No password is stored in localStorage/sessionStorage or logged.

## Validation and evidence

```powershell
node --test tests/welcome-auth-progress-preview.test.mjs tests/workshop-navigation.test.mjs tests/login181.test.mjs
node tests/browser/welcome-auth-preview-20261209.mjs
npm run build --workspace frontend
npm run build --workspace frontend -- --config vite.welcome-auth-preview.config.mjs
```

The browser runner uses the current backend/auth code and a disposable MongoDB on OS-assigned ports. Browser-only request forwarding sends its `/api/shop` traffic to that private API. It does not write to the existing API5000, Atlas, catalog or recovery state. Delayed/network-failure transport cases are labelled separately from actual successful backend registration/login. Owned browser/API/Mongo resources are closed in `finally`.

Evidence lives at `artifacts/welcome-auth-preview-20261209/`. Final acceptance results are appended after the frozen-code run. Physical trackpad feel and OS password-manager UI must not be inferred from automation or autocomplete attributes; native browser zoom must be distinguished from a smaller-window resilience check.

### Final frozen-code acceptance

| Check | Result |
|---|---|
| Existing access/return guards and native geometry + new controller math | **84/84 PASS**:75 existing checks and9 preview controller checks |
| Main frontend build | **PASS**; the new preview skin/controller are not imported by the live route |
| Separate preview build | **PASS**, existing local fonts and lazy existing background; no dependency changes |
| Real Chrome at1366×768 and1920×1080 | **28/28 PASS**,0 failures,0 uncaught JavaScript errors |
| Idle background | Existing Hyper Blue Canvas changes pixels while pointer is idle; one preview Canvas |
| Forward/reverse motion | Immediate response, bounded settling, one inertia-like burst stops at Sign in, rapid explicit mode changes retarget correctly, Back returns to Welcome |
| Keyboard/native scrolling | Tab/Shift+Tab, native End/Home/PageDown with a recent wheel latch, nested form scrolling and submit reachability PASS |
| Form focus/data | Only one active keyed form, input focus survives residual motion, drafts preserved in memory, visibility toggle keeps field position, email/current-password/new-password attributes correct |
| Validation/loading/errors | Invalid email,12–128-character password policy and confirmation mismatch are handled by the original validation with no request. One request for repeated Enter/click while pending. Actual rejected login is distinct from browser-only delayed/network-failure transport fixtures |
| Access help | Opening during motion freezes displayed offset/target; wheel does not advance the background; Escape/Close returns focus |
| Initial backend unavailable | Browser-only bootstrap failure leaves Welcome and mode navigation usable; Retry reconnects to the actual isolated API and obtains CSRF/session state |
| Actual authentication | **Registration201, fresh-context login200**; same test account verified by actual `auth/me`, real session cookie and validated `/account?view=orders` destination. Current backend/auth code + private Mongo, no simulated successful response |
| API loss/reduced motion | Visible connection error with draft retained; reduced motion switches forms without running UI animations |
| Smaller laptop space |1093×614: registration submit remains reachable through its native scroll area |
| Cleanup/data isolation | Chrome and owned API/Mongo closed; test ports57351/57353 have no listeners. Existing API5000 PID21460 remained unchanged. No current catalog, cart, garage, recovery state, Atlas or provider writes |
| Manual Impeccable source detection | Completed once on the preview folder, **0 findings**; this is not a physical-input or visual-quality certification |

The browser runner sends successful-auth requests to a disposable API on an OS-assigned port through browser-only forwarding. The visible preview URL normally uses the frontend's configured authentication API; the test forwarding adapter is not shipped into the page. The delayed-response and disconnected-network cases are clearly marked transport fixtures. No test password or request body is retained in the report/media.

Not run: physical trackpad inertia/feel, OS password-manager autofill UI, and native browser-toolbar zoom. The code leaves Ctrl/Meta/Alt+wheel alone; the smaller-window check is not represented as native zoom proof. No mobile or render-FPS certification. The video is31.16seconds, VP8 at25fps encoding, not a measured render frame rate. After successful auth, destination URL and session were verified; the Account page's full content was still opening when captured and is **not** certified by this Auth-only task.

Source-based gaps addressed in the preview: direct raw-scroll seeking, missing wheel-burst boundary protection, residual progress during typing, the fixed500px form space,170ms/4px form entrance, native-key intent conflicting with a recent wheel latch, and the Help modal lacking a background progress gate. No root cause is inferred from a single device's feel; final input feel remains subject to review at the interactive URL.

Machine evidence: [browser report](../artifacts/welcome-auth-preview-20261209/browser-report.json), [interaction video](../artifacts/welcome-auth-preview-20261209/welcome-auth-interactions.webm).

| State |1366×768 |1920×1080 |
|---|---|---|
| Welcome |[View](../artifacts/welcome-auth-preview-20261209/1366x768-welcome.png) |[View](../artifacts/welcome-auth-preview-20261209/1920x1080-welcome.png) |
| Sign in |[Form](../artifacts/welcome-auth-preview-20261209/1366x768-signin.png), [focus](../artifacts/welcome-auth-preview-20261209/1366x768-signin-focus.png), [error](../artifacts/welcome-auth-preview-20261209/1366x768-signin-error.png) |[Form](../artifacts/welcome-auth-preview-20261209/1920x1080-signin.png), [focus](../artifacts/welcome-auth-preview-20261209/1920x1080-signin-focus.png) |
| Create account |[Form](../artifacts/welcome-auth-preview-20261209/1366x768-register.png), [focus](../artifacts/welcome-auth-preview-20261209/1366x768-register-focus.png), [error](../artifacts/welcome-auth-preview-20261209/1366x768-register-error.png) |[Form](../artifacts/welcome-auth-preview-20261209/1920x1080-register.png), [focus](../artifacts/welcome-auth-preview-20261209/1920x1080-register-focus.png), [error](../artifacts/welcome-auth-preview-20261209/1920x1080-register-error.png) |

To review: open the URL, scroll slowly into Sign in, stop, reverse midway, then try a faster burst. Click both left labels while moving, type in a field and observe that it stays stable. Open/close Help. Try invalid values, Enter and password visibility. Do not enter a real password into a mocked test environment; the automated runner creates its own disposable account. Integration into the main Welcome/Auth remains awaiting explicit user approval.

## Files and integration gate

- `frontend/welcome-auth-preview.html`, `frontend/src/experience/welcomeAuthPreview/main.jsx`: standalone entry.
- `WelcomeAuthPreview.jsx`: real CSRF bootstrap, isolated presentation context and verified destination handling.
- `WelcomeAuthPreviewShell.jsx`, `welcome-auth-preview.css`: preview composition, existing gradient and scoped typography/form skin.
- `useWelcomeAuthProgress.js`, `welcomeAuthProgress.logic.mjs`: isolated director, native input and cleanup.
- `frontend/src/experience/access181/AccessScreen181.jsx`: default-preserving view extraction; existing handler body retained.
- `frontend/vite.welcome-auth-preview.config.mjs`: separate build, no change to the normal dev/proxy configuration.
- `tests/welcome-auth-progress-preview.test.mjs`, `tests/browser/welcome-auth-preview-20261209.mjs`: targeted validation.

No dependency changes. Studio and other pages are outside this design task. Review the runnable preview before requesting live integration. Approval does not imply publish, commit or deployment authorization.
