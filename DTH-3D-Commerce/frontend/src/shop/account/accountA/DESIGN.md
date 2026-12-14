---
name: DTH Account A
description: API-backed Private Garage presentation scoped to the signed-in Account workspace.
colors:
  hyper-blue: "#2457ff"
  hyper-blue-hover: "#416dff"
  text-action: "#c8d7ff"
  caret: "#83aaff"
  vehicle-selected: "#1737a449"
  segment-selected: "#2147bf"
  night: "#030611"
  header-night: "#050916"
  field: "#0b1224"
  secondary-surface: "#0c1630"
  secondary-hover: "#192846"
  ink: "#f3f6ff"
  muted: "#acb9d7"
  line: "#7584a333"
  field-line: "#7388b44d"
  focus: "#8eaeff"
  feedback-error: "#ffbfb6"
  vehicle-state-surface: "#1825488c"
  vehicle-state-line: "#7895d442"
  vehicle-state-ink: "#dce6ff"
  support-message: "#131e36"
  customer-message: "#183eaa"
  supporting-control: "#132452"
  options-surface: "#101a31"
typography:
  display:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(32px, 3.8vw, 58px)"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  vehicle-title:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(44px, 5.4vw, 78px)"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  section-intro:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.02em"
  fact-value:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  action:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 550
    lineHeight: 1.4
  navigation:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  order-identity:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.5
  order-detail-title:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 500
  composer:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  inspect-control:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "12px"
    lineHeight: 1.5
  task-body:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  conversation-heading:
    fontFamily: "DTHAccountManrope, Segoe UI, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.5
  library-heading:
    fontSize: "22px"
  dialog-heading:
    fontFamily: "var(--one-font)"
    fontSize: "25px"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.04em"
rounded:
  control: "8px"
  vehicle-state: "5px"
  segment: "9px"
  segment-option: "6px"
  options-dialog: "12px"
spacing:
  compact: "8px"
  control-gap: "10px"
  standard: "12px"
  inset: "16px"
  action-block: "18px"
  group: "20px"
  section: "24px"
  dialog-inset: "28px"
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
    backgroundColor: "{colors.secondary-hover}"
  button-order-action:
    backgroundColor: "{colors.supporting-control}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "12px 18px"
  button-inspect:
    backgroundColor: "#13203a"
    textColor: "{colors.ink}"
    typography: "{typography.inspect-control}"
    rounded: "{rounded.control}"
    padding: "8px 10px"
  button-text:
    backgroundColor: "transparent"
    textColor: "{colors.text-action}"
    rounded: "{rounded.control}"
    padding: "6px 0"
  navigation-item:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.navigation}"
    padding: "8px 0 12px"
  navigation-item-current:
    textColor: "white"
  vehicle-chooser:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "11px 16px"
  vehicle-chooser-selected:
    backgroundColor: "{colors.vehicle-selected}"
  orders-segment-current:
    backgroundColor: "{colors.segment-selected}"
    textColor: "white"
    rounded: "{rounded.segment-option}"
  chip-vehicle-state:
    backgroundColor: "{colors.vehicle-state-surface}"
    textColor: "{colors.vehicle-state-ink}"
    rounded: "{rounded.vehicle-state}"
    padding: "4px 9px"
  input-order-search:
    backgroundColor: "{colors.field}"
    textColor: "white"
    rounded: "{rounded.control}"
    padding: "11px 15px"
  order-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    padding: "19px 2px"
  card-account-options:
    backgroundColor: "{colors.options-surface}"
    rounded: "{rounded.options-dialog}"
    padding: "20px"
  dialog:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.options-dialog}"
    padding: "28px"
---

# Design System: DTH Account A

## Overview

**Creative North Star: "Private Garage"**

This records the Account A presentation integrated into the main frontend on 2026-12-05. The user explicitly requested integration of the chosen demo direction into `/account`; that request does not approve the animation quality, a commit, publication or deployment. Source extraction is evidence of implementation, while runtime, GLB, mobile and motion acceptance are separate checks.

