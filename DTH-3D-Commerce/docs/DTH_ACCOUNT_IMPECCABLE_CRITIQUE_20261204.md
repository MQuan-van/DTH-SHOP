Method: dual-agent (A: /root/impeccable_account_a · B: /root/impeccable_account_b)

# DTH /account — Impeccable critique và ba hướng demo

Ngày 2026-12-04. App: `frontend/`. Target ổn định: `src/experience/commerce23/Account23.jsx`, slug `src-experience-commerce23-account23-jsx`. Scope là **Operate**: giúp khách hàng hoàn thành việc với xe, build, đơn và hỗ trợ. Đây là đánh giá/đề xuất, không phải phê duyệt thiết kế hay thay đổi ứng dụng.

## 1. Bối cảnh đã ghi và ranh giới đánh giá

`frontend/PRODUCT.md` ghi product truth, các quyết định người dùng đã chốt và phần chưa quyết định. Surface brief đã được đăng ký tại `frontend/.impeccable/surfaces/src-experience-commerce23-account23-jsx.md`. Không tạo `DESIGN.md`: giao diện Account hiện tại và các demo cũ chưa được người dùng duyệt, nên không được biến thành hệ thiết kế bắt buộc giữ lại.

**Đã chốt:** DTH phụ tùng xe máy, Studio/Build/Shop/Account, dùng asset 3D thật; Account đen/Hyper Blue, thoáng, ít nội dung mặc định, một workspace chính; không lặp model giữa + mọi chức năng chung panel phải; không dashboard nhiều card vuông; demo tương tác phải được duyệt trước tích hợp.

**Còn mở:** bố cục Account tiếp theo, tỷ trọng từng tác vụ, typography/motion/tokens chi tiết, schema/API hồ sơ có thể chỉnh sửa, và một hệ giao dịch thanh toán thật nếu sau này muốn bổ sung. Ba hướng ở mục 7 là đề xuất chưa duyệt.

Critique chấm **route `/account` hiện đang mount**, không chấm demo ở `demos/account-workspace-20261202`. Bản live đang dùng nội dung riêng cho Profile, Orders và Saved Builds; nó không ép tất cả vào cùng panel phải. Sự phản đối của người dùng với mẫu demo lặp lại vẫn là ràng buộc cho phương án tiếp theo.

## 2. Implementation và khả năng thực tế

Luồng route: `frontend/src/shop/StoreApp.jsx:1351` → `frontend/src/shop/account/AccountPage.jsx:1,202,207` → `frontend/src/experience/commerce23/Account23.jsx`. Tên import `AccountOne22A` không đồng nghĩa file AccountOne cũ đang chạy.

| Phần | Hiện trạng source đã đối chiếu | Ràng buộc cho demo/tích hợp |
| --- | --- | --- |
| Profile | Email/member-since/default/shopping chỉ đọc; có xóa tài khoản. User schema/API chưa có profile edit, tên/phone/avatar/addressbook. | Không dựng nút lưu thành công giả. Trường mới cần quyết định API riêng hoặc ghi rõ là đề xuất trong demo. |
| Garage | API lưu/gỡ xe, default, revision; preview/shopping/default tách biệt. | Lướt preview không tự save hoặc đổi default/shopping. |
| Saved Builds | Authenticated CRUD, UUID, revision, catalog review và mở đúng cấu hình. Draft chưa lưu vẫn local. | Không mô tả toàn bộ Build là page-local; cũng không gọi draft chưa lưu là cloud record. |
| Orders | Lịch sử theo owner, search/pagination và receipt snapshot. Đơn là demo. | Giữ backend làm nguồn giá, stock và trạng thái. Không thêm hủy/mua lại nếu không có API. |
| Payments | Status/method trong order detail; `simulated`/`demo-cod`; chưa có provider transaction history. | Chỉ trình bày các payment facts theo order; không tạo mã giao dịch/biên nhận ngân hàng hoặc trạng thái paid giả. |
| Messages | Customer ↔ admin đã có Support/ChatThread/API và admin inbox; chưa là đích điều hướng Account. | Tái sử dụng hệ thống thật; không tạo chat song song, tự gửi tin hoặc giả staff online. |

