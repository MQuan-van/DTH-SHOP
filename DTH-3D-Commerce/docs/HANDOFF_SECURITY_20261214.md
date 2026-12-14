# GitHub handoff security check — 14 December 2026

Scope: read-only secret/privacy audit before the authorized desktop transfer. No provider requests, key-validation requests, database writes, secret-file edits, history rewriting or Git staging were performed by this audit.

## Current publishable tree

- Inventory at audit start: 2,233 tracked paths and 1,745 nonignored new paths under the actual `DTH-SHOP` Git root. Of the new paths, 1,265 were under application `artifacts/`.
- Scanned 2,663 UTF-8 working-tree text files from tracked and nonignored new paths; skipped binary content and nine files over 12 MiB. Large binary assets were not entropy-scanned.
- Compared nonplaceholder secret values read privately from local environment files against the scanned text: **no matching values found**. Values were not printed or included in this report.
- No confirmed production secret was found in the current scanned working tree. Literal-pattern findings in source were input names/field labels, public flow fixtures, validator examples or explicit test credentials. This is a scoped scan, not a mathematical proof that every possible secret format is absent.
- The current tracked `backend/.env.example` has a local development MongoDB URI and a placeholder Meshy key. `backend/atlas-catalog.env.template` has an explicit placeholder Atlas credential. `frontend/.env.example` and intentionally tracked `.env.flow` contain public frontend configuration, not credentials.
- No tracked `.npmrc`, `.netrc`, private-key, service-account or credential-store path was found by filename inventory. Real `backend/.env`, `backend/.env.atlas.local` and `frontend/.env.local` must remain private on the current machine and be transferred separately through a private channel.

## Historical credential-shaped Meshy literal — unresolved revocation evidence

The reachable history contains an earlier Meshy-key-shaped literal in `DTH-3D-Commerce/backend/.env.example`, historical line 7:

- Historical blob: `d9aa06a86e5acbf64dd7d3ba86574aff38c19e13`.
- Introduced by `ba54c8fe22ca4c4ff711f30967f7391d8559b57e`, 22 October 2026, `feat: sync latest DTH commerce AI and 3D development`.
- Removed by `62ea9e1d3ab7563993331117a7b822d004894cd8`, 2 November 2026, `security: remove credential-like Meshy key from public env example`.
- At audit time, local HEAD and fetched `origin/feat/story-shop-ultra-pc-20261026` were both `12df868762baf7a63bbee2fe5c160c5da060ea93`. Both introduction and removal commits are ancestors of that remote branch. The old literal is therefore already in existing remote history, not a new working-tree addition.
- Current HEAD's example-file blob is `a7ff7d608ce882c52c55b59b61408bfb4b8cea34`, which does not contain that historical literal. The current private environment secret values did not match it.
- Existing `docs/DTH-CLOUD-PRODUCT-SYNC-VI.md:18` already warns to revoke and replace that old key and that Git history may retain it. That instruction is **not evidence that revocation was completed**.
- The old literal has no obvious example/test marker or repeated placeholder structure. The local audit cannot establish whether it was issued by Meshy or remains usable. No request was made to test it.

**Required security decision:** obtain owner confirmation/evidence that the old exposed key was revoked, or revoke it through the provider before treating historical credential exposure as resolved. Deleting the current line alone does not revoke a credential. Keep new commits free of it. Do not rewrite history, force-push, publish a replacement key or contact Meshy generation endpoints to test this.

Owner follow-up on 14 December: the owner reports not having revoked the old key and using the key on both PC and laptop. The provider was not contacted to identify/validate a key. The private configuration remains untouched. The parent therefore holds push at the requested pre-publication security gate; a clean local code commit can still be prepared. Shared use across two machines is not the problem; historical exposure of an unrevoked credential is.

Historical text scan covered 1,592 reachable UTF-8 blobs across 108 commits. Other high-confidence matches were explicit fake/test keys and MongoDB validator fixtures; their values are intentionally omitted.

## Staging recommendations

1. Stage reviewed source, tests, docs, lockfiles, public configuration and actual application assets. Review the staged diff before commit.
2. Keep `.env` secrets, `node_modules`, generated builds, logs, Python caches, raw database/state backups and recovery copies out of Git. Do not use force-add to bypass their ignore rules.
3. Do not blanket-add `artifacts/`. It contains build outputs, old source backups and browser evidence. Only explicitly required, sanitized fixture/catalog assets identified by the application dependency audit should be selected from it; evidence may be copied separately if desired.
4. Keep external AI Asset Studio source/state/backup folders private and copy them separately. They are not ordinary public catalog assets.
5. If a new scanner match appears in staged content or a new local commit, resolve that match before push. Preserve secret-file contents on this machine.

The parent handoff report records the actual commit/push outcome and final staged-tree verification. This document does not assert that a push has occurred or that the historical key has been revoked.
