# Chạy và demo chức năng desktop DTH — 08/12/2026

**Bổ sung cùng ngày:** Luồng mới đặt cọc trước, khách tự đến shop, báo công lắp và thu phần còn lại được chạy bằng `node tools/run-desktop-test-api.mjs --payments`. Xem [hướng dẫn đặt cọc/lắp đặt](DTH_DEPOSIT_WALK_IN_20261208.md) để dùng chính sách DTH đã xác nhận và kiểm thử TEST provider. Những bước checkout/giao hàng demo bên dưới vẫn mô tả chế độ lịch sử khi không bật `--payments`; không dùng chúng để nghiệm thu luồng cọc mới. Không có booking.

## Phạm vi và điều kiện

Ứng dụng chính React/Vite tại `http://127.0.0.1:5173`, API Express hiện có tại `http://127.0.0.1:5000/api/shop`. Không dùng các server demo thiết kế ở cổng 5190 hoặc một giao diện preview riêng. Chỉ desktop/laptop: 1366×768, 1920×1080 và cửa sổ thu hẹp hợp lý. Mobile ngoài phạm vi; nâng cấp trình diễn 3D làm sau.

Cần Node thuộc phiên bản hỗ trợ trong `package.json` (22.12–22.x hoặc 24.x), npm, dependencies theo lockfile và MongoDB local. Nếu dependencies đã có, không cần cài/upgrade lại. Trên checkout mới, dùng `npm ci`. Giữ nguyên GLB/ảnh tại `frontend/public`, bao gồm NVX V2/V3 và asset phụ tùng. Không chạy Meshy, ghi credentials vào frontend, reset/seed catalog đang dùng hoặc đổi published bindings để demo.

## Lựa chọn dữ liệu kiểm thử an toàn

### API local cô lập, không cần Atlas

Từ thư mục `E:\Greenwich\Final-Project_GRE\DTH-SHOP\DTH-3D-Commerce`, terminal thứ nhất:

```powershell
node tools/run-desktop-test-api.mjs
```

Launcher dùng **current `makeApp()`/route/schema/service** với một tiến trình MongoDB local do chính nó sở hữu, cổng Mongo do hệ điều hành cấp và database ngẫu nhiên. Chỉ sao chép catalog snapshot ngày 06/12 vào database riêng; `ohlins` là dữ liệu/GLB sẵn có, không phải model được generate mới. Snapshot là dữ liệu kiểm thử có ghi ngày, không được mô tả là live catalog ngày 08/12.

Cần `mongod.exe` đã cài tại đường dẫn mặc định `C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe`, hoặc chỉ định executable local bằng `DTH_MONGOD_TEST_EXECUTABLE`. Tool không tải MongoDB, không đọc `backend/.env`, không kết nối Atlas và không tạo sẵn tài khoản/mật khẩu. Cổng API mặc định vẫn là **5000** để dùng đúng Vite proxy. Nếu cổng có listener khác, tool báo lỗi và dọn tài nguyên của nó; không kill tiến trình khác hoặc tự đổi cổng để che lỗi.

Database, state AI kiểm thử và dữ liệu phiên nằm trong thư mục tạm riêng dưới workspace. Dữ liệu còn trong suốt lượt demo, refresh và đăng xuất/đăng nhập lại. Khi dừng launcher, dữ liệu kiểm thử được dọn; đây không phải công cụ phục hồi hay di chuyển production. Các mutation AI Asset bị chặn trong launcher này để tránh generation/download/export ngoài ý muốn. Trường hợp xuất bản được kiểm tra riêng bằng runner cô lập phía dưới.

### Backend phát triển đã được cấu hình

Nếu đã có backend đúng dự án và database kiểm thử được xác định rõ, có thể tái sử dụng thay vì chạy launcher. Chỉ khi chưa có listener hợp lệ mới dùng:

```powershell
npm run dev --workspace backend
```

`backend/server.mjs` đọc cấu hình hiện có; không đưa URI/mật khẩu vào tài liệu hoặc log chia sẻ. Không chạy lệnh này với cấu hình Atlas/production chỉ để thử. Không chạy `npm run seed` như một bước sửa lỗi dữ liệu: baseline seed không chứa toàn bộ catalog AI hiện hành. Chỉ operator mới được lựa chọn/provision một database kiểm thử phù hợp.

## Chạy frontend và kiểm tra kết nối

Terminal thứ hai, cùng application root:

```powershell
$env:VITE_STORE_MODE = 'api'
npm run dev --workspace frontend
```

