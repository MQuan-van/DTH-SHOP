# DTH Private Garage — Sign in và Create account

Ngày kiểm tra 2026-11-15. Mẫu duyệt là bản navy/black trong `DTH_Private_Garage_Approved_Handoff.zip`. Đã đọc board, năm ảnh crop, README và manifest. Các ảnh tham chiếu chỉ dùng để đối chiếu. Nhánh `feat/story-shop-ultra-pc-20261026`, HEAD `12df868`.

**FUNCTIONAL READY** với bộ kiểm tra trình duyệt dùng API giả lập. Nghiệm thu hình ảnh cuối còn thiếu ảnh garage trong nhà và ảnh cận TTX sạch. Các số đo của lượt chỉnh mới nhất và lượt trước được lưu riêng.

## Final UI polish — 2026-11-15

Luồng xác thực thực tế trên frontend là `StoreApp → AccessBoundary181 → AccessScreen181`. Khách mở `/account` và người mở `/login` gặp cùng màn xác thực. Chrome chụp trước và sau tại zoom 100%, DPR 1, visual viewport scale 1 và không có CSS zoom, scale hoặc transform trên shell. Ảnh desktop cắt riêng từ mẫu duyệt có kích thước 1367 × 596 (2,29:1), khác các viewport nghiệm thu 1440 × 900 (1,60:1) và 1366 × 768 (1,78:1). Dùng mẫu để đối chiếu bố cục, độ ưu tiên và kiểu chữ.

| Viewport | Form Sign in, rộng × cao | Cao input / CTA | Cỡ chữ heading / body / nhãn | Mép dưới CTA Create account |
| --- | --- | --- | --- | --- |
| 1440 × 900 | 374,4 × 214,7 → 396 × 225,6 | 48 / 50 → 50 / 54 | 70,56 / 15,12 / 13 → 70,56 / 16 / 14 | y708,5 → y791,4 |
| 1366 × 768 | 355,2 × 214,7 → 375,6 × 225,6 | 48 / 50 → 50 / 54 | 66,93 / 14,34 / 13 → 66,93 / 16 / 14 | y679,8 → y722,4 |
| 390 × 844 | 346,3 × 214,7 → 346,3 × 219,6 | 48 / 50 → 48 / 52 | 44,07 / 14 / 13 → 44,07 / 15 / 14 | y802,6 → y808,9 |

Số đo theo CSS px. Input và disclosure giữ 16 px và 13 px. Ở 1440 × 900, heading Sign in dịch từ y150,2 xuống y218,8 để cân với thân xe. Form, nút chuyển chế độ và logo chung trục lề. Cả hai mode dùng cùng hàng mở đầu và vị trí trường Email. Khi chiều cao giảm, đăng ký mở rộng theo luồng cuộn.

Ảnh nguồn NVX là WebP 1280 × 1707 ở desktop và 640 × 853 ở mobile. Khung desktop 1440 × 900 hiển thị khoảng 884 × 900 px sau khi tăng khoảng thở cho bánh trước. Sau lần xem ảnh đầu, giảm mép dọc nhìn thấy bằng chuyển alpha nhẹ ở phía phải. Bánh, đầu xe và phần gương thấy được trong ảnh gốc còn trong khung. Chú thích chỉ ghi Yamaha NVX. TTX tiếp tục dùng render alpha 352 × 352 của cả cặp phuộc. Ảnh NVX đường phố và góc render TTX giới hạn khả năng khớp ánh sáng xưởng và góc cận của mẫu.

Trường nhập dùng nền navy sâu và viền dễ nhận hơn. Nút mắt có bề rộng 44 px, cao 44 px trên mobile và 46 px trên desktop. Access help cao 44 px. CTA cắt góc nhấn bằng chuyển động của mặt nút và mảng mũi tên, giữ vùng bấm và vị trí chữ. Vòng focus nằm ngoài hình cắt. Khi submit, spinner có vị trí riêng và form thể hiện đang xử lý bằng `aria-busy`. Phần này áp dụng Frontend Design và Design System cho tỷ lệ/màu, Emil cho trạng thái tương tác, và truy vấn focus trong UI/UX Pro Max. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md)