The visual world uses near-black navy, Hyper Blue and cool white. Manrope gives vehicle identity and written task labels a shared voice. Real vehicle depth and open separator-based work surfaces carry the composition, while existing account services remain authoritative. These rules apply to `src/shop/account/accountA/` and its scoped route adapter, not every DTH surface.

The source of truth is `account-a.css`, `account-motion.css` and `account-integrated.css`, sampled against `AccountIntegrated.jsx`, `useAccountMotion.js` and `VehicleScene.jsx`. The Account entry is lazy-loaded; its route adapter CSS is eager and uses stronger scoped selectors to keep its overrides authoritative when the foundation arrives. Frontend `PRODUCT.md` supplies product boundaries. No demo profile, order or chat fixture is a live capability.

The final source correction is confined to `account-integrated.css`, `AccountIntegrated.jsx`, `AccountPage.jsx` and `ChatThread.jsx`: scoped message text/status and the receipt action use the Account contrast roles, while an opt-in plain-action presentation removes decorative glyphs from Account chat controls without changing the default shared presentation or transport.

**Key Characteristics:**

- Near-black surround, vivid blue actions and cool-white content.
- Written navigation, explicit state labels and open work surfaces.
- One persistent R3F vehicle scene with original per-version assets.
- Existing API-backed account tasks with honest loading, empty and error states.
- Continuous composition changes with separate camera and DOM ownership.

## Colors

Hyper Blue distinguishes action and selection from quiet navy surfaces; cool white carries task content. The frontmatter preserves source alpha colors.

### Primary

- **Hyper Blue / Hyper Blue Hover:** primary actions, active navigation underline and text selection.
- **Focus:** visible keyboard outlines on the scoped Account controls.
- **Text Action / Caret:** quieter blue text links and input insertion feedback.
- **Vehicle Selected / Segment Selected:** distinct selected fills for version choice and Orders/Payments respectively.

### Neutral

- **Night / Header Night:** Account surround and route-scoped shared navigation.
- **Field / Secondary Surface / Secondary Hover:** inputs, secondary actions and their hover response.
- **Ink / Muted:** primary facts and supporting context.
- **Line / Field Line:** separators and input boundaries.
- **Vehicle State Surface / Line / Ink:** the saved/preview/default state labels.
- **Support Message / Customer Message:** the existing transport's sender-specific bubble fills.
- **Supporting Control:** attachment controls, dialog actions, the receipt's Explore parts action and receipt status surfaces.
- **Options Surface:** the account-options popover.

**Feedback Error** is reserved for failed operations and destructive-action text. It is not an extra decorative accent.

**The Explicit State Rule.** Preview, saved vehicle, saved default and shopping vehicle retain separate written facts and explicit actions.

## Typography

**Display and Body Font:** locally hosted Manrope, declared as `DTHAccountManrope`, with Segoe UI, Arial and sans-serif fallbacks. The two WOFF2 subsets declare weights `400–700` and `font-display:swap`; provenance and license remain in `assets/fonts/`. Source declaration alone does not prove loaded browser typography.

**Character:** medium-weight headings and tight tracking give the vehicle identity weight without ornamental typography. Task actions use sentence case; monetary totals use tabular numerals.

### Hierarchy

- **Display:** section headings use the display role; mobile overrides to `37px`.
- **Vehicle title:** the largest role, with `42px` mobile, `55px` intermediate-width and `54px` short-desktop overrides in the final cascade.
- **Section intro:** Profile's short introduction; mobile uses `20px`.
- **Fact value / Label:** read-only Profile facts use the value role against smaller muted definitions.
- **Action / Navigation:** written controls and section labels; navigation reduces to `14px` on mobile.
- **Order identity:** separator-row identity, reduced to `14px` on mobile. The reused receipt is scoped to the order-detail-title role, overriding the demo's older receipt size.
- **Composer:** the integrated ChatThread inherits Account Manrope; its textarea uses the composer size.
- **Inspect control / Task body / Conversation heading:** explicit compact model controls, regular task/ChatThread copy, and the support heading.
- **Library heading / Dialog heading:** existing Saved Builds and native Account dialog roles. The dialog retains the shared site's font variable and its existing weight/tracking; these are adapter-local roles, not a new global display family.