CSS cần xem cùng nhau: `frontend/src/shop/account/AccountPage.module.css`, `account-flow.css`, `premium-account.css`; `frontend/src/shop/account22a/account22a.css`; `frontend/src/shop/account/private-garage-controls.css`; `frontend/src/experience/commerce23/private-garage.css`; `frontend/src/shop/account/member/saved-builds236.css`. Các Orders/Profile panel đến từ `AccountPanels22A.jsx`, chat đến từ `Support232.jsx`/`ChatThread.jsx`.

## 3. Đã nhìn thấy gì, chưa kiểm chứng gì

Hai reviewer dùng tab IAB mới riêng, cùng source hiện tại, API và MongoDB **test riêng**. Fixture có hai xe lưu, default V3, một Saved Build và tám đơn demo. Fixture tám đơn cùng SKU/giá/ngày là dữ liệu thử, không đại diện cho lịch sử thật của khách. Login, seed fixture và get/create conversation chỉ xảy ra trong môi trường này; không có gửi message hay thay đổi tài khoản production.

| Màn hình/trạng thái | Quan sát render mới trong lượt này |
| --- | --- |
| Garage | Loading ban đầu → NVX V3 thật hiện; default/shopping labels; native scroll tới Saved vehicles. |
| Profile | Các trường chỉ đọc, Manage garage và vùng Delete account; không submit xóa. |
| Saved Builds | `Daily NVX V2`, part và estimate; mở Rename, Escape đóng, focus trở về Rename; không lưu/xóa. |
| Orders | Tám dòng, search, native scroll; mở một order detail có Ohlins/NVX V2 và payment facts. |
| Garage dialog | Mở Add vehicle, focus Cancel, Escape đóng/focus về Add vehicle; không thêm xe. Manage disclosure cũng được mở/đóng. |
| Support | Mở/đóng bằng close/Escape, composer rỗng, Send disabled; focus và body overflow được khôi phục. Mở Support sử dụng get/create conversation của fixture. |

A xem desktop **1280×720** và **390×844**. B xem desktop **1440×900** và **390×844**; lưu **14 ảnh native**. Mobile là viewport của browser, không phải điện thoại/bàn phím vật lý. B đo không có tràn ngang trong các trạng thái đã lấy mẫu; nội dung dài dùng page scroll. Riêng Support có vùng log cuộn bên trong, khóa body khi mở và phục hồi khi đóng.

**Chưa kiểm chứng:** forced network errors, submit profile/garage mutation, gửi chat, exhaustive keyboard/search/pagination, screen reader, reduced-motion override, thiết bị thật, V2 render và FPS trong lượt critique. API/capability gaps ở mục 2 là kết luận từ source. Bản kiểm thử chức năng ngày 02/12 là bằng chứng lịch sử riêng, không thay thế lần nhìn giao diện này.

**Detector:** một lần `detect --json` trên bốn JSX: `Account23.jsx`, `AccountPage.jsx`, `AccountPanels22A.jsx`, `SavedBuilds236.jsx`. Exit 0, JSON `[]`, **0 rule hits**. Nó không duyệt CSS imports như một trang đã render và không đánh giá IA/bố cục. Không gọi kết quả này là “UI sạch”. Không có CLI false positive để xét. Profile mờ tạm trong entry animation đã được chụp lại khi opacity=1; không coi đó là lỗi contrast. Browser evaluate chỉ đọc, nên không có mutable injection/overlay đáng tin cậy; không chèn script vào HTML/CSP.

## 4. Design health — 26/40

Đây là điểm heuristic của A độc lập, không phải tỷ lệ test pass. Cả mười heuristic đều áp dụng cho Account. Band: **Acceptable — cần cải thiện đáng kể trước khi đáp ứng brief**.

