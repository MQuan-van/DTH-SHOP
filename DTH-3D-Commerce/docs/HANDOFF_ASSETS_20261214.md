# Asset handoff inventory — 14/12/2026

Read-only inventory for moving the current DTH application to another Windows PC. Repository root: `DTH-SHOP`; application root inside the clone: `DTH-3D-Commerce/`. Git classifications below describe the tree before handoff staging; the final handoff commit/branch is recorded by the main handoff report.

No GLB, AI state, publication pointer, environment file or Atlas data was modified by this inventory. There were no provider/API calls. Byte counts and hashes are local-file observations, not a successful full-model render or a new verified/quiescent backup.

## 1. Assets that belong in Git

`frontend/public/` currently contains **115 files, 409,542,812 bytes**, including **27 GLBs / 400,708,200 bytes**. Before staging, 111 public files were tracked and four were new. No required public/source asset was found only in the ignored-file listing.

The existing `*.glb` Git LFS rules must remain. Before staging there were 30 LFS entries across the repository scope: 26 application public GLBs plus four skill-kit GLBs. The new Profender file adds one public GLB; it should be staged through the existing LFS filter, not ordinary Git blob storage.

| Runtime group | Local files | Git disposition |
|---|---|---|
| AI/imported product models | Five files under `frontend/public/models/ai-products/` | Four tracked LFS; new `757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb` must be included through LFS |
| Vehicle bases | `frontend/public/models/nvx/nvx-v2.glb`, `nvx-v3.glb` | Tracked LFS |
| Demo product models | 20 files under `frontend/public/models/dth-demo/` | Tracked LFS |
| Fallback images, Story/Workshop photography, branding, decoder JS/WASM/licenses | Existing corresponding `frontend/public/` files | Tracked; preserve them with the source |
| New product fallback | `frontend/public/previews/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.webp` (46,932 bytes) | Include new file |
| Workshop serif font | `frontend/public/fonts/workshop/InstrumentSerif-Italic.ttf` (71,592 bytes) and `InstrumentSerif-OFL.txt` (4,405 bytes) | Include both new files; CSS uses this exact public URL |
| Account/preview Manrope | `frontend/src/shop/account/accountA/assets/fonts/` (`manrope-latin.woff2`, `manrope-latin-ext.woff2`, license/source text) | Include with the new Account source directory; preview CSS imports these relative files |
| Catalog and manifests | `shared/catalog.json`, existing public gallery/focus JSON, source presentation/configuration modules | Preserve tracked files and necessary new source; these are not interchangeable with Atlas records |

NVX V1 is intentionally `file: null` in the current `nvx3d.config.mjs`; no bundled V1 model exists. This is an existing availability limit, not a file lost during transfer. Do not substitute V2/V3 for it.

Important public model checksums:

| File under `frontend/public/models/` | Bytes | SHA-256 |
|---|---:|---|
| `ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb` | 43,225,496 | `79d2b2bdf8824a775e5cc8adffce313e2a687fb864fcef540c09eb084d536e98` |
| `ai-products/40762c2a-50bd-4514-a523-1ff523c9a9f0.glb` | 38,197,048 | `d10bf8d005a9a648135e1b7a3cc2a2a2d3fcd7ed9da6102de98a3ae143acd0f0` |
| `ai-products/587efa2d-8287-4fa2-aba4-9f075c521277.glb` | 39,623,724 | `b17864e59b39faf6455ded70018795d9fb972b4d618ca33fba82e1dd472e9aab` |
| `ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb` | 40,150,392 | `1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5` |
| `ai-products/c28d7851-fb21-4c78-9a7b-4e4412ef6690.glb` | 51,549,408 | `dbd4b9c6e4653a5e728d22d2b965549811d0391a4a446b2274a521836bf344f7` |
| `nvx/nvx-v2.glb` | 129,837,080 | `57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc` |
| `nvx/nvx-v3.glb` | 56,563,680 | `ac4f05734647df3f514fdf6c5753e3f0087ca062ce414666513c5bf93898ca99` |

All 27 public GLBs had a `glTF` header, version 2 and declared byte length matching the file size. None was merely an unsmudged LFS pointer on the current machine. This header check does not replace the application's structural/resource validators or prove rendering on the destination PC.

## 2. Small artifact inputs that are source dependencies

Do not commit all generated `artifacts/` evidence or backups. These nine specific files are real import/input dependencies and should remain available after clone:

