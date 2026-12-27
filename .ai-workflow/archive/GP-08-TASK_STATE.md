# STATUS: DONE

ITERATION: 1
TASK: GP-08 — Gói công năng lớn: an toàn dữ liệu, đóng góp không cần đăng ký có duyệt, thư viện ảnh công khai, nhắc giỗ, in ấn, mộ phần, tìm kiếm, giờ sinh/mất, hỗ trợ người lớn tuổi, PWA, chống spam
CHILD: app/public/wp-content/themes/lacadev-client-child (gọi tắt `child/`; backend `child/app/src/GiaPha` gọi tắt `gp/`; SPA `child/resources/scripts/giapha/src` gọi tắt `src/`)
PREV: GP-06 và GP-07 đã code xong, CHƯA review (bản lưu `archive/GP-06-TASK_STATE.md`, `archive/GP-07-TASK_STATE.md`). Claude sẽ review GP-06 + GP-07 + GP-08 một lượt. Không sửa lại GP-06/07 ngoài phạm vi cần cho GP-08; lỗi thấy được thì ghi EXECUTION_LOG mục "Ghi nhận GP-06/07".

## CÁCH LÀM (người dùng chốt)

- Người dùng duyệt **một lần cho cả plan**: làm hết P0 → P12 liên tục, **không dừng chờ duyệt giữa các phase**. Mỗi phase tự kiểm (lệnh ở cuối phase), ghi output thật vào EXECUTION_LOG rồi làm phase kế.
- Chỉ dừng hẳn khi: cần cài package mới, cần sửa parent, cần xoá file ngoài các trường hợp plan cho phép, hoặc một phase hỏng mà không sửa được → ghi lý do vào log, đổi STATUS thành `READY_FOR_REVIEW`, dừng.
- Loại trừ: **mã QR** (không làm).

## YÊU CẦU

Từ danh sách góp ý của Claude (người dùng duyệt tất cả, trừ QR):
1. Sao lưu tự động + xuất dữ liệu (JSON, GEDCOM). 2. Công tắc ẩn bớt thông tin người còn sống với khách. 3. Việc còn dở trước production: rule nginx thư mục riêng tư (tài liệu), xác thực 2 lớp cho quản trị, tài khoản mới phải được duyệt. 4. Nhắc ngày giỗ qua email + lịch theo dõi được (webcal). 5. Đề xuất sửa có duyệt + lịch sử thay đổi + khôi phục. 6. In phả đồ khổ lớn + sách gia phả. 7. Mộ phần. 9. Tìm kiếm sâu hơn. 10. Phóng to chữ / tương phản cao. 11. PWA xem được khi mất mạng. 12. Trang hướng dẫn. 13. Thử tải gia phả lớn. 14. Chống spam + endpoint kiểm tra sống.

Bổ sung của người dùng:
- **A. Không cần đăng ký vẫn thêm được thành viên vào gia phả; admin duyệt mới hiện trên gia phả. Có Google reCAPTCHA chống spam/bot.**
- **B. Có giờ sinh, giờ mất (nếu có) ở thông tin chi tiết.**
- **C. Menu Thư viện hình ảnh: hiển thị dạng lưới, lọc theo phân loại, theo thời gian; ai cũng tải lên được, admin duyệt; không duyệt thì tự xoá; ảnh tải lên luôn được nén tốt nhất cho hiển thị.**

## HIỆN TRẠNG (Claude đã đọc)

- DB: `gp/Database/Schema.php`, `DB_VERSION = '1.0.0'`, dbDelta 6 bảng `wp_gp_persons/person_private/relationships/events/gallery/gallery_persons`. `persons` có ngày sinh/mất (năm/tháng/ngày), ngày mất âm, `other_names`, `burial_place`, `avatar_path`, `note`. `gallery` có `title, description, storage_path, event_date, created_by, created_at` — chưa có trạng thái/phân loại.
- Ảnh: `gp/Services/MediaStorage.php::uploadImage()` kiểm MIME thật, encode lại bằng `wp_get_image_editor` (xoá EXIF), resize cạnh dài 1024, quality 85; phục vụ qua URL ký (`signUrl`/`verifyAndResolve`, `MediaController`), thư mục `uploads/giapha-private/`.
- Duyệt tài khoản: `gp/Services/ApprovalService.php` (link duyệt một lần qua email). Quyền: `gp/Auth/Capabilities.php` (giapha_view/edit/manage), `PublicAccess.php`.
- Xuất/nhập: `gp/Services/DataTransferService.php` (`exportJson`, `restoreBackup`, `appendImport`, `mergePersons`); SPA có `components/ExportButton.tsx` (đã dùng `html-to-image` + `jspdf`, có sẵn `jszip` trong package.json), `pages/LineageBookPage.tsx`, `pages/GalleryPage.tsx`.
- Parent có sẵn (CHỈ dùng, không sửa): `Laca_Recaptcha` (`lacadev-client/theme/setup/recaptcha.php`: `config()` trả site_key/secret_key/score, `isEnabledFor($form)`, `enqueue()`; khoá lưu ở Laca Admin `recaptcha_site_key`/`recaptcha_secret_key`/`recaptcha_score` — reCAPTCHA v3), `App\Settings\Security\TwoFactorAuth`, `LoginHoneypot`, `LoginPolicy`.
- Service worker riêng của child: `child/resources/scripts/sw.js` (đã loại `/gia-pha` khỏi cache HTML vì nonce/phiên).
- Block site: bucket `child/block-gutenberg/giaphahagia-blocks-site/` (GP-07). Trang demo: `gp/Demo/data/site.php` + `data/pages/*.html`.

## NGUYÊN TẮC CHUNG (mọi phase)

- Quy ước: `.agents/rules/*`, skill lacadev-theme (block 2.2–2.10, token 2.7). Câu chữ qua gettext domain `laca`, msgid tiếng Việt; JS lấy chữ qua cơ chế i18n hiện có của SPA (`yarn i18n:giapha`) / `data-*`. Không cài/gỡ package; không sửa parent; không commit.
- Bảo mật: mọi endpoint ghi có nonce (đăng nhập) hoặc reCAPTCHA + honeypot + giới hạn tần suất (khách); sanitize đầu vào, escape đầu ra; capability kiểm ở server, không tin client. Endpoint khách **không bao giờ** ghi thẳng vào bảng chính — chỉ vào hàng đợi chờ duyệt.
- Dữ liệu chờ duyệt **không** xuất hiện trong snapshot/tìm kiếm/lịch giỗ/thống kê/xuất file cho tới khi được duyệt.
- Hiệu năng: không query trong vòng lặp; mọi danh sách có phân trang; cron chạy theo lô (≤ 200 mục/lần).
- Mọi thay đổi dữ liệu chính (persons, relationships, private, events, gallery) đi qua một điểm ghi lịch sử (P2).
- UI mới bám token GP-06 (nền ngà, đỏ son, vàng đồng, Quicksand + Be Vietnam Pro, nút pill, bo 12px), có trạng thái đang tải / rỗng / lỗi, không cuộn ngang ở 390px, focus ring rõ.
- Mỗi phase kết thúc bằng: `php -l` file PHP đã sửa, `yarn typecheck:giapha`, `yarn test:giapha` (thêm test cho logic mới), `yarn lint` (0 lỗi). Build đầy đủ `yarn build` ở P12 (và bất cứ lúc nào cần xem giao diện).

## CURRENT_PLAN

### P0. Chuẩn bị

P0.1 Sao lưu DB local trước khi làm: `mysqldump` (đọc, qua socket Local) toàn bộ DB ra một file `gp08-before.sql` trong thư mục tạm của Antigravity (KHÔNG đặt trong repo); ghi đường dẫn + kích thước vào log.
P0.2 Ghi baseline: số dòng 6 bảng `wp_gp_*`, kết quả test/lint hiện tại.

### P1. DB 1.1.0 — cột và bảng mới

Nâng `DB_VERSION` lên `1.1.0`; giữ cơ chế dbDelta (chạy lại an toàn). Thêm:
- `persons`: `birth_time TIME NULL`, `death_time TIME NULL` (B); `grave_area VARCHAR(200) NULL`, `grave_row VARCHAR(50) NULL`, `grave_number VARCHAR(50) NULL`, `grave_lat DECIMAL(10,7) NULL`, `grave_lng DECIMAL(10,7) NULL`, `grave_photo_path VARCHAR(255) NULL` (mộ phần); `search_text TEXT NULL` (tên + tên khác đã bỏ dấu, viết thường — phục vụ tìm kiếm, cập nhật mỗi lần lưu); KEY trên `search_text(191)`.
- `gallery`: `status VARCHAR(20) NOT NULL DEFAULT 'approved'` (`pending|approved|rejected`), `category VARCHAR(50) NULL`, `taken_at DATE NULL` (ngày chụp; lấy từ EXIF *trước* khi xoá EXIF nếu có, không thì người tải nhập, không thì null), `thumb_path VARCHAR(255) NULL`, `width INT NULL`, `height INT NULL`, `bytes INT NULL`, `submitter_name VARCHAR(100) NULL`, `submitter_contact VARCHAR(150) NULL`, `submission_id CHAR(36) NULL`, `approved_by BIGINT UNSIGNED NULL`, `approved_at DATETIME NULL`; KEY `status`, `category`, `taken_at`. Ảnh cũ = `approved`.
- Bảng mới `wp_gp_submissions` (hàng đợi đóng góp): `id CHAR(36)`, `type VARCHAR(20)` (`new_person|edit_person|photos`), `target_id CHAR(36) NULL` (người bị đề xuất sửa), `payload LONGTEXT` (JSON đã sanitize), `status VARCHAR(20)` (`pending|approved|rejected`), `submitter_user_id BIGINT UNSIGNED NULL`, `submitter_name VARCHAR(100)`, `submitter_contact VARCHAR(150) NULL`, `submitter_note TEXT NULL`, `ip_hash CHAR(64)` (hash + salt, không lưu IP thô), `captcha_score DECIMAL(3,2) NULL`, `review_note TEXT NULL`, `reviewed_by BIGINT UNSIGNED NULL`, `reviewed_at DATETIME NULL`, `created_at DATETIME`; KEY `status`, `type`, `created_at`.
- Bảng mới `wp_gp_audit_log`: `id BIGINT AUTO_INCREMENT`, `entity_type VARCHAR(20)`, `entity_id CHAR(36)`, `action VARCHAR(20)` (`create|update|delete|restore|approve|reject|merge`), `before_json LONGTEXT NULL`, `after_json LONGTEXT NULL`, `user_id BIGINT UNSIGNED NULL`, `source VARCHAR(20)` (`app|submission|import|cron|cli`), `created_at DATETIME`; KEY `(entity_type, entity_id)`, `created_at`.
- Bảng mới `wp_gp_subscribers` (nhắc giỗ): `id CHAR(36)`, `email VARCHAR(190)` UNIQUE, `token CHAR(64)` (hủy/ xác nhận), `confirmed_at DATETIME NULL`, `days_before VARCHAR(20) DEFAULT '7,1'`, `created_at`, `unsubscribed_at DATETIME NULL`.
- Cập nhật Repository/Validator/MemberService, kiểu TS (`src/types`), `DataTransferService` (xuất/nhập/khôi phục có cột mới; file backup cũ thiếu cột vẫn nhập được), DemoSeeder (giờ sinh/mất + mộ cho vài người mẫu, 2 ảnh mẫu có phân loại, ghi vào manifest).
- Kiểm: in `SHOW COLUMNS` các bảng; chạy nâng cấp 2 lần không lỗi; số dòng dữ liệu cũ không đổi.