Nếu Vite đúng workspace đã chạy ở chế độ API, tái sử dụng nó. Chế độ `preview` không xác thực/lưu backend thật; `flow` là adapter khác, không dùng để nghiệm thu luồng này. Không đổi `.env` đang có chỉ để làm test chạy qua.

Kiểm tra read-only tại `http://127.0.0.1:5173/api/shop/health`: JSON phải có `success:true`, `demoOnly:true`, `paymentMode:"simulation"`. `/api/shop/products` phải trả catalog và `/api/shop/vehicles` phải có 3 ID NVX hợp lệ. Health chỉ chứng minh HTTP; danh sách dữ liệu và luồng lưu mới là bằng chứng database. Vite proxy cố định về `127.0.0.1:5000`; `ECONNREFUSED` nghĩa là chưa có API nghe cổng đó, không phải lỗi WebGL.

## Chuẩn bị hai tài khoản kiểm thử

1. Mở ứng dụng trong **profile trình duyệt/InPrivate kiểm thử mới**, dùng **Create a new account** để đăng ký một khách và một tài khoản dành riêng cho admin test. Launcher chỉ cấp Admin cho email giả có đuôi **`@dth.test`** đã đăng ký. Nhập mật khẩu tại UI; không ghi mật khẩu vào report, clip hoặc tài liệu. Không dùng tài khoản khách thật hoặc profile đang giữ giỏ/Build cá nhân.
2. Với launcher local, sau khi tài khoản admin test đã được đăng ký, gõ vào **terminal đang chạy launcher**:

   ```text
   grant-admin <email-admin-test-đã-đăng-ký>
   ```

   Đây là thao tác operator cho database tạm đã xác minh, không phải một API cấp quyền công khai. Chỉ thay role của đúng tài khoản hiện có và thu hồi các session của tài khoản đó; không tự tạo mật khẩu/tài khoản. Đăng nhập lại để nhận session admin.
3. Dùng hai cửa sổ/profile trình duyệt tách biệt cho khách và admin. Giữ mỗi vai trò ở đúng session khi xử lý đơn/tin. Đăng ký công khai luôn tạo customer; nhập một role trên form không thể cấp quyền admin.

Nếu dùng backend phát triển khác, chỉ operator của database kiểm thử đó được cấp role qua cơ chế `admin:grant` hiện có. Không chạy lệnh grant với URI mặc định/production chưa kiểm tra.

## Kịch bản demo theo thứ tự

| Bước | Thao tác trong ứng dụng chính | Kết quả mong đợi |
| --- | --- | --- |
| 1. Đăng nhập | Khách dùng Sign in; sau intro hiện có mở Account qua navigation hoặc `/account` | Phiên customer thật; Profile hiển thị đúng email và dữ liệu hiện có. Profile hiện là thông tin chỉ đọc, không giả lập editor. |
| 2. Chọn xe | Trong Garage preview V2; có thể lưu/default V3 trước để đối chiếu. Bấm **Start a build** cho V2 | Editor mở đúng `yamaha-nvx-v2`; preview/Build không tự ghi đè default V3. Shopping là trạng thái riêng, chỉ đổi qua hành động chọn xe shopping rõ ràng. |
| 3. Cấu hình | Ở **Build**, chọn Ohlins TTX hoặc part có mapping hợp lệ | ID part đúng; viewer model thật khi asset sẵn sàng. Chọn part là dữ liệu cấu hình, không tự chứng minh đã lắp vật lý lên xe. |
| 4. Lưu | Đặt tên và **Save build** | Chỉ hiện thành công sau ACK; URL/record có build ID ổn định. |
| 5. Mở lại/cập nhật | Account → Garage → Saved builds → refresh → **Continue build**; đổi một part hợp lệ rồi **Save changes** | Đúng xe/part và cùng build ID, revision cập nhật; không thêm bản ghi trùng. Có thể đăng xuất/đăng nhập lại và mở build của đúng chủ. |
| 6. Sản phẩm/giỏ | Shop hoặc Studio → đúng Product Detail → chọn xe, số lượng → Add/pre-order to bag | Ohlins ID `ohlins`, finish Yellow - Black. Trong snapshot: 25.000.000 VND, preorder; quantity 2 là 50.000.000 VND trước thay đổi dữ liệu test. Không đổi trạng thái thành in-stock để demo. |
| 7. Checkout | Review bag → Checkout, nhập thông tin liên hệ giả hợp lệ, xác nhận demo và đặt đơn | Backend kiểm tra giá/điều kiện; một thao tác gửi tạo một order, clear chỉ các dòng đã ACK. Không charge/ship thật. |
| 8. Account Orders | **View order in Account**, ghi đúng ID đơn; refresh trang | Đúng snapshot SKU/xe/quantity/giá/tổng, trạng thái đơn tách khỏi **Simulated — no charge**. |
| 9. Admin | Session admin vào `/admin/orders`, tìm ID, chọn transition hợp lệ → **Update demo status** | ACK mới cập nhật UI. Ví dụ Demo confirmed → Demo processing. Không thay payment/snapshot; transition sai hoặc session customer bị từ chối. |
| 10. Khách | Trở lại chi tiết đơn → **Refresh order** | Đúng trạng thái mới, vẫn payment mô phỏng và dữ liệu đặt hàng cũ. |
| 11. Messages | Khách Account → Messages gửi một tin test; admin Account → Messages tìm email khách và xem Waiting; trả lời | Đúng một hội thoại; lịch sử có ACK. Sau reply server xác nhận, hội thoại chuyển Active; read/online không tự tính là reply. Khách thấy đúng trả lời. |
| 12. Kết thúc | Khách đăng xuất, thử trang private rồi đăng nhập lại | Không lộ dữ liệu tài khoản khác; build/order/history vẫn đọc được khi API local còn chạy. |