```text
artifacts/account-a-integration-20261205/harness.mjs
artifacts/account-inbox-20261206/harness.mjs
artifacts/async-payment-build-20261208/qa-harness.mjs
artifacts/demo-order-loop-20261206/catalog.json
artifacts/demo-order-loop-20261206/harness.mjs
artifacts/desktop-functional-20261208/journey/catalog.json
artifacts/desktop-functional-20261208/journey/harness.mjs
artifacts/saved-build-loop-20261206/catalog.json
artifacts/saved-build-loop-20261206/harness.mjs
```

The Studio Industrial and Studio Entry previews directly fetch `artifacts/demo-order-loop-20261206/catalog.json`; the isolated test API launcher and multiple tests also use it. Its SHA-256 is `716f5c8bb3a0890edd7de0de8340058274d03a281f81bbf4f0d559c909ed7261` (24,979 bytes). The other two catalog fixtures are transitive harness inputs; their JSON includes the vehicle arrays, so no separate required `vehicles.json` was identified.

The test harness imports above are required by current Account/Inbox/Saved Build/order/payment tests. Generated screenshots, recordings, compiled preview `build/`, `before/`, `before-*`, baseline/source-backup folders and unrelated coursework artifacts are not replacements for these source files and need not be published. Existing source helpers to decode/review old recordings can be preserved separately if that historical evidence is needed.

The loader PNG checksum test uses the already tracked `frontend/public/branding/dth-logo-original.png`. Story image checks use already tracked `frontend/public/story/ride-journal/*.webp`. No ignored screenshot or report fixture was identified as necessary for `npm test` or the main frontend build. Source-level checks and a fresh build on the staged/clean checkout remain the final verification of that conclusion.

## 3. Private AI store — copy separately, not to GitHub

Current nonsecret path settings read from the local backend environment:

```text
AI_ASSET_INBOX=E:\DTH-AI-Assets\inbox
AI_ASSET_OUTPUT=E:\DTH-AI-Assets\generated
```

Copy the **entire `E:\DTH-AI-Assets` directory privately**, including hidden entries. Current inventory: **23 files / 697,861,568 bytes** (about 665.53 MiB), with **11 GLBs / 693,233,200 bytes**:

- `generated/`: ten original/source GLBs, 641,811,556 bytes.
- `generated/.dth-ai-studio/state.json`: current metadata, 4,686 bytes.
- `generated/.dth-ai-studio/shop-candidates/`: one candidate GLB, 51,421,644 bytes.
- `generated/.dth-ai-studio/state-damaged-20261117-093144.bak`: retained damaged evidence, 9,441 bytes; not a valid recovery state to promote.
- `inbox/`: ten input/reference files, 4,614,241 bytes.
- `thumbnails/`: directory currently empty; preserve the directory when copying the store.

The current state parsed as version 1 with 14 jobs, zero published pointers and nine local-filename references; all nine referenced files existed. No absolute-path strings or signed URL strings were found in that state during this read-only portability check. State contents/provider metadata were not exported into this report. Zero published pointers is the existing state, not permission to recreate or invent mappings on the PC. Bundled V2/V3 models remain separate public assets.

Preserve this folder layout on the PC if possible. If the destination uses a different drive/root, update `AI_ASSET_INBOX` and `AI_ASSET_OUTPUT` in its private `backend/.env`; do not hand-edit the state or republish models merely to change machines. A different-drive migration that later exposes additional absolute references needs a separate evidence-based check.

Stop backend/background writers before the actual copy and compare file counts, sizes and SHA-256 after copying. This task inventories files; it does not certify a new independent backup or perform the copy. Keep the current store and original GLBs intact on this machine until the destination has been verified.

Private store GLB checksum inventory (paths relative to `E:\DTH-AI-Assets`):

