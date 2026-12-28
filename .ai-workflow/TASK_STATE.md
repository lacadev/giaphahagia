# STATUS: DONE

ITERATION: 0

TASK: GP-13d — Deploy FTPS bị máy chủ ngắt giữa chừng: giảm số file đẩy lên + nới timeout

## TÌNH TRẠNG (28/12/2026)
Lần chạy deploy #3 (sau khi người dùng sửa FTP_SERVER = hostname cPanel, tạo tài khoản FTP mới):
- Chứng chỉ FTPS khớp, đăng nhập được (hết lỗi ALTNAME, hết 530).
- Upload chạy 33 phút rồi lỗi `Error: Server sent FIN packet unexpectedly, closing connection.`
Nguyên nhân (reviewer): lần đầu chưa có state file nên action đẩy toàn bộ ~1.700 file (theme cha 773 file track + child 849 file track + ~284 file build). Với FTPS mỗi file mở một kênh dữ liệu TLS mới (~1 giây/file) → phiên kéo dài, máy chủ đóng kết nối. FTP-Deploy-Action chỉ ghi state file **khi chạy xong**, nên mỗi lần lỗi là lần sau lại đẩy từ đầu. Child có 446 file mã nguồn `resources/scripts` (TS/TSX/test) không cần trên server.
Cảnh báo `Unexpected input(s) 'include'`: v4.3.4 không có input này (bị bỏ qua).

## CURRENT_PLAN
Chỉ sửa `.github/workflows/deploy.yml`. Không sửa theme, không xoá file, không cài package, không chạy FTP thật.

### A. Loại thêm mã nguồn của **child theme** (chỉ child — theme cha có PHP nạp trực tiếp `resources/scripts/**` của nó, KHÔNG loại của cha)
Thêm vào `exclude` của bước FTP:
```
wp-content/themes/lacadev-client-child/resources/scripts/**
wp-content/themes/lacadev-client-child/resources/styles/**
wp-content/themes/lacadev-client-child/resources/build/**
wp-content/themes/lacadev-client-child/**/*.ts
wp-content/themes/lacadev-client-child/**/*.tsx
wp-content/themes/**/*.map
wp-content/themes/**/*.test.*
wp-content/themes/**/__tests__/**
wp-content/themes/**/tsconfig*.json
wp-content/themes/**/jest.config.*
```
Giữ lại (không được loại): child `resources/data/**`, `resources/images/**`, `resources/fonts/**`, `dist/**`, `block-gutenberg/**`; mọi `resources/**` của theme cha.
Đồng bộ bước "Báo site danh sách file đã deploy": thêm `-not -path` tương ứng cho child `resources/scripts|styles|build`.
Trước khi chốt: grep lại PHP của child + cha xem có chỗ nào nạp `lacadev-client-child/resources/(scripts|styles|build)` (ngoài fallback `resources/scripts/sw.js` của `AppRoute.php` khi thiếu `dist/sw.js` — chấp nhận vì `dist/sw.js` luôn được build). Có thì bỏ thư mục đó khỏi exclude và ghi log.

### B. Bước FTP
- Bỏ khối `include:` (input không tồn tại ở v4.3.4) — thay comment bằng: "v4.3.4 không có include; phạm vi giới hạn bằng exclude".
- Thêm `timeout: 120000` (ms, mặc định 30000) + comment: FTPS mở kênh TLS cho từng file, lần đầu đẩy nhiều file dễ chạm giới hạn.
- Thêm `log-level: standard`.

### C. Kiểm tra (ghi output thật vào EXECUTION_LOG)
1. YAML hợp lệ (ruby), `bash -n` các khối `run:`.
2. Đếm file sẽ upload trước/sau bằng `rsync -an` từ `app/public/` (danh sách exclude cũ vs mới, dịch sang rsync) trên cây đã build sẵn ở máy → ghi 2 con số; xác nhận vẫn có `lacadev-client-child/dist/giapha/app.js`, `lacadev-client-child/resources/data/dvhc/meta.json`, `lacadev-client-child/resources/fonts/`, `lacadev-client/resources/scripts/admin/`, và không còn `lacadev-client-child/resources/scripts/`.
3. Kết quả grep mục A.

Xong: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng, không commit (reviewer commit + push sau khi DONE).

## EXECUTION_LOG

