---
name: DTH Account A — isolated proposal
description: Unapproved interactive Account proposal with a shared NVX stage and local sample state.
colors:
  hyper-blue: "#2457ff"
  hyper-blue-hover: "#416dff"
  night: "#030611"
  field: "#0b1224"
  secondary-surface: "#0c1630"
  ink: "#f3f6ff"
  muted: "#acb9d7"
  line: "#7584a333"
  field-line: "#7388b44d"
  focus: "#8eaeff"
  error: "#ffbfb6"
  error-line: "#ef9c97"
  vehicle-state-surface: "#1825488c"
  vehicle-state-line: "#7895d442"
  vehicle-state-ink: "#dce6ff"
  admin-message: "#131e36"
  customer-message: "#183eaa"
  build-surface: "#0a1020"
typography:
  display:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(32px, 3.8vw, 58px)"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  vehicle-title:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(44px, 5.4vw, 78px)"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  input:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  action:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 550
    lineHeight: 1.4
  workspace-order-name:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.5
  workspace-compact-status:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "10px"
    fontWeight: 400
    lineHeight: 1.5
  workspace-receipt-title:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "29px"
    fontWeight: 500
    lineHeight: 1.5
  workspace-conversation-heading:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.5
  workspace-receipt-title-mobile:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "27px"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  control: "8px"
  vehicle-state: "5px"
  segment: "9px"
  segment-option: "6px"
  disclosure: "10px"
  message: "12px"
spacing:
  compact: "8px"
  control-gap: "10px"
  standard: "12px"
  inset: "16px"
  action-block: "18px"
  group: "20px"
  section: "24px"
  form-row: "28px"
  form-column: "30px"
  work-intro: "40px"
components:
  button-primary:
    backgroundColor: "{colors.hyper-blue}"
    textColor: "white"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "12px 18px"
  button-primary-hover:
    backgroundColor: "{colors.hyper-blue-hover}"
  button-secondary:
    backgroundColor: "{colors.secondary-surface}"
    textColor: "#e2eaff"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "12px 18px"
  button-secondary-hover:
    backgroundColor: "#192846"
  input-profile:
    backgroundColor: "{colors.field}"
    textColor: "white"
    typography: "{typography.input}"
    rounded: "{rounded.control}"
    padding: "14px 16px"
  chip-vehicle-state:
    backgroundColor: "{colors.vehicle-state-surface}"
    textColor: "{colors.vehicle-state-ink}"
    rounded: "{rounded.vehicle-state}"
    padding: "4px 9px"
  card-saved-builds:
    backgroundColor: "{colors.build-surface}"
    rounded: "{rounded.disclosure}"
    padding: "16px"
  navigation-item:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    padding: "8px 0 12px"
  navigation-item-current:
    textColor: "white"
  button-text:
    backgroundColor: "transparent"
    textColor: "#c8d7ff"
    rounded: "{rounded.control}"
    padding: "6px 0"
  vehicle-chooser:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "11px 16px"
  order-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    padding: "19px 2px"
  message-admin:
    backgroundColor: "{colors.admin-message}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "14px 17px"
---

# Design System: DTH Account A — isolated proposal

## Overview

**Creative North Star: "Private Garage"**

**Status: unapproved interactive proposal, pending user review.** This file describes the implemented demo in this directory. Direction A was selected for an isolated build; neither this document nor that selection approves integration into `/account`, publication, a commit, or a deployment. The live Account design remains unapproved.

The built world uses near-black navy, Hyper Blue and cool white. Open space gives the original NVX visual weight, while one labelled navigation and one principal work stage make Profile, Orders and Messages usable. The vehicle sits off-centre in Garage and moves into a substantial secondary position on the right for desktop data tasks. Mobile gives tasks the full width and fades the same mounted Canvas out of view. This arrangement is specific to the Account A proposal, not a system rule for every DTH page.