### P2. Lịch sử thay đổi + khôi phục (mục 5)

- `gp/Services/AuditLog.php`: `record($entityType, $entityId, $action, ?array $before, ?array $after, $source)`. Gọi ở mọi điểm ghi của MemberService/RelationshipRepository/PrivateDetailsRepository/EventRepository/GalleryRepository/DataTransferService (merge/restore/import ghi 1 dòng tổng + id liên quan, không ghi hàng nghìn dòng). Không ghi giá trị private vào log ở dạng mà người không có `giapha_manage` đọc được.
- REST (chỉ `giapha_manage`): `GET /giapha/v1/audit?entity_type=&entity_id=&page=` (phân trang 50), `POST /giapha/v1/audit/{id}/restore` — khôi phục `person` về `before_json` của một bản `update`, hoặc dựng lại người đã `delete` (kèm quan hệ đã lưu trong before_json); chạy trong `Transaction`, chạy lại đồng bộ đời (logic GP-05), ghi action `restore`.
- SPA: tab "Lịch sử" ở trang chi tiết thành viên (admin): danh sách ai/lúc nào/đổi gì (so sánh trường cũ → mới, chữ thường dễ đọc), nút "Khôi phục bản này" có xác nhận. Trang "Lịch sử thay đổi" toàn cây trong khu quản trị.
- Cron dọn log > 2 năm (cấu hình được), theo lô.
- Test: tạo → sửa → khôi phục → giá trị trở lại; xoá → khôi phục → người + quan hệ trở lại.

### P3. Đóng góp không cần đăng ký + đề xuất sửa + duyệt (A, mục 5)

P3.1 Chống spam dùng chung (mục 14): `gp/Security/GuestGuard.php`:
- `verify(string $action, WP_REST_Request $req)`: (1) honeypot field rỗng; (2) thời gian điền form ≥ 3 giây (timestamp ký HMAC gửi kèm form); (3) reCAPTCHA v3 qua `Laca_Recaptcha::config()` → `wp_remote_post` tới `https://www.google.com/recaptcha/api/siteverify`, kiểm `success`, `action`, `score ≥ config.score`, hostname; (4) giới hạn tần suất theo `ip_hash` bằng transient (mặc định 5 lần đóng góp/giờ, 30 ảnh/ngày — cấu hình). Trả `WP_Error` 400/429 với câu tiếng Việt.
- Chưa cấu hình khoá reCAPTCHA: vẫn chạy honeypot + thời gian + rate limit, và hiển thị cảnh báo cho admin trong khu duyệt ("Chưa bật reCAPTCHA — vào Laca Admin để nhập Site Key/Secret Key"). Không ghi khoá thật vào code.
- Nạp script reCAPTCHA chỉ ở trang/khối có form khách (không tải toàn site). Kiểm tra CSP của parent có cho `www.google.com`/`www.gstatic.com` chưa; nếu chặn thì **ghi log + dừng phần đó**, không sửa parent.
- Gắn GuestGuard (hoặc tính năng tương đương parent đã có) cho: form đóng góp thành viên, form tải ảnh, form đăng ký nhận nhắc giỗ, form đăng ký tài khoản, form liên hệ (nếu `Laca_Recaptcha::isEnabledFor` đã lo thì bật qua cấu hình, ghi lại).

P3.2 Khách thêm thành viên (A):
- REST công khai `POST /giapha/v1/submissions` (`type=new_person`): dữ liệu như form thêm thành viên GP-05 (họ tên, giới tính, ngày/giờ sinh, ngày/giờ mất, đã mất, tên khác, ghi chú, quan hệ "là Cha/Mẹ | Con | Vợ/Chồng của [người đã có]" — nhiều dòng) + `submitter_name` (bắt buộc), `submitter_contact` (SĐT hoặc email, bắt buộc), `submitter_note`. Có thể đính kèm 1 ảnh chân dung (qua P4 nén). Validate bằng cùng Validator (vòng lặp quan hệ, quá 2 cha mẹ ruột…) **trước** khi xếp hàng. Lưu vào `wp_gp_submissions` trạng thái `pending`; không chạm bảng persons.
- SPA: nút "Đóng góp thành viên" hiện cho **mọi người** (khách và thành viên chưa có quyền sửa) ở thanh trên app, trang chi tiết ("Thêm người thân cho người này" → điền sẵn quan hệ) và trang chủ (block GP-07 hoặc link). Form 1 cột, rõ ràng, có câu: "Thông tin sẽ hiển thị sau khi ban quản trị duyệt". Sau khi gửi: màn cảm ơn + mã đóng góp.
- Người có `giapha_edit` vẫn thêm trực tiếp như cũ.

P3.3 Đề xuất sửa (mục 5): nút "Đề xuất sửa" ở trang chi tiết cho người không có quyền sửa (khách + thành viên): mở form giống form sửa, chỉ gửi các trường đã đổi (`type=edit_person`, `target_id`, payload = {field: {from, to}}), cùng GuestGuard. Không cho đề xuất sửa thông tin riêng (SĐT, nơi ở…).

P3.4 Duyệt (admin `giapha_manage`):
- REST: `GET /giapha/v1/submissions?status=&type=&page=`, `POST /giapha/v1/submissions/{id}/approve` (cho phép gửi kèm payload đã chỉnh), `POST /giapha/v1/submissions/{id}/reject` (lý do tuỳ chọn). Duyệt `new_person` → MemberService tạo người + quan hệ trong Transaction, đồng bộ đời, AuditLog `source=submission`. Duyệt `edit_person`: nếu giá trị hiện tại ≠ `from` → báo xung đột, admin chọn ghi đè hay huỷ.
- SPA: trang "Chờ duyệt" (`/gia-pha/cho-duyet`): tab Thành viên mới | Đề xuất sửa | Ảnh; mỗi mục hiện người gửi, liên hệ, thời gian, nội dung (đề xuất sửa: bảng cũ → mới), xem trước vị trí trên cây (cha mẹ/vợ chồng/con sẽ nối), nút Duyệt / Sửa rồi duyệt / Từ chối. Huy hiệu số mục chờ trên menu admin.
- Email cho admin gia phả khi có mục mới (gộp, tối đa 1 email/15 phút bằng transient) — dùng mẫu email kiểu ApprovalService.
- Cron: `pending` quá N ngày (mặc định 30, cấu hình) với `new_person`/`edit_person` → `rejected` tự động (giữ bản ghi để tra), xoá payload ảnh kèm theo.
- Test: payload xấu bị chặn; gửi hợp lệ → pending, không có trong snapshot; duyệt → có trong snapshot, đúng đời; từ chối → không đổi gì; rate limit trả 429.

### P4. Thư viện hình ảnh công khai (C)

P4.1 Nén ảnh (C, "tốt nhất cho hiển thị") — sửa `MediaStorage`:
- Nhận JPEG/PNG/WebP/HEIC (HEIC chỉ khi `wp_image_editor_supports` hỗ trợ; không thì báo lỗi rõ). Tối đa 15 MB/ảnh đầu vào.
- Đọc ngày chụp EXIF (`wp_read_image_metadata` / `exif_read_data`) **trước** khi encode lại; tự xoay theo EXIF orientation.
- Sinh 2 bản: **hiển thị** cạnh dài 2048 px và **thumbnail** cạnh dài 480 px (vuông không cắt, giữ tỉ lệ). Định dạng **WebP** nếu máy chủ hỗ trợ (`wp_image_editor_supports(['mime_type'=>'image/webp'])`), quality 80 (hiển thị) / 72 (thumbnail); không hỗ trợ thì JPEG progressive quality 82/75. PNG có trong suốt giữ PNG đã tối ưu hoặc WebP có alpha. Không bao giờ phóng to ảnh nhỏ. Xoá toàn bộ EXIF/GPS.
- Không lưu file gốc. Ghi `width/height/bytes`. Log tỉ lệ nén trong test.
- Ảnh chân dung thành viên và ảnh mộ dùng cùng đường nén (bản 1024 + thumbnail 240).

P4.2 Dữ liệu & phân loại: danh sách phân loại lưu trong settings (`giapha_family_settings.gallery_categories`, mặc định: Giỗ tổ & lễ trọng · Họp họ · Tảo mộ · Chân dung · Nhà thờ họ · Tư liệu xưa · Khác), admin sửa ở khu cài đặt app. Ảnh gắn 1 phân loại, có thể gắn người trong ảnh (bảng `gallery_persons` có sẵn).

P4.3 Tải lên công khai (C): REST `POST /giapha/v1/gallery/submit` (multipart, tối đa 10 ảnh/lần) + GuestGuard; trường: ảnh, tiêu đề (tuỳ chọn), mô tả, phân loại, ngày chụp (nếu EXIF không có), tên người gửi, liên hệ. Tạo `gallery` `status=pending` + 1 `submission` `type=photos` gom các ảnh. File chờ duyệt nằm trong `giapha-private/pending/`. Người có `giapha_edit` tải lên thì `approved` ngay.

