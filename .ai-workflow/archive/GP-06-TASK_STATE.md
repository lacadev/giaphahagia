# STATUS: READY_FOR_REVIEW

ITERATION: 0
TASK: GP-06 — Giao diện văn hoá Việt (trống đồng, sen) cho trang công khai + app · Logo "Hà Gia" · Gỡ riêng dữ liệu gia phả mẫu
CHILD: app/public/wp-content/themes/lacadev-client-child (gọi tắt `child/`; SPA ở `child/resources/scripts/giapha/src` — gọi tắt `src/`)
Lịch sử: archive/GP-01..GP-05-TASK_STATE.md

## YÊU CẦU (từ người dùng, 2026-12-26)
1. Cách xoá dữ liệu mẫu khi lên production.
2. Giao diện trang công khai + app theo văn hoá Việt: hoa văn trống đồng, hiện đại, trang nghiêm, nét Phật giáo (chỉ hoa sen cách điệu, tông trầm — KHÔNG chữ Vạn, KHÔNG hình tượng Phật), rõ ràng dễ nhìn; app đồng bộ với trang công khai.
3. Logo "Hà Gia".
- Người dùng đã duyệt brief + chọn wireframe: **Trang chủ B · App danh sách B · Chi tiết thành viên A · Logo A**.
- Font: **Be Vietnam Pro (chữ thường) + Quicksand (tiêu đề, wordmark)**, lấy từ `~/Documents/wordpress/lacadev/app/public/wp-content/themes/lacadev/resources/fonts/` (bản woff2 đã chép sẵn ở `design/gp06/fonts/`).
- Giữ màu đỏ son / vàng đồng / nền ngà; app bỏ nền xanh xám của vui. Giữ chế độ tối của app, làm bản tối tông nâu sơn mài.

## TÀI LIỆU THIẾT KẾ (bắt buộc mở trước khi code)
- `design/gp06/wireframe.html` — wireframe bấm được. Mở bằng `python3 -m http.server 8765 -d .ai-workflow/design/gp06` (chạy nền, **tắt khi xong**), rồi:
  - Trang chủ B: `/wireframe.html?man=chu&v=b&mau=mau`
  - App danh sách B: `?man=ds&v=b&mau=mau` (thêm `&tt=dang-tai|rong|loi` xem trạng thái; `&kho=mobile` xem khổ 375)
  - Chi tiết A: `?man=ct&v=a&mau=mau` · Logo A: `?man=logo&v=a&mau=mau`
  - Token màu/font/bo góc/khoảng cách nằm trong khối `:root` đầu file — **dựng đúng các giá trị này**, không tự chọn mã khác.
- `design/gp06/screens/*.png` — ảnh chụp 1280 và 375 của 4 phương án đã chọn.
- `design/gp06/motifs.js` — mã sinh SVG trống đồng (`drum`), hoa sen (`lotus`), dải răng lược (`band`), logo ấn triện (`sealMark`, `wordmark`). Port sang PHP/TSX theo đúng hình học này.
- `design/gp06/logos/a-an-trien-*.svg` — logo A bản nháp.

## TOKEN (trích từ wireframe — dùng chung)
| Vai | Sáng | Tối (nâu sơn mài, đề xuất — tự kiểm tương phản ≥ 4.5:1 chữ thường) |
|---|---|---|
| nền trang | `#fbf7ef` | `#1c1512` |
| nền đậm một bậc | `#f3ead9` | `#241b16` |
| thẻ | `#fffdf8` | `#2a201a` |
| viền / viền đậm | `#e7dccb` / `#d6c6ab` | `#3d2f27` / `#54423a` |
| chữ / chữ phụ | `#2a211b` / `#6b5d52` | `#f1e7d8` / `#bfae9a` |
| chính (đỏ son) / hover / chữ trên nền chính | `#8a1c1c` / `#731515` / `#fffaf0` | `#e07a6b` / `#ea8f81` / `#1c1512` |
| vàng đồng (hoa văn, viền, chữ ≥ 24px) | `#b07d2b` | `#d9b26a` |
| vàng đồng cho chữ nhỏ | `#7f5a1a` | `#d9b26a` |
| nền vàng nhạt (nhãn đời, mốc giỗ gần nhất) | `#f4e7cc` | `#3a2d1c` |
| thành công / cảnh báo / lỗi | `#2f7a4b` / `#9a5b0b` / `#b42318` (nền `#e6f2ea` / `#fbefd9` / `#fbe9e7`) | tự chọn bậc sáng tương ứng |
| nam / nữ (nền avatar chữ cái) | `#2f4f6f` / `#8a3557` | giữ |

Bo góc thẻ 12px, nút/ô nhập dạng viên thuốc (999px). Rê chuột: **đổi nền**, không đổi viền. Focus: vòng `0 0 0 3px rgb(138 28 28 / .18)` (bản tối dùng màu chính tối). Tiêu đề Quicksand 700; chữ thường Be Vietnam Pro 400/500/600; thân bài viết ≥ 17px; không chữ nào dưới 12px.

## CURRENT_PLAN