The source of truth is `account-a.css`, the scoped motion overrides in `account-motion.css`, `AccountA.jsx` and `useAccountMotion.js`, with the chosen direction in `BRIEF.md` and product boundaries in `../../frontend/PRODUCT.md`. `VehicleScene.jsx` owns the isolated R3F scene/camera lifecycle. State is explicitly fixture state, saved only under the demo's browser-storage namespace. Profile fields and sample messages do not establish production API capabilities. Payments are read-only sample facts derived from fixture orders.

**Key Characteristics:**

- Near-black surrounds, one vivid blue action color, restrained separators.
- Labelled Garage / Profile / Orders / Messages navigation and one main work stage.
- One persistent R3F Canvas using existing original NVX assets.
- Readable task surfaces, explicit fixture disclosure, reversible demo actions.
- Continuous vehicle retreat/return with reduced-motion and input gates.

## Colors

The palette separates bright interactive blue from quiet navy surfaces and cool white content. Frontmatter values are extracted from the current CSS; they are proposal tokens confined to this demo.

### Primary

- **Hyper Blue:** primary actions, selected navigation underline, browser text selection and demo-control checkboxes. The brighter hover token distinguishes hover on the primary action.
- **Focus Blue:** the visible keyboard outline shared by buttons, links, inputs, textareas and focusable scroll regions.

### Neutral

- **Night:** the application surround and stage background.
- **Field** and **Secondary Surface:** form-field and secondary-action fills that remain distinct from the surround.
- **Ink** and **Muted:** primary content and supporting context. Essential states also have text labels; blue alone does not encode them.
- **Line** and **Field Line:** translucent separators and input boundaries. Their alpha values are preserved from source.
- **Vehicle State Surface / Line / Ink:** the compact saved/default state labels.
- **Admin Message** and **Customer Message:** the different conversation bubble surfaces, paired with visible sender labels.
- **Build Surface:** the expanded Saved builds disclosure.

Error text and invalid-field borders use the two warm error tokens. These are feedback colors, not an additional decorative accent.

**The Explicit State Rule.** Preview, saved vehicle and default vehicle keep separate labels and actions. Color never collapses them into one state.

## Typography

**Display and Body Font:** locally hosted variable Manrope covers weights `400–700`, with Segoe UI, Arial and a generic sans-serif fallback. The two Latin/Latin Extended WOFF2 subsets live in `assets/fonts/`; CSS uses `font-display:swap` and local URLs. `assets/fonts/SOURCE.md` records source provenance and `OFL.txt` carries the license. Successful file delivery and a source declaration are distinct from checking the loaded face in a browser.

**Character:** medium-weight, tightly tracked headings contrast with regular task text. Vehicle identity receives the largest type; monetary totals use tabular numerals. Text stays in sentence case and controls use written labels.

### Hierarchy

- **Display:** the frontmatter display role names each section. Mobile overrides it to `37px`; the programmatically focused heading has its own outline removed, while interactive elements retain the shared focus treatment.
- **Vehicle title:** the frontmatter vehicle-title role names the previewed NVX. Mobile uses `42px`; the short-desktop and intermediate-width rules use `60px` and `55px` respectively.
- **Title:** the frontmatter title role is the Profile introduction; mobile uses `20px`. Scoped receipt titles use the `29px` workspace-receipt-title role, reduced to `27px` on mobile. Conversation headings use the `18px` workspace-conversation-heading role.
- **Body:** the body role appears in desktop conversation bubbles; mobile bubbles use `13px`. Scoped order item names use the `15px` workspace-order-name role at weight `500`, reducing to `14px` on mobile.
- **Input:** profile fields retain the input role across widths. The mobile composer also uses it.
- **Label / Action:** frontmatter roles define ordinary form labels and desktop primary/secondary action text. Main navigation uses `15px` desktop and `14px` mobile.

Supporting metadata is smaller in the implementation, including some mobile labels at `9–12px`. This is a recorded local condition, not a reusable minimum type size or an accessibility certification.

The five motion-pass detector advisories at `15px`, `10px`, `29px`, `18px` and `27px` are the source-matched compact workspace roles above: order identity, short receipt status, desktop/mobile receipt titles and conversation heading. They are deliberate overrides in `account-motion.css`, confined to this proposal rather than a new global type ramp. No detector ignore or font change is implied by recording them.