Small inherited metadata and disclosure text (`9–12px`) are recorded conditions, not a reusable minimum type size or a readability certification.

## Layout

Account uses the existing shared site navigation once. The route adapter applies its dark treatment only under Account attributes; the demo header is not mounted. The signed-in workspace fills `calc(100svh - var(--dth-one-header-height,88px))`, with a default `700px` minimum. Its account bar has `4.5vw` side padding and a `95px` minimum height; its labelled navigation has a `32px` gap.

Main content retains `7vw` side margins with an integrated `18px` top margin. Work views occupy the left `min(65%,900px)`; long content scrolls in its task region. Garage keeps its vehicle off-centre, with the stage at `left:30%; width:68%`, and an integrated `top:100px; height:calc(100% - 155px)`. Written vehicle actions and the chooser remain left of the principal model.

At `1700px` and above, main margins become `10vw` and the stage becomes `left:28%; width:65%`. The `761–1100px` task tier stacks the Orders toolbar and hides its separate date column. Short desktop heights at most `800px` tighten the integrated account bar and vertical layout and use a `650px` workspace minimum.

At `760px` and below, Account uses page flow and native scrolling. Account navigation uses `22px` side insets and main content `24px`. The full-width scene is `285px` high at `top:265px`; model tools stay in flow before the three-column chooser. The chooser follows the tools with a `14px` gap, and Inspect controls push later actions down. Tasks take the full width. Profile facts stack, Orders rows become two columns, and order history remains bounded by `58svh`. Messages has its own flex scroll/composer region. Saved Builds uses the existing library within a Garage subview, rather than the demo's fixture disclosure.

**The One Work Stage Rule.** Garage, Profile, Orders and Messages share one principal workspace; data tasks do not become repeated right-side drawers.

**The Mobile Tools Flow Rule.** Expanded model controls stay in normal flow before the chooser and vehicle actions.

## Elevation & Depth

Depth comes from the original vehicle, the scene's soft contact plane and subdued radial blue fields. Task surfaces use tonal contrast and thin separators. CSS shadows are selective: the primary action uses `0 7px 20px #0004`, and account options uses `0 16px 50px #0008`. These are not a general card-elevation scale.

`VehicleScene.jsx` uses one persistent R3F Canvas, established validation/decoder paths and the published model resolver. Per-version asset identity and authored orientation remain authoritative. Original material/geometry are retained; scene wrapper normalization, lighting and contact shadow are separate presentation operations. Missing V1 remains an explicit state. In a work view the renderer stays in demand mode for a one-shot load or resize frame, with no ambient or interactive continuation. Dialogs and hidden/offscreen views use the never frame mode. Startup and input gates remain in effect. This source behaviour is not a measured frame-count result.

**The One Owner Rule.** R3F owns rendering and camera updates; GSAP owns outer scene composition and DOM presence. No CSS composition transition competes with the active GSAP tween.

One GSAP progress value drives vehicle retreat and return: desktop ends at `xPercent:24; yPercent:-2; scale:.62; opacity:1`; mobile at `xPercent:24; y:-155px; scale:.42; opacity:0`. Opening uses a `640ms` base and closing `540ms`, both `power2.out`, scaled by the remaining distance. Interrupted tweens retain current pixels.

Garage/work handoffs clear content over `140ms`, then enter work over `300ms` or Garage over `260ms`. Work-to-work changes clear over `90ms` and enter over `220ms`, keeping the vehicle destination stable. Order list/detail uses `100ms` out plus `220ms` in; Back restores originating scroll and focus. Account options uses `200ms` in and `140ms` out. Only the latest transition generation may finish open; hidden/closing views are inert and aria-hidden. Forms are not scaled or blurred.

