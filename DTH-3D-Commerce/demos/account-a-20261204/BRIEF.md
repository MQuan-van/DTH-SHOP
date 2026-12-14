# Account A — development-only direction contract

Status: interactive design review only. The user selected direction A; approval to replace `/account` is still pending. Mode: Operate. Fixture data must never reach customer APIs.

## Direction contract

**THESIS:** One labelled task navigation and one principal work stage. The same NVX moves aside for work; no repeated centre-bike/right-panel composition.

**OWN-WORLD:** Near-black navy, DTH Hyper Blue, cool white text, open surfaces with restrained separators. A rider reviews their vehicle and orders on a desktop at home or on a narrow phone; dark surrounds isolate the real vehicle while readable forms remain quiet.

**STORY:** Preview/save/default a vehicle, edit a demo profile, review orders/payment facts, send a local test message, then return with context and drafts intact.

**FIRST VIEWPORT:** DTH and a clear demo disclosure above a labelled Garage/Profile/Orders/Messages navigation. Garage has the vehicle title/chooser at left, an original NVX GLB large and off-centre toward the right, explicit save/default actions below. No statistic cards. Work views use the principal task region with the same vehicle visibly secondary at the right on desktop. Mobile prioritizes full-width content rather than retaining a miniature vehicle.

**FORM:** seed: none (pinned). User: “Tôi chọn hướng A — một không gian Account với thanh điều hướng có nhãn và một vùng làm việc chính.” Palette and first-surface mechanism are specified in the attached brief. Code-led Operate demo; no additional concept tournament.

**MOTION:** Signature is a continuous shared-vehicle retreat/return: 640ms out, 540ms back, power2.out. Garage/task content hands off after a 140ms exit, then enters in 300ms/260ms while the vehicle still moves. Work tabs use a 90ms exit then 220ms entry: never paint two forms together. GSAP owns outer composition via one interruptible progress; R3F owns camera/rendering. Garage camera is captured once on exit and restored exactly. CSS blue fields drift gently in Garage and settle while working; typing/hidden/reduced-motion suspend ambient work. No wheel interception.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundary

The demo-owned VehicleScene is an isolated copy of the existing R3F foundation with camera continuity added; the original local V2/V3 GLBs remain unchanged. V1 missing asset remains explicit. New state/localStorage namespace only, no API or auth import. Profile save and messages are labelled fixture actions. Payments are immutable order-derived demo facts. Documentation of the built proposal belongs inside this demo, not frontend/DESIGN.md.

## Motion refinement — user review still pending

The user has not approved pop-in/pop-out quality. This pass preserves the existing demo features and palette. Its focal interaction is Garage ↔ Profile, with a clearly visible secondary vehicle on desktop, overlapping sharp content, a purposeful exit and exact return to the real Garage camera/target/zoom captured only when leaving Garage. Profile/Orders/Messages share one stable vehicle/workspace composition. Order detail is a separate row-to-heading transition; Back restores row focus and list scroll. Demo controls has a short anchored entry/exit and Escape/focus return.

Latest intent wins: persistent views, immediate navigation acknowledgement, outgoing inertness, epoch-guarded completions and interrupted movement from the currently displayed progress. GSAP owns the outer vehicle composition and content presence; R3F owns camera/rendering. No second rendering loop or form scaling. Mobile prioritizes the full-width task and lets the same mounted vehicle recede out of sight; reduced motion removes large spatial moves. Normal-speed before/after A/B clips, exact camera return, drafts, mobile visible-area emulation and reduced-motion evidence are required before handoff.