Thông báo hết phiên được đặt trong vùng phản hồi giữa thanh mode và form. Đã xác định cuộc đua khi đăng xuất: server kết thúc luồng sự kiện chat trước khi trả phản hồi logout. Frontend ghi nhận thao tác chủ động ở tab gọi logout để tránh cảnh báo hết phiên trong khoảng đó. Trạng thái xác nhận mất phiên trong ứng dụng vẫn có thông báo và lỗi mạng có thao tác thử lại riêng. Khi mở mới, `/auth/me` trả `user: null` cho cả trình duyệt khách và cookie cũ, nên ứng dụng hiển thị form bình thường. Hành vi kết thúc luồng chat trên các thiết bị khác vẫn theo sự kiện hiện có. API xác thực, cookie, CSRF và thời hạn phiên tiếp tục dùng hợp đồng hiện hành.

| Viewport | Sign in | Create account |
| --- | --- | --- |
| 1440 × 900 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-sign-in-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-sign-in-1440.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-register-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-register-1440.png>) |
| 1366 × 768 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-sign-in-1366.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-sign-in-1366.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-register-1366.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-register-1366.png>) |
| 390 × 844 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-sign-in-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-sign-in-390.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-register-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-register-390.png>) |

Các tệp chỉnh ở lượt này gồm `frontend/src/experience/access181/AccessScreen181.jsx`, `frontend/src/experience/access181/private-garage-access.css`, `frontend/src/experience/access181/access.logic.mjs`, `frontend/src/shop/useStore.jsx`, `frontend/src/shop/support/SupportProvider.jsx`, `tests/login181.test.mjs`, `tests/browser/auth-approved.mjs` và báo cáo này.


- **PASS · Chrome/Playwright** ở chín viewport, gồm 1440 × 900, 1366 × 768 và 390 × 844, cùng zoom thật 200% (720 × 450 CSS px, DPR 2) và reduced motion. Đổi mode giữ vị trí trường Email với chênh lệch 0 px. Đã thử focus bàn phím, Show/Hide, Access help, phản hồi nhấn, default, hover, invalid, disabled và pending. [Số đo trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-before-metrics-views-flows.json>) · [Số đo sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-metrics.json>) · [Zoom 200%](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-zoom200-register.png>)
- **PASS · Contrast đo từ CSS Chrome**. Chữ input 17,42:1, placeholder 7,20:1, viền input 4,03:1 và viền lỗi 7,94:1. Autofill có chữ 13,79:1 và viền 3,19:1. Chữ CTA có giá trị thấp nhất trong các điểm màu gradient là 5,45:1 mặc định, 4,87:1 khi hover và 8,09:1 khi đang gửi. [Autofill](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-autofill.png>) · [Focus nút](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-focus-submit.png>)
- **PASS · Xác thực với API fixture**. Khách mới, đăng xuất với SSE đến trước HTTP, phiên mất khi đang sử dụng, lỗi mạng 503 và nút thử lại có trạng thái riêng. Kiểm tra validation, mismatch, CSRF, khóa submit lặp, trả về route đích sau đăng nhập/đăng ký, và nhập tiếp sau lỗi ảnh. [Hết phiên](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-expired-session.png>) · [Đăng xuất](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-sign-out.png>) · [Email sai](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-invalid-field.png>) · [Đang gửi](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-final-polish/auth-approved-after-submitting-sign-in.png>)
- **PASS · Kiểm thử và build**. 193/193 kiểm thử Node liên quan, `npm run build --workspace frontend` đạt trong 7,77 giây.
- **NOT RUN**. Backend Atlas thật, điện thoại vật lý, trình quản lý mật khẩu và kiểm tra thủ công bằng trình đọc màn hình. Autofill được kiểm tra bằng pseudo-class nguyên bản của Chrome qua DevTools trên hai trường dùng dữ liệu giả. Các tỷ lệ trên áp dụng cho những cặp màu được đo.


## Chỉnh khung ảnh và đổi chế độ