P4.4 Duyệt ảnh: tab "Ảnh" trong trang Chờ duyệt: lưới thumbnail, chọn nhiều, Duyệt / Từ chối hàng loạt, sửa tiêu đề/phân loại/ngày trước khi duyệt. Duyệt → chuyển file ra thư mục chính, `approved`. Từ chối → **xoá file ngay** + đánh dấu `rejected`.
P4.5 Tự xoá (C): cron hằng ngày: ảnh `pending` quá **14 ngày** (cấu hình `gallery_pending_ttl_days`) → xoá file (cả bản hiển thị + thumbnail) và dòng `gallery` + `gallery_persons`, ghi AuditLog `source=cron`. Hiện trong khu duyệt: "Tự xoá sau X ngày nếu không duyệt" trên từng ảnh.
P4.6 Hiển thị công khai:
- Trang WordPress **"Thư viện ảnh"** (`/thu-vien-anh/`) dùng block mới `lacadev/gp-gallery` trong bucket GP-07 (đủ 6 file, panel Bố cục → Căn lề → nội dung → Giao diện): lưới đều (CSS grid, 4 cột ≥1024, 3 cột ≥640, 2 cột mobile), chip lọc phân loại, bộ chọn **thời gian** (năm → tháng, dạng dòng thời gian nhóm theo năm), tải thêm theo trang (24 ảnh/lần, nút "Xem thêm" — không cuộn vô hạn), xem ảnh lớn (lightbox có trước/sau, phím ←/→/Esc, vuốt trên điện thoại, chú thích + ngày + người trong ảnh), ảnh `loading="lazy"` + `srcset` thumbnail/hiển thị, khung giữ tỉ lệ không nhảy bố cục, trạng thái rỗng/lỗi. Nút "Tải ảnh lên" mở form P4.3. JS vanilla trong block (không thư viện ngoài).
- Thêm mục **"Thư viện ảnh"** vào menu chính (local: thêm vào menu hiện có qua PHP-CLI; DemoSeeder/site.php: thêm trang + mục menu, ghi manifest).
- REST đọc công khai `GET /giapha/v1/gallery?category=&year=&month=&page=` chỉ trả `approved`, tôn trọng PublicAccess. URL ảnh: dùng cơ chế ký hiện có (khách = user 0) với hạn dài + header cache; nếu thấy cần, cho bản `approved` một URL công khai ổn định — chọn một, ghi lý do.
- Trang Thư viện trong app (`GalleryPage.tsx`) dùng cùng API, cùng lọc.

### P5. Nhắc ngày giỗ + lịch theo dõi (mục 4)

- Form đăng ký nhận nhắc (block `lacadev/gp-reminder-signup` đặt ở trang Lịch giỗ chạp + chân trang chủ): email, chọn nhắc trước 7 ngày / 1 ngày / cả hai, GuestGuard. **Xác nhận 2 bước** (double opt-in): gửi email có link xác nhận; chưa xác nhận thì không gửi nhắc. Mỗi email nhắc có link huỷ 1 chạm (token).
- Cron hằng ngày 06:00 giờ VN: lấy mốc trong 7 ngày và 1 ngày tới từ `DeathAnniversaryService`, gửi **1 email gộp/người/ngày** (tên người, loại mốc, Dương lịch + Âm lịch + thứ, link chi tiết). Gửi theo lô 50, dùng `wp_mail`; tôn trọng chế độ ẩn thông tin (P7).
- Lịch theo dõi: `GET /giapha/v1/calendar.ics` (text/calendar, công khai theo PublicAccess) chứa mốc giỗ 2 năm tới + sự kiện dòng họ, UID ổn định, `REFRESH-INTERVAL;VALUE=DURATION:P1D`, `X-WR-CALNAME`. Ở trang Lịch giỗ và trang Sự kiện: nút "Theo dõi trên điện thoại" (link `webcal://…`), nút "Thêm vào Google Lịch" (link `https://calendar.google.com/calendar/r?cid=…`), giữ nút tải `.ics` cũ.
- Test: đăng ký → chưa xác nhận không nhận; xác nhận → cron (chạy tay, chặn gửi thật bằng filter `pre_wp_mail`, in nội dung) có đúng mốc; huỷ → không nhận; ICS hợp lệ (kiểm cú pháp, có mốc giỗ mẫu đã biết).

### P6. Sao lưu tự động + GEDCOM (mục 1)

- Cron hằng ngày 02:00: `DataTransferService::exportJson()` (đủ cột mới, chỉ dữ liệu đã duyệt + private) → nén zip → `uploads/giapha-private/backups/gp-YYYYMMDD-HHMM.zip`; giữ 14 bản gần nhất + bản đầu mỗi tháng trong 12 tháng (xoá bản cũ hơn — việc dọn file do chính tính năng này tạo là được phép). Thư mục có `index.php` rỗng + `.htaccess deny` (như thư mục riêng tư hiện có).
- Khu quản trị app (`giapha_manage`) mục "Sao lưu": danh sách bản sao lưu (ngày, kích thước), nút Tải về (qua endpoint kiểm quyền, không link thẳng), nút "Sao lưu ngay", trạng thái lần chạy gần nhất (thành công/lỗi + thời điểm). Cảnh báo nếu > 48 giờ chưa có bản mới.
- Xuất **GEDCOM 5.5.1** (`gp/Services/GedcomExporter.php`): INDI (NAME, SEX, BIRT/DEAT với DATE + TIME khi có, BURI với PLAC + toạ độ MAP/LATI/LONG, NOTE), FAM (HUSB/WIFE/CHIL từ quan hệ), mã hoá UTF-8 (`1 CHAR UTF-8`). Nút "Xuất GEDCOM" cạnh nút xuất JSON hiện có. Nhập GEDCOM **không** làm (ghi ra ngoài phạm vi).
- Test: export JSON → restore vào… **không** restore đè DB local; chỉ kiểm export → parse lại → số người/quan hệ khớp. GEDCOM: số INDI = số người đã duyệt, mỗi cặp vợ chồng/con có FAM đúng; mở được bằng 1 trình đọc GEDCOM thuần (parser nhỏ viết trong test).
- Tạo tài liệu mới `child/doc/GIAPHA-PRODUCTION.md` (và thêm 1 dòng trỏ tới nó trong `gp/Demo/README.md`): sao lưu DB cấp hosting phải gồm `wp_gp_*` + thư mục `uploads/giapha-private/`; rule nginx chặn `uploads/giapha-private` (mẫu cấu hình `location ^~ /wp-content/uploads/giapha-private/ { deny all; }`); bật 2 lớp; cấu hình reCAPTCHA; cron thật (`DISABLE_WP_CRON` + crontab gọi `wp cron event run --due-now` mỗi 5 phút) để nhắc giỗ/sao lưu/tự xoá chạy đúng giờ; quy trình gỡ dữ liệu mẫu (GP-06); theo dõi uptime với endpoint P12.

### P7. Quyền riêng tư người còn sống (mục 2)

- Setting `privacy_hide_living_for_guests` (mặc định **tắt** — giữ quyết định GP-04 "hiện như thành viên"; admin bật trong cài đặt app). Khi bật, với khách chưa đăng nhập, người **còn sống**: chỉ hiện năm sinh (ẩn ngày, tháng, giờ sinh), ẩn ảnh chân dung (hiện chữ cái đầu), ẩn ghi chú. Áp **ở server** (snapshot, chi tiết, tìm kiếm, ICS, email, xuất file khách) — không chỉ ẩn bằng CSS/JS. Thành viên đăng nhập thấy đủ như hiện tại.
- Test: bật → khách gọi snapshot không còn `birth_month/birth_day/birth_time/avatar/note` của người sống; người đã mất giữ nguyên; tắt → như cũ.

### P8. Giờ sinh, giờ mất (B)

- Form thêm/sửa (app + form đóng góp khách): ô "Giờ sinh", "Giờ mất" (tuỳ chọn, `type="time"`), chỉ hiện khi đã có ngày tương ứng.
- Trang chi tiết + popup xem nhanh: hiện "Sinh: 14:30 · giờ Mùi, Thứ Ba 12/03/1945 (âm lịch …)". Viết hàm thuần `canChiHour(time)` → tên giờ can chi (Tý 23–1, Sửu 1–3, … Hợi 21–23) cả TS và PHP, có test các mốc biên (23:00, 00:59, 01:00, 22:59).
- Giờ mất dùng xác định đúng **ngày âm** khi mất sau 23:00? → **Không** đổi cách tính ngày giỗ (giữ theo ngày dương đã nhập, như GP-04); chỉ hiển thị. Ghi chú quyết định này trong log.
- GEDCOM/JSON/ICS mang giờ khi có.

### P9. Mộ phần + tìm kiếm (mục 7, 9)

- Form sửa người đã mất: khối "Mộ phần": nơi an táng (`burial_place` có sẵn), khu, hàng, số mộ, toạ độ (2 ô số + nút "Lấy vị trí hiện tại" dùng Geolocation khi đứng tại mộ), ảnh mộ (nén P4.1).
- Trang chi tiết: khối "Mộ phần" với địa chỉ, khu/hàng/số, ảnh mộ, nút "Chỉ đường" (link `https://www.google.com/maps/dir/?api=1&destination=lat,lng`, mở tab mới) — **không nhúng iframe bản đồ** (tránh CSP + nặng). Trang danh sách "Mộ phần" trong app: lọc theo nghĩa trang/khu, sắp theo hàng/số — dùng khi đi tảo mộ trên điện thoại.
- Tìm kiếm: cột `search_text` (P1) bỏ dấu tiếng Việt (đ → d), cập nhật khi lưu + lệnh CLI `wp giapha reindex` cho dữ liệu cũ (chạy ở P1/P9, ghi output). Ô tìm app: tìm theo tên chính + tên khác (tên tự, tên huý, tên thường gọi đều nhập ở "Tên khác") có/không dấu; bộ lọc: **Đời** (chọn nhiều), **Chi/nhánh** (chọn một tổ của chi → chỉ hiện con cháu người đó; tính client từ snapshot), **Còn sống / Đã mất**, **Nam / Nữ**, **Dâu/rể**. Lọc giữ trong URL. Trang danh sách công khai/ô tìm ở header site dùng cùng logic.
- Test: tìm "ha van to" ra "Hà Văn Tổ"; lọc chi + đời đúng số người.

### P10. In phả đồ + sách gia phả (mục 6)

