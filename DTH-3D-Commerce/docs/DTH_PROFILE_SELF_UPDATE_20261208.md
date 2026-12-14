# Account personal profile — 2026-12-08

The active Account Profile now supports editing **display name** and **phone number** through the current application backend. This closes the functional gap recorded as read-only in the 2026-12-05 Account integration report. It does not redesign Account or change email, role, password, account deletion, Garage, Saved Builds, cart or checkout.

## Use

Run the main frontend in API mode with the normal backend. Sign in, open `/account?view=security`, edit Display name / Phone number and choose **Save profile**. Success is shown only after a verified backend acknowledgement. Refresh or sign out/in to read the persisted values.

- Both fields are optional. Names support Unicode and are limited to 80 characters. Phone input accepts 7–15 digits, an optional initial `+` and presentation spaces/parentheses/hyphens; the stored value is normalized.
- Validation appears beside the affected field and focuses the first error. Saving disables controls and blocks duplicate submit events immediately.
- Failed saves retain the draft. A revision conflict asks the user to reload saved details; an explicit reload confirms before discarding unsaved changes. Before the initial profile baseline loads, fields stay disabled, so reentering the panel cannot discard an unbased draft.
- Section changes retain the mounted draft. A page unload with unsaved changes invokes the browser's native confirmation. Signing into a different identity does not transfer the previous draft or accept late responses.
- Preview/flow modes explicitly require API mode for profile editing; they do not simulate a successful save.

## Backend contract and security

`GET /api/shop/account/profile` returns `{user}` for the current authenticated session. `PUT` accepts exactly `{displayName, phone, revision}` and returns the acknowledged `{user}` snapshot, including `profileRevision`.

The route uses the existing cookie session, trusted Origin, JSON body, CSRF token and write limit. It selects the owner exclusively from the session; there is no user ID path/body writer. The field allowlist rejects email, role, credentials, Garage fields and arbitrary properties. Optimistic revision checks stop different concurrent edits from overwriting an acknowledged version. An identical retry returns the existing result without incrementing the revision or performing another write.

`/auth/me`, login and registration expose these safe personal fields through the existing public-user projection. The StoreProvider merges only those personal fields for the same identity epoch; a profile save does not reset auth, shopping vehicle, Garage, Build or cart. Legacy users without profile fields begin with empty values and revision zero; the first actual change adds them through the same guarded writer.

## Implementation files

- `shared/profile.mjs`: normalization, request/response checks and identity-safe personal-field merge.
- `backend/commerce/profile/routes.mjs`: self-only reader/writer with revision CAS.
- `backend/commerce/models.mjs`, `backend/commerce/app.mjs`, `shared/garage.mjs`: additive user fields, route install and safe user projection.
- `frontend/src/shop/api.js`, `frontend/src/shop/useStore.jsx`: existing auth-generation/identity guards plus narrow profile helpers.
- `frontend/src/shop/account/accountA/ProfileEditor.jsx`, `profile-editor.css`, `AccountIntegrated.jsx`: scoped controls inside the existing Profile workspace.

## Verification

- **107/107 PASS:** `node --test tests/profile-self.test.mjs tests/garage16.test.mjs tests/cart-quote-adapters.test.mjs`. Includes normalization, mass assignment rejection, malformed/foreign ACK rejection, stale session responses and existing Garage/cart guards.
- **7/7 PASS:** `$env:DTH_PROFILE_MONGO_TEST='1'; node --test tests/profile-self.mongo.test.mjs`. Dedicated temporary local HTTP/MongoDB, current app routes and real user records. Covers Origin/CSRF/anonymous restrictions, unchanged foreign-account data, duplicate/concurrent writes, durable native Mongo reads, logout/login and legacy-field migration. Helper resources and temporary database are cleaned afterward.
- Frontend production build **PASS**: `npm run build --workspace frontend` (7.57s for the measured run).
- Desktop browser mutation/error/retry screenshots and the larger milestone journey are tracked separately by the current desktop acceptance runner; the checks above alone do not certify browser interaction or real GLB rendering.

Evidence is under `artifacts/profile-update-20261208/`: pre-edit source copies, `unit-tests.txt`, `mongo-tests.txt`, `mongo-verification.json` and `frontend-build.txt`. No production/Atlas, GLB, recovered AI Asset state or credentials were changed. No commit, push or deployment was performed.

Guidance read: local `frontend-design`, `ui-ux-pro-max` and `web-design-guidelines` (including its bundled review rules). The UI/UX search script could not run because neither the Windows Python alias nor `py` launcher was available; no script-generated audit is claimed.