## Layout

Desktop is a viewport workspace: `100svh` high, a default minimum height of `700px`, and internal scroll regions for long task content. The header is `88px` high with `4.5vw` horizontal padding. Navigation starts below it with a `34px` gap. Main content uses `7vw` side margins and a `44px` top margin; work views begin `100px` below the main area's top. Motion-pass workspaces use the left `min(65%,900px)` of that region so the desktop vehicle retains a meaningful secondary scale. Base Profile and Messages caps remain subordinate to that scoped width.

Garage places the vehicle stage at `top:19%; left:30%; width:68%; height:68%`. The title and vehicle chooser sit left; saved/default actions remain explicit below. Manufacturer remains in the vehicle heading's accessible label without a separate visible eyebrow. Expanded Saved builds is a disclosure rather than a statistics-card grid. The Profile introduction and its demo disclosure form a left-aligned block with an `8px` gap (`9px` mobile), clear of the retreating model. The Profile form has two columns with `28px` row and `30px` column gaps, with Name spanning both. Orders use full-width separator rows with a search field and Orders/Payments segment above.

At widths of `1700px` or greater, main side margins become `10vw`, and the stage uses `left:28%; width:65%`. From `761px` through `1000px`, main margins become `5vw`. The motion override adds a `761–1100px` task tier: order dates are hidden, the View label remains, the toolbar stacks and Profile fields use one column. Desktop heights at most `780px` use a `68px` header, a `620px` application minimum and tighter vertical composition.

At `760px` and below, the page flows vertically with native scrolling. Header and navigation use `22px` side margins; main content uses `24px`. Garage has a `285px` high, full-width scene at `top:276px`. Its content is a flex column ordered as vehicle title (`0`), model tools (`1`), vehicle chooser (`2`), saved/default actions (`3`) and Saved builds (`4`). Model tools participate in normal flow after a `270px` top margin; the chooser uses a `14px` top margin, no reserved top padding and three equal columns. Expanding Inspect controls increases the tools' height and moves the chooser and later controls down, preserving the same gap. Work tasks occupy the full width; their vehicle wrapper reaches scale `.42` and opacity `0`, remains mounted and is inert. Forms become one column, order rows become two columns, the separate date column is hidden, and long order history retains a bounded scroll region with a `58svh` maximum height. No wheel interception is implemented.

**The One Work Stage Rule.** The four navigation labels switch one principal workspace. Data tasks use its main width; they do not all open the same right-side drawer.

**The Mobile Tools Flow Rule.** Garage model tools remain in the mobile content flow. Explore and expanded Inspect share a `14px` gap before the chooser; additional controls push later content down.

## Elevation & Depth

Depth comes primarily from the actual 3D vehicle, a soft contact plane and subdued radial blue fields. Data workspaces remain open, with tonal surfaces and thin separators. Soft CSS shadows belong to primary actions, the expanded Saved builds disclosure and the demo-control popover; their exact values live in the sidecar. These are not hard offset shadows or a general card-elevation hierarchy.

The isolated `./VehicleScene.jsx` copies the established renderer foundation and loads the existing `models/nvx/nvx-v2.glb` and `models/nvx/nvx-v3.glb`. V1 has no asset and keeps an explicit unavailable state. The demo adds no GLB/material/geometry replacement. Existing wrapper normalization, lighting and contact shadow remain part of that scene. A single persistent R3F Canvas owns rendering/camera updates; GSAP owns only the outer composition and DOM presence. The older demo and production scene are not modified.

One GSAP progress value `0→1` drives the shared vehicle layout. Desktop transforms reach `xPercent:24`, `yPercent:-2`, scale `.62` with opacity `1`; mobile reaches `xPercent:24`, `y:-155px`, scale `.42` and opacity `0`. Opening starts from the current progress over a `640ms` base and closing uses a `540ms` base, both `power2.out`. Interrupted distance scales that base by `max(.35,sqrt(distance))`, and a negligible remaining distance completes immediately. The prior tween is killed without reverting its current pixels; no CSS composition transition competes with it.