- Phả đồ: nâng `ExportButton` ở chế độ Cây: chọn khổ **A4/A3/A2/A1/A0**, ngang/dọc, phạm vi (toàn cây / từ một người trở xuống / N đời), đầu trang (tên dòng họ + logo ấn triện + ngày in), chú thích màu nam/nữ/đã mất. Xuất PDF qua `html-to-image` + `jspdf` có sẵn, độ phân giải ~150 dpi, chia tile nếu canvas quá lớn để không treo trình duyệt; báo tiến độ. Kiểm A0 với dữ liệu P12 (2.000 người) không crash tab.
- Sách gia phả (`LineageBookPage.tsx`): bố cục in bằng CSS `@media print` + `@page` (A4, lề 18mm, số trang): bìa (tên dòng họ, logo, năm), lời nói đầu (lấy `introduction` settings), mục lục theo đời, mỗi đời một chương, mỗi người một mục (tên, tên khác, sinh/mất kèm âm lịch + giờ, cha mẹ, vợ/chồng, con, mộ phần, tiểu sử/ghi chú), chỉ mục tên cuối sách. Nút "In / Lưu PDF" gọi `window.print()`. Chọn phạm vi: cả họ / một chi.
- Test: render sách với dữ liệu mẫu, chụp 3 trang print-preview (bìa, mục lục, 1 chương) bằng Puppeteer `page.pdf`, lưu `design/gp08/`.

### P11. Người lớn tuổi + PWA + hướng dẫn (mục 10, 11, 12)

- Cỡ chữ & tương phản: nút "Aa" trên header site và app: 3 mức chữ (100% / 115% / 130%, đổi biến gốc `font-size`) + bật/tắt **tương phản cao** (chữ đậm hơn, nền trắng, viền rõ, bỏ hoa văn chìm). Lưu `localStorage`, áp trước khi vẽ trang (script nhỏ inline trong `<head>`, không nháy). Kiểm bố cục không vỡ ở 130% trên 390px.
- PWA:
  - Manifest: `start_url` `/gia-pha/`, `display: standalone`, icon 192/512 có sẵn (GP-06), shortcuts (Cây gia phả, Lịch giỗ, Thư viện ảnh).
  - `child/resources/scripts/sw.js`: precache tài nguyên tĩnh của app (JS/CSS/font/logo theo build manifest); **app shell `/gia-pha/*`** dùng network-first, chỉ được lưu cache khi response có header `X-GP-Offline-Cacheable: 1` — `app-shell.php` chỉ gửi header này cho **khách chưa đăng nhập** (tránh lưu HTML chứa nonce của người đăng nhập); `GET` snapshot/bootstrap công khai: network-first, fallback cache. Mất mạng: hiện banner "Đang xem bản lưu ngày …, không sửa được", mọi nút ghi bị khoá. Tăng `CACHE_VERSION`. Không cache REST ghi, không cache `/wp-admin`, `/wp-login.php`.
  - Nút "Cài lên màn hình điện thoại" (bắt `beforeinstallprompt`; iOS hiện hướng dẫn "Chia sẻ → Thêm vào MH chính").
- Trang Hướng dẫn: viết lại nội dung trang `huong-dan` (local + `data/pages/huong-dan.html`): các mục ngắn có ảnh chụp màn hình thật (lưu Media Library local qua `media_sideload`/`wp_insert_attachment`, ghi manifest demo): Tìm một người, Xem cây & xưng hô, Lịch giỗ & theo dõi lịch, Đóng góp thành viên / đề xuất sửa, Tải ảnh lên, Cài lên điện thoại, Phóng to chữ. Mỗi mục có 1 block Embed YouTube để trống (placeholder "Video sẽ cập nhật") cho ban quản trị gắn video sau. Lưu nội dung cũ ra `design/gp08/huong-dan-cu.html` trước khi ghi.

### P12. Endpoint sống + thử tải + tổng kiểm

- `GET /giapha/v1/health` công khai: `{ok: true, db: true, version, time}`, không lộ thông tin nhạy cảm, không cache; trả 503 nếu DB lỗi. Ghi trong `GIAPHA-PRODUCTION.md` cách gắn UptimeRobot/BetterStack.
- Thử tải (mục 13): lệnh `wp giapha demo seed-scale --so=2000` sinh 2.000 người giả + quan hệ hợp lệ (10–12 đời) **ghi vào manifest riêng** `giapha_scale_manifest`; đo: thời gian snapshot REST (lần đầu / có cache), kích thước JSON, thời gian vẽ Danh sách / Cây / Mindmap (Puppeteer `performance.now`, 3 lần lấy trung bình), bộ nhớ tab. Ngưỡng mong muốn: snapshot < 800ms có cache, vẽ cây < 3s, cuộn mượt danh sách. Vượt ngưỡng → tối ưu (phân trang/ảo hoá danh sách, cache snapshot, gỡ render thừa) rồi đo lại. Xong: `wp giapha demo remove-scale --yes` xoá **đúng** dữ liệu trong `giapha_scale_manifest`; kiểm số dòng 6 bảng chính về đúng baseline P0.2.
- Tổng kiểm (ghi output thật):
  - `php -l` mọi PHP mới/sửa; `yarn typecheck:giapha`; `yarn test:giapha`; `yarn lint` (0 lỗi); `yarn build` (thoát 0).
  - `wp cron event list | grep giapha` — đủ các job: nhắc giỗ, sao lưu, tự xoá ảnh, hết hạn đóng góp, dọn log.
  - Luồng end-to-end bằng Puppeteer (khách chưa đăng nhập): gửi đóng góp thành viên → admin duyệt → người mới hiện trên cây đúng đời; tải 3 ảnh (1 JPEG lớn có EXIF/GPS, 1 PNG, 1 ảnh nhỏ) → kiểm EXIF/GPS đã xoá, kích thước/định dạng, tỉ lệ nén → duyệt 2, từ chối 1 (file bị xoá ngay) → giả lập ảnh pending 15 ngày tuổi → chạy cron → file + dòng bị xoá.
  - Ảnh chụp 1440 & 390: Thư viện ảnh (lưới + lọc + lightbox), form đóng góp, trang Chờ duyệt (3 tab), chi tiết có giờ sinh/mất + mộ phần, bộ lọc tìm kiếm, chữ 130% + tương phản cao, banner offline, trang Sao lưu, 3 trang sách in. Lưu `design/gp08/`.
  - Dọn dữ liệu thử: mọi đóng góp/ảnh/người/subscriber tạo để test đều xoá (trừ dữ liệu mẫu ghi manifest có chủ đích); ghi số dòng trước/sau.
  - Không sửa parent, không cài/gỡ package, không xoá file ngoài các trường hợp tính năng tự dọn, không commit, tắt server/watcher. Liệt kê toàn bộ file đã tạo/sửa theo phase.

## EXECUTION_LOG

### Phase P0 — Chốt nền & sao lưu trước khi làm
- Sao lưu DB gốc bằng `mysqldump`: `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/gp08-before.sql` (`3.5M`).
- Số dòng baseline (DB_VERSION `1.0.0`):
  - `wp_gp_persons: 46`
  - `wp_gp_person_private: 26`
  - `wp_gp_relationships: 74`
  - `wp_gp_events: 5`
  - `wp_gp_gallery: 4`
  - `wp_gp_gallery_persons: 15`
- Khả năng máy chủ PHP 8.5.12: `GD WebP: YES`, `HEIC: NO`, `ZipArchive: YES`, `EXIF ext: YES`.
- Kiểm tra CSP của parent (`lacadev-client/app/src/Settings/Security/SecurityHeaders.php:118-129`): đã cho phép `https://www.google.com` và `https://www.gstatic.com` trong `script-src`, `connect-src`, `frame-src` → không cần sửa parent.

### Phase P1 — Nâng cấp DB 1.1.0, Repository, Validator, Types
- Nâng `Schema::DB_VERSION = '1.1.0'`: bổ sung cột cho `wp_gp_persons` (`birth_time`, `death_time`, `grave_area`, `grave_row`, `grave_number`, `grave_lat`, `grave_lng`, `grave_photo_path`, `search_text`), `wp_gp_gallery` (`status`, `category`, `taken_at`, `thumb_path`, `width`, `height`, `bytes`, `submitter_name`, `submitter_contact`, `submitter_ip_hash`, `reviewed_by`, `reviewed_at`, `review_note`), và 3 bảng mới (`wp_gp_submissions`, `wp_gp_audit_log`, `wp_gp_subscribers`).
- Chạy `Schema::install()` 2 lần liên tiếp: idempotent, 0 lỗi; `SHOW COLUMNS` đủ `persons=31`, `gallery=19`, `submissions=15`, `audit_log=9`, `subscribers=7`; 6 bảng baseline giữ nguyên (`46, 26, 74, 5, 4, 15`); `PersonRepository::reindexAllSearchText()` cập nhật `reindexed=46`; thêm lệnh CLI `wp giapha reindex`.
- Làm giàu dữ liệu mẫu (`Demo/data/family.json` + DB local) cho 3 cụ (`de000000-0000-4000-8000-000000000001`, `0002`, `0004`) kèm `birth_time`, `death_time`, `other_names`, `grave_*`; phân loại 4 ảnh mẫu hiện có.

### Phase P2 — Lịch sử thay đổi, khôi phục & CronScheduler
- Tạo `AuditLog` (`record`, `paginate`, `restore` cho cả `update` và `delete` kèm khôi phục quan hệ trong `Transaction` + `GenerationService::syncAll()`, `pruneExpired`), `AuditController`, `CronScheduler` (5 cron job hàng ngày theo giờ VN).
- Kết quả tự kiểm PHP thật:
  - `TEST1_UPDATE_RESTORE=PASS (name=Hà Kiểm Thử P2, year=1995)`
  - `TEST2_DELETE_RESTORE=PASS (exists=yes, rels_restored=1)`
  - `CLEANUP=OK (persons=46, rels=74)`
- Giao diện SPA: `AuditLogPage.tsx` (`/gia-pha/lich-su`) và `<PersonAuditHistory />` trong `MemberDetailContent.tsx` cho quản trị viên.

### Phase P3 — GuestGuard 4 lớp, Đóng góp không cần đăng ký & Hàng đợi duyệt
- Tạo `GuestGuard.php` (honeypot, HMAC `form_token` ≥ 3s, reCAPTCHA v3 qua `Laca_Recaptcha::config()`, rate-limit theo `ip_hash` SHA-256 + salt), `SubmissionService.php`, `SubmissionsController.php`.
- Kết quả tự kiểm PHP thật:
  - `P3_TEST=PASS (honeypot=400, fast=400, pending_isolated=yes, approve_gen=3, edit_approve=yes, reject_safe=yes, rate_limit=429)`
