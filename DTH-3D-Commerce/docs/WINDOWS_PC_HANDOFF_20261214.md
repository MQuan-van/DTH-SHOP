# DTH — chuyển từ laptop sang Windows PC · 14/12/2026

## Repository và giới hạn bàn giao

- Repository: <https://github.com/MQuan-van/DTH-SHOP>.
- Git root: `E:\Greenwich\Final-Project_GRE\DTH-SHOP`.
- Ứng dụng/npm workspace nằm trong thư mục con `DTH-3D-Commerce`.
- Nhánh thực tế: `feat/story-shop-ultra-pc-20261026`, upstream `origin/feat/story-shop-ultra-pc-20261026`.
- Sau fetch ban đầu, local và remote cùng `12df868762baf7a63bbee2fe5c160c5da060ea93`, không có commit local chưa push trước lần bàn giao này.
- Git LFS đã được cấu hình cho `*.glb`. Không chuyển đổi hoặc rewrite lịch sử.

**Security gate:** lịch sử remote đã có một Meshy-key-shaped literal, được gỡ khỏi file hiện hành ngày 02/11. Ngày 14/12, chủ dự án cho biết chưa vô hiệu hóa key cũ và đang dùng key trên hai máy. Không thử key qua provider, không sửa credentials. Commit code sạch được phép; **push bị chặn cho tới khi xử lý/xác nhận key cũ đã thu hồi**, theo yêu cầu không xuất bản secrets. Xem [báo cáo bảo mật](HANDOFF_SECURITY_20261214.md). Tạo key thay thế, cập nhật riêng các máy cần dùng rồi vô hiệu hóa key cũ; không đưa key mới vào Git/chat.

Luôn xem kết quả bàn giao cuối để biết SHA local và remote. Nếu ghi `PUSH BLOCKED`, clone ngay sẽ chỉ lấy phiên bản cũ đang có trên GitHub, **chưa có commit bàn giao mới**. Các lệnh bên dưới dùng đúng URL/nhánh, nhưng chỉ tái hiện bản mới sau khi SHA remote được xác nhận khớp SHA bàn giao.

## 1. Chuẩn bị PC

Cài Git for Windows có Git LFS và Node.js thuộc engine được package hỗ trợ: `>=22.12.0 <23` hoặc `>=24 <25`. Máy nguồn đã chạy kiểm tra bằng Node `24.14.0`, npm `11.9.0`, Git LFS `3.7.1`. Không tự nâng dependency hoặc tạo lại lockfile.

CMD:

```cmd
git --version
git lfs version
git lfs install
node --version
npm --version
```

## 2. Clone đúng nhánh

Ví dụ dùng thư mục mới `C:\Projects` trên PC. Nếu đã có repository cùng tên, không xóa/ghi đè nó; kiểm tra riêng trước.

```cmd
if not exist C:\Projects mkdir C:\Projects
cd /d C:\Projects
git clone --branch feat/story-shop-ultra-pc-20261026 --single-branch https://github.com/MQuan-van/DTH-SHOP.git DTH-SHOP
cd /d C:\Projects\DTH-SHOP
git lfs pull
git branch --show-current
git rev-parse HEAD
git ls-remote origin refs/heads/feat/story-shop-ultra-pc-20261026
git status --short
```

So sánh SHA từ `git rev-parse HEAD`, dòng `git ls-remote` và SHA xác minh trong phản hồi bàn giao. Cả ba phải trùng nhau cho bản mới. `git lfs ls-files` phải liệt kê model, không còn pointer text thay cho GLB. Nếu Git LFS báo lỗi xác thực/quota, dừng và xử lý lỗi đó; không thay model hoặc bỏ validator để chạy qua.

## 3. Cài dependencies theo lockfile ứng dụng

```cmd
cd /d C:\Projects\DTH-SHOP\DTH-3D-Commerce
npm ci
npm run check
npm test
npm run build --workspace frontend
```

Chỉ chạy `npm ci` một lần tại đây; root `package-lock.json` quản lý cả backend/frontend workspaces. Không cần cài ở từng thư mục con hoặc tại Git root `DTH-SHOP`. Giữ lockfile đã commit.

## 4. Chuyển cấu hình và dữ liệu riêng

Chuyển qua kênh riêng an toàn, không GitHub/chat:

- `backend\.env` của ứng dụng nguồn → cùng vị trí trong ứng dụng PC.
- `frontend\.env.local` → cùng vị trí; cần `VITE_STORE_MODE=api` để dùng backend hiện có.
- `backend\.env.atlas.local` nếu còn dùng công cụ catalog-sync riêng. Backend thông thường đọc `backend\.env`, không tự đọc file atlas phụ này.
- Toàn bộ `E:\DTH-AI-Assets`, bao gồm thư mục/file ẩn, inbox, generated, `.dth-ai-studio`, Shop candidate và bằng chứng hỏng đang giữ lại. Không chỉ chép các GLB.

Tại thời điểm audit: **23 files, 697.861.568 bytes, 11 GLBs** trong private store (10 nguồn + 1 Shop candidate). Chi tiết tên file, dung lượng và SHA-256: [manifest asset](HANDOFF_ASSETS_20261214.md).

Dừng đúng backend/background writers trước khi chép dữ liệu thực tế; giữ nguyên bản nguồn tới khi PC đã được xác minh. Không tự copy trong lúc một instance khác vẫn ghi state. Không dùng `/MIR`, không xóa hoặc thay state hỏng bằng state rỗng. Ví dụ sau khi đã chép store ra ổ chuyển dữ liệu `X:`:

```cmd
robocopy "X:\DTH-AI-Assets" "E:\DTH-AI-Assets" /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /XJ
```

Đây là lệnh người dùng thực hiện trên PC, không phải chứng nhận rằng dữ liệu đã được copy. Robocopy mã thoát 0–7 thường là thành công/có khác biệt đã xử lý; từ 8 là lỗi cần kiểm tra. Đối chiếu đủ file, số byte và SHA-256 với bản nguồn; giữ cả thư mục rỗng `thumbnails`.

Cấu hình private cần khớp vị trí PC:

```text
AI_ASSET_INBOX=E:\DTH-AI-Assets\inbox
AI_ASSET_OUTPUT=E:\DTH-AI-Assets\generated
```

Nếu PC không dùng ổ E, chép sang vị trí đã chọn rồi cập nhật hai biến trên trong `.env` riêng. State hiện có dùng filename basename, audit không tìm thấy đường dẫn tuyệt đối; không sửa thủ công job/provider IDs hoặc published pointers. Nếu phát hiện tham chiếu cũ khác, kiểm tra có bằng chứng trước khi sửa.

`MONGO_URI` phải tiếp tục trỏ đúng database Atlas hiện tại. Nếu IP mạng PC mới khác mạng laptop, thêm đúng IP vào access list Atlas; giữ nguyên database/user/data. **Không chạy seed/reset/drop/migrate chỉ để chuyển máy.** Không vô hiệu hóa kiểm tra TLS để tránh lỗi mạng.

Các file `.env.example` là mẫu an toàn, không chứa credentials hiện hành. Chỉ dùng chúng nếu chưa có bản private và điền qua trình soạn thảo trên PC. Không ghi mật khẩu/key vào lệnh CMD hoặc commit.

Không cần copy `node_modules`, Python caches, compiled dist/build hay logs. `assets\web-candidates\step25-0b` là review-only, chưa publish: copy riêng nếu tiếp tục công việc tối ưu asset; không bắt buộc để chạy ứng dụng. Screenshot/video/raw test reports và backup local không được đưa vào commit này; chép riêng nếu cần lịch sử bằng chứng. Chín harness/catalog fixture cần cho code đã được giữ trong Git bằng allowlist.

## 5. Chạy ứng dụng chính

CMD thứ nhất:

```cmd
cd /d C:\Projects\DTH-SHOP\DTH-3D-Commerce
npm run start --workspace backend
```

CMD thứ hai:

```cmd
cd /d C:\Projects\DTH-SHOP\DTH-3D-Commerce
npm run dev --workspace frontend
```

Backend hiện có: `127.0.0.1:5000`; frontend: <http://127.0.0.1:5173/>. Vite proxy `/api` và `/models/order-builds` tới backend 5000. Dùng `npm run dev --workspace backend` thay cho `start` nếu chủ động cần watch; không chạy cả hai backend đồng thời.

Nếu cổng đang bận, xác định instance/PID, tái sử dụng đúng DTH nếu còn hoạt động. Không kill toàn bộ `node.exe` hoặc đổi cổng tùy tiện:

```cmd
netstat -ano | findstr ":5000"
netstat -ano | findstr ":5173"
```

Nếu backend không kết nối Atlas, ghi nhận lỗi mạng/DNS/TLS/auth thực tế. Không seed một database khác để che lỗi. Cả hai máy dùng cùng Atlas sẽ thấy cùng dữ liệu; không cần restore database.

## 6. Xác minh catalog và GLB

Từ thư mục ứng dụng, sau khi server đã chạy:

```cmd
curl.exe -f http://127.0.0.1:5000/api/shop/products -o "%TEMP%\dth-catalog-check.json"
curl.exe -f http://127.0.0.1:5173/models/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb -o "%TEMP%\dth-profender-check.glb"
certutil -hashfile "%TEMP%\dth-profender-check.glb" SHA256
```

Profender GLB phải là **40.150.392 bytes**, SHA-256:

```text
1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5
```

Nếu file chỉ vài trăm byte và bắt đầu bằng `version https://git-lfs...`, quay lại Git root và xử lý `git lfs pull`. HTTP/hash chỉ chứng minh file truyền đúng; tiếp tục mở sản phẩm thật trong Shop/Studio, xoay và zoom để xác minh WebGL trên PC. Snapshot preview độc lập để kiểm tra asset: <http://127.0.0.1:5173/studio-entry-preview.html?catalog=snapshot&product=profender>. Snapshot ghi rõ ngày, không thay cho kiểm tra catalog live/API.

Đăng nhập Admin hiện có và kiểm tra AI Asset Studio đọc lại job/file từ private store, không bấm Generate/Remesh/Publish để thử chuyển máy. Việc chưa có NVX V1 là trạng thái cấu hình đã tồn tại; không lấy V3 thay V1.

## Kiểm tra trên máy nguồn trong lượt bàn giao

- Fetch thành công; trước commit local/upstream không lệch nhau.
- `npm run check`: PASS; `npm test`: **61/61 PASS**; main frontend build: PASS.
- Public assets được inventory/hash; binary GLB header/version/declared length được kiểm tra. Không khẳng định đã render trên PC đích.
- Không khởi động backend production, không ghi Atlas, không gọi Meshy hoặc thay GLB/state/private environment.
- Xem phản hồi cuối cho commit SHA, kết quả push/remote và những phần còn bị chặn. Hướng dẫn này không tự xác nhận push thành công.