### Phần A — Font & token
1. Chép `Quicksand-Medium/SemiBold/Bold.woff2` vào `child/resources/fonts/` (cạnh Be Vietnam Pro đã self-host), thêm Quicksand (SIL OFL 1.1) vào `LICENSE-fonts.txt`. `@font-face` dùng `font-display: swap`. Bỏ nạp Alegreya/Noto Serif nếu không còn dùng (grep trước).
2. Trang công khai: `resources/styles/theme/abstracts/_variables.scss` — `$subFont` → Quicksand; thêm biến cho các vai còn thiếu trong bảng token. Giữ tên biến cũ để không vỡ chỗ đang dùng.
3. App: `resources/scripts/giapha/styles/app.css` — ghi đè token vui (`--vui-color-bg-canvas/raised/sunken/fill`, `--vui-color-border-default/strong`, `--vui-color-text-default/muted`, `--vui-color-primary-*`, `--vui-color-accent-*`, `--vui-color-focus`, `--vui-color-gold`, màu trạng thái…) theo bảng; `--vui-font-family-display: 'Quicksand', …`. Bản tối: tìm cách app bật tối (grep `data-theme`/`dark` trong `src/`) rồi ghi đè cùng bộ token dưới đúng selector đó. Không sửa `node_modules`.

### Phần B — Hoa văn dùng chung
1. PHP: `child/app/helpers/motifs.php` — `laca_gp_drum_svg(array $args)`, `laca_gp_lotus_svg(array $args)`, `laca_gp_band_svg(array $args)` sinh SVG y hệt `motifs.js` (màu mặc định `currentColor`, `aria-hidden="true"`, `focusable="false"`), nhớ kết quả trong `static` theo tham số. Tham số ép kiểu số; không nhận chuỗi tự do.
2. React: `src/components/motifs/DrumMotif.tsx`, `LotusMark.tsx`, `BandMotif.tsx` port cùng hình học (`useMemo`), luôn `aria-hidden`.
3. Hoa văn chỉ làm nền/điểm nhấn: `pointer-events: none`, độ mờ như wireframe (hero ~.10–.14, CTA ~.16), không đặt sau chữ nhỏ làm giảm tương phản.

### Phần C — Logo A (ấn triện)
1. Tạo `child/resources/images/logo/`: `ha-gia-icon.svg` (ấn), `ha-gia-ngang.svg` (ấn + "Hà Gia" + "DÒNG HỌ HÀ"), `ha-gia-ngang-toi.svg` (nền tối). Gốc từ `design/gp06/logos/a-an-trien-*.svg`.
2. Chữ 何家 hiện là `<text>` + chuỗi font CJK dự phòng. Có công cụ **sẵn có, không cài thêm** để chuyển chữ thành `<path>` thì chuyển; không có thì giữ `<text>` và ghi rõ trong log là còn mở.
3. Favicon: thay `resources/images/favicon/favicon.svg` bằng ấn; dùng Puppeteer (có sẵn ở máy Antigravity, không cài vào dự án) render `favicon-96x96.png`, `apple-touch-icon.png` (180), `web-app-manifest-192x192.png`, `web-app-manifest-512x512.png`; cập nhật `site.webmanifest` (name "Gia phả họ Hà", short_name "Hà Gia", theme_color `#8a1c1c`, background_color `#fbf7ef`). `header.php` tự in file nếu tồn tại — thêm thẻ apple-touch-icon nếu chưa có. Manifest/icon riêng của app `/gia-pha` (grep `manifest` trong `app/src/GiaPha`) dùng cùng bộ icon.
4. Header công khai (`theme/header.php`): Theme Options chưa chọn ảnh logo → in **ấn SVG inline + "Hà Gia" (Quicksand 700) + "DÒNG HỌ HÀ" (12px, vàng đồng chữ nhỏ, giãn chữ)** thay cho chữ trơn; có ảnh logo thì giữ như hiện tại. Câu chữ qua `esc_html__()` domain `laca`. Footer dùng bản nền tối. App (`DashboardHeader.tsx`): ấn 34px + tiêu đề.