### Phần A & B — Thay đổi trên `.github/workflows/deploy.yml`
- **Phần A (`exclude` + đồng bộ bước `manifest`)**:
  - Thêm 10 mẫu loại trừ mã nguồn/test/sourcemap của child theme (không đụng `resources/**` của theme cha):
    - `wp-content/themes/lacadev-client-child/resources/scripts/**`
    - `wp-content/themes/lacadev-client-child/resources/styles/**`
    - `wp-content/themes/lacadev-client-child/resources/build/**`
    - `wp-content/themes/lacadev-client-child/**/*.ts`
    - `wp-content/themes/lacadev-client-child/**/*.tsx`
    - `wp-content/themes/**/*.map`
    - `wp-content/themes/**/*.test.*`
    - `wp-content/themes/**/__tests__/**`
    - `wp-content/themes/**/tsconfig*.json`
    - `wp-content/themes/**/jest.config.*`
  - Đồng bộ bước `Báo site danh sách file đã deploy` (`manifest`): bổ sung `-not -path 'wp-content/themes/lacadev-client-child/resources/scripts/*'`, `-not -path 'wp-content/themes/lacadev-client-child/resources/styles/*'`, `-not -path 'wp-content/themes/lacadev-client-child/resources/build/*'`, `-not -path '*/__tests__/*'`, `-not -name '*.test.*'`, `-not -name 'jest.config.*'`.
- **Phần B (bước `ftp`)**:
  - Bỏ khối `include:` (input không tồn tại ở `FTP-Deploy-Action@v4.3.4`), cập nhật comment giải thích rõ phạm vi giới hạn bằng `exclude`.
  - Thêm `timeout: 120000` (ms, kèm comment lý do FTPS mở kênh TLS cho từng file) và `log-level: standard`.

### Phần C.1 — Cú pháp YAML & `bash -n`
```text
.github/workflows/deploy.yml: YAML OK
.github/workflows/deploy.yml: bash -n OK for all run blocks
```

### Phần C.2 — Đếm file upload trước/sau bằng `rsync -an` từ `app/public/` (theo đúng cơ chế chỉ dùng `exclude` của v4.3.4)
```text
--- BEFORE stats (toàn cây local, gồm cả lacadev-client/vendor/ không track trong git) ---
Number of files: 6858
Number of files transferred: 5854
Total file size: 70065467 B

--- AFTER stats (toàn cây local, gồm cả lacadev-client/vendor/ không track trong git) ---
Number of files: 6301
Number of files transferred: 5356
Total file size: 64373425 B

--- CI-equivalent file count (trừ lacadev-client/vendor/ không track trong git và thư mục) ---
before_ci_files=1705  after_ci_files=1207  delta=498

--- Non-themes entries in AFTER ---
./
wp-content/
wp-content/index.php

--- Required paths in AFTER ---
wp-content/themes/lacadev-client-child/dist/giapha/app.js
wp-content/themes/lacadev-client-child/resources/data/dvhc/meta.json
wp-content/themes/lacadev-client-child/resources/fonts/
wp-content/themes/lacadev-client/resources/scripts/admin/
child_fonts_count=21
parent_scripts_admin_count=26
child_scripts_count=0
child_styles_count=0
child_build_count=0
ts_tsx_child_count=0
map_count=0
```