- Giao diện SPA: `ContributeMemberPage.tsx` (`/gia-pha/dong-gop` hỗ trợ thêm mới + `?edit=` + `?related=`), `ModerationPage.tsx` (`/gia-pha/cho-duyet` đủ 3 tab + cảnh báo khi chưa cấu hình reCAPTCHA), badge số lượng chờ duyệt trong `HeaderMenu.tsx` và `DashboardHomePage.tsx`.

### Phase P4 — Thư viện ảnh công khai, nén WebP tối ưu & tự xoá ảnh chờ duyệt
- Nâng cấp `MediaStorage.php::uploadOptimized()`: giới hạn 15 MB, báo lỗi rõ khi file HEIC không hỗ trợ, đọc EXIF `DateTimeOriginal` & `Orientation` (xoay đúng hướng TRƯỚC khi nén lại), xuất WebP cạnh dài ≤ 2048px q80 + thumbnail 480px q72, không phóng to ảnh nhỏ, xoá sạch EXIF/GPS.
- Quyết định kỹ thuật URL ảnh công khai (P4.6): giữ URL ký HMAC `/giapha/v1/media` (`u=0` cho khách khi `PublicAccess` bật, hạn ký làm tròn sang nửa đêm UTC kèm `Cache-Control: private, max-age=86400`), đảm bảo `uploads/giapha-private/` không bị lộ trực tiếp trên ổ đĩa trong khi thư mục `pending/` bắt buộc quyền `giapha_manage` và `backups/` bị chặn hoàn toàn trên `/media`.
- Kết quả tự kiểm PHP thật:
  - `P4_TEST=PASS (orig=136103B->webp=17826B, dims=2048x1365, no_upscale=300x200, pending_guest_blocked=yes, approve_moved=yes, reject_deleted_file=yes, cron_pruned=1)`
- Tạo block 6 file `block-gutenberg/giaphahagia-blocks-site/gp-gallery/`, trang `Thư viện ảnh` (`/thu-vien-anh/`, ID `155`, đã thêm vào `main-menu` ID `26` và `giapha_demo_manifest`), nâng cấp `GalleryPage.tsx` + `GalleryClient.tsx` lọc theo danh mục/năm/tháng.

### Phase P5 — Nhắc ngày giỗ qua email & lịch webcal/ICS
- Tạo `ReminderService.php` (double opt-in, huỷ 1 chạm, gửi gộp theo lô 50/ngày), `IcsFeedService.php` (2 năm tới, `REFRESH-INTERVAL;VALUE=DURATION:P1D`, kèm giờ mất nếu có), `RemindersController.php` (`serveRawIcs`).
- Kết quả tự kiểm PHP thật:
  - `P5_TEST=PASS (double_optin=yes, unconfirmed_sent=0, confirmed_sent=1, unsub_sent=0, ics_events=66)`
- Tạo block 6 file `block-gutenberg/giaphahagia-blocks-site/gp-reminder-signup/`, gắn vào `trang-chu` (ID `121`) và `lich-gio-chap` (ID `125`), bổ sung nút `Theo dõi trên điện thoại` (`webcal://`) và `Thêm vào Google Lịch` vào `EventsList.tsx`.

### Phase P6 — Sao lưu tự động ZIP, xuất GEDCOM 5.5.1 & tài liệu Production
- Tạo `AutoBackupService.php` (ZIP lưu trong `giapha-private/backups/`, giữ 14 bản ngày + 12 bản tháng, `stale_warning > 48h`), `GedcomExporter.php` (UTF-8 GEDCOM 5.5.1 có `INDI`, `FAM`, `TIME`, `MAP`, tôn trọng `PrivacyFilter`), `BackupController.php`, `AutoBackupAndSettingsPanel.tsx`, và `child/doc/GIAPHA-PRODUCTION.md` (đã liên kết từ `gp/Demo/README.md`).
- Kết quả tự kiểm PHP thật:
  - `P6_TEST=PASS (backup_zip=gp-20261226-0411.zip 7408B persons=46 rels=74, gedcom_indi=46 fam=16 time=yes map=yes)`

### Phase P7 — Công tắc ẩn thông tin người còn sống với khách
- Tạo `PrivacyFilter.php`, áp dụng nhất quán ở `SnapshotController`, `MemberService::getPerson()`, `GedcomExporter`; thêm `PUT /giapha/v1/settings/options` trong `SettingsController` và công tắc UI trong `AutoBackupAndSettingsPanel.tsx`.
- Kết quả tự kiểm PHP thật:
  - `P7_TEST=PASS (masked_living=27, preserved_deceased=19, restored_off=yes)`

### Phase P8 — Giờ sinh, giờ mất & Can-Chi 12 canh giờ
- Tạo `CanChiHour.php`, `src/utils/canChiHour.ts` + `canChiHour.test.ts`; tích hợp vào `MemberGeneralFields`, `MemberDeathFields`, `MemberForm`, `MemberDetailContent`, `BookPerson`.
- Quyết định kỹ thuật (P8): giờ mất sau 23:00 chỉ lưu hiển thị tham khảo (`14:15 · giờ Mùi`), **không** thay đổi thuật toán tính ngày giỗ âm lịch hiện có (bảo toàn 100% logic GP-04).
- Kết quả tự kiểm: `P8_PHP_TEST=PASS`, unit test `canChiHour.test.ts` PASS.

### Phase P9 — Mộ phần & Tìm kiếm sâu nhiều tiêu chí
- Bổ sung `POST/DELETE /giapha/v1/persons/{id}/grave-photo`, `GravesPage.tsx` (`/gia-pha/mo-phan`), thẻ Mộ phần + nút `Chỉ đường` Google Maps (không iframe) trong `MemberDetailContent.tsx`, trường khu/hàng/số/GPS + nút `Lấy vị trí hiện tại` + ảnh mộ trong `MemberDeathFields.tsx`.
- Tạo `src/utils/deepSearch.ts` + `deepSearch.test.ts`; tích hợp tìm không dấu (`full_name` + `other_names`), chọn nhiều đời, lọc theo nhánh (`getSubtreeMemberIds`), tình trạng, giới tính, huyết thống/dâu rể đồng bộ URL query params trong `MemberList.tsx`.

### Phase P10 — In phả đồ khổ lớn A4–A0 & Sách gia phả (Phả ký)
- Nâng cấp `pdfTiles.ts` & `ExportButton.tsx`: hỗ trợ đủ 6 khổ `single | a4 | a3 | a2 | a1 | a0`, chọn hướng giấy `auto / landscape / portrait`, tem đầu trang + chú thích màu + tiến độ ghép trang.
- Kiểm tra Puppeteer thật trên `/gia-pha/members?view=tree`:
  - `EXPORT_MENU_ITEMS=["Lưu thành ảnh (PNG)","PDF một trang","PDF nhiều trang A4","PDF nhiều trang A3","Lưu PDF khổ A2 (dán tường)","Lưu PDF khổ A1 (dán tường)","Lưu PDF khổ A0 (khổ lớn nhà thờ)"]`
  - `A0_A1_A2_A3_A4=true`, `PAGE_ERRORS=0`
- Nâng cấp `LineageBookPage.tsx`, `LineageBookView.tsx`, `BookPerson.tsx`, `app.css`: chọn phạm vi `Cả dòng họ` / `Chọn một chi`, hiển thị giờ sinh/mất + mộ phần, thêm `Chỉ mục tên thành viên`, bố cục in A4 (`@page { size: A4; margin: 18mm; }`) tách rõ trang Bìa → Lời giới thiệu → Mục lục → từng Đời → Chỉ mục tên. Đã xuất `design/gp08/book-print-preview.pdf` (17 trang).

### Phase P11 — Người lớn tuổi (Aa 100/115/130% + Tương phản cao), PWA offline & Trang Hướng dẫn
- Nút `Aa` đồng bộ trên cả header site (`theme/header.php` + `gp-public-blocks.js`) và header SPA (`AppA11yAndOfflineBar.tsx`), áp trước khi paint qua inline script ở `<head>` (`theme/setup/assets.php` và `theme/giapha/app-shell.php`).
- PWA: cập nhật `site.webmanifest` (`start_url: "/gia-pha/"`, shortcuts), nâng `sw.js` v1.2.0 (chỉ cache app-shell khi có header `X-GP-Offline-Cacheable: 1` dành riêng cho khách chưa đăng nhập), phục vụ `/gia-pha/sw.js` trực tiếp ở `AppRoute` (priority 1 trước `redirect_canonical`):
  - `HTTP/1.1 200 OK`, `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate`, `Service-Worker-Allowed: /gia-pha/`
- Trang Hướng dẫn (`huong-dan`, ID `126`): lưu bản cũ ra `design/gp08/huong-dan-cu.html`, sideload 6 ảnh chụp UI thật vào Media Library (IDs `159–164`, đã ghi `giapha_demo_manifest['attachments']`), cập nhật đầy đủ 7 mục + placeholder video YouTube ở cả `Demo/data/pages/huong-dan.html` và DB local.

### Phase P12 — Endpoint `/health`, thử tải 2.000 người & tổng kiểm
- `GET /giapha/v1/health`: `P12_HEALTH_TEST=PASS` (trả `{ok: true, db: true, version, time}`, `Cache-Control: no-store`, 503 nếu DB lỗi).
- Thử tải 2.000 người (`wp giapha demo seed-scale --so=2000` → đo → `wp giapha demo remove-scale --yes`):
  - Seed: `Success: Đã sinh 2000 thành viên, 3086 quan hệ (11 đời) trong 239 ms.`
  - REST `/giapha/v1/snapshot`: `persons=2046, relationships=3160, payloadBytes=2105979 (2.01 MB), coldMs=305ms, warmAvgMs=72ms` (ngưỡng < 800ms → ĐẠT).
  - Puppeteer (trung bình 3 lần):
    - Danh sách (`/gia-pha/members`): `runsMs=[830,813,825], avgMs=823ms, heapMB=13.9 MB, domNodes=1429`
    - Cây gia phả (`?view=tree`): `runsMs=[993,801,1000], avgMs=931ms, heapMB=15.7 MB, domNodes=3963` (ngưỡng < 3.000ms → ĐẠT)
    - Mindmap (`?view=mindmap`): `runsMs=[808,799,783], avgMs=796ms, heapMB=11.3 MB, domNodes=767`
  - Gỡ scale: `Success: Đã gỡ 2000 thành viên và 3086 quan hệ thử tải.`
  - Số dòng 8 bảng sau khi gỡ & dọn toàn bộ dữ liệu test (khớp 100% baseline P0):
    - `wp_gp_persons: 46`, `wp_gp_person_private: 26`, `wp_gp_relationships: 74`, `wp_gp_events: 5`, `wp_gp_gallery: 4`, `wp_gp_gallery_persons: 15`, `wp_gp_submissions: 0`, `wp_gp_subscribers: 0`.