### Phần D — Trang công khai (Trang chủ phương án B)
1. Shortcode mới `[giapha_gio_sap_toi so="3"]` trong `Frontend/PublicShortcodes.php`, dùng lại `DeathAnniversaryService` (các mốc từ **hôm nay** trở đi, nối sang năm sau nếu thiếu). Mỗi dòng: ô lịch (ngày + "Th12"), tên, "Thứ Ba 29/12/2026 · Âm lịch 20/11 Bính Ngọ" (≤ 640px rút gọn "T3 29/12 · ÂL 20/11"), nhãn loại mốc, "còn N ngày"; mốc gần nhất nền vàng nhạt. Rỗng: hoa sen + "Chưa có ngày giỗ nào sắp tới" + một câu hướng dẫn. Tôn trọng `PublicAccess` như `[giapha_lich_gio]`. Cache transient theo `DataVersion` + ngày hiện tại (UTC+7). `so` ép `absint`, giới hạn 1–10.
2. Bố cục trang chủ theo `screens/trang-chu-B-*.png`, thứ tự khối:
   - Hero chia đôi: trái (eyebrow "Uống nước nhớ nguồn", H1, lead, nút chính "Xem cây gia phả" + nút viền "Lịch sử dòng họ"); phải thẻ "Giỗ chạp sắp tới" (shortcode + link "Cả năm" → `/lich-gio-chap/`), trống đồng mờ góc thẻ. Điện thoại: thẻ giỗ xuống dưới, hai nút rộng hết hàng.
   - Dải răng lược → số liệu 3 ô (giữ shortcode/số hiện có) → Cội nguồn (chữ + khung câu đối viền đôi vàng đồng) → Các ngày lễ trọng (3 thẻ, hoa sen) → Tin tức (thẻ ảnh 16:10; không ảnh thì nền vàng nhạt + hoa sen) → khối kêu gọi nền đỏ có trống đồng mờ.
   - Dựng bằng block Gutenberg hiện có + `className` riêng, style trong `resources/styles/theme/pages/_home.scss`. Sửa `Demo/data/pages/trang-chu.html` cho đúng bố cục mới.
   - Cập nhật nội dung trang "Trang chủ" trên site local: **chỉ đúng 1 trang đó** (`page_on_front`), **lưu nội dung cũ ra `.ai-workflow/design/gp06/trang-chu-cu.html` trước khi ghi**. Đổi "sáu thế hệ" trong lead thành "bảy thế hệ".
3. Header/nav theo wireframe: dính đỉnh, nền thẻ, mục đang mở gạch chân đỏ, nút tìm tròn, nút "Vào gia phả"; ≤ 1023px dùng menu trượt sẵn có (chỉ đổi style). Footer nâu trầm + ấn + "Xây dựng bởi lacadev.com" (giữ nội dung hiện có).
4. Áp cùng ngôn ngữ cho các trang còn lại: `page-hero`, bài viết (thân 17px, dòng ~72 ký tự), lưu trữ tin, liên hệ, tìm kiếm, `_anniversary-calendar.scss` (ô lịch + hoa sen giống thẻ giỗ trang chủ). Không thêm khối mới ngoài danh sách trên.

### Phần E — App gia phả
1. Header app theo wireframe: "Trang chủ" (vùng bấm ≥ 40px), ấn + "Gia phả họ Hà", ô tìm, nút tối/sáng, Đăng nhập/Tài khoản (giữ logic). Thanh dạng xem 3 nút viên thuốc, nút đang chọn nền đỏ.
2. **Danh sách = phương án B (bảng gọn theo đời)** — `screens/app-danh-sach-B-*.png`:
   - Component mới `src/components/MemberTableView.tsx` thay `MemberGenerationView` trong `MemberList.tsx`. Cột: Họ tên (avatar ảnh hoặc chữ cái theo giới + tên), Năm sinh – mất, Cha mẹ / vợ chồng (câu ngắn: "Con cụ Văn Tổ & cụ Thị Hiền", "Vợ cả cụ Văn Tổ", "Chồng bà Thị Mai", "Chưa nối"), Vai trong họ (Con trưởng / Con thứ N / Dâu / Rể / Vợ cả…), Tình trạng (Đã mất / Còn sống). Dòng tiêu đề "Đời thứ N · X người" khi sắp theo đời; sắp kiểu khác thì không chia nhóm.
   - Giữ ô tìm, bộ lọc, sắp xếp, popup xem nhanh khi rê (GP-03), bấm tên mở chi tiết như hiện tại. Tên là link/nút thật để Tab tới được. Rê dòng đổi nền.
   - ≤ 639px: **không cuộn ngang** — mỗi người thành một dòng danh sách (avatar, tên, năm, một dòng cha mẹ/vợ chồng); 640–1023px ẩn cột "Vai trong họ".
   - Ba trạng thái: đang tải (khung chờ đúng hình dòng), rỗng (trống đồng nhỏ + "Gia phả chưa có thành viên nào" + nút "Thêm thành viên đầu tiên" chỉ với người có quyền sửa), lỗi (banner + "Thử lại").
   - `MemberGenerationView.tsx` hết chỗ dùng → được xoá file đó và test riêng của nó (nếu có); ghi tên file đã xoá vào log. Không xoá file nào khác.
3. **Chi tiết = phương án A** — `screens/chi-tiet-A-*.png`, áp cho trang chi tiết và cửa sổ chi tiết (modal):
   - Đầu hồ sơ: chân dung trong vành đôi vàng đồng, nhãn (Đời, Con thứ/Dâu/Rể, Đã mất), tên, dòng thông tin (năm sinh–mất + tuổi, ngày giỗ âm lịch, nơi an táng), nút chính "Xem cách xưng hô" + nút viền "Xem trên cây"; trống đồng mờ bên phải.
   - Khối "Gia đình": cây nhỏ 3 tầng (cha mẹ / bản thân + vợ chồng / con), bản thân viền đỏ; quá 6 con hiện 6 + "+N người"; bấm thẻ sang người đó.
   - "Tiểu sử" dạng nhãn–giá trị + thẻ "Giỗ năm nay" (dùng tiện ích âm lịch có sẵn trong `src/`: thứ, ngày dương, ngày âm can chi, loại mốc, còn N ngày).
   - Giữ các khối hiện có cho người có quyền (quản lý quan hệ, trường riêng tư, ảnh) bên dưới.