| Trước | Sau | Vì sao |
| --- | --- | --- |
| Ở 1440 × 900, ảnh 893 × 720 px bắt đầu ở y25. Ở 1920 × 1080, ảnh 1190 × 960 px bắt đầu ở y30. | Ảnh phủ từ y0 đến đáy ở cả hai kích thước. Nền đường gốc đi liền với không gian bên phải. Chú thích Yamaha NVX nằm bên dưới xe trên khung ảnh. | Bỏ mép ngang giống khung ảnh rời, giữ gương và hai bánh trong ảnh gốc. |
| Đổi chế độ làm ô Email và hàng chọn mode dịch 2,80 px ở 1366 × 600 và 7,73 px ở 880–930 × 700. | Mỗi mode chia sẻ cùng một hàng Grid tính theo nội dung dài hơn. Chrome đo dịch chuyển 0 px ở cả chín kích thước sau sửa. Chỉ tiêu đề đang hiện tham gia thứ tự focus và cây accessibility. | Người dùng có thể đổi mode mà không phải tìm lại ô Email. |
| Ở 880–930 × 700, ảnh trên đầu đẩy nút Sign in xuống dưới màn đầu. | Giảm chiều cao vùng ảnh trên tablet thấp. Cả vùng bấm 50 px nằm trong màn đầu. | Thấy hành động chính sớm, Create account vẫn cuộn tự nhiên để đủ ba trường. |
| Kéo rộng ảnh khi màn thấp có thể cắt mất gương hoặc bánh. | Giới hạn khung theo chiều cao ở màn siêu rộng. 2560 × 800 giữ xe trong khung 904 × 800, nên khoảng chuyển giữa form và ảnh rộng hơn. | Bảo toàn tỷ lệ và chủ thể trong ảnh nguồn dọc 1280 × 1707. |

Frontend Design chỉ dẫn nối khung ảnh với nền để xe là điểm nhìn chính. UI/UX Pro Max cung cấp nguyên tắc dự trữ không gian để tránh nhảy nội dung. Emil và Design System định hướng giữ vùng bấm, thứ tự focus và các trạng thái nút nhất quán. Đặt một giao diện trực quan cho mỗi mode trong cùng hàng Grid cho phép React tiếp tục dùng chung form và các hàm xác thực. Chuyển động hiện tại dùng CSS transform có reduced motion theo hướng dẫn đã đọc về GSAP Performance.

| Viewport | Sign in | Create account |
| --- | --- | --- |
| 1440 × 900 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-before-sign-in-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-sign-in-1440.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-register-1440.png>) |
| 1920 × 1080 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-before-sign-in-1920.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-sign-in-1920.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-register-1920.png>) |
| 390 × 844 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-before-sign-in-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-sign-in-390.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-register-390.png>) |

**PASS** 192/192 kiểm thử. Production build đạt trong 7,25 giây. Chrome/Playwright kiểm tra chín kích thước, zoom 200%, reduced motion, heading, vùng bấm, luồng xác thực và xử lý lỗi với API giả lập. Phiên Atlas thật chưa được kiểm tra. [Số đo trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-before-metrics-views.json>) · [Số đo sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity-followup/auth-approved-after-metrics.json>)

Tập tin sửa ở lượt này gồm `frontend/src/experience/access181/AccessScreen181.jsx`, `frontend/src/experience/access181/private-garage-access.css` và `tests/browser/auth-approved.mjs`. Khung hình vẫn dùng ảnh NVX ngoài phố và ảnh render cả cặp TTX đã có trong dự án. Quy cách hai ảnh sạch để chốt hình ảnh nằm bên dưới.

## Visual Fidelity Correction — 2026-11-15

Đối chiếu board đã duyệt với ảnh Chrome trước khi sửa. Form và ảnh NVX nằm thấp trong màn rộng. Vạch sáng tách hình thành hai tấm. Bản chỉnh dùng lưới 40/60 trên desktop, canh hàng đầu form và logo theo một lề, mở ảnh đến mép phải và dùng một lớp chuyển màu chéo trên cùng nền. Viền ảnh giảm dần ở mép, còn thân xe được tăng sáng nhẹ. Tỷ lệ gốc và chi tiết bánh, đầu xe, gương được giữ theo ảnh chụp. Register đặt chữ Öhlins TTX sát ảnh, theo đúng kích thước render nguồn 352 px.