- Kiểm tra công cụ & build:
  - `php -l` toàn bộ file PHP trong `lacadev-client-child`: `PHP_LINT=PASS` (0 lỗi)
  - `tsc --noEmit`: `TSC=PASS` (0 lỗi)
  - `wp-scripts test-unit-js`: `Test Suites: 59 passed, 59 total`, `Tests: 921 passed, 921 total`
  - `wp-scripts lint-js` & `stylelint`: `LINT_JS=PASS` (`0 errors`), `LINT_STYLES=PASS` (`0 errors`)
  - Build đầy đủ: `BUILD_THEME=PASS`, `BUILD_BLOCKS=PASS`, `BUILD_GIAPHA=PASS`, `CRITICAL=PASS`, `POT_SYNC=PASS`
- WP-Cron (`wp cron event list`):
  - `giapha_cron_anniversary_reminders` (1 day)
  - `giapha_cron_auto_backup` (1 day)
  - `giapha_cron_prune_audit` (1 day)
  - `giapha_cron_expire_submissions` (1 day)
  - `giapha_cron_prune_pending_gallery` (1 day)
- Kiểm tra Puppeteer E2E + tràn ngang 390px + ảnh chụp `.ai-workflow/design/gp08/`:
  - `OVERFLOW_CHECK`: tất cả 8 trang ở 390px (`gallery`, `contribute`, `detail`, `deep-search`, `a11y-130-hc`, `offline`, `moderation`, `backups`) đều `scrollWidth=390 innerWidth=390 => OK`.
  - `E2E_GUEST_SUBMIT=PASS`, `MODERATION_HAS_E2E=PASS`, `OFFLINE_BANNER=PASS`, `BOOK_PDF=PASS`, `CONSOLE_ERRORS=0`, `PAGE_ERRORS=0`, `CLEANED_E2E_SUBMISSIONS=1`.
- Kiểm tra phạm vi: parent `lacadev-client/` không có thay đổi; `package.json` và `yarn.lock` không thay đổi; không có tiến trình nền/watcher chạy sót.

### Ghi nhận GP-06/07
- `theme/header.php` trước đây chỉ kiểm tra `str_contains(..., 'gp-home-hero')` nên khi trang chủ dùng block GP-07 `lacadev/gp-hero` có thể phát sinh 2 thẻ `<h1>`; đã bổ sung kiểm tra `lacadev/gp-hero` trong `theme/header.php`.

### Lượt 1 — R1…R22
- **Ghi chú `theme/header.php` (mtime `2026-12-26 07:39:30`):** Kiểm tra `stat` và `git diff theme/header.php`: tệp chỉ chứa 2 khối thay đổi của GP-08 P11 (kiểm tra `lacadev/gp-hero` tránh lặp `<h1>` và nút `Aa` trong `.header__right`) — người dùng đang mở `theme/header.php` trong editor và đã lưu lại lúc 07:39 mà không phát sinh thay đổi logic ngoài phạm vi GP-08.
- **R1 — Sao lưu ngoài web root, hậu tố ngẫu nhiên 24 ký tự & cảnh báo lộ `giapha-private/`:**
  - `AutoBackupService`: lưu vào `dirname(ABSPATH) . '/giapha-backups'` (ngoài `app/public/`), tên `gp-YYYYMMDD-HHMM-<random24>.zip`, hàm `migrateLegacyBackups()` đã chuyển bản cũ ra ngoài web root (`R1_MIGRATED=1`, `R1_OUTSIDE_WEB_ROOT=yes`, `OLD_BACKUP_HTTP_CODE=404`).
  - `checkPrivateDirExposed(true)` tạo tệp mồi `gp-probe-<random>.txt` → `wp_remote_head` → xoá ngay: trên Local nginx chưa có rule chặn nên trả `private_dir_exposed=true` (hiển thị cảnh báo đỏ ở Trang Sao lưu, Trang Chờ duyệt và `GET /giapha/v1/health`, không lộ đường dẫn tuyệt đối).
  - `doc/GIAPHA-PRODUCTION.md`: đưa rule nginx `location ^~ /wp-content/uploads/giapha-private/ { deny all; return 404; }` lên Mục 1 đầu tài liệu; không sửa config nginx của Local.
  - Test PHP: `TEST_R1=PASS (exposed=true, outside=true, filename=gp-20261226-2028-HisuuperP6jqWZGLVJMARm91.zip)`
- **R2 — API công khai không lộ thông tin người gửi / đường dẫn ổ đĩa:**
  - `GalleryRepository::formatForApi()` và `GalleryAlbumRepository::formatAlbumForApi()` chỉ trả `submitter_name`, `submitter_contact`, `storage_path`, `submission_id`, `created_by` khi `Capabilities::can(CAP_MANAGE)`; `PersonRepository::formatForApi()` không trả `avatar_path`/`grave_photo_path`.
  - Test PHP (user 0 gọi `GET /giapha/v1/gallery` & `/snapshot`): `TEST_R2=PASS (albums=4, leaked=[])`
- **R3 & R20 & R17 — Đóng góp multipart có ảnh chân dung, `submitter_contact` tuỳ chọn, transaction nguyên tử:**
  - `SubmissionsController::submit()` kiểm tra `if ($body instanceof WP_Error || $body === [])`, đọc `get_body_params()`, xử lý `WP_Error` ở `approve`/`reject` và `RemindersController::subscribe()`.
  - `SubmissionService::validateSubmitterMeta()` cho phép `submitter_contact` rỗng → lưu `NULL`; `ModerationPage.tsx` hiển thị `"Không để lại liên hệ"`; form đóng góp thành viên + form tải ảnh (block & SPA) bỏ `required`, ghi rõ `(tuỳ chọn)` và gợi ý nhỏ.
  - `SubmissionService::approve()` chỉ di chuyển ảnh chân dung từ `pending/` sang `avatars/` SAU khi `Transaction::run()` commit thành công; `GalleryController::submitPublic()` tạo album + ảnh + `SubmissionService::createPhotoSubmission()` với đủ `gallery_ids` bên trong 1 transaction.
  - Test PHP: `TEST_R3_R20_R17=PASS (http=201, contact_null=yes, pending_exists=yes, moved_to_avatars=yes, err=none)`
- **R4 — Chặn Service Worker cache dữ liệu quản trị:**
  - `BaseController::maybeMarkOfflineCacheable()` chỉ gắn `X-GP-Offline-Cacheable: 1` khi `!is_user_logged_in() && PublicAccess::isEnabled()` (áp cho `snapshot`, `bootstrap`, `persons/{id}`, `events`, `gallery`, `gallery/albums/{id}`).
  - `resources/scripts/sw.js` nâng `CACHE_VERSION = 'lacadev-giapha-v1.2.1'`, sửa `STATIC_ASSETS` trỏ đúng `/wp-content/themes/lacadev-client-child/dist/giapha/app.{css,js}`, `networkFirstApi()` chỉ `cache.put()` khi có header `X-GP-Offline-Cacheable: 1`; `LogoutButton.tsx` và `UserProvider.tsx` gửi `CLEAR_CACHE` khi đăng xuất / đổi user; `src/index.tsx` đăng ký SW kể cả khi `document.readyState === 'complete'`.
  - Test Puppeteer (Chrome với `--unsafely-treat-insecure-origin-as-secure=http://giaphahagia.local`):
    - `R4_GUEST_SW={"regCount":1,"active":"activated","swControlled":true,"cacheKeys":["lacadev-cache-lacadev-giapha-v1.2.1","lacadev-gp-api-lacadev-giapha-v1.2.1"],"guestSnapshotHeader":"1","restCached":["http://giaphahagia.local/wp-json/giapha/v1/bootstrap","http://giaphahagia.local/wp-json/giapha/v1/snapshot"]}`
    - `R4_ADMIN_SW={"isLoggedInCfg":true,"hasNonce":true,"active":"activated","swControlled":true,"adminSnapshotHeader":null,"adminBootstrapHeader":null,"restCachedCount":0,"restCached":[],"appShellCached":[]}`
    - `R4_ERRORS={"consoleErrors":[],"pageErrors":[]}`
- **R5 & R15 — Ép xoá EXIF/GPS cho mọi ảnh nhỏ + chặn GIF > 50 khung:**
  - `MediaStorage::forceStripMetadataAndFlatten()` gọi `stripImage()` (và lấy khung đầu GIF) khi dùng Imagick, fallback ép `resize($w, $h, false)` khi ảnh không cần thu nhỏ; thêm `countGifFrames($tmpPath, 51)` chặn GIF > 50 khung.
  - Môi trường Local dùng GD (`imagick=no`). Test PHP với JPEG 120×90 có EXIF/GPS thật và GIF 55 khung:
    - `TEST_R5_R15=PASS (imagick=no, had_exif_before=yes, exif_stripped=yes, gif55_rejected=yes)`
- **R6, R13, R16 — Riêng tư nhắc giỗ, băm SHA-256 token, cooldown 10 phút, không reset email đã xác nhận, `Cache-Control: private` cho ICS:**
  - `RemindersController`: `/reminders/subscribe` đổi sang `requireView`; `calendarIcs()` & `serveRawIcs()` trả `Cache-Control: private, max-age=3600` khi `PublicAccess` tắt.
  - `ReminderService`: lưu `hash('sha256', $rawToken)`, cooldown transient 10 phút/email, đăng ký lại email đã xác nhận chỉ cập nhật `days_before` (giữ `confirmed_at` & `token`), link huỷ dùng HMAC `id`+`sig`, cron bỏ qua người nhận không có quyền xem khi `PublicAccess` tắt.
  - Test PHP: `TEST_R6_R13_R16=PASS (r6_http=401, r16_cc=private, max-age=3600, sha256=yes, cooldown=yes, no_reset=yes)`
- **R7 — `PrivacyFilter` kiểm quyền `giapha_view`:**
  - Đổi `is_user_logged_in()` thành `Capabilities::can(Capabilities::CAP_VIEW)` (tài khoản subscriber / chờ duyệt / bị khoá vẫn bị ẩn như khách; ETag snapshot bám theo `shouldMaskLiving()`).
  - Test PHP: `TEST_R7=PASS (subscriber_masked=yes, admin_masked=no)`