4. Sơ đồ cây & Mindmap: chỉ đổi style thẻ theo token (avatar chữ cái, hoa sen nhỏ cho người đã mất, nhãn đời nền vàng nhạt); không đổi bố cục/logic. Xuất PNG/PDF vẫn sạch.
5. Mọi màn trên kiểm ở cả sáng và tối.

### Phần F — Gỡ riêng dữ liệu gia phả mẫu
1. `DemoSeeder::remove()` nhận phạm vi: `toan-bo` (như cũ) | `gia-pha` (chỉ thành viên, quan hệ, trường riêng tư, sự kiện, ảnh thư viện + tệp, tài khoản `demo-*`; **giữ** trang, bài, menu, chuyên mục, Theme Options). Gỡ phạm vi `gia-pha` xong thì cập nhật manifest bỏ các mục đã gỡ.
2. Cờ `--dry-run`: chỉ đếm và in sẽ gỡ gì, không ghi DB.
3. WP-CLI: `wp giapha demo remove --yes --chi-gia-pha [--dry-run]`.
4. Nút trong wp-admin (Laca Theme → Dòng họ, hoặc trang con dưới Công cụ): trạng thái dữ liệu mẫu (đếm theo manifest); hai nút "Gỡ dữ liệu gia phả mẫu" và "Gỡ toàn bộ dữ liệu mẫu", mỗi nút cần tích "Tôi đã sao lưu cơ sở dữ liệu" + hộp xác nhận; `admin-post.php` + `check_admin_referer` + `current_user_can('manage_options')`; thông báo kết quả. Không có manifest thì ẩn nút, hiện "Không có dữ liệu mẫu".
5. **KHÔNG chạy gỡ thật trên site local** (người dùng đang dùng dữ liệu mẫu). Chỉ chạy `--dry-run` cả hai phạm vi và ghi output; kiểm nút admin bằng cách mở trang trạng thái + gửi form với `dry_run=1` (tham số chỉ dùng khi kiểm).
6. Hướng dẫn ngắn `child/app/src/GiaPha/Demo/README.md`: quy trình lên production (sao lưu → dry-run → gỡ phạm vi gia phả → nhập dữ liệu thật); lưu ý người tự thêm (vd Hà Duy An) được giữ nhưng mất quan hệ nối với người mẫu.

### Phần G — Kiểm tra & bàn giao
- `php -l` mọi file PHP sửa · `yarn typecheck:giapha` · `yarn test:giapha` (thêm test cho câu "Cha mẹ / vợ chồng" và "Vai trong họ"; `[giapha_gio_sap_toi]` lấy đúng 3 mốc gần nhất kể cả qua năm — test PHP nếu có khung, không có thì kiểm bằng WP-CLI eval và ghi output) · `yarn lint` 0 lỗi · `yarn build` exit 0.
- Ảnh chụp (Puppeteer) 1440 và 390: trang chủ, lịch giỗ, một bài viết, app danh sách (sáng + tối, kèm trạng thái rỗng giả lập nếu làm được), chi tiết Hà Văn Tổ (trang + modal), sơ đồ cây. Đặt cạnh `design/gp06/screens/` và ghi khác biệt còn lại vào log.
- Không trang nào cuộn ngang ở 375–390px; tương phản chữ đạt 4.5:1 (chữ ≥ 24px: 3:1) ở cả sáng và tối — ghi các cặp màu đã đo.
- Câu chữ mới qua gettext domain `laca`, msgid tiếng Việt; `yarn i18n:giapha` cho app; `wp i18n make-pot` cho PHP.
- Không sửa parent, không cài/gỡ package của dự án, không commit, tắt mọi server/watcher đã mở. File được phép xoá: chỉ `MemberGenerationView.tsx` (+ test riêng) theo E2.
- Ghi output thật vào EXECUTION_LOG từng phần; xong đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng.

## EXECUTION_LOG