Task content uses opacity and `y` only. Between Garage and a work view, outgoing content first clears over `140ms power2.in`; the work content then enters over `300ms power3.out` with `y:14→0`, or Garage content returns over `260ms power3.out`. These content handoffs still overlap the separate `640ms`/`540ms` vehicle motion. Work-to-work swaps keep the vehicle destination at progress `1`, clear the outgoing content over `90ms`, then reveal the incoming content over `220ms` (`310ms` total), without replaying the Garage retreat. Only one content surface paints at a time: a pending target stays hidden until the prior owner clears, so form text cannot ghost through another view. Forms are not scaled or blurred. A generation token invalidates stale completion callbacks; closing/pending views are inert and aria-hidden, while only the latest selected destination can finish open. Retargeting begins with the currently painted owner rather than exposing an abandoned pending target. Navigation is not locked by a timeout.

The actual Garage camera is captured only on departure, including asset identity, position, target, quaternion, up, zoom, FOV, Inspect mode and control limits. Work-to-work switches do not replace that snapshot. `workMode` parks the camera without the former Inspect-off reset; on return, validated same-asset snapshots drain obsolete controls velocity and restore exact values. Restored overview is held until an explicit viewer action, while a restored Inspect view remains manual. Asset replacement invalidates an old snapshot. CSS/GSAP never animate camera properties.

Receipt motion is a separate coherent handoff: the outgoing list/detail clears over `100ms power2.in`, then the incoming view enters over `220ms power3.out` (`320ms` total). The row-linked title uses that same `220ms` entrance, with its vertical offset derived from the selected row and bounded to `±60px`. Back retains list scroll and returns focus to that row; Close returns to Garage. The actual Demo controls popover enters over `200ms power3.out`, exits over `140ms power2.in`, supports Escape and restores focus to its trigger. These distinct interactions do not share a universal zoom effect.

Ambient fields retain their `24s` and `31s` drift and `1.4s` pointer settle; working, typing, hidden state and Still quiet them. System reduced motion makes large layout/content/detail/popover transitions immediate while retaining clear selected-state feedback. This describes motion ownership and implemented timing, not an FPS or physical-device certification.

## Shapes

Controls use the shared control radius. Navigation and order rows stay square and open, with state communicated through an underline or separator. Saved/default labels use the smaller vehicle-state radius; the Orders/Payments segment uses nested segment and segment-option radii. Expanded Saved builds and demo controls use gently rounded shells. Conversation bubbles have a small sender-side corner and otherwise use the message radius. No decorative directional-arrow button treatment is present.

## Components

### Buttons

Primary and secondary buttons share the action type, control radius and `12px 18px` padding. The primary uses Hyper Blue with white text and its hover token. Secondary controls use a navy fill, a translucent stroke and a brighter navy hover. Text actions are underlined and remain text-sized. The shared default button minimum height is `44px`; several compact secondary controls override it in the current demo and are not promoted as a universal touch-target rule. Disabled buttons have opacity `.43` and a not-allowed cursor. All interactive variants keep a `2px` focus outline with `4px` offset.

### Navigation

Garage / Profile / Orders / Messages are visible labels. The current button uses white text and a `2px` Hyper Blue underline. The unsaved Profile draft has a small labelled dot. The mobile row distributes the four labels across the available width rather than hiding them behind an icon menu. Section switches move programmatic focus to the main heading; Close returns to Garage.

Immediate selection feedback is separate from animated presence. Rapid section changes retarget from current progress and the final selection wins; old panels cannot reopen through a stale completion callback. A single painted content owner clears before the latest pending target is revealed. Persistent panel DOM retains drafts and list state, while inert/aria-hidden closing or pending content cannot continue receiving keyboard input.

### Vehicle chooser and state labels