### Phần C.3 — Kết quả grep PHP (mục A)
```text
=== Grep child PHP for CHILD_RESOURCES_DIR / resources/(scripts|styles|build) ===
app/public/wp-content/themes/lacadev-client-child/app/helpers/block-typography.php:6: * (resources/styles/theme/abstracts/_typography.scss).
app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Demo/tools/lunar-fixtures.php:150:$outPath = CHILD_RESOURCES_DIR . 'scripts/giapha/src/utils/__fixtures__/lunar-php.json';
app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Frontend/AppRoute.php:125:            $swFile = CHILD_RESOURCES_DIR . 'scripts' . DIRECTORY_SEPARATOR . 'sw.js';
app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/LunarCalendar.php:6: * Port 1:1 từ resources/scripts/giapha/src/utils/lunar-vn.ts và utils/lunarCalendar.ts
app/public/wp-content/themes/lacadev-client-child/theme/functions.php:23:define('CHILD_RESOURCES_DIR', CHILD_DIR . 'resources' . DIRECTORY_SEPARATOR);
app/public/wp-content/themes/lacadev-client-child/theme/giapha/app-shell.php:24:$favicon_dir = CHILD_RESOURCES_DIR . 'images' . DIRECTORY_SEPARATOR . 'favicon' . DIRECTORY_SEPARATOR;
app/public/wp-content/themes/lacadev-client-child/theme/setup/assets.php:23:    // CSS build từ resources/styles/child.scss → dist/styles/child.css
app/public/wp-content/themes/lacadev-client-child/theme/setup/assets.php:34:    // JS build từ resources/scripts/theme/index.js → dist/child.js
app/public/wp-content/themes/lacadev-client-child/theme/header.php:21:$favicon_dir = CHILD_RESOURCES_DIR . 'images' . DIRECTORY_SEPARATOR . 'favicon' . DIRECTORY_SEPARATOR;

=== Grep parent PHP for lacadev-client-child or stylesheet_directory + resources/(scripts|styles|build) ===
app/public/wp-content/themes/lacadev-client/app/helpers/carbon_fields.php:14:    $child_theme_options = get_theme_root() . '/lacadev-client-child/theme/setup/theme-options.php';
app/public/wp-content/themes/lacadev-client/app/src/Features/DynamicCPT/DynamicCptManager.php:23:        $dir = get_stylesheet_directory(); // filesystem path, e.g. .../lacadev-client-child/theme
app/public/wp-content/themes/lacadev-client/theme/setup/theme-options.php:6: * wp-content/themes/lacadev-client-child/theme/setup/theme-options.php
app/public/wp-content/themes/lacadev-client/theme/setup/gutenberg-blocks.php:807: * BlockSyncReceiver ghi files vào lacadev-client-child/block-gutenberg/{block_name}/
app/public/wp-content/themes/lacadev-client/theme/setup/gutenberg-blocks.php:814:    // get_stylesheet_directory() → .../lacadev-client-child/theme (khi child active)
app/public/wp-content/themes/lacadev-client/theme/setup/gutenberg-blocks.php:815:    // dirname() → .../lacadev-client-child/
```
- Kết luận grep: không có chỗ nào ngoài comment, script CLI `Demo/tools/lunar-fixtures.php` (đã loại), và fallback `AppRoute.php:125` (`resources/scripts/sw.js`, luôn có `dist/sw.js` sau `yarn build:theme`) đọc vào `lacadev-client-child/resources/(scripts|styles|build)`. Theme cha có nhiều chỗ enqueue trực tiếp `lacadev-client/resources/scripts/...` (`laca-2fa.js`, `laca-system.js`, `dashboard-search.js`, `frontend-chatbot.js`, …) nên giữ nguyên `resources/**` của theme cha.

### Trạng thái Git (chưa commit)
```text
 M .ai-workflow/TASK_STATE.md
 M .github/workflows/deploy.yml
?? .github/workflows/main.yml
?? .github/workflows/publish-theme-updates.yml
?? .github/workflows/quality.yml
```
Chỉ sửa `.github/workflows/deploy.yml`; không sửa theme, không xoá file, không cài package, không chạy FTP thật.

## REVIEW_FEEDBACK

## FINAL_REPORT
**Reviewer (Claude) duyệt 28/12/2026 — GP-13d ĐẠT, ITERATION 0.**
- Exclude thêm chỉ mã nguồn child (`resources/scripts|styles|build`, `*.ts(x)`) + map/test/tsconfig/jest; không đụng `resources/**` của cha; manifest đồng bộ. Bỏ `include`, thêm `timeout: 120000`, `log-level: standard`. YAML hợp lệ.
- Số file CI đẩy lên: 1.705 → 1.207 (theo C.2 của Antigravity).
- Lưu ý: 1.207 file qua FTPS vẫn có thể mất ~20 phút ở lần đầu; nếu máy chủ vẫn cắt, hướng tiếp theo là deploy lần đầu chỉ child theme hoặc dùng FTP qua kênh SSH/SFTP nếu hosting hỗ trợ.


- Đã cập nhật `.github/workflows/deploy.yml`: loại thêm 10 mẫu mã nguồn/test/sourcemap của child theme (giữ nguyên toàn bộ `resources/**` của theme cha và `resources/{data,images,fonts}`, `dist`, `block-gutenberg` của child), đồng bộ loại trừ ở bước `manifest`, bỏ khối `include:` không tồn tại ở v4.3.4, thêm `timeout: 120000` và `log-level: standard`.
- Kiểm tra C.1–C.3 đạt: YAML & `bash -n` hợp lệ; số file upload tương đương CI giảm từ **1.705 → 1.207 file** (giảm **498 file**, ~5,4 MiB); xác nhận giữ đủ `dist/giapha/app.js`, `resources/data/dvhc/meta.json`, `resources/fonts/`, `lacadev-client/resources/scripts/admin/` và `0` file `lacadev-client-child/resources/{scripts,styles,build}`.
- Đã đổi trạng thái sang `# STATUS: READY_FOR_REVIEW`, dừng và không commit.