### Phần A — Font & token
- Đã chép `Quicksand-Medium.woff2`, `Quicksand-SemiBold.woff2`, `Quicksand-Bold.woff2` và `BeVietnamPro-Bold.woff2` từ `.ai-workflow/design/gp06/fonts/` vào `child/resources/fonts/`; cập nhật `resources/fonts/LICENSE-fonts.txt` bổ sung Quicksand (SIL OFL 1.1).
- `resources/styles/theme/base/_fonts.scss`: bỏ nạp `Noto Serif` (giữ nguyên file cũ trong thư mục, không xoá), thay bằng `@font-face` cho `Quicksand` (500/600/700) và `Be Vietnam Pro` (400/500/600/700), `font-display: swap`. Cập nhật `app/hooks.php` preload 2 font cốt lõi (`be-vietnam-pro-400-vietnamese.woff2` & `Quicksand-Bold.woff2`).
- `resources/styles/theme/abstracts/_variables.scss`: đổi `$subFont` sang Quicksand; bổ sung đầy đủ biến theo bảng token wireframe (`#fbf7ef`, `#f3ead9`, `#fffdf8`, `#e7dccb`, `#d6c6ab`, `#2a211b`, `#6b5d52`, `#8a1c1c`, `#731515`, `#fffaf0`, `#b07d2b`, `#7f5a1a`, `#f4e7cc`, success/warning/danger, nam/nữ, focus ring), giữ tương thích toàn bộ biến cũ.
- `resources/scripts/giapha/styles/app.css`: tự khai báo `@font-face` `Be Vietnam Pro` + `Quicksand` (bundle webpack xuất `dist/giapha/fonts/*.woff2`); ghi đè trọn bộ `--vui-*` cho cả bản sáng (`:root, [data-theme='light']`) và bản tối nâu sơn mài (`[data-theme='dark']` + `prefers-color-scheme: dark`), không đụng `node_modules`. Bỏ nền xanh xám của vui, nền canvas app là `#fbf7ef` (sáng) / `#1c1512` (tối).

### Phần B — Hoa văn dùng chung
- Tạo `app/helpers/motifs.php` (đã `require_once` trong `app/hooks.php`): `laca_gp_drum_svg()`, `laca_gp_lotus_svg()`, `laca_gp_band_svg()`, `laca_gp_seal_svg()` — port đúng hình học `design/gp06/motifs.js`, màu mặc định `currentColor`, `aria-hidden="true"`, `focusable="false"`, cache `static` theo tham số số đã ép kiểu và kiểm tra màu an toàn.
- Tạo 4 React components trong `src/components/motifs/`: `DrumMotif.tsx`, `LotusMark.tsx`, `BandMotif.tsx` (`useMemo`, `aria-hidden="true"`), `SealMark.tsx`. Mọi hoa văn nền đều đặt `pointer-events: none` và độ mờ đúng wireframe (hero `.10`, profile `.12`, CTA `.16`).

### Phần C — Logo A (ấn triện)
- Tạo bộ SVG trong `resources/images/logo/`: `ha-gia-icon.svg`, `ha-gia-ngang.svg`, `ha-gia-ngang-toi.svg`.
- **Trạng thái outline chữ `何家`:** kiểm tra máy cục bộ không có `inkscape`, `fontforge`, `fontTools` (`which inkscape fontforge opentype` rỗng, `no fontTools`), không cài thêm công cụ → giữ `<text>` kèm chuỗi font CJK dự phòng theo đúng mục C2 (còn mở để chuyển `<path>` khi có công cụ vector).
- Favicon & Manifest (`resources/images/favicon/`): thay `favicon.svg` bằng ấn triện, dùng Puppeteer xuất đủ 4 file PNG (`favicon-96x96.png` 3538B, `apple-touch-icon.png` 180px 6983B, `web-app-manifest-192x192.png` 7357B, `web-app-manifest-512x512.png` 23997B), cập nhật `site.webmanifest` (`name: "Gia phả họ Hà"`, `short_name: "Hà Gia"`, `theme_color: "#8a1c1c"`, `background_color: "#fbf7ef"`). Bổ sung liên kết favicon + `apple-touch-icon` + `site.webmanifest` trong `theme/giapha/app-shell.php`.
- Cập nhật `theme/header.php` (in ấn 40px + "Hà Gia" + "DÒNG HỌ HÀ" qua `esc_html__()` khi Theme Options chưa chọn ảnh logo), `theme/footer.php` (bản nền tối nâu trầm + ấn), `src/components/DashboardHeader.tsx` (ấn 34px + tiêu đề, nút "Trang chủ" vùng bấm ≥ 40px).

### Phần D — Trang công khai (Trang chủ phương án B)
- `app/src/GiaPha/Frontend/PublicShortcodes.php`:
  - Thêm `[giapha_gio_sap_toi so="3"]` (và hàm thuần `getUpcomingMilestones(int $limit, ?string $todayIso = null)`), dùng `DeathAnniversaryService`, tự nối sang năm sau nếu cuối năm thiếu mốc, cache transient `giapha_upcoming_{DataVersion}_{todayIso}_{so}` 12h, tôn trọng `PublicAccess`, `so` ép `absint` 1–10, ô lịch `ngày + ThMM`, rút gọn `T2 28/12 · ÂL 20/11` ở ≤ 640px, mốc gần nhất nền vàng nhạt `#f4e7cc`, trạng thái rỗng có hoa sen + hướng dẫn.
  - Thêm `[giapha_hoa_van loai="dai|sen|trong"]` và `[giapha_tin_moi so="3"]` (thẻ 16:10, không ảnh → nền vàng nhạt + hoa sen).
  - Cập nhật `[giapha_lich_gio]` thêm ô lịch + hoa sen đồng bộ thẻ trang chủ.