- **R8 — `yarn lint` thoát 0:**
  - Sửa format prettier + `@wordpress/no-global-active-element` + stylelint `order/order`; xác nhận trực tiếp `yarn lint`:
    - `[lint:scripts] ✖ 187 problems (0 errors, 187 warnings)`
    - `[lint:styles ]` 0 lỗi
    - `YARN_LINT_EXIT=0`
- **R9 — Bỏ lặp `"Số Số 01"` ở vị trí mộ:**
  - `MemberDetailContent.tsx` tách riêng 3 dòng nhãn `Khu mộ` / `Hàng mộ` / `Số mộ`; `BookPerson.tsx` dùng regex Unicode `/^(khu|hàng|số)(\s|$)/iu` + `sprintf(__('Khu %s', 'laca'), ...)`.
  - Test Puppeteer & ảnh chụp mới `detail-time-grave-1440.png`: `R9_DETAIL={"hasDoubleSo":false,"hasKhuMo":true,"hasHangMo":true,"hasSoMo":true,"hasCanChi":true}`
- **R11 — `DemoSeeder` gỡ 6 ảnh Hướng dẫn (`attachments`) và `gallery_albums` theo manifest (chỉ chạy `--dry-run`):**
  - Cập nhật `DemoSeeder::remove()`, `planDryRun()`, `collectLiveCounts()`, `collectDatabaseTotals()`.
  - Output thật `wp giapha demo remove --dry-run`:
    - `persons: 44, relationships: 73, private: 26, events: 5, gallery_albums: 4, gallery: 16, attachments: 6, pages: 9, posts: 5, menus: 2, categories: 3`
  - Output thật `wp giapha demo remove --chi-gia-pha --dry-run`:
    - Dự kiến gỡ `gallery_albums: 4, gallery: 16`, giữ lại `attachments: 6, pages: 9, posts: 5, menus: 2, categories: 3`.
- **R12 — Băm IPv6 `/64` & giới hạn tần suất nguyên tử:**
  - `GuestGuard::normalizeIpForHash()` mặt nạ IPv6 theo `/64`; bộ đếm dùng `wp_cache_add/incr` (khi có object cache) hoặc SQL nguyên tử `INSERT INTO wp_options ... ON DUPLICATE KEY UPDATE`.
  - Test PHP: `TEST_R12=PASS (v6_same_64=yes, v6_diff_64=yes)`
- **R14 — Chặn quan hệ mâu thuẫn trong 1 đóng góp:**
  - `SubmissionService::validateNewPersonRelations()` từ chối cùng `related_person_id` với 2 loại quan hệ khác nhau.
  - Test PHP: `TEST_R14=PASS (code=giapha_invalid:Quan hệ mâu thuẫn: không thể gắn hai quan hệ khác nhau với cùng một thành viên.)`
- **R18 — `SettingsRepository` sanitize boolean:**
  - Dùng `rest_sanitize_boolean()`. Test PHP: `TEST_R18=PASS (saved_val=false)`
- **R19 — i18n gettext + đồng bộ `.pot`:**
  - Bọc `ReminderService.php` (kèm `/* translators: ... */`), `AuditLog.php` (`__('[đã cập nhật]', 'laca')`), bỏ chuỗi cứng `'Năm'`/`'Khác'` trong `gp-public-blocks.js`; chạy `sync-i18n.mjs` (`POT_NET=PASS`).
- **R21 — Thư viện ảnh theo album (DB 1.2.0, API, Block `gp-gallery`, SPA & Chờ duyệt):**
  - Nâng `Schema::DB_VERSION = '1.2.0'`, tạo `wp_gp_gallery_albums`, thêm `album_id` + `sort_order` cho `wp_gp_gallery`, chuyển dữ liệu idempotent:
    - Chạy `Schema::install()` 2 lần liên tiếp: `BEFORE_INSTALL2_ALBUMS=4 PHOTOS=4` → `AFTER1_ALBUMS=4 UNLINKED=0` → `AFTER2_DB_VER=1.2.0 ALBUMS=4 PHOTOS=4 UNLINKED=0`.
  - Bổ sung dữ liệu mẫu bằng GD ghi vào manifest: `Trao học bổng khuyến học họ Hà` (11 ảnh, hiện `+7`), `Họp họ đầu xuân` (3 ảnh), `Nhà thờ họ sau tu bổ` (1 ảnh), `Lễ giỗ tổ 2025` (1 ảnh).
  - Test PHP đầy đủ vòng đời album: `TEST_R21=PASS (http=201, sub3=yes, hidden=yes, drop_deleted=yes, approved_cnt=2, pruned=1, exp_gone=yes)`
  - Test Puppeteer ở 1440/390px (`/thu-vien-anh/` & `/gia-pha/gallery`) + ảnh chụp `gallery-album-1440.png`, `gallery-album-grid-1440.png`, `gallery-album-slide-1440.png`, `gallery-album-390.png`:
    - `R21_GALLERY={"gal1440":{"cardCount":4,"moreText":"+7","scrollWidth":1440,"innerWidth":1440,"firstAlbumId":"06733e1d-d9b8-4027-9a49-c02d01075580"},"gridState":{"role":"dialog","gridVisible":true,"tiles":11,"url":"?album=06733e1d-d9b8-4027-9a49-c02d01075580"},"slide5":{"counter":"5 / 11","url":"?album=06733e1d-d9b8-4027-9a49-c02d01075580&anh=5"},"afterRight":"6 / 11","afterLeft":"5 / 11","afterEscHidden":true,"deepLinkCounter":"5 / 11","gal390":{"scrollWidth":390,"innerWidth":390},"spaHasPlus7":true}`
- **R22 (gộp R10) — Menu đầu trang 1 hàng, không rớt dòng:**
  - Sửa `resources/styles/theme/layout/_header.scss`: container header `max-width: rem(1380)`, mục menu `white-space: nowrap`, `gap: rem(24)` (`rem(18)` dưới `$xl`), `resFont(rem(14), rem(15))`, gạch chân `::after` khớp chiều rộng chữ, cụm phải `flex-shrink: 0`, chuyển sang hamburger + panel sẵn có từ `$lg` (1200px) giữ nguyên nút `Vào gia phả` và đủ 7 mục menu.
  - Đo Puppeteer 6 bề rộng + chụp `header-1920.png`, `header-1757.png`, `header-1440.png`, `header-1280.png`, `header-1024.png`, `header-390.png`:
    - `1920px`: `headerHeight=73`, 7/7 mục `height=39, lines=1`, `overlap=false`, `scrollWidth=1920`
    - `1757px`: `headerHeight=73`, 7/7 mục `height=39, lines=1`, `overlap=false`, `scrollWidth=1757`
    - `1440px`: `headerHeight=73`, 7/7 mục `height=39, lines=1`, `overlap=false`, `scrollWidth=1440`
    - `1280px`: `headerHeight=73`, 7/7 mục `height=39, lines=1`, `overlap=false`, `scrollWidth=1280`
    - `1024px`: `headerHeight=65`, `navVisible=false, hamVisible=true, ctaVisible=true`, `scrollWidth=1024`
    - `390px`: `headerHeight=61`, `navVisible=false, hamVisible=true, ctaVisible=true`, `scrollWidth=390`
- **Tổng kiểm sau toàn bộ chỉnh sửa Lượt 1:**
  - `php -l` toàn bộ child theme: `PHP_LINT_EXIT=0 (checked 134 files)`
  - `tsc --noEmit`: `TSC_EXIT=0`
  - `wp-scripts test-unit-js`: `Test Suites: 59 passed, 59 total`, `Tests: 921 passed, 921 total`
  - `yarn lint`: `YARN_LINT_EXIT=0` (`0 errors` cả JS và SCSS)
  - Build đầy đủ: `BUILD_THEME=PASS`, `BUILD_BLOCKS=PASS`, `BUILD_GIAPHA=PASS`, `CRITICAL_NET=PASS`, `POT_NET=PASS`
  - Dữ liệu DB sau khi dọn toàn bộ dữ liệu test (`DB_VERSION=1.2.0`):
    - `gp_persons: 46`, `gp_person_private: 26`, `gp_relationships: 74`, `gp_events: 5`, `gp_gallery_albums: 4`, `gp_gallery: 16`, `gp_gallery_persons: 15`, `gp_submissions: 0`, `gp_subscribers: 0`
  - Phạm vi: `lacadev-client/` (parent), `package.json`, `yarn.lock` hoàn toàn không thay đổi; không có watcher/server chạy nền.

## REVIEW_FEEDBACK

## FINAL_REPORT

### Kết luận review (Claude, 26/12/2026) — GP-06 + GP-07 + GP-08: ĐẠT
- Claude tự chạy lại sau Lượt 1: typecheck 0 lỗi, test 921/921, `yarn lint` exit 0 (0 errors), `yarn build` exit 0; parent, `package.json`, `yarn.lock` không đổi.
- Kiểm trực tiếp: zip sao lưu cũ trả 404, bản mới nằm ở `app/giapha-backups/` (ngoài web root); `GET /gallery` và `/snapshot` khi chưa đăng nhập không còn `submitter_*`, `storage_path`, `created_by`, `avatar_path`, `phone_number`; R6/R7/R3/R4 đúng như plan trong code; ảnh chụp header 1440 một hàng, thẻ album "+7", trình chiếu "5 / 11" đạt.
- R1–R22 (gồm 3 bổ sung của người dùng: liên hệ tuỳ chọn, album nhiều ảnh, menu một hàng) đã xong.

### Việc người dùng cần làm / lưu ý
- **`app/giapha-backups/` chưa được git-ignore** (đang hiện `??`) — thêm dòng `/app/giapha-backups/` vào `.gitignore` gốc repo; tuyệt đối không commit thư mục này (chứa SĐT/nơi ở).
- Production: thêm rule nginx chặn `uploads/giapha-private/` (Mục 1 `doc/GIAPHA-PRODUCTION.md`) — trên Local cảnh báo "thư mục riêng tư bị lộ" vẫn bật cho tới khi có rule; nhập khoá reCAPTCHA v3; đặt cron thật; theo dõi `/giapha/v1/health`.
- Gỡ dữ liệu mẫu trước khi lên thật: `wp giapha demo remove --dry-run` rồi `--yes` (giờ đã gỡ cả album và 6 ảnh Hướng dẫn).
- Góp ý nhỏ, không chặn: trình chiếu album lặp tên ảnh 2 lần (dưới ảnh và dòng chú thích).