Statement/Studio hiện có vẫn giữ nguyên. Không cần chứng minh camera cinematic, shader, parallax hoặc animation mới để qua các bước nghiệp vụ này.

## Trường hợp xuất bản và kiểm thử tự động

Với frontend chính 5173 ở API mode đang chạy:

```powershell
node tests/browser/desktop-publication-20261208.mjs
node tests/browser/desktop-functional-20261208.mjs
```

Đây là runner kiểm thử, không phải server UI mới: dùng React thật, handler thật, dữ liệu/job thử và asset sẵn có trong vùng riêng. Publication runner kiểm tra export asset→review Admin Product→visibility→Shop/Product/Studio trên bản sao/fixture; không publish công khai hay sửa GLB nguồn. Browser/API fixture và Mongo durability được báo cáo riêng. Đọc kết quả thực tế tại `artifacts/desktop-functional-20261208/`; không suy ra PASS chỉ từ việc chạy lệnh.

Frontend build và test API liên quan:

```powershell
node --test tests/checkout-recovery-20261206.test.mjs tests/demo-order-lifecycle.test.mjs tests/saved-builds236.backend.test.mjs tests/account-inbox.backend.test.mjs
npm run build --workspace frontend
```

Runner cần Chrome/Playwright đã có; không tự cài/upgrade dependency hoặc dùng dữ liệu thật khi thiếu môi trường. Một số sandbox cần cho phép loopback để mở các API kiểm thử do test sở hữu.

## Giới hạn và cách xử lý khi bị chặn

- Nếu thiếu `mongod.exe`, launcher phải dừng rõ ràng; cài/cung cấp executable local phù hợp hoặc dùng database kiểm thử do operator xác định. Không chuyển sang Atlas tự động. Nếu cổng 5000/5173 bận, xác minh PID/command/API; tái sử dụng đúng instance hoặc dừng đúng tác vụ đã xác định, không kill toàn bộ Node.
- V1 chưa có GLB local được khai báo; demo model thực tế dùng V2/V3. Không mượn V3 cho V1. Fitted replacement cần part-ready vehicle, stock isolation, exact asset/hash/space bindings và calibration đã duyệt. Đây là điều kiện chức năng/asset riêng, không được gộp vào backlog hiệu ứng hoặc dựng transform phỏng đoán.
- Raw contact checkout chỉ giữ trong memory qua session-expiry flow của SPA; hard reload cần nhập lại contact. Bag/pending intent theo cơ chế hiện có; nếu mất ACK hãy retry cùng ý định hoặc kiểm tra Orders trước khi tạo đơn khác.
- Payment, shipment và inventory reservation thật không thuộc demo. Profile editor mới, transaction provider history và fitment chứng nhận không phải capability đã có.
- Dữ liệu launcher là disposable và bị dọn khi dừng; không dùng làm bản lưu cá nhân. Dừng bằng `stop` trong terminal hoặc Ctrl+C; cleanup chỉ dọn tài nguyên/thư mục do launcher sở hữu. Vite được dừng riêng nếu chính bạn đã khởi chạy nó.
- Mobile nằm ngoài phạm vi; nâng cấp hiệu ứng theo `DTH_VISUAL_3D_BACKLOG.md`. Native zoom, GPU/FPS, production Atlas và full-catalog physical fitment không được chứng nhận bởi các kiểm thử cô lập.

Kết quả và blocker cuối cùng được tổng hợp trong [bảng trạng thái nghiệm thu](DTH_DESKTOP_FUNCTIONAL_READINESS_20261208.md).