- **Kiểm tra nối qua năm (`WP-CLI eval`):**
  ```text
  === TEST [giapha_gio_sap_toi] YEAR-END ROLLOVER (2026-12-26) ===
  1. 2026-12-28 (Thứ Hai) | AL 20/11 Bính Ngọ | Hà Văn Lộc | type=day49 n=-
  2. 2027-02-05 (Thứ Sáu) | AL 29/12 Bính Ngọ | Phạm Văn Đức | type=gio_thuong n=16
  3. 2027-02-11 (Thứ Năm) | AL 6/1 Đinh Mùi | Họp họ đầu xuân | type=custom_event n=-
  === TEST [giapha_gio_sap_toi] LATE-DEC CROSS-YEAR (2026-12-30) ===
  1. 2027-02-05 (Thứ Sáu) | AL 29/12 Bính Ngọ | Phạm Văn Đức | type=gio_thuong n=16
  2. 2027-02-11 (Thứ Năm) | AL 6/1 Đinh Mùi | Họp họ đầu xuân | type=custom_event n=-
  3. 2027-02-17 (Thứ Tư) | AL 12/1 Đinh Mùi | Hà Văn Lộc | type=day100 n=-
  ```
- Cập nhật `app/src/GiaPha/Demo/data/pages/trang-chu.html` theo đúng bố cục Trang chủ B (Hero chia đôi + Giỗ chạp sắp tới → Dải răng lược → 3 ô số liệu → Cội nguồn & câu đối viền đôi vàng đồng → Các ngày lễ trọng → Tin tức & hoạt động → CTA nền đỏ trống đồng mờ), đổi "sáu thế hệ" → "bảy thế hệ".
- Đã sao lưu nội dung cũ của `page_on_front` (ID=121) sang `.ai-workflow/design/gp06/trang-chu-cu.html` (6514 bytes) TRƯỚC khi cập nhật duy nhất trang này trên site local.
- Cập nhật toàn bộ SCSS công khai (`_buttons.scss`, `_general.scss`, `_header.scss`, `_footer.scss`, `_home.scss`, `_anniversary-calendar.scss`, `_single-post.scss`, `_archive.scss`) và `loop-post.php` / `page-hero.php`.

### Phần E — App gia phả
- Header (`DashboardHeader.tsx`) và thanh 3 dạng xem (`ViewToggle.tsx`) đồng bộ wireframe (viên thuốc, nút đang chọn nền đỏ son).
- **Danh sách phương án B (`src/components/MemberTableView.tsx` + `src/utils/memberTableFormat.ts` + `src/utils/memberTableFormat.test.ts`):**
  - Thay `MemberGenerationView` trong `MemberList.tsx`; đã xoá duy nhất 1 file theo cho phép E2: `resources/scripts/giapha/src/components/MemberGenerationView.tsx` (không có test riêng).
  - Bảng 5 cột ≥ 1024px (`Họ tên`, `Năm sinh – mất`, `Cha mẹ / vợ chồng`, `Vai trong họ`, `Tình trạng`), ẩn cột `Vai trong họ` ở 640–1023px, chuyển danh sách 1 dòng gọn không cuộn ngang ở ≤ 639px; tiêu đề `"Đời thứ N · X người"` khi sắp theo đời; bật `PersonQuickCard` khi rê tên ở cả chế độ danh sách (`MembersViews.tsx`).
  - Ba trạng thái: đang tải (skeleton đúng hình dòng trong `MembersPage.tsx`), rỗng (trống đồng nhỏ + `"Gia phả chưa có thành viên nào"` + nút `"Thêm thành viên đầu tiên"` chỉ cho người có quyền sửa), lỗi (banner + `"Thử lại"`).
- **Chi tiết phương án A (`src/context/MemberDetailContent.tsx`, `MemberDetailModal.tsx`, `MemberDetailPage.tsx`):**
  - Áp chung cho cả trang chi tiết và cửa sổ modal: đầu hồ sơ chân dung vành đôi vàng đồng + trống đồng mờ + nút chính `"Xem cách xưng hô"` + nút viền `"Xem trên cây"`; khối `"Gia đình"` cây nhỏ 3 tầng (cha mẹ / bản thân viền đỏ + vợ chồng / tối đa 6 con + nút `"+N người"`); `"Tiểu sử"` dạng `<dl>` + thẻ `"Giỗ năm nay"` tính âm lịch can chi; giữ nguyên khối `"Quản lý quan hệ"` (`#relationships`) và `MemberPrivateInfo` bên dưới.
- **Sơ đồ cây & Mindmap (`FamilyNodeCard.tsx`, `MindmapNode.tsx`, `PersonAvatarCircle.tsx`):** avatar chữ cái theo giới (`#2f4f6f` / `#8a3557`) + hoa sen nhỏ cho người đã mất, giữ nguyên bố cục/logic/xuất PNG & PDF.