### Danh sách toàn bộ tệp đã tạo / sửa (theo phase)

- **P1 (DB 1.1.0, Models, Validator, Demo data, Types):**
  - Sửa: `app/src/GiaPha/Database/Schema.php`, `app/src/GiaPha/Services/Validator.php`, `app/src/GiaPha/Models/PersonRepository.php`, `app/src/GiaPha/Models/GalleryRepository.php`, `app/src/GiaPha/Models/SettingsRepository.php`, `app/src/GiaPha/Services/MemberService.php`, `app/src/GiaPha/Rest/SnapshotController.php`, `app/src/GiaPha/Services/DataTransferService.php`, `app/src/GiaPha/Bootstrap.php`, `app/src/GiaPha/Demo/data/family.json`, `resources/scripts/giapha/src/types/index.ts`.
- **P2 (AuditLog, Restore, CronScheduler):**
  - Tạo: `app/src/GiaPha/Services/AuditLog.php`, `app/src/GiaPha/Services/CronScheduler.php`, `app/src/GiaPha/Rest/AuditController.php`, `resources/scripts/giapha/src/pages/AuditLogPage.tsx`.
  - Sửa: `app/src/GiaPha/Services/GenerationService.php`, `app/src/GiaPha/Models/RelationshipRepository.php`, `app/src/GiaPha/Models/EventRepository.php`, `app/src/GiaPha/Rest/BaseController.php`, `app/src/GiaPha/Rest/RestRoutes.php`.
- **P3 (GuestGuard, Submissions, Moderation):**
  - Tạo: `app/src/GiaPha/Security/GuestGuard.php`, `app/src/GiaPha/Services/SubmissionService.php`, `app/src/GiaPha/Rest/SubmissionsController.php`, `resources/scripts/giapha/src/pages/ContributeMemberPage.tsx`, `resources/scripts/giapha/src/pages/ModerationPage.tsx`.
  - Sửa: `app/src/GiaPha/Rest/BootstrapController.php`, `resources/scripts/giapha/src/lib/api/endpoints.ts`, `resources/scripts/giapha/src/lib/session/UserProvider.tsx`, `resources/scripts/giapha/src/router/Router.tsx`, `resources/scripts/giapha/src/components/DashboardHeader.tsx`, `resources/scripts/giapha/src/components/HeaderMenu.tsx`, `resources/scripts/giapha/src/pages/DashboardHomePage.tsx`.
- **P4 (MediaStorage nén WebP, Gallery Moderation, Public Gallery Block & Page):**
  - Tạo: `app/src/GiaPha/Services/GalleryModerationService.php`, `block-gutenberg/giaphahagia-blocks-site/gp-gallery/{block.json,index.js,edit.js,render.php,style.scss,editor.scss}`, `app/src/GiaPha/Demo/data/pages/thu-vien-anh.html`.
  - Sửa: `app/src/GiaPha/Services/MediaStorage.php`, `app/src/GiaPha/Rest/GalleryController.php`, `app/src/GiaPha/Demo/data/site.php`, `app/src/GiaPha/Demo/DemoSeeder.php`, `resources/scripts/giapha/src/pages/GalleryPage.tsx`, `resources/scripts/giapha/src/components/GalleryClient.tsx`.
- **P5 (Reminders, ICS/Webcal & Block đăng ký nhắc giỗ):**
  - Tạo: `app/src/GiaPha/Services/ReminderService.php`, `app/src/GiaPha/Services/IcsFeedService.php`, `app/src/GiaPha/Rest/RemindersController.php`, `block-gutenberg/giaphahagia-blocks-site/gp-reminder-signup/{block.json,index.js,edit.js,render.php,style.scss,editor.scss}`.
  - Sửa: `app/src/GiaPha/Demo/data/pages/trang-chu.html`, `app/src/GiaPha/Demo/data/pages/lich-gio-chap.html`, `resources/scripts/giapha/src/components/EventsList.tsx`.
- **P6 (AutoBackup ZIP, GEDCOM 5.5.1, Production doc):**
  - Tạo: `app/src/GiaPha/Services/AutoBackupService.php`, `app/src/GiaPha/Services/GedcomExporter.php`, `app/src/GiaPha/Rest/BackupController.php`, `resources/scripts/giapha/src/components/AutoBackupAndSettingsPanel.tsx`, `doc/GIAPHA-PRODUCTION.md`.
  - Sửa: `app/src/GiaPha/Demo/README.md`, `resources/scripts/giapha/src/pages/DataPage.tsx`.
- **P7 (PrivacyFilter cho người còn sống):**
  - Tạo: `app/src/GiaPha/Services/PrivacyFilter.php`.
  - Sửa: `app/src/GiaPha/Rest/SettingsController.php`.
- **P8 (Giờ sinh/mất & Can-Chi giờ):**
  - Tạo: `app/src/GiaPha/Services/CanChiHour.php`, `resources/scripts/giapha/src/utils/canChiHour.ts`, `resources/scripts/giapha/src/utils/canChiHour.test.ts`.
  - Sửa: `resources/scripts/giapha/src/components/member/MemberGeneralFields.tsx`, `resources/scripts/giapha/src/components/member/MemberDeathFields.tsx`, `resources/scripts/giapha/src/components/MemberForm.tsx`, `resources/scripts/giapha/src/utils/memberFormInit.ts`, `resources/scripts/giapha/src/utils/memberFormInit.test.ts`, `resources/scripts/giapha/src/utils/memberFormHelpers.ts`, `resources/scripts/giapha/src/utils/memberForm/{save.ts,submit.ts,types.ts}`, `resources/scripts/giapha/src/context/MemberDetailContent.tsx`.
- **P9 (Mộ phần & Tìm kiếm sâu):**
  - Tạo: `resources/scripts/giapha/src/pages/GravesPage.tsx`, `resources/scripts/giapha/src/utils/deepSearch.ts`, `resources/scripts/giapha/src/utils/deepSearch.test.ts`.
  - Sửa: `app/src/GiaPha/Rest/PersonsController.php`, `resources/scripts/giapha/src/components/MemberList.tsx`.
- **P10 (In phả đồ A4–A0 & Sách gia phả):**
  - Sửa: `resources/scripts/giapha/src/utils/pdfTiles.ts`, `resources/scripts/giapha/src/components/ExportButton.tsx`, `resources/scripts/giapha/src/pages/LineageBookPage.tsx`, `resources/scripts/giapha/src/components/lineage/LineageBookView.tsx`, `resources/scripts/giapha/src/components/lineage/BookPerson.tsx`, `resources/scripts/giapha/styles/app.css`.
- **P11 (A11y Aa, Tương phản cao, PWA SW & Trang Hướng dẫn):**
  - Tạo: `resources/scripts/giapha/src/components/AppA11yAndOfflineBar.tsx`, `resources/scripts/theme/components/gp-public-blocks.js`.
  - Sửa: `app/src/GiaPha/Frontend/AppRoute.php`, `theme/setup/assets.php`, `theme/header.php`, `theme/giapha/app-shell.php`, `resources/images/favicon/site.webmanifest`, `resources/scripts/sw.js`, `resources/scripts/theme/index.js`, `resources/scripts/giapha/src/index.tsx`, `resources/scripts/giapha/src/components/DashboardLayout.tsx`, `resources/styles/theme/layout/_general.scss`, `app/src/GiaPha/Demo/data/pages/huong-dan.html`.
- **P12 (Health endpoint, ScaleSeeder & i18n):**
  - Tạo: `app/src/GiaPha/Rest/HealthController.php`, `app/src/GiaPha/Demo/ScaleSeeder.php`.
  - Sửa: `app/src/GiaPha/Demo/DemoCommand.php`, `theme/languages/laca.pot` (qua `sync-i18n.mjs`).
- **Lượt 1 (R1–R22):**
  - Tạo: `app/src/GiaPha/Models/GalleryAlbumRepository.php`, `resources/scripts/giapha/src/components/GalleryAlbumGridAndViewer.tsx`.
  - Sửa: `app/src/GiaPha/Database/Schema.php`, `app/src/GiaPha/Models/{GalleryRepository.php,SettingsRepository.php}`, `app/src/GiaPha/Services/{AutoBackupService.php,DataTransferService.php,GalleryModerationService.php,MediaStorage.php,PrivacyFilter.php,ReminderService.php,SubmissionService.php,AuditLog.php}`, `app/src/GiaPha/Security/GuestGuard.php`, `app/src/GiaPha/Rest/{BaseController.php,BootstrapController.php,EventsController.php,GalleryController.php,HealthController.php,PersonsController.php,RemindersController.php,SnapshotController.php,SubmissionsController.php}`, `app/src/GiaPha/Demo/{DemoSeeder.php,data/site.php}`, `doc/GIAPHA-PRODUCTION.md`, `block-gutenberg/giaphahagia-blocks-site/gp-gallery/{render.php,style.scss}`, `block-gutenberg/giaphahagia-blocks-site/gp-reminder-signup/style.scss`, `resources/scripts/sw.js`, `resources/scripts/theme/components/gp-public-blocks.js`, `resources/styles/theme/layout/_header.scss`, `resources/scripts/giapha/src/{index.tsx,lib/api/endpoints.ts,lib/session/UserProvider.tsx,context/MemberDetailContent.tsx,components/AutoBackupAndSettingsPanel.tsx,components/GalleryClient.tsx,components/LogoutButton.tsx,components/lineage/BookPerson.tsx,pages/ContributeMemberPage.tsx,pages/GalleryPage.tsx,pages/MemberDetailPage.tsx,pages/ModerationPage.tsx}`, `theme/languages/laca.pot`.
- **Tư liệu & ảnh kiểm chứng:** `.ai-workflow/design/gp08/` (`gallery`, `gallery-album-1440`, `gallery-album-grid-1440`, `gallery-album-slide-1440`, `gallery-album-390`, `header-1920`, `header-1757`, `header-1440`, `header-1280`, `header-1024`, `header-390`, `contribute`, `moderation`, `detail-time-grave`, `deep-search`, `a11y-130-hc`, `offline`, `backups`, `audit`, `graves`, `book-print-preview.pdf`, `huong-dan-cu.html`, 6 ảnh `guide-*.png`).