| # | Heuristic | Điểm /4 | Hướng để tăng điểm tiếp theo |
| --- | --- | ---: | --- |
| 1 | Hiển thị trạng thái hệ thống | 3 | F4 → 4 |
| 2 | Khớp ngôn ngữ/thế giới người dùng | 3 | F3, F5 → 4 |
| 3 | Kiểm soát và thoát hành động | 3 | F2 → 4 |
| 4 | Nhất quán và chuẩn quen thuộc | 3 | F1, F5 → 4 |
| 5 | Ngăn lỗi | 3* | F2, F3 và kiểm tra mutation guardrails → 4 |
| 6 | Nhận diện thay vì phải nhớ | 2 | F3, F4, F5 → 3 |
| 7 | Hiệu quả thao tác | 2 | F2, F3 → 3 |
| 8 | Tối giản và đúng tính cách | 2 | F1, F2 → 3 |
| 9 | Chẩn đoán/phục hồi lỗi | 3* | F5 và thử lỗi thực tế → 4 |
| 10 | Trợ giúp/tìm hỗ trợ | 2 | F5 → 3 |
| **Tổng** | | **26/40** | Không quan sát thấy P0 trong scope đã thử |

\* Có phần dựa trên source: confirmation, owner/identity guards, unavailable/retry branches đã hiện diện; không ép network failure hoặc submit thay đổi để chứng nhận hành vi đó.

**Design specificity:** model NVX thật tạo dấu ấn DTH; các tab/spec rows/ledger là pattern quen thuộc hữu ích cho thao tác. Tuy nhiên màu pearl và không gian showroom hiện tại chưa tạo môi trường Account đen/Hyper Blue mà người dùng yêu cầu. Cơ hội lớn nhất là tổ chức quanh quyết định/tác vụ của khách, rồi định nghĩa visual world trong demo, thay vì chỉ đổi màu hoặc lặp panel.

**Điểm đang tốt:** (1) xe thật đã render và người dùng không cần orbit mới dùng Account; (2) default/shopping, Saved Build/order và demo payment/real charge được phân biệt trung thực. Receipt kết thúc luồng bằng thông tin no-charge rõ ràng.

**Cognitive load:** mức vừa. Ba chỗ yếu là phân cấp tác vụ (F2), buộc nhớ/đoán danh tính đơn (F3), và giấu ngữ cảnh cần thiết (F4/F5). Năm control Garage nằm trong các nhóm khác nhau, không phải năm CTA đồng hạng; vấn đề là chọn xe lưu lại xuất hiện sau stage. Về cảm xúc, NVX thật là điểm mạnh, tìm xe/nhận đơn là các đoạn hụt, receipt demo rõ ràng giúp khôi phục tin cậy.

## 5. Năm vấn đề ưu tiên — toàn bộ findings

| ID | P / H | Vị trí cụ thể | Vấn đề và ảnh hưởng | Hướng sửa |
| --- | --- | --- | --- | --- |
| **F1** | **P1**, H8/H4 | `frontend/src/shop/account/private-garage-controls.css:3`; `frontend/src/experience/commerce23/private-garage.css:116` | Render desktop/mobile vẫn là pearl/light-blue showroom. Đây là lệch brief đã chốt, không phải lỗi không chạy. Chỉ reskin màu sẽ để nguyên thứ bậc tác vụ cũ. | Dựng demo đen/Hyper Blue có workspace mới, typography/ánh sáng phục vụ tác vụ; giữ vật liệu GLB gốc và contrast. Không tích hợp ngay. |
| **F2** | **P2**, H6/H7/H3 | `frontend/src/experience/commerce23/Account23.jsx:246`; `private-garage.css:179,378` | Tại 1280×720 và 390×844, selector xe đã lưu nằm ngoài viewport đầu. Mobile ưu tiên stage/Explore 3D trước quyết định chọn xe. Ở 1440×900, Saved vehicles bắt đầu khoảng y=760 và phần sau vẫn phải cuộn. | Đưa chooser saved/current vào vùng làm việc đầu, hiển thị trạng thái cần thiết gọn; co stage theo tác vụ. Không trộn preview/default/shopping. |
| **F3** | **P1**, H6/H2 | `frontend/src/shop/account22a/AccountPanels22A.jsx:16`; list API `backend/commerce/app.mjs:28` | Order row chỉ có ID/ngày/count/total/demo status. Khách phải nhớ ID hoặc mở từng đơn để tìm sản phẩm/xe. Fixture cùng giá/ngày phơi rõ sự phụ thuộc vào ID; thêm tên không bảo đảm phân biệt các đơn thật sự giống hệt nhau, nhưng hỗ trợ nhận diện các đơn khác nội dung. | Dùng tên sản phẩm đầu và xe từ `order.lines`, count và thumbnail thật nếu có; order reference là thông tin phụ vẫn giữ để đối chiếu. Giữ snapshot name khi catalog thay đổi. |
| **F4** | **P2**, H1/H6 | `frontend/src/shop/account22a/AccountPanels22A.jsx:18`; `frontend/src/shop/account/AccountPage.jsx:119` | Payment status/method chỉ xuất hiện sau khi mở receipt; Orders list chỉ ghi “Demo confirmed”. Khách tìm lịch sử thanh toán không có cue rõ. | Trong workspace Orders, thêm view/nhãn Payment facts dựa trên order, hoặc status ngắn ở row. Chỉ dùng `simulated`/method thực có; không dựng giao dịch/provider history giả. |
| **F5** | **P2**, H10/H6/H4 | `frontend/src/experience/commerce23/Account23.jsx:23`; `frontend/src/experience/refinement232/Support232.jsx:42` | Account không có Messages. Hội thoại admin nằm sau “Support” nổi, trên mobile chỉ còn bubble icon. Khách phải tự suy ra nơi tìm lại lịch sử tin nhắn. | Cho Messages một entry có nhãn trong Account, tái sử dụng provider/ChatThread và acknowledgement/retry/read-state hiện có. Không tạo chat/API song song hoặc tự gửi tin. |