Garage departure captures the actual same-asset camera pose and control limits. Work switches do not overwrite that snapshot; returning restores it if valid. Resize and asset changes have separate scene rules. Reduced motion makes major presence/composition changes immediate. These source timings and ownership rules do not certify perceptual motion quality or FPS.

## Shapes

Controls use the shared gently curved control radius. Navigation and record rows are open and square; selected state is communicated by an underline or stroke. Vehicle-state labels use smaller corners, and the Orders/Payments segment nests two radii. Account options and existing account dialogs use the options-dialog radius. Saved Builds records stay flat with separators.

## Components

### Buttons

Primary and secondary actions share action typography, control corners and the recorded padding. The primary uses Hyper Blue and its hover token. Secondary actions use a navy surface, translucent stroke and brighter navy hover. Text actions remain underlined. Shared Account buttons default to a `44px` minimum height. Integrated Inspect controls explicitly retain that minimum with `12px` text and `8px 10px` padding on desktop and mobile. Other compact contexts retain their own source sizes. Disabled controls use opacity `.43`. The Account focus treatment is a `2px` outline with `4px` offset.

### Navigation

Garage / Profile / Orders / Messages remain written labels, with a white active label and `2px` blue underline. Saved Builds keeps Garage active while opening the library. Account options holds sign-out and role-correct admin access. The shared website navigation retains page and cart access.

### Vehicle chooser and state labels

Version-labelled buttons expose pressed state and written Preview / Saved / Default facts. Preview does not mutate default or shopping context. Save/remove/default actions reuse `useGarage`; only acknowledged service mutations are reported as success. Build and Shop links are explicit vehicle handoffs. Loading, unavailable and failed model states leave task actions available; Explore controls appear only for a ready real asset. If a previously drawn vehicle remains while a different version loads or fails, a written notice names it on the Field surface with warm `#ffcfbd` text. That local feedback treatment is not an additional general accent.

### Profile facts

The integrated Profile is a definition list with email, member-since, saved default and shopping vehicle. It explicitly states that editing is unavailable; the demo's editable name/phone/address form is not mounted. The existing delete-account dialog remains reachable through the lifecycle owner.

### Inputs / Fields

The Orders search is a visible working control with a written accessible label, field surface and boundary, and a separate Search button. The existing ChatThread owns its textarea, attachment, pending/failed send and retry state. No local sample send or fabricated acknowledgement is introduced.

### Orders and payment facts

Orders use separator rows, written identities/status and tabular totals. Search, pagination, loading, empty, no-match, error and retry remain part of the task. Detail reuses MemberArea's existing receipt. Its Explore parts link has a dedicated Account action attribute; the scoped adapter gives it Supporting Control, Ink, a field-line border, control corners and a `44px` minimum height. Payments reads supported order snapshots; simulated `demo-cod` facts do not imply provider transactions, stored cards, real charges or shipment.

### Saved Builds

The existing owner-scoped `SavedBuilds236` library opens from Garage and retains its existing list/open/review/rename/delete contracts. Saved builds and saved vehicles remain different records. The Account adapter changes its presentation, not its schema or persistence service.

### Messages and account dialogs

Messages reuses `ChatThread` and `SupportProvider`; admins are directed to their existing inbox. Its log is transparent over the dark workspace, its empty-state text uses Ink/Muted, and the shared thread inherits Account Manrope. Scoped bubble paragraphs explicitly use Ink and message status metadata explicitly uses Muted, rather than inheriting a global paragraph treatment. The decorative shared empty-state glyph is hidden. Attachment controls use Supporting Control with light text; the textarea and sender-specific bubbles use the recorded Account surfaces. Account opts into `plainActions`, giving the existing controls the written labels Send, New messages and Attach image; the shared component's default remains the legacy presentation. No fixture, automatic response or staff-availability claim replaces real transport state. Existing account dialogs retain native modal behaviour and service owners. Source extraction does not certify contrast, focus containment or screen-reader behaviour.

### Evidence and provenance

