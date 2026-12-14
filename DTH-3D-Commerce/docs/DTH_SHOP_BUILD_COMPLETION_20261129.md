# Shop → Product → Add to Build completion

Ngày: 29/11/2026, Asia/Saigon. Phạm vi: hoàn thiện luồng storefront hiện có, giữ Welcome/Auth và hệ Build/Saved Builds.

## Entry points và phần tái sử dụng

- `StoreApp.jsx` route `/shop` → `DiscoveryPage.jsx`: Catalog dùng `catalog/ShopPage.jsx`, Showcase dùng `story214/ShopStoryPage214.jsx`, Build dùng `experience/commerce23/BuildExperience23.jsx`.
- `/products/:slug` → `ProductDecisionPage.jsx`, `ProductMedia.jsx` và viewer/loader/presentation hiện có. SKU là product ID thực; biến thể là những sản phẩm có ID riêng trong cùng variant group.
- `StoreProvider` → `BuildDraftProvider244A` dùng chung giữa các route. `buildDraft244A.logic.mjs` và `shared/build-configuration235.mjs` vẫn là authority: kiểm tra owner/identity epoch, vehicle, catalog epoch, revision, ID và replacement cùng danh mục.
- Chọn xe: `NVXPicker`, `VehicleBar`, `BuildExperience23`; tương thích: `explainFitment` quanh domain rule hiện có. Không suy diễn tương thích từ GLB.
- GET catalog/session/manifest qua `/api/shop/products`, `/vehicles`, `/auth/me`, `/ai-assets/models`. Add to Build là cập nhật draft đồng bộ, không phải API lưu hoặc giỏ hàng. Cloud persistence dùng API `/api/shop/account/builds` và `/:id` sẵn có.
- Giữ nguyên search/filter/query/return-scroll, dark navy/Hyper Blue, giá hiện hành, modal native, loader giới hạn, asset gốc và saved presentation. Không thêm dependency/route/hệ Build thứ hai.

## Lỗi thực tế đã sửa

1. **Handoff không chỉ ra phụ tùng vừa thêm.** Receipt cũ chỉ mở `/shop?mode=build`. Draft có sản phẩm nhưng Build mở xe stock và chưa chọn danh mục. Link mới mang category/spotlight của đúng SKU đã được xác nhận, bỏ browsing filters mâu thuẫn và pending saved-load. Build chỉ reveal nếu SKU có thật trong draft của xe hiện tại; URL không thêm part hoặc bật fitted replacement.
2. **StrictMode xóa preview vừa reveal.** Browser thật tái hiện effect reset owner chạy lại, xóa part, trong khi ref đánh dấu đã reveal. Reset giờ chỉ chạy khi scope tài khoản/xe thực sự đổi. Welcome/Auth không bị thay đổi.
3. **Add to Build không nhất quán.** Product và card có controller riêng; Product thiếu catch lỗi draft edit. Cả hai dùng chung `BuildAddAction244A`, cùng guard/replacement/error và receipt của provider. Không tạo loading/timer giả cho một thao tác đồng bộ.
4. **Thiếu xe/unknown/incompatible chỉ là nút tắt/tooltip.** Action hiện mở modal giải thích có thể thao tác bằng bàn phím, hiển thị đúng product/vehicle, nêu chưa thêm part và dẫn tới chọn xe hoặc matching parts. Không nới fitment để cho thêm.
5. **Mất draft khi đổi xe không nhất quán.** Clear và inline NVX pills trong Shop giờ dùng cảnh báo đổi xe đã có, giống picker/Build. Hủy giữ draft/xe; xác nhận mới thay context.
6. **Ảnh/model fallback.** Bỏ lời hứa “3D” trên link chưa render; alt không còn `undefined` khi thiếu finish; thay URL preview reset trạng thái ảnh lỗi. Card chỉ mount viewer khi model URL đạt validator sẵn có, giữ ảnh thật đến first draw và bỏ viewer lỗi để trả về ảnh. Không bỏ validator hoặc tự thay model.
7. **Preview/focus/spacing.** Đóng preview tự mở có focus fallback về control hiện hữu. Grid reference/model được giới hạn chiều cao để caption không đè status. CTA có scroll margin cho header/Support/safe area. Browser tìm ra rule global `110px 24px` ghi đè rule Product có cùng specificity, làm Add bị che trên 390 px; selector Product scoped mạnh hơn giờ có computed `112px 96px`, và native scroll tới nút không còn chạm Support. Vẫn có thể cuộn thủ công nội dung dưới widget cố định.
8. **Receipt rõ phạm vi.** Modal giữa màn hình có sản phẩm/finish/giá, xe, tên draft, số part và estimate; có hai hành động tiếp tục/xem Build. Nó giải thích phải Save để giữ sau reload. Hover/focus xanh, giới hạn chiều cao và native Escape/focus containment được giữ.
9. **Product attribution.** Chỉ bỏ mệnh đề chứa internal job UUID khỏi bản trình bày khách hàng; giữ các điều khoản license/attribution và metadata nguồn trong catalog nguyên vẹn.