Không có thêm danh sách lỗi phụ ngoài năm vấn đề này. Các giới hạn API như Profile editing/real payments được ghi là capability gaps, không giả định chúng là lỗi visual có thể sửa bằng CSS.

## 6. Hai góc nhìn người dùng

- **Người mới / người dùng mobile bị phân tâm:** Start a build dễ hiểu nhưng selector xe lưu và Messages không ở nơi họ kỳ vọng; F2/F5. Navigation và nhiều touch target đã dùng được ở 390px.
- **Khách quay lại / người lập build:** Saved Build nêu được xe/part/estimate, nhưng Orders thiếu mức nhận diện tương đương, payment facts phải mở receipt; F3/F4. Search hiện có là nền tảng tốt cần giữ.

## 7. Ba bố cục khác nhau — đều chưa duyệt

### A. Sân khấu tác vụ — đề xuất dựng demo đầu tiên

**Cấu trúc:** header DTH gọn + một task dock có nhãn luôn thấy + một stage trung tâm. Garage mặc định để xe lệch tâm, chooser xe lưu nằm ngay cạnh title; không có cột phải làm vùng nội dung cố định. Chọn chức năng làm stage chuyển sang workspace của chính tác vụ, thay vì mở thêm một panel cạnh xe.

- **Profile:** chiếm stage thành tờ hồ sơ rộng, chỉ dùng các trường thật đang hỗ trợ; ngữ cảnh xe rút thành một chip gọn.
- **Garage:** chooser Versions/Builds gần model; chọn một đối tượng rồi preview. Saved/default/shopping vẫn là ba ý nghĩa riêng.
- **Orders:** ledger toàn stage, tên part + xe là chính; chọn row chuyển sang receipt inline với nút Back và payment facts trong cùng vùng cuộn.
- **Messages:** stage thành hội thoại, composer bám đáy; giữ draft khi đổi chức năng, không buộc mở Support popup.

**Đánh đổi:** trong tác vụ dữ liệu, xe không còn lớn; phải giữ điểm quay lại Garage và context đủ rõ. Bù lại, thông tin dài và mobile có diện tích làm việc tốt nhất. Phù hợp nhất với brief một workspace, ít nội dung mặc định và việc từ chối universal right panel.

### B. Object navigator — master/detail theo đối tượng

**Cấu trúc:** một danh sách đối tượng mảnh ở trái, vùng làm việc chính rộng bên cạnh, task switcher trên cùng. Đây là công cụ quản lý “xe/build/đơn” thay vì showroom với các chức năng giấu sau model. Không dùng lưới card.

