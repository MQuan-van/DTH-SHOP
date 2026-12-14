---
version: 1
slug: "demos-account-a-20261204-accounta-jsx"
primary_target: "demos/account-a-20261204/AccountA.jsx"
related_targets: ["demos/account-a-20261204/account-a.css"]
---

# Account A — development-only direction contract

Status: interactive design review only. The user selected direction A; approval to replace `/account` is still pending. Mode: Operate. Fixture data must never reach customer APIs.

## Direction contract

**THESIS:** One labelled task navigation and one principal work stage. The same NVX moves aside for work; no repeated centre-bike/right-panel composition.

**OWN-WORLD:** Near-black navy, DTH Hyper Blue, cool white text, open surfaces with restrained separators. A rider reviews their vehicle and orders on a desktop at home or on a narrow phone; dark surrounds isolate the real vehicle while readable forms remain quiet.

**STORY:** Preview/save/default a vehicle, edit a demo profile, review orders/payment facts, send a local test message, then return with context and drafts intact.

**FIRST VIEWPORT:** DTH and a clear demo disclosure above a labelled Garage/Profile/Orders/Messages navigation. Garage has the vehicle title/chooser at left, an original NVX GLB large and off-centre toward the right, explicit save/default actions below. No statistic cards. Work views use the main width; the same model parks small above their workspace. Mobile reflows rather than shrinking this composition.

**FORM:** seed: none (pinned). User: “Tôi chọn hướng A — một không gian Account với thanh điều hướng có nhãn và một vùng làm việc chính.” Palette and first-surface mechanism are specified in the attached brief. Code-led Operate demo; no additional concept tournament.

**MOTION:** Signature is a continuous shared-vehicle retreat/return, 700ms initially, interruptible; task content 260ms. Only CSS owns outer composition, R3F owns camera/rendering. CSS blue fields drift gently in Garage and settle while working; typing/hidden/reduced-motion suspend ambient work. No wheel interception.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundary

Reuse the existing isolated R3F VehicleScene and original local V2/V3 GLBs unchanged. V1 missing asset remains explicit. New state/localStorage namespace only, no API or auth import. Profile save and messages are labelled fixture actions. Payments are immutable order-derived demo facts. Documentation of the built proposal belongs inside this demo, not frontend/DESIGN.md.