## Dữ liệu và giới hạn 3D

Read-only API thực trả 24 sản phẩm, 3 xe. Kịch bản chính: product ID/slug `ohlins`, tên Ohlins TTX, finish Yellow - Black, giá hiện hành **25.000.000 VND**; xe **`yamaha-nvx-v2`**. Mapping catalog liệt kê đúng ID xe này. Không suy diễn quan hệ job/product từ tên file.

GLB phụ tùng: `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb`, **43.225.496 bytes**; preview WebP cùng UUID, **54.196 bytes**. Chrome render GLB thật trong Product và Build, xoay/zoom thay đổi pixels. Asset chứa một cặp phuộc và được dùng nguyên vẹn, không nhân đôi.

Published manifest hiện GET được `{data:{}}`. Vì vậy xe thực dùng fallback được cấu hình sẵn `/models/nvx/nvx-v2.glb`, **129.837.080 bytes**. Một ca riêng render đúng GLB xe này; không thay bằng fixture geometry. Kiểm tra GLB nguồn cho thấy V2 có một node/mesh/primitive, chưa tách được phuộc zin theo node. Không có binding/profile/isolation đã xác minh để customer thay phuộc.

**Thêm vào cấu hình, xem phụ tùng riêng và lắp lên xe là ba trạng thái khác nhau.** Bản này hoàn thành hai trạng thái đầu. Build giữ xe stock và ghi rõ preview riêng chưa fitted. Không sửa geometry/material/GLB, không tạo calibration/mount transform hoặc publication pointer.

## Persistence và Welcome/Auth

- Draft chưa Save giữ qua SPA navigation, mất khi hard reload theo cơ chế hiện có. Không thêm localStorage hoặc tự lưu cloud. Receipt nêu rõ điều này.
- Save/Open My Builds dùng ID/schema/revision và API cũ. Browser fixture đã kiểm tra Save exact `ohlins` + V2, reload rồi Garage → Open saved build trả lại đúng lựa chọn. Đây là kiểm thử API cô lập, không phải một record production vừa được tạo.
- Welcome scroll xuôi/ngược, form active và callback đăng nhập/đăng ký được kiểm tra bằng fixture. Destination customer hiện có là `/story?intro=1`, sau đó nav Shop hoạt động. Giữ nguyên quyết định hiện tại của source. Không sửa auth payload/redirect để ép kịch bản.

## Files thay đổi trong lượt này

| Nhóm | Files |
| --- | --- |
| Shared Add/receipt | `frontend/src/shop/discovery174/BuildAddAction244A.jsx`, `BuildDraft244A.jsx`, `build-feedback253.css`; `frontend/src/experience/refinement232/BuildFeedback232.jsx` |
| Build handoff | `frontend/src/experience/commerce23/BuildExperience23.jsx`, `build-studio241.css` |
| Product | `frontend/src/shop/product/ProductDecisionPage.jsx`, `productDecision.logic.mjs`, `ProductDecision.module.css` |
| Shop/card/vehicle | `frontend/src/shop/catalog/ShopPage.jsx`, `catalog/components/ProductImage.jsx`, `ux17/ShopProductCard.jsx`, `ux17/VehicleBar.jsx`, `presentation21/ConfiguredCard21.jsx`, `commerce-surface253.css` |
| Tests | `tests/product-decision.test.mjs`, `tests/presentation-21-2.test.mjs`, `tests/browser/shop-build-completion.mjs` |
| Báo cáo | `docs/DTH_SHOP_BUILD_COMPLETION_20261129.md` |

Working tree có nhiều công việc trước đó; danh sách trên chỉ là phạm vi lượt này. Không commit, push, reset, seed, chỉnh Atlas hoặc production data.

## Validation

Logic/regression **463/463 PASS**, gồm Product, Build draft/configuration, Saved Build reconciliation, presentation, fitment, Shop, receipt, Login và native Welcome policy:

```powershell
node --test tests/product-decision.test.mjs tests/product-build-244a.test.mjs tests/product-profile.test.mjs tests/product-recommendations.test.mjs tests/shop17.test.mjs tests/shop-fitment.test.mjs tests/refinement-23-2.test.mjs tests/build-configuration235.test.mjs tests/build-saved-load236.test.mjs tests/presentation-21-2.test.mjs tests/login181.test.mjs tests/workshop-navigation.test.mjs tests/liquid-ether-policy.test.mjs
```

Frontend build **PASS** sau source cuối. Scoped `git diff --check` **PASS**. Một source assertion cũ cấm ảnh fallback được chỉnh để phù hợp contract giữ ảnh thực; đây không phải bằng chứng render.

Browser: Chrome cài trên Windows qua Playwright, SwiftShader, desktop 1440×900 và mobile giả lập 390×844. Vite dùng port OS cấp, cleanup trong `finally`. Catalog và published manifest là snapshot GET thực; mọi auth/save/negative response đều bị chặn trong browser bằng API fixture. Không POST tới backend production. Ảnh trước/sau và video là DTH React thật.

Ảnh baseline `before-build-handoff-*` cố ý chặn tải GLB xe trong ca chỉ đo handoff/configuration; thông báo lỗi xe trong các ảnh đó không được dùng làm bằng chứng lỗi asset production. Model Ohlins vẫn là file thật. Ca `after-stock-nvx-v2-real.png` riêng không chặn hoặc thay GLB xe và đã render thành công đúng asset V2.

Đã thử: Shop search/filter/sort, Details và return query; GLB thật Product/Build, rotate/zoom, receipt đúng ID/xe/giá; duplicate, replace có xác nhận, remove; thiếu xe, unknown, incompatible và đổi xe cập nhật fitment; empty/reset; image-only card, GLB lỗi/fallback; draft SPA/hard reload và Saved Build Save/Garage/Open; Welcome/Auth fixture; stock GLB NVX V2 riêng. Kết quả browser chi tiết được lưu cùng evidence.

Vòng browser cuối **PASS, exit 0** cho cả 9 nhóm desktop/mobile/lifecycle/fitment/fallback/auth/focus/stock/video. Đã kiểm tra thêm modal giữa màn hình, Tab/Escape/return focus, đóng preview không để focus trên body, hủy/xác nhận inline đổi xe, caption không chồng status và margin CTA computed `112px 96px`. Video cuối dài **29.88 giây**, 1440×900, đã decode/play lại. `source-hashes.json` ghi source chạy thử; `asset-hashes.json` xác nhận ba asset thực giữ nguyên qua vòng QA cuối.

Thư mục bằng chứng:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/`

Ảnh chính: `before-build-handoff-1440.png`, `after-build-handoff-1440.png`, `after-receipt-1440.png`, `after-receipt-390.png`, `after-product-1440.png`, `after-product-390.png`, `after-cards-1440.png`, `after-cards-390.png`, `after-saved-build-reopened.png`, `after-stock-nvx-v2-real.png`. `after-results.json` ghi từng ca; các ảnh failure là bằng chứng của vòng sửa trước, không phải kết quả cuối. `shop-product-build.webm` thể hiện Product → Add → receipt → đúng part trong Build.

[Product trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/before-product-1440.png>) · [Product sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/after-product-1440.png>) · [Shop desktop](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/after-cards-1440.png>) · [Shop mobile](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/after-cards-390.png>) · [Build đã chọn đúng part](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/after-build-handoff-1440.png>) · [Receipt mobile](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/after-receipt-390.png>) · [Browser QA](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/browser-qa.md>)

## Việc còn lại theo ảnh hưởng

1. **Fitted replacement:** cần NVX V2 part-ready có stock shock tách riêng; asset hash/coordinate revision chính xác, binding TTX pair, calibration đã review và thử attach/remove thật. Không thể giải quyết trung thực bằng CSS hoặc transform đoán.
2. **Kiểm thử production auth/cloud:** NOT RUN đăng nhập/tạo tài khoản hoặc Save thật trên DB; chỉ GET catalog thực và API fixture cho thao tác ghi. Không tuyên bố đã chứng nhận cloud production.
3. **Thiết bị:** NOT RUN điện thoại/bàn phím/trackpad vật lý, GPU FPS. Mobile/zoom/layout là browser emulation; render thật qua SwiftShader không phải benchmark GPU người dùng.