- **Profile:** takeover cả vùng làm việc thành hồ sơ, không nhét vào pane phải.
- **Garage:** navigator liệt kê xe/Build; chọn xe thì vùng chính preview, chọn Build thì vùng chính hiển thị cấu hình.
- **Orders:** navigator đổi thành danh sách đơn có part/xe; receipt hiện cạnh danh sách. Chỉ kiểu đối tượng phù hợp mới dùng master/detail.
- **Messages:** một hội thoại chiếm workspace; không dựng conversation list giả khi hệ thống chỉ có một support conversation.

**Đánh đổi:** hiệu quả cho khách quản lý nhiều record và chuyển qua lại nhanh, nhưng màn hình mặc định có nhiều thông tin hơn A; mobile phải dùng list → detail với Back rõ. Chọn hướng này nếu việc tra cứu thường xuyên quan trọng hơn chất showroom.

### C. Garage launcher — công cụ riêng cho từng loại việc

**Cấu trúc:** default gần như chỉ có xe lệch tâm, tên xe và launcher Account có nhãn. Launcher là menu tác vụ ngắn; menu đóng trước khi mở đúng công cụ. Không có một panel nội dung dùng cho tất cả.

- **Profile:** dialog giữa màn hình, gọn theo trường thật.
- **Garage:** shelf toàn chiều ngang từ dưới, chọn Versions/Builds; model phía trên phản hồi lựa chọn.
- **Orders:** sổ toàn màn hình với row mở rộng/receipt và payment facts inline.
- **Messages:** conversation sheet ở trái với composer bám đáy, thay vì lặp panel phải. Trên mobile chuyển thành một view đầy đủ.

**Đánh đổi:** default thoáng và 3D có sức hiện diện nhất; đổi lại tốn thêm một thao tác, khó khám phá hơn A và phải quản lý nhiều kiểu focus/close. Chỉ một công cụ được mở mỗi lần, không stack popup. Không đề xuất làm demo đầu vì ưu tiên hiện tại là thao tác Account rõ ràng.

### Mục tiêu demo A tiếp theo

Dựng một demo tương tác **riêng**, không thay `/account`: Garage mặc định → đổi preview → Profile → Orders/list/receipt/payment facts → Messages/draft → quay lại Garage. Desktop 1440×900 và mobile 390×844; một renderer, pause render khi task dữ liệu che stage, giữ lựa chọn/draft/focus, hỗ trợ reduced motion và empty/error. Dùng GLB gốc và fixture có nhãn; không fake Profile save API hoặc giao dịch thật. Đây là đề xuất, chưa bắt đầu xây demo trong lượt này.

## 8. Bằng chứng và file tài liệu

- Product context: `frontend/PRODUCT.md`.
- Surface brief: `frontend/.impeccable/surfaces/src-experience-commerce23-account23-jsx.md`.
- Báo cáo đầy đủ: file này; snapshot Impeccable của cùng target được lưu riêng bằng critique-storage.
- B evidence và 14 ảnh: `frontend/.impeccable/review/account-assessment-b.md`, `account-assessment-b.detector.json` và các `account-b-*.png` cùng thư mục. Đây là review artifacts, không phải app assets.
- Hash manifest: `artifacts/impeccable-account-20261204/ui-source-before.json` và `ui-source-after.json`: **476/476 file `frontend/src` giữ nguyên, 0 thay đổi**.

Skill đã đọc: `E:/Greenwich/Final-Project_GRE/DTH-SHOP/.agents/skills/impeccable/SKILL.md` v4.13.2; playbooks `reference/init.md`, `reference/critique.md`; A tự đọc `reference/critique-rubric.md`. Source/UI guidance frontend-design và web-design-guidelines được đọc theo AGENTS. Đọc hướng dẫn không được coi là đã chạy một audit khác.

Các ý tưởng bố cục không được ghi thành DESIGN.md, token hay approval. Không sửa ứng dụng, dependency, auth/API contract, GLB, credentials/Atlas hay các demo cũ; không commit/push/deploy. Bài critique không có build/test pass claim vì lượt này không sửa mã ứng dụng.