### Phần F — Gỡ riêng dữ liệu gia phả mẫu
- `DemoSeeder::remove(string $scope = 'toan-bo', bool $dryRun = false)`: hỗ trợ `toan-bo` | `gia-pha` (chỉ xoá thành viên, quan hệ, riêng tư, sự kiện, ảnh thư viện + tệp, tài khoản `demo-*`, giữ nguyên trang/bài/menu/chuyên mục/Theme Options và cập nhật manifest) + `--dry-run` chỉ đếm không ghi DB.
- `DemoCommand.php`: hỗ trợ `wp giapha demo remove --yes --chi-gia-pha [--dry-run]`.
- `app/src/GiaPha/Admin/DemoAdminPage.php` (đăng ký trong `Bootstrap.php`, menu `Công cụ → Dữ liệu mẫu Gia phả`): hiển thị bảng đếm theo manifest, 2 nút `"Gỡ dữ liệu gia phả mẫu"` và `"Gỡ toàn bộ dữ liệu mẫu"` kèm checkbox `"Tôi đã sao lưu cơ sở dữ liệu"`, hộp xác nhận, `admin-post.php`, `check_admin_referer`, `current_user_can('manage_options')`, hỗ trợ `dry_run=1` khi kiểm thử, ẩn nút khi không có manifest.
- Tạo hướng dẫn `app/src/GiaPha/Demo/README.md`.
- **Output thật `--dry-run` (KHÔNG chạy gỡ thật trên site local):**
  ```text
  === DRY RUN CHI-GIA-PHA ===
  [DRY-RUN] Phạm vi: gia-pha (KHÔNG ghi cơ sở dữ liệu)
  Dự kiến sẽ gỡ:
    - persons        : 45
    - relationships  : 72
    - private        : 26
    - events         : 5
    - gallery        : 4
    - users          : 5
    - pages          : 0
    - posts          : 0
    - menus          : 0
    - categories     : 0
  Giữ lại trên site:
    - pages          : 8
    - posts          : 5
    - menus          : 2
    - categories     : 3
  Thành viên ngoài manifest được giữ lại: 2 (lưu ý quan hệ nối với người mẫu sẽ bị gỡ).
  Success: Hoàn tất chạy thử (--dry-run), chưa có thay đổi nào.

  === DRY RUN TOAN-BO ===
  [DRY-RUN] Phạm vi: toan-bo (KHÔNG ghi cơ sở dữ liệu)
  Dự kiến sẽ gỡ:
    - persons        : 45
    - relationships  : 72
    - private        : 26
    - events         : 5
    - gallery        : 4
    - users          : 5
    - pages          : 8
    - posts          : 5
    - menus          : 2
    - categories     : 3
  Thành viên ngoài manifest được giữ lại: 2 (lưu ý quan hệ nối với người mẫu sẽ bị gỡ).
  Success: Hoàn tất chạy thử (--dry-run), chưa có thay đổi nào.

  === ADMIN PAGE RENDER & DRY-RUN ===
  has_title=yes has_btn_giapha=yes has_btn_all=yes has_checkbox=yes has_nonce=yes
  {"dry_run":true,"scope":"gia-pha","will_remove":{"persons":45,"relationships":72,"private":26,"events":5,"gallery":4,"users":5,"pages":0,"posts":0,"menus":0,"categories":0},"kept":{"pages":8,"posts":5,"menus":2,"categories":3},"persons_kept_custom":2}
  manifest_intact=yes
  ```

### Phần G — Kiểm tra & bàn giao
- **Kiểm tra tĩnh, test, lint, build, i18n:**
  - `php -l` trên toàn bộ 12 file PHP sửa/thêm: **0 lỗi cú pháp**.
  - `sync-i18n.mjs` (`generate-messages.mjs` + `wp i18n make-pot` + `msgcat`) + `msgmerge` + `msgfmt` + `build-i18n-json.mjs`: 1324 keys, `laca.pot`, `en_US.po`, `en_US.mo`, `laca-en_US-giapha.json` đồng bộ sạch.
  - `typecheck:giapha`: **exit 0** (0 errors).
  - `test:giapha`: **Test Suites: 57 passed, 57 total · Tests: 916 passed, 916 total** (bao gồm `memberTableFormat.test.ts` mới).
  - `lint` (`lint:scripts` + `lint:styles`): **0 errors** (161 warnings có sẵn).
  - `build` (`build:theme`, `build:blocks`, `build:giapha`, `critical`): **exit 0**; đã tái sinh 3 file Critical CSS (`critical-home.css` 34.1KB, `critical-page.css` 26.4KB, `critical-single.css` 27.7KB); parent theme `lacadev-client` sạch, không cài/gỡ package nào.
- **Đo tương phản màu WCAG 2.1 (0 cặp thất bại / 27 cặp đo):**
  - Sáng: `ink/bg` 14.76:1 · `ink/surface` 15.51:1 · `muted/bg` 5.93:1 · `primary/bg` 8.68:1 · `on-primary/primary` 8.92:1 · `accent-text/bg` 5.81:1 · `accent-text/accent-soft` 5.07:1 · `accent(>=24px)/bg` 3.38:1 · `success` 4.56:1 · `warning` 4.76:1 · `danger` 5.61:1 · `male-av` 8.18:1 · `female-av` 7.40:1.
  - Tối (nâu sơn mài): `ink/canvas` 14.73:1 · `ink/raised` 13.00:1 · `muted/canvas` 8.35:1 · `muted/raised` 7.38:1 · `primary/canvas` 6.15:1 · `primary/raised` 5.43:1 · `on-primary/primary` 6.15:1 · `accent/canvas` 9.03:1 · `accent/accent-soft` 6.70:1 · `success` 6.73:1 · `warning` 7.13:1 · `danger` 6.33:1 · `inlaw` 6.74:1.