The three vehicle buttons show written NVX version names and Saved / Default / Preview / No 3D asset context. The pressed vehicle has a blue-tinted fill and stronger border. Compact state labels distinguish the selected preview from saved/default status. Previewing does not change the saved default. Explore 3D exposes manual controls only for a ready original asset; missing/loading/error states leave garage actions available. On mobile, the chooser follows the model tools in flow with a `14px` gap in both Explore and Inspect, rather than reserving a fixed tools height. Saved/default actions and Saved builds follow it in that order. Desktop placement is unchanged.

### Inputs / Fields

Profile fields use the input-profile frontmatter role, Field Line border and at least `50px` height (`52px` mobile). Labels stay visible; errors attach to the field and are written below it. Invalid borders use Error Line. Search and the message composer share the field surface but have context-specific sizes. The composer remains resizeable vertically with a bounded maximum height. Failure messages preserve the draft and use real retry actions within the local demo.

### Orders and payment facts

Order history uses flat separator rows with identifiable part, vehicle, reference, total and written status. The motion-pass row uses `15px` identity text and a narrower four-column desktop grid, while mobile keeps its two-column `14px` identity treatment. Hover gives the row a subtle blue wash; keyboard focus uses the common outline. Search, empty history and no-match views are explicit. Payments is an Orders subview; detail repeats read-only sample order facts and a no-real-charge disclosure. Back retains the selected Orders/Payments context, scroll position and originating row focus. Opening a receipt uses the originating row's vertical relationship for the heading rather than replaying the Garage transition.

### Saved builds disclosure

The closed disclosure is compact text with the sample count. Opening reveals a bordered dark surface, two sample builds and Preview vehicle actions. On desktop it opens upward; on mobile it stays in flow. Its sample labels and editing limitation are part of this proposal's truth, not evidence of a production Saved Builds editor.

### Messages

Sender names supplement alignment and bubble color. The composer says Send test and discloses that no message reaches a real admin. Sending, failed and retry states are visible. Retrying uses the same client ID; this is a local interaction demonstration, not server acknowledgement.

### Evidence and asset provenance

The eight principal PNGs named `desktop-{garage,profile,payments,messages}.png` and `mobile-{garage,profile,payments,messages}.png` under `../../frontend/.impeccable/review/account-a-20261204/` are QA screenshots. Additional boundary/motion captures in that folder serve the same QA purpose. They are not shipping raster assets, approved comps or an image-generation deliverable. The proposal is a code-led Operate build. Vehicle GLBs pre-existed this demo and remain unchanged; no new raster asset ships with this directory.

The adjacent `acceptance.json` records desktop `1440×900` and emulated mobile `390×844` fixture interaction checks, original GLB draw observations and a maximum of one Canvas. Those observations do not certify production APIs, a physical mobile device, an opened software keyboard, FPS or screen-reader behavior. Documentation and source inspection do not replace the finish review.

## Do's and Don'ts

### Do:

- **Do** keep this proposed system confined to the isolated Account A demo until explicit design approval and an integration request.
- **Do** use one labelled Account navigation and one principal work stage in this proposal.
- **Do** keep preview, saved vehicle, default vehicle and shopping context distinct.
- **Do** retain the original per-version NVX assets, one Canvas, clear missing/error states and reduced-motion/input gates.
- **Do** disclose browser-local fixture saves, sample orders/payments and test messages at their points of use.
- **Do** preserve visible focus, written control labels, native scrolling and recoverable drafts.

### Don't:

- **Don't** copy these proposal tokens into production Account or infer integration, commit, publication or deployment approval.
- **Don't** substitute V2/V3 for missing V1, change original GLB materials/geometry, or fabricate physical fitting.
- **Don't** turn sample profile editing, simulated payment facts or local chat into claims about live APIs.
- **Don't** replace this chosen composition with a statistics-card dashboard or repeated centred-vehicle/right-panel treatment.
- **Don't** add decorative directional-arrow icons or effects that obstruct Account tasks.
- **Don't** treat QA screenshots, source assertions or build success as physical-device, FPS or production-runtime certification.
