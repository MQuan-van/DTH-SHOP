# Account A verification — 2026-12-04

> Historical first-demo pass. The later motion refinement is reported in `MOTION_20261204.md`; its current GSAP timings, camera tests and natural A/B video evidence supersede the earlier CSS-motion figures below. This history is retained rather than rewritten as new evidence.

## Measured results

- State + existing scene math/lifecycle tests: **17/17 PASS** (8 new demo state tests and 9 existing reusable scene tests).
- Isolated demo frontend build: **PASS**. Existing 3D libraries produce a 1.32 MB minified entry/chunk warning; no limit was raised or library upgraded.
- Main frontend production build: **PASS**, 1007 modules transformed. This is regression build evidence, not production interaction/GLB certification.
- Browser acceptance: **4/4 PASS** (desktop 1440×900, mobile 390×844, recording, natural-time Profile boundary). Actual V3/V2 WebGL draws, V1 missing, one Canvas, no tab-switch GLB reload, no detached draws, separate Garage states, Profile validation/draft/cancel/save/failure, Orders long/search/empty/receipt/Back/payment facts, local Messages draft/send/failure/same-ID retry, rapid tabs/Close, reload and sampled keyboard controls. Manrope is confirmed loaded from local WOFF2 requests.
- Final browser cases record **0 JavaScript errors, API calls, external requests or network writes**. Sample state persists only in the separate localStorage namespace. The tests close their browsers/contexts.
- Desktop Saved builds control is within the viewport and opens. Every mobile working view keeps the transformed vehicle host clear of Close. No horizontal overflow in the sampled cases.
- Manual Impeccable detector once on AccountA.jsx/account-a.css before the finish-review correction batch: exit 0, **[]**. Per the playbook it was not rerun after that batch; the reviewer scores those fixes. This is a mechanical scan, not proof of visual quality or runtime correctness.
- Comparison with the prior init baseline: **476/476 frontend/src file hashes unchanged**. Source GLBs, auth, APIs and production data were not edited.

## Visual evidence

Eight valid final real-browser captures: `desktop/mobile-{garage,profile,payments,messages}.png` under `frontend/.impeccable/review/account-a-20261204/`.

The Impeccable first-viewport helper passed thesis/action fold and action-response checks at 1440×900 and 390×844. Its full-page PNG paint was invalid (duplicated header/partial model during capture). Those two invalid images were discarded; the final files above are fresh actual-browser captures after real model-ready checks. They must not be described as first-viewport-helper screenshots.

Native IAB additionally showed the real V3 at 1280×720/390×844, Profile and mobile framing. Explore 3D → Rotate right/Zoom in changed the camera position with camera owner `inspect` and one Canvas; Reset view/Done returned to overview. Its temporary viewport was reset and the preview tab retained as a deliverable. Native screenshots did not run a performance benchmark.

`motion/{normal,reduced,exit-normal,exit-reduced}/` has 9-frame filmstrips and reports. Normal focal movement measured **700 ms**, reduced **150 ms** of colour feedback with spatial transition removed. The capture tool originally could not reach rest because of the intentional idle background; final focal captures first used the demo's Still background and vehicle control. They do not measure the default idle loop, FPS or GPU performance. Their heuristic start-jump flags include intentional content visibility changes and require human review.

The motion reviewer requested corroboration of an early CLI paint discrepancy (Email full width / Phone absent despite two-column reported geometry). A fresh natural-time browser recording with in-browser samples at **23.0 ms** and **122.9 ms** found both fields visible at equal row positions in separate 435 px columns. No grid change or animation seeking was used. `profile-boundary.json` records exact timing. PNG names ending `000ms`/`120ms` name their intended sample points only: actual screenshot latency was 333/439 ms, so those PNGs do not establish early pixel timing. The video/geometry evidence and scoped motion verdict must be read with that limitation.

## Finish corrections

The initial finish review required delivered typography and removal of the standalone manufacturer eyebrow. The demo now self-hosts Manrope with its OFL license, uses an accessible full vehicle name without an extra above-heading line, and keeps the local-save disclosure left-aligned away from the model path. A resulting mobile Explore/chooser collision was corrected using natural flex flow: model tools, chooser, actions and Saved builds follow one another instead of depending on independent absolute offsets. Desktop composition is unchanged by that mobile correction.

## Doctor

Requested doctor ran for the selected frontend Account target. It reported unset global comp/code preference and absent optional automatic hook; no auto-repair or schema corruption. Operate screens remain code-led independently of that global preference. No unrelated global preference or hook wiring was changed; the final manual detector supplies the requested check. The new demo has a separate registered surface brief and proposal-only DESIGN documentation.

## Limits

Mobile is browser viewport/touch emulation, not a physical phone or physical software-keyboard test. No FPS/GPU benchmark, production account mutation, live Profile editing API, real payment or actual admin message was tested or implied. Network failure states are controlled fixtures. No fitted-part replacement is part of this demo.

## Review gates

Independent finish review and motion review are recorded beside the screenshots as REVIEW.md and MOTION_REVIEW.md. Their exact dispositions and scope remain authoritative. User design approval and later explicit integration into `/account` remain pending.

- Finish reviewer: **ship for the scored fixes** — delivered font, removed eyebrow, and corrected mobile Explore/chooser collision. This is a fix-list verdict, not a new whole-surface approval.
- Motion reviewer: **ship for the captured desktop Profile round trip**, normal and reduced. Natural first painted pixels and FPS are unverified; the reviewer did not decode WebM. See the boundary timing caveat above.
- Final mobile correction: 14 px tools-to-chooser gap in both normal and expanded Explore modes; primary action remains inside the 844 px viewport, rotate/zoom/reset/Done work, no sampled horizontal overflow.
- Documentation: DESIGN.md and .impeccable/design.json match the built proposal, including the final mobile flow. No production design standard or live Account integration is implied.