- **Kiểm tra tràn ngang & lỗi runtime trên site local (`http://giaphahagia.local`):**
  - 0 console error, 0 page error; 0 tràn ngang trên tất cả màn kiểm tra ở 1440px và 390px (`home`, `lich-gio`, `single`, `app-list` sáng/tối, `detail-page`, `tree`).
  - Font thật đã nạp: Trang chủ (`Be Vietnam Pro` 400/500/600/700 + `Quicksand` 600/700), App (`Be Vietnam Pro` 400/500/600 + `Quicksand` 700, nền `#fbf7ef`).
- **Ảnh chụp đã kiểm chứng & so sánh với `design/gp06/screens/` (lưu trong thư mục scratch hội thoại):**
  - `gp06-home-1440.png` & `gp06-home-390.png` — khớp sát `trang-chu-B`: footer giữ đủ 3 cột thông tin nhà thờ họ & liên kết nhanh hiện có của site (wireframe rút 1 hàng), bài viết mẫu chưa gắn ảnh đại diện nên hiện nền vàng nhạt + hoa sen đúng thiết kế fallback.
  - `gp06-lich-gio-1440.png` & `gp06-lich-gio-390.png` — đồng bộ ô lịch + hoa sen + mốc gần nhất nền vàng nhạt.
  - `gp06-single-1440.png` & `gp06-single-390.png` — thân bài 17px, dòng ~72 ký tự, `page-hero` có trống đồng mờ.
  - `gp06-app-list-light-1440.png`, `gp06-app-list-dark-1440.png`, `gp06-app-list-light-390.png`, `gp06-app-list-dark-390.png`, `gp06-app-list-empty-1440.png` — khớp sát `app-danh-sach-B` (giữ thêm ô tìm kiếm trong thanh toolbar và nút menu tài khoản để bảo toàn đủ chức năng hiện có của app).
  - `gp06-detail-page-1440.png`, `gp06-detail-page-dark-1440.png`, `gp06-detail-page-390.png`, `gp06-detail-modal-1440.png` — khớp sát `chi-tiet-A` (giữ thêm khối `Quản lý quan hệ` và `Thông tin liên hệ` bên dưới theo E3).
  - `gp06-tree-light-1440.png`, `gp06-tree-dark-1440.png`, `gp06-tree-390.png` — thẻ cây dùng avatar chữ cái theo giới + hoa sen nhỏ cho người đã mất, đồng bộ sáng/tối.

## REVIEW_FEEDBACK

## FINAL_REPORT
- Hoàn thành trọn vẹn **GP-06 (Phần A → G)** trong phạm vi `lacadev-client-child`:
  - **Phần A–C:** Tự host `Quicksand` + `Be Vietnam Pro`, đồng bộ token văn hoá Việt (sáng giấy dó / tối nâu sơn mài, 27/27 cặp tương phản đạt chuẩn AA), port hoa văn trống đồng/sen/răng lược sang PHP & React, dựng Logo A (ấn triện `何家` + `Hà Gia` + `DÒNG HỌ HÀ`), xuất đủ bộ favicon & manifest dùng chung cho cả trang công khai lẫn `/gia-pha`.
  - **Phần D:** Triển khai shortcode `[giapha_gio_sap_toi so="3"]` (tự nối qua năm, cache transient), dựng Trang chủ phương án B (đã sao lưu bản cũ ra `.ai-workflow/design/gp06/trang-chu-cu.html`) và đồng bộ phong cách cho Lịch giỗ, Bài viết, Lưu trữ, Header/Footer.
  - **Phần E:** Triển khai App danh sách phương án B (`MemberTableView`, đã xoá `MemberGenerationView.tsx`), Chi tiết thành viên phương án A (cây 3 tầng + Giỗ năm nay cho cả trang và modal), đồng bộ avatar chữ cái + hoa sen trên Sơ đồ cây & Mindmap ở cả sáng và tối.
  - **Phần F:** Nâng cấp `DemoSeeder::remove()` hỗ trợ phạm vi `gia-pha` / `toan-bo` + `--dry-run`, lệnh `wp giapha demo remove --yes --chi-gia-pha [--dry-run]`, trang quản trị `Công cụ → Dữ liệu mẫu Gia phả` và tài liệu `Demo/README.md` (chỉ kiểm `--dry-run`, dữ liệu mẫu trên local vẫn nguyên vẹn).
  - **Phần G:** `php -l`, `typecheck:giapha`, `test:giapha` (57/57 suites, 916/916 tests), `lint` (0 errors), `build` + `critical` đều pass; 0 tràn ngang, 0 lỗi console, ảnh chụp đủ 1440/390 sáng & tối đã đối chiếu với wireframe.
- Điểm còn mở duy nhất (theo C2): chữ `何家` trong SVG logo giữ `<text>` kèm font CJK dự phòng do máy cục bộ chưa có công cụ chuyển outline (`inkscape`/`fontforge`/`fontTools`).