| Trước | Sau | Vì sao |
| --- | --- | --- |
| 1440 × 900, tiêu đề y247, ảnh 734 × 602 tại y174 | Tiêu đề y150, ảnh 893 × 720 tại y25 | Dùng khoảng trống phía trên cho chủ thể và đưa người xem đến form nhanh hơn |
| 1920 × 1080, tiêu đề y332, ảnh 979 × 803 tại y164 | Tiêu đề y175, ảnh 1190 × 960 tại y30 | Giữ ưu tiên cho xe trên desktop rộng, trong kích thước ngang nguồn 1280 px |
| Ở vòng đầu, đổi mode làm ô Email dịch khoảng 16 px tại 1440 và 25 px tại 1920 | Cùng vị trí ô Email và hàng chuyển chế độ ở 1440, 1920 và 390 | Giữ điểm thao tác khi chuyển giữa đăng nhập và đăng ký |
| Register có chú thích ở xa ảnh TTX | Chú thích ngay dưới render, điểm sáng cùng nền với Sign in | Làm rõ ảnh đang chỉ đến sản phẩm nào |
| CTA góc chéo thiếu phản hồi riêng ở phần mũi tên | Mặt nút cao 50 px, giữ vùng bấm, cạnh trên và màu nhấn riêng cho mũi tên, đổi màu khi nhấn | Báo rõ lúc kích hoạt mà không dời vùng click |

Các vị trí là CSS px tính từ đỉnh viewport. Kích thước trong bảng là vùng hiển thị ảnh. Ở 1366 × 600, Create account cho cuộn đến nút. Ô Email còn chênh khoảng 3 px khi đổi mode ở kích thước đó và 8 px ở 880–930 px. Hai nút và dòng demo của cả hai chế độ nằm trong viewport 390 × 844.

Ảnh nền chính vẫn là `afterhours-1280.webp` chụp ngoài đường ban đêm. Nền asphalt và ánh sáng của xưởng trong mẫu là khác biệt còn lại. Cần `nvx-garage-clean.webp` chụp trong garage, khoảng 2400 × 1500 có khoảng an toàn quanh bánh, đầu xe và gương. Màn Create account cần `ohlins-ttx-detail-clean.webp` khoảng 1600 × 1600 để đạt góc cận của mẫu.

Frontend Design và Design System áp dụng cho một bố cục có chung hàng canh, chiều rộng form và nền. UI/UX Pro Max dùng tra cứu `form label contrast focus` và `layout shift responsive controls` để rà focus và dự trữ chiều cao vùng giới thiệu. Emil và hướng dẫn GSAP Performance áp dụng cho chuyển động mặt nút và chỉ báo mode bằng CSS transform. React dùng lại một component form và callback xác thực hiện hành. Playwright xác nhận vùng bấm, focus, reduced motion và luồng API fixture. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md)

| Viewport | Sign in | Create account |
| --- | --- | --- |
| 1440 × 900 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-before-sign-in-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-sign-in-1440.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-register-1440.png>) |
| 1920 × 1080 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-before-sign-in-1920.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-sign-in-1920.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-register-1920.png>) |
| 390 × 844 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-before-sign-in-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-sign-in-390.png>) | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-register-390.png>) |
| 1366 × 600 | [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-sign-in-1366.png>) | [Sau khi cuộn tới nút](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-register-submit-1366.png>) |

- **PASS** 192/192 kiểm thử. Production build đạt trong 7,39 giây. `git diff --check` đạt.
- **PASS** Chrome/Playwright hai chế độ ở các viewport trên và 880, 930, 966, 1000 px. Zoom trình duyệt 200%, bàn phím, show/hide, lỗi ảnh, lỗi API, phiên hết hạn và return path đều được kiểm tra với dữ liệu giả lập. [Số đo trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-before-metrics-views.json>) · [Số đo sau và kết quả chức năng](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-fidelity/auth-approved-after-metrics.json>)
- **NOT RUN** Phiên Atlas thật và điện thoại vật lý.

Bản này sửa `AccessScreen181.jsx`, `private-garage-access.css` và bổ sung kiểm tra 1920 × 1080, vị trí Email, cùng vùng bấm trong `tests/browser/auth-approved.mjs`.

## Route và phạm vi