| Path | Bytes | SHA-256 |
|---|---:|---|
| `generated/00647add-a4dd-464f-9f07-4b5f1762ca66.glb` | 114,943,408 | `808bebfe9ee7fd3b5ec86f07b00c3a239d394ecbd2fb5a052d2d119a18aff581` |
| `generated/0b254049-a3f9-457d-9da7-841f08115f3c.glb` | 31,316,848 | `f4e5b43e8cf5edf8c475cbd9a35c08f63e2256c79a43d4ee586842c810ab9a7a` |
| `generated/0b6100fa-d2cb-4a1b-b002-362ec1810427.glb` | 134,582,844 | `6c2347b1704a18ff279c45025a71f75797656dddcbb4d77b7d0649baddc750e9` |
| `generated/3a5cb25b-d345-469e-a4f0-33d37c8e3525.glb` | 54,424,924 | `06647f279ac52d9bcd508fcd133c064740c0a30115bb8f78ac5a6b443ef75350` |
| `generated/40762c2a-50bd-4514-a523-1ff523c9a9f0.glb` | 38,197,048 | `d10bf8d005a9a648135e1b7a3cc2a2a2d3fcd7ed9da6102de98a3ae143acd0f0` |
| `generated/587efa2d-8287-4fa2-aba4-9f075c521277.glb` | 39,623,724 | `b17864e59b39faf6455ded70018795d9fb972b4d618ca33fba82e1dd472e9aab` |
| `generated/70991fce-78e7-430c-a9a7-4970d30cf233.glb` | 88,456,412 | `f005f3e8ed2e2878fca13f4e1b1e9a837037bfde445d39e771307a4d4f63a381` |
| `generated/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb` | 40,150,392 | `1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5` |
| `generated/c28d7851-fb21-4c78-9a7b-4e4412ef6690.glb` | 51,549,408 | `dbd4b9c6e4653a5e728d22d2b965549811d0391a4a446b2274a521836bf344f7` |
| `generated/de443d10-cc07-41bb-99e6-abd0ddb6dd1a.glb` | 48,566,548 | `ed9ab3a25225eb4ef8b6541e8fde6658d2acdb6882c1c357ea7503fef4f1e74d` |
| `generated/.dth-ai-studio/shop-candidates/00647add-a4dd-464f-9f07-4b5f1762ca66-fcd9fe63-cc96-4e59-856e-a12bb8cad3bc.glb` | 51,421,644 | `95030eac978a6c8a0c69fb539dd7dfbeae0d7805b1bd6cd6cd011c5672ba9435` |

Current state checksum: `39202ee3a70a66f7e198ebf2e6d22f8283bf82e23b4deb3f99b61b0319149bd4`. All 11 private GLBs passed only the same header/version/declared-size checks described above.

## 4. Optional local review derivatives

The untracked `assets/web-candidates/step25-0b/` directory contains a source audit/manifest and two review derivatives:

| File | Bytes | SHA-256 |
|---|---:|---|
| `0b6100fa-web-v1.glb` | 96,347,388 | `c95823cf1e41673af44dd49af50a7b7da5efc8b51fb0a52ed8ca56d6f3127c46` |
| `0b6100fa-web-v2.glb` | 50,387,588 | `5057a960144a26a85a79ed69fe55c4bf5c0534e45f3936ea4e8bba2d6b58e24b` |

`tools/release-assets.mjs` identifies these as **Step 25.0B review only / excluded from deployment until approval/publish**. The tool merely inventories this directory if present; neither GLB is an application runtime or test import dependency. They are not the original source GLB and must not replace it automatically. Keep this directory out of the code handoff commit by default; copy it privately as an optional review archive if asset preparation work will continue on the PC. Keep its small `*-manifest.json` and `*-source-audit.json` beside the derivatives when copying.

## 5. Destination checks

After clone, run Git LFS installation/pull from the actual repository and ensure working-tree `.glb` files contain binary `glTF` data, not `version https://git-lfs.github.com/spec/v1` pointer text. Preserve all three workspace package manifests and the application `package-lock.json`; install at `DTH-SHOP\DTH-3D-Commerce` with `npm ci`.

Transfer private environment files securely, not through GitHub: existing `backend/.env`, optional `backend/.env.atlas.local` if still used, and `frontend/.env.local`. Do not copy `node_modules`, caches or compiled output. Keep the Atlas database and URI selection intact; do not run seed/reset merely because this is a new machine.

For an independent model check after starting the existing Vite frontend, use Windows CMD:

```cmd
curl.exe -f http://127.0.0.1:5173/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb -o "%TEMP%\dth-ohlins-check.glb"
certutil -hashfile "%TEMP%\dth-ohlins-check.glb" SHA256
```

Expected bytes/hash are in the public table above. Then open the existing Studio preview/product viewer and confirm the actual model renders, rotates and zooms. An HTTP 200 or matching file hash alone does not certify WebGL rendering on the PC.
