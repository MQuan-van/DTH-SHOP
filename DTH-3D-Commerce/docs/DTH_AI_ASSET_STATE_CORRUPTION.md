# DTH AI Asset Studio state corruption investigation

## Findings

**Corruption CONFIRMED. Root cause UNCONFIRMED.** The live file at `E:\DTH-AI-Assets\generated\.dth-ai-studio\state.json` contains 9,441 bytes, all `0x00`. Its CreationTime and LastWriteTime are both 2026-11-16 23:19:44.4535506 local (UTC+07:00). Its SHA-256 is `67912ffa9cea9bab708a45f9c03d985a004877c139994c976b4457ea401bcd8e`. The adjacent `state-damaged-20261117-093144.bak` was created at 2026-11-17 09:31:44 local and has the same contents and hash. Treat it as incident evidence.

The production Shop candidate for job `00647add-a4dd-464f-9f07-4b5f1762ca66` was created at 23:19:44.4346734 local, **18.8772 ms** before the recorded primary file timestamps. The local Prepare for Shop code copies the validated candidate to its final name and immediately calls `service.save()` with the new reference. This is strong timing evidence for the save associated with preparation. The trace of the earlier browser test shows a separate synthetic state under a temporary directory, with the test finishing around 23:12:41. The associated Codex trace finished at 23:13:20 and has no tool activity near 23:19:44. These traces cover their own sessions. [Prepare for Shop](../backend/commerce/ai-assets/aiShop.prepare.mjs#L116) · [Browser fixture](../tests/browser/ai-asset-preview.mjs#L103)

**The runtime Shop candidate is also corrupt.** Its first 17 MiB match a valid local v2 prepared at 22:40:31 byte for byte. All 33,595,852 remaining bytes are NUL, including all three embedded JPEGs. The Shop validator accepts the earlier v2 and rejects the runtime candidate with `image`. This is independent evidence of damage to two files associated with the same operation. The live state is a non-sparse NTFS file with one data stream.

Windows System events show Modern Standby entry (Kernel-Power 506 at 23:15:42.177), exit (507 at 23:15:45.592), then entry (506 at 23:15:45.593). An earlier Kernel-General clock change at 23:09:37.500 moved time forward by about 11m55s. No disk, NTFS, storage or application crash event correlated with the recorded save in the available logs. PowerShell Operational had no events in the incident window and Sysmon was unavailable. The E: NTFS USN journal was inactive. Volume Shadow Copy history and the Security event log could not be verified with the current Windows account. The observed power events establish proximity only. [Windows change journal records](https://learn.microsoft.com/en-us/windows/win32/fileio/change-journal-records)

The main hypotheses are interrupted or lost writeback after the replacement, and a separate writer, storage or filter-layer event that changed the bytes. The application does not flush the temp file, check the installed file or retain an earlier verified snapshot. The surviving candidate is compatible with a save reporting success, or with interruption or failure of cleanup. The normal error path attempts to remove its candidate after a rejected save. Two service instances can replace each other's valid snapshots because serialization is per instance. That alone does not explain an all-NUL file. A trace identifying the writer, a pre/post-save checksum receipt, or relevant storage telemetry would be needed to narrow the cause further. [Node file flush](https://nodejs.org/docs/latest-v24.x/api/fs.html#filehandlesync) · [Windows file buffering](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-flushfilebuffers)

## Persistence and Git audit

- The checkout is on `feat/story-shop-ultra-pc-20261026`, HEAD `12df868762baf7a63bbee2fe5c160c5da060ea93`. The active environment file sets the output root to `E:\DTH-AI-Assets\generated`. `ba54c8fe` (22 Oct 2026, “feat: sync latest DTH commerce AI and 3D development”) introduced the writer. `8644e5b66` (26 Oct 2026, “feat: sync ultra premium 3d shop and storytelling”) added unpublish using the same writer. The existing working diff adds asset handling and save callers, while the persistence writer and initial parse from disk match HEAD.
- `save()` serializes `{version: 1, jobs, published}` as JSON, creates `state.json.<uuid>.tmp` in the same directory with exclusive `wx`, then renames the temp over the primary. It removes its own temp after success or failure. Searches of current scripts and Git history found no direct truncate or zero-fill of the live state. Release and model audit tools read the state. Browser fixtures write only their own isolated state. [State writer](../backend/commerce/ai-assets/aiAssets.service.mjs#L168)
- A parse failure aborts initialization before polling and before restart recovery can save. The AI Asset routes wait for initialization. There are separate recovery gaps for syntactically valid but malformed JSON, which the loader may accept or filter, and a missing primary, which the loader currently treats as first use. Startup on an unused output directory leaves the state file absent. A later mutation can create it. [Initialization](../backend/commerce/ai-assets/aiAssets.service.mjs#L87) · [Routes](../backend/commerce/ai-assets/aiAssets.routes.mjs#L13)

## Historical state and recovery evidence

Two files contain **one distinct historical snapshot**. Both are 1,238 bytes, with LastWriteTime 2026-10-24 16:55:18 local and SHA-256 `5218a4d54090df6abe5c8f5ea999005bd26af1f22aadf3045388a28e3f7f95e5`.

- `C:\Users\ROG STRIX\Downloads\DTH-AI-Assets\generated\.dth-ai-studio\state.json`
- `C:\Users\ROG STRIX\AppData\Local\Temp\Zalo Temp\39df20812053479d5d538e754fdf63e4~\DTH-AI-Assets\generated\.dth-ai-studio\state.json`

The two historical copies match byte for byte and contain v1 records. No newer valid snapshot appeared in the filename searches across `E:\DTH-AI-Assets`, the repository and its local backup folders, `E:\DTH-Transfer`, `E:\Greenwich\DTH-ASSET-WORK`, Downloads and the user Temp folder including Zalo Temp. The live tree had only the primary and the damaged copy, with no stranded `state.json.*.tmp`. The historical `published` map is empty as of that snapshot.

| Job | Verified evidence | Eligible for recovery review |
|---|---|---|
| `587efa2d-8287-4fa2-aba4-9f075c521277` | Complete historical row, `SUCCEEDED`, full provider task ID in the snapshot, 30 credits, and exact GLB hash across all three locations | Complete **24 Oct** job row. Later classification, publication and other changes need separate evidence. |
| `2ff9b8de-3846-445f-b59b-1aad10288870` | Complete historical row, `UNCERTAIN`, provider task ID, credits and filename all null | Historical row with its uncertainty intact. No GLB association. |
| `0b6100fa-d2cb-4a1b-b002-362ec1810427` | Prior 25.0B audit captured the full local and Meshy IDs, `SUCCEEDED`, 30 credits and source hash. The current source matches. | Verified fields for a separate record review. Full original row unavailable. |
| `00647add-a4dd-464f-9f07-4b5f1762ca66` | Source hash confirmed by prior audit. The damaged Shop candidate name records the same local ID and its own revision. | Source and offline v2 are available for later review. Full provider identity and saved candidate metadata remain unverified. |
| Seven other source GLBs | Exact local IDs from filenames, file hashes matched to the prior local release inventory, and some verified Shop copies | Inventory only. |

The historical release inventory observed V2 pointing to `70991fce` and V3 to `40762c2a`. It already flagged the V3 assignment as the X1R GTR part. These observations lack the original pointer revisions and timestamps and do not establish the latest approved mappings. Leave published bindings out of any draft recovery until separately verified and reviewed. [Step 25.0B job evidence](DTH_STEP25_0B_WEB_READY_ASSETS.md#L13) · [Step 25.1 published-slot observations](DTH_STEP25_1_RELEASE_READINESS.md#L88)

## Generated GLB inventory

Ten source files total **641,811,556 bytes**. Every primary GLB has a v2 header with matching declared length, parseable JSON and a byte count and SHA-256 matching the pre-incident local release inventory. This validates file identity and basic container integrity, without asserting renderer readiness or catalog status.

| File in `E:\DTH-AI-Assets\generated` | Bytes | SHA-256 |
|---|---:|---|
| `00647add-a4dd-464f-9f07-4b5f1762ca66.glb` | 114,943,408 | `808bebfe9ee7fd3b5ec86f07b00c3a239d394ecbd2fb5a052d2d119a18aff581` |
| `0b254049-a3f9-457d-9da7-841f08115f3c.glb` | 31,316,848 | `f4e5b43e8cf5edf8c475cbd9a35c08f63e2256c79a43d4ee586842c810ab9a7a` |
| `0b6100fa-d2cb-4a1b-b002-362ec1810427.glb` | 134,582,844 | `6c2347b1704a18ff279c45025a71f75797656dddcbb4d77b7d0649baddc750e9` |
| `3a5cb25b-d345-469e-a4f0-33d37c8e3525.glb` | 54,424,924 | `06647f279ac52d9bcd508fcd133c064740c0a30115bb8f78ac5a6b443ef75350` |
| `40762c2a-50bd-4514-a523-1ff523c9a9f0.glb` | 38,197,048 | `d10bf8d005a9a648135e1b7a3cc2a2a2d3fcd7ed9da6102de98a3ae143acd0f0` |
| `587efa2d-8287-4fa2-aba4-9f075c521277.glb` | 39,623,724 | `b17864e59b39faf6455ded70018795d9fb972b4d618ca33fba82e1dd472e9aab` |
| `70991fce-78e7-430c-a9a7-4970d30cf233.glb` | 88,456,412 | `f005f3e8ed2e2878fca13f4e1b1e9a837037bfde445d39e771307a4d4f63a381` |
| `757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb` | 40,150,392 | `1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5` |
| `c28d7851-fb21-4c78-9a7b-4e4412ef6690.glb` | 51,549,408 | `dbd4b9c6e4653a5e728d22d2b965549811d0391a4a446b2274a521836bf344f7` |
| `de443d10-cc07-41bb-99e6-abd0ddb6dd1a.glb` | 48,566,548 | `ed9ab3a25225eb4ef8b6541e8fde6658d2acdb6882c1c357ea7503fef4f1e74d` |

The damaged runtime candidate `.dth-ai-studio/shop-candidates/00647add-a4dd-464f-9f07-4b5f1762ca66-fcd9fe63-cc96-4e59-856e-a12bb8cad3bc.glb` is **51,421,644 bytes** with SHA-256 `95030eac978a6c8a0c69fb539dd7dfbeae0d7805b1bd6cd6cd011c5672ba9435`. The valid comparison file `00647add-web-v2.glb` under the local `shop-prepare-audit` evidence directory has the same length and SHA-256 `0d27d16dde3e65cb9714dba33cf4a04dbd905183e6af66e2791f3d9b52e2f641`. Keep both files as evidence. Four originals have byte-identical public Shop copies (`40762c2a`, `587efa2d`, `757e9e8c`, `c28d7851`). These establish asset identity, while live product visibility and Studio publication require separate evidence.

## Recovery plan for review

1. Keep the two incident files, historical state copies, original GLBs and candidate intact. For a later authorized recovery, copy them to a new evidence directory with a manifest of source paths, timestamps, byte counts and hashes. Verify each copy against its source. Verify whether another service instance is using the same output before any cutover.
2. Review the 24 Oct snapshot offline using a strict v1 parser and a hash check of referenced GLBs. Keep the two rows as dated evidence. Build a separate recovery ledger keyed by complete local UUID. Record the exact evidence for each field, including whether it came from a real snapshot, a prior audit, or a binary file. Avoid starting the service on the evidence copy because initialization can write during restart recovery and may later poll with a configured key.
3. Use the ledger to separate fully evidenced rows, partial records and asset-only files. Confirm unknown provider identities from an existing dated backup or a provider log or receipt with an independent link to the local job. Time proximity, geometry and partial IDs are insufficient. Keep the `UNCERTAIN` row without assigning a task or credits. Reconcile publications separately using evidence for the exact current mapping.
4. Review the proposed additions, known omissions and overwrite risks in an isolated fixture directory with an explicitly empty provider key and blocked network. Compare original file hashes before and after any fixture exercise. A reviewed recovery candidate and cutover authorization are prerequisites for later production replacement. This investigation stops before preparing or applying a live state file.

## Proposed persistence design

1. Preserve compatibility with existing v1 state. Validate bytes as UTF-8, parse the envelope, check supported version, duplicate or invalid job IDs, known statuses, asset path constraints, and cross-references. Allow fields validly absent from older records. Preserve their unknown values. Treat a malformed primary, unexpected change, or missing primary with existing history or assets as recovery required. Use an explicit first-write path on a genuinely unused output. Hold a single writer lease across the process lifetime and check the expected previous revision or byte hash before each replacement.
2. Before each update, write the validated previous bytes as an immutable revision in a private backup directory. Use exclusive creation with a monotonically increasing revision under the writer lease. Include a small manifest with manifest version, previous revision, UTC time, byte length, SHA-256 and a bounded operation label. Sync and read back bytes before marking the generation available. Make verified backup copies to a separate volume or backup system and periodically exercise a restore on fixtures. A proposed retention starting point is the most recent 20 verified revisions plus one per day for 30 days. Keep the last verified copy and pin incident evidence before any pruning.
3. Serialize the proposed state once. Exclusively create a random temp alongside the primary. Write, sync, close, reread and validate it against the intended length and hash. Replace the primary without first removing it. Reopen the installed file and compare length, hash and schema before acknowledging success. Verify a revision of the installed bytes for future recovery. Test directory-entry durability on the deployment filesystem. Windows file flush and read-back alone do not establish the behavior of a sudden storage power loss.
4. For new assets such as a Shop candidate, flush and verify the installed destination against the staged hash before committing a reference. Distinguish failure before replacement from a possibly committed write after replacement. For the latter, latch the service into recovery required, retain evidence, stop polling and new writes, and do not retry a paid provider submission. Preserve dependent files such as a Shop candidate during ambiguous commit status. The current caller removes a candidate on any save rejection, so that caller needs the same distinction. Log a compact timestamp, operation, revision, verification stage, length and hashes without provider credentials, raw state or signed URLs.
5. Before shipping the design, fault-inject unflushed or truncated temps, successful replacement followed by NUL read-back, schema drift, missing primary with prior backups, disk-full/permission failures, and concurrent processes. Verify that a good previous version remains available and no fixture proceeds to Meshy or publication after the store enters recovery required.

## Regression tests

The six new tests cover 9,441 NUL bytes, an empty file, truncated JSON, partial temp write failure, rename failure and startup with no primary on a fresh output. They check exact bytes of the fixture state and adjacent evidence, confirm persistence queue recovery after a rejected write, and use an isolated temporary directory and a provider stub. The related suite passed **30/30**. Tests simulate I/O exceptions, so actual Windows power-loss durability remains unmeasured. The backup design above is a proposal for a separate change. [Regression test](../tests/ai-assets-state-corruption.test.mjs)

```powershell
node --test tests/ai-assets-state-corruption.test.mjs tests/ai-assets-20.test.mjs tests/ai-assets-download.test.mjs tests/ai-assets-publication.test.mjs tests/ai-asset-preview.test.mjs
```