Màn [Sign in](http://127.0.0.1:5173/login) đi qua `StoreApp → AccessBoundary181 → AccessScreen181`. Create account dùng cùng route và cùng form. Các đường dẫn cần xác thực vẫn được gate xử lý. UI mới chỉ sửa `frontend/src/experience/access181/AccessScreen181.jsx` và `frontend/src/experience/access181/private-garage-access.css`. Kiểm thử trình duyệt nằm ở `tests/browser/auth-approved.mjs`.

Form tiếp tục gọi `authenticate`, dùng validation, request lock và identity epoch có sẵn. UI điều hướng qua kết quả API và access gate. Địa chỉ, cookie, CSRF và thời hạn phiên dùng backend hiện có. Mẫu có checkbox Keep me signed in và dấu xác nhận email. Phiên hiện tại không có tùy chọn thời hạn phía form, và chưa có bước xác minh email trong lúc nhập, nên UI bỏ hai tín hiệu này. Access help mở hộp thoại có nội dung và hỗ trợ Escape. Giữ giới hạn 12–128 ký tự, password visibility, autofill và demo disclosure.

## Bảng nghiệm thu hình ảnh

| Điểm | Kết quả trong trang thật | Phần khác reference |
| --- | --- | --- |
| Composition | Desktop dùng chung nền navy và ranh chéo, form trái, chủ thể phải. Mobile đặt ảnh trước form trong luồng cuộn tự nhiên. Logo và Access help nằm ở hai đầu hàng đầu. | Mobile giữ toàn thân xe trong vùng ảnh, và đăng ký được phép cuộn để đủ ba trường. |
| Crop ảnh | Sign in giữ bánh, đầu xe và chi tiết gương có trong ảnh gốc. Vòng hai làm mềm mép ảnh theo hai trục. Create account hiển thị render TTX trên nền navy. | **BLOCKED.** Ảnh NVX là ảnh ngoài phố vào ban đêm, chưa có khung garage trong nhà. Ảnh TTX hiển thị cả cặp phuộc ở 352 × 352, chưa có ảnh macro. |
| Hierarchy chữ | Desktop Sign in có Your build, your NVX / Welcome to / My DTH. Mobile giữ My DTH. Create account nhấn xanh vào Account. Vòng hai sửa slant bị tắt bởi quy tắc font-synthesis toàn app. | Dùng Arial Black đậm/xiên làm display và stack Manrope hiện có cho body. Board không kèm font. |
| Form | Nền field tối, label tách khỏi placeholder, icon email/lock, nút hiện/ẩn có tên truy cập, trạng thái lỗi và pending rõ. Desktop thử form 365–390 CSS px, input 48 CSS px. | Checkbox nhớ phiên và tick xác nhận email được bỏ theo phạm vi backend. Quảng cáo lợi ích không lặp lại thành một bảng ở chân màn hình. |
| CTA | Nút xanh 50 CSS px, mặt nút cắt chéo với vùng mũi tên riêng. Nút nhấn trong Chrome dịch mặt khoảng 1,77 px ở thời điểm lấy mẫu. Vùng bấm đứng yên và focus hiển thị bên ngoài. | Register ở viewport thấp hơn mức đã thử có thể cuộn tự nhiên. |

**Ảnh đang dùng.** `frontend/public/discovery174/afterhours-{640,1280}.webp` là ảnh dự án đã dùng và có thông tin chuyển đổi trong `discovery174/provenance.json`, kích thước 640 × 853 và 1280 × 1707, 58 KB và 152 KB. Chú thích trên màn chỉ ghi Yamaha NVX vì nguồn chưa định danh phiên bản. `frontend/public/previews/spatial25-stills/ohlins-ttx-0262d0bd.png` là render alpha sẵn có từ mô hình sản phẩm địa phương. [Nguồn ảnh TTX](DTH-STUDIO-SPATIAL25-WIDE.md)

**Ảnh cần bổ sung để chốt visual.** `nvx-garage-clean.webp`, khoảng 2400 × 1500, chừa viền hai bánh, đầu xe và gương để crop responsive. `ohlins-ttx-detail-clean.webp`, ít nhất 1600 × 1600, ảnh cận thân bình dầu và lò xo trên nền tối. Cả hai cần bản sạch trước khi ghép chữ hoặc UI.

## Skills đã áp dụng

| Skill | Quyết định | Bằng chứng |
| --- | --- | --- |
| Frontend Design | Theo bố cục được duyệt, typography đậm nghiêng, ảnh là điểm nhìn của phần phải, chiều đọc mobile thay đổi theo mẫu | Ảnh desktop/mobile, vòng hai sửa độ nghiêng và đường biên ảnh |
| UI/UX Pro Max | Chạy truy vấn `accessible authentication form` và `motion button press feedback`. Giữ autofill, phản hồi submit và thao tác khi giảm chuyển động | Autocomplete của cả hai mode, pending, lỗi và retry được kiểm tra trong Chrome |
| Design System | Token riêng cho màn tối gồm pearl, navy, blue, accent và màu focus. Dùng cùng hình dáng cho CTA và nút chuyển mode | Biến CSS ở đầu `private-garage-access.css`, input/CTA được đo trong browser |
| Emil Design Engineering và Animation Performance | Press có phản hồi dưới 160 ms, hit area cố định, indicator dùng transform, thao tác bàn phím đổi state tức thì | So sánh trước/sau và Chrome reduced motion. CSS đảm nhiệm trình bày, Promise của API quyết định điều hướng |
| Web Interface Guidelines và React Best Practices | Giữ shell ổn định khi đổi mode, cô lập lỗi ảnh theo loại, icon SVG trang trí ẩn khỏi trình đọc màn hình, form dùng native labels và named controls | Kiểm tra focus, Escape, ảnh lỗi vẫn nhập và submit được. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) |
| Verification / Playwright | Kiểm tra route thật qua API fixture, chụp trước/sau cùng viewport, bao gồm login và registration | Ảnh và số đo trong mục kiểm thử |