The demo under `demos/account-a-20261204/` remains a reference, not a server dependency. The integrated module imports local components, CSS and fonts under the main frontend. Demo QA captures remain historical fixture evidence.

The current `artifacts/account-a-integration-20261205/acceptance.json` records six passing cases: guest, desktop, failure/identity, model error, emulated mobile and reduced motion. It exercises the actual main React application and original GLBs with unchanged Express handlers backed by a disposable schema-validated in-memory repository, with no production/Mongo/Atlas connection. It records no request to port 5190, a persistent scene, camera restoration and finite parked drawing. These are recorded browser checks; the documenter did not rerun them. SSE transport was stubbed to end with 204, so real-time delivery is not certified. These results do not certify physical devices, FPS or user acceptance of motion quality.

That six-case baseline is retained unchanged. The later scoped message-text, receipt-action and plain-label corrections are covered by `artifacts/account-a-integration-20261205/finish-fix-acceptance.json`: all four targeted desktop, mobile, reduced-motion and compact walkthrough cases passed. Recorded settled-state computed contrast is `8.42:1` for outgoing message paragraphs, `10.28:1` for message status and `13.87:1` for the receipt action. The final `compact-main-account.webm` is a natural-speed `16.720s` recording with 15 decoded review frames. These are bounded checks of the recorded states and isolated API setup, not site-wide accessibility, live SSE, Mongo durability, physical-device/FPS certification or the user's animation-quality decision.

### Detector reconciliation — 2026-12-05

The one captured source-detector pass in `artifacts/account-a-integration-20261205/detector.json` reports 60 advisories and zero hard findings: 18 color occurrences, 40 font-size occurrences and two radius occurrences. The font findings represent 19 unique sizes, including 21 repeated-size occurrences across the foundation, motion and adapter sheets. No detector rerun, score reduction or global ignore is claimed by this documentation update.

Active reusable roles were extracted selectively: text-action/caret and vehicle/segment selection colors, plus Inspect, task-copy, conversation, library and dialog type roles. Responsive `37px`, `42px`, `54px` and `55px` values remain specific layout overrides described above. The warm previous-model notice, model/date/status text colors and Close hover are local feedback/component details rather than additional general palette steps. White navigation text is equivalent to the existing white control text. The two radial-field colors are a single atmospheric recipe, not two general surface tokens.

Other findings belong to retained demo selectors that the integrated JSX does not mount: brand, draft dot, editable Profile/footer, fixture Saved Builds disclosure and fixture message/composer markup. The flagged `10px` disclosure and `2px` message-corner radii belong to those inactive structures; they are not added to the integrated shape scale. The old `60px` short-desktop vehicle title is overridden by the integrated `54px` rule, while `29px`/`27px` receipt-title selectors do not define the reused receipt's `24px` heading. The `23px` mobile demo brand is unmounted. Small supporting metadata and one-off empty/danger headings remain local conditions, not promoted merely to erase an advisory. The source artifact retains all 60 advisories for honest review.

## Do's and Don'ts

### Do:

- **Do** keep this system scoped to the signed-in Account presentation and route attributes.
- **Do** keep one labelled principal workspace and one persistent vehicle Canvas.
- **Do** distinguish preview, saved vehicle, saved default, shopping vehicle and saved build.
- **Do** preserve original per-version assets, published presentation, validators and honest missing/error states.
- **Do** retain existing API/session/revision guards, visible focus, native scroll and reduced motion.
- **Do** treat integrated motion acceptance and browser verification as separate from source documentation.

### Don't:

- **Don't** infer commit, publication, deployment or animation-quality approval from the integration request.
- **Don't** invent editable Profile, payment-provider or messaging APIs to reproduce demo fixtures.
- **Don't** substitute another NVX version for a missing asset or fabricate physical fitting.
- **Don't** replace this composition with a statistics-card dashboard or repeated centred-vehicle/right-panel pattern.
- **Don't** add decorative directional arrows or effects that obstruct tasks.
- **Don't** treat source assertions, screenshots or build success as physical-device or FPS certification.