## Kiểm thử và ảnh

- **PASS** 192/192 kiểm thử liên quan đến access gate, validation, role và return path, phiên, account và support. `git diff --check` đạt.
- **PASS** `npm run build --workspace frontend`. Vite production build hoàn tất trong 9,15 giây.
- **PASS** Chrome/Playwright với API giả lập trên route thật. Đã kiểm tra Sign in và Create account ở 1366 × 600, 1440 × 900, 390 × 844, sau đó kiểm tra điểm đổi bố cục ở 880, 930, 966 và 1000 px. Không tràn ngang hoặc tải GLB. Ở 1366 × 600, toàn nút đăng ký nằm trong viewport sau khi sửa tiêu đề. Ở 880 px, chuyển sang bố cục xếp dọc để đường chéo không che bánh xe.
- **PASS** Chrome zoom 200% thật cho cả hai mode, với viewport 720 × 450 CSS px, không tràn ngang. Đã thử giảm chuyển động, Skip, focus bàn phím, show/hide, Access help và Escape.
- **PASS** Native validation, autocomplete metadata và paste, mismatch của confirm password, pending và khóa submit lặp, đăng nhập sai và đúng, đăng ký thành công, return path đến Profile, hết phiên, lỗi khi kiểm tra phiên, lỗi API submit và lỗi ảnh. Các thao tác tạo phiên/đăng ký được intercept trong fixture. Thông số autocomplete được kiểm tra qua DOM, không dùng kho mật khẩu cá nhân.
- **NOT RUN** Đăng nhập hoặc tạo tài khoản trên Atlas thật. Chưa kiểm tra trên điện thoại vật lý. Bố cục được chụp với ảnh tạm đang dùng trong dự án.

| Viewport | Sign in | Create account |
| --- | --- | --- |
| 1366 × 600 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-sign-in-1366.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-sign-in-1366.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-register-1366.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-register-1366.png>) |
| 1440 × 900 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-sign-in-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-sign-in-1440.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-register-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-register-1440.png>) |
| 390 × 844 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-sign-in-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-sign-in-390.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-before-register-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-register-390.png>) |

[Zoom 200%](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-zoom200-sign-in.png>) · [Ảnh tải lỗi](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-image-failure.png>) · [Kết quả browser](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/auth-approved/auth-approved-after-metrics.json>)

Để chạy lại, đặt `DTH_AUTH_APPROVED_SCREENSHOTS` trỏ tới thư mục ảnh và dùng `node tests/browser/auth-approved.mjs`. Có thể dùng `DTH_PLAYWRIGHT_MODULE` và `DTH_CHROMIUM_EXECUTABLE` để trỏ tới bản Playwright và Chrome đã cài. Script chạy Vite riêng, dùng API fixture và ghi ảnh với dữ liệu nhập kiểm thử. Trang local thường dùng địa chỉ `http://127.0.0.1:5173/login`. Nếu đã đăng nhập, mở cửa sổ riêng tư để xem form.
