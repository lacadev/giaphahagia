# STATUS: DONE

ITERATION: 0
TASK: GP-08b — Hotfix bảo mật nhỏ sau khi commit GP-08 (4 mục do công cụ rà bảo mật tự động báo, Claude đã xác nhận)
CHILD: app/public/wp-content/themes/lacadev-client-child (`gp/` = `child/app/src/GiaPha`)
PREV: GP-08 DONE, đã commit + push (`184d3bb`), bản lưu `archive/GP-08-TASK_STATE.md`.

## CURRENT_PLAN

Chỉ sửa trong child theme. Không cài/gỡ package, không sửa parent, không commit.

### S1 — `/health` không công khai cờ "thư mục riêng tư bị lộ"
- `gp/Rest/HealthController.php` (~dòng 29, 48–49): khách chỉ nhận `{ok, db, time}`. Chỉ khi `Capabilities::can(Capabilities::CAP_MANAGE)` mới thêm `private_dir_exposed` (và gọi `checkPrivateDirExposed()`) và `version`. Giữ `Cache-Control: no-store`, 503 khi DB lỗi.
- Cập nhật `doc/GIAPHA-PRODUCTION.md` nếu có ghi các trường này (dịch vụ uptime chỉ cần `ok`).
- Test: khách → không có 2 key; admin → có.

### S2 — Đề xuất sửa không thành "máy dò" thông tin bị ẩn
- Ngữ cảnh: khi bật `privacy_hide_living_for_guests`, khách không thấy ngày/tháng/giờ sinh, ghi chú, ảnh của người còn sống. Nhưng `SubmissionService` so đề xuất với dữ liệu thật và trả lỗi "Thông tin đề xuất giống hệt dữ liệu hiện có" khi trùng → khách đoán thử ngày sinh rồi nhìn lỗi là biết.
- Sửa: khi `PrivacyFilter::shouldMaskLiving()` đúng và người được sửa còn sống, các trường bị ẩn (`birth_month`, `birth_day`, `birth_time`, `note`) **không so với dữ liệu thật**: có giá trị thì luôn đưa vào `changes` (`from` = null). Khi `changes` rỗng thì vẫn từ chối như cũ (vì chỉ xét trường không bị ẩn). Phản hồi thành công giống nhau.
- Trang Chờ duyệt (quản trị) vẫn thấy giá trị cũ thật để so (lấy lúc hiển thị cho manager, không lấy từ payload).
- Test: bật công tắc; khách gửi đúng ngày sinh thật của 1 người còn sống → vẫn 201 (không lộ); gửi tên y hệt → vẫn lỗi "giống hệt" (tên công khai). Tắt công tắc → hành vi cũ.

### S3 — Đăng ký nhắc giỗ không đổi được tuỳ chọn của người khác, không dò được email
- `gp/Services/ReminderService.php` (nhánh địa chỉ đã xác nhận) + `gp/Rest/RemindersController.php`:
  - Địa chỉ đã xác nhận: **không** cập nhật `days_before` ngay. Gửi email "Xác nhận đổi tuỳ chọn nhắc giỗ" có link ký HMAC (id + days_before + hạn 48h, so bằng `hash_equals`); chỉ cập nhật khi mở link. Vẫn áp cooldown 10 phút/email.
  - Mọi trường hợp (mới, chờ xác nhận, đã xác nhận, đang cooldown) trả **cùng một** phản hồi 200: `{ok: true, message: "Nếu địa chỉ hợp lệ, bạn sẽ nhận được email xác nhận."}` (qua `__()`), không trả `id`, `status`, `already_confirmed`, `throttled`. Cập nhật block `gp-reminder-signup` hiển thị câu này.
- Test: email đã xác nhận đăng ký lại với `days_before` khác → DB không đổi, có 1 email xác nhận; mở link → đổi; link sửa tham số/hết hạn → 400. Ba trạng thái trả response giống hệt (so JSON).

### S4 — Quyền gửi đóng góp / tải ảnh khi gia phả đang để riêng tư
- `gp/Rest/SubmissionsController.php::allowGuestOrMember()` và `gp/Rest/GalleryController.php::allowPublicUpload()` đang cho qua khi `PublicAccess::isEnabled() || is_user_logged_in()` → khi tắt xem công khai, tài khoản chờ duyệt / bị khoá / subscriber vẫn gửi được (và đọc được danh sách người để chọn quan hệ nếu endpoint đó dùng chung cổng).
- Sửa: `PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW)` (giống `requireView`). Rà các route guest khác (`/guest-token`, …) dùng cùng cổng.
- Test: tắt PublicAccess; subscriber → 401/403; thành viên active → 201; bật lại PublicAccess → khách 201.

### Kiểm tra chung
- `php -l` file sửa, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (exit 0), `yarn build`.
- Dọn dữ liệu test (subscribers/submissions về 0, persons 46).
- Ghi output thật vào EXECUTION_LOG từng mục, xong đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`.

## EXECUTION_LOG

### S1 — `/health` ẩn cờ `private_dir_exposed` và `version` với khách
- `gp/Rest/HealthController.php`: khách chỉ nhận `{ok, db, time}` (`Cache-Control: no-store, no-cache, must-revalidate`, trả 503 khi DB lỗi). Chỉ khi `Capabilities::can(Capabilities::CAP_MANAGE)` mới gọi `AutoBackupService::checkPrivateDirExposed()` và bổ sung `private_dir_exposed`, `version`.
- `doc/GIAPHA-PRODUCTION.md`: cập nhật Mục 1 và Mục 6 làm rõ phản hồi công khai chỉ gồm `{"ok":true,"db":true,"time":"..."}`; 2 trường chi tiết chỉ trả cho quản trị viên `giapha_manage`.
- Kiểm chứng PHP & HTTP thực tế:
  - `TEST_S1=PASS (guest_keys=ok,db,time, admin_keys=ok,db,time,private_dir_exposed,version)`
  - `curl -sS -i http://giaphahagia.local/wp-json/giapha/v1/health` → `HTTP/1.1 200 OK`, `Cache-Control: no-store, no-cache, must-revalidate`, body: `{"ok":true,"db":true,"time":"2026-12-26T14:10:27Z"}`

### S2 — Chống oracle trên đề xuất sửa khi bật `privacy_hide_living_for_guests`
- `gp/Services/SubmissionService.php`:
  - Trong `submitEditPerson()`: khi `PrivacyFilter::shouldMaskLiving() && empty($existing['is_deceased'])`, không so sánh các trường bị ẩn (`birth_month`, `birth_day`, `birth_time`, `note`) với dữ liệu thật (cả khi kiểm ngày hợp lệ `validateSolarDates` cũng che `birth_month`/`birth_day`/`birth_time` của bản ghi hiện tại để không tạo oracle qua lỗi ngày 31/2); nếu khách có nhập giá trị thì luôn ghi vào `changes` với `from = null, masked = true`. Trường công khai (`full_name`, …) vẫn so như cũ và báo lỗi `"Thông tin đề xuất giống hệt dữ liệu hiện có."` khi trùng.
  - Trong `paginate()` (Trang Chờ duyệt của quản trị viên): nạp batch bản ghi thật của các `target_id` (không N+1) và điền giá trị hiện tại thật vào `changes[field]['from']` lúc hiển thị cho manager.
  - Trong `approve()`: bỏ kiểm xung đột theo `from` giả với các trường có `masked = true`.
- Kiểm chứng PHP thực tế:
  - `TEST_S2=PASS (masked_exact_http=201, payload_from_null=yes, manager_sees_real=yes, public_name_400=yes, off_exact_400=yes)`

### S3 — Đăng ký nhắc giỗ: xác nhận đổi tuỳ chọn qua link ký HMAC 48h & phản hồi đồng nhất
- `gp/Services/ReminderService.php` & `gp/Rest/RemindersController.php`:
  - Nhánh email đã xác nhận không còn cập nhật `days_before` ngay lập tức; gửi email `"Xác nhận đổi tuỳ chọn nhắc ngày giỗ chạp"` chứa liên kết `/giapha/v1/reminders/confirm?action=update_prefs&id=...&days=...&exp=...&sig=...` ký HMAC-SHA256 có hạn 48 giờ (so bằng `hash_equals`, vẫn áp cooldown 10 phút/email).
  - Thêm `ReminderService::confirmUpdatePrefs()`: từ chối 400 nếu sai tham số/chữ ký hoặc quá 48h; chỉ cập nhật `days_before` khi chữ ký hợp lệ và còn hạn.
  - Mọi nhánh hợp lệ (mới, chờ xác nhận, đã xác nhận, đang cooldown) đều trả HTTP `200` với JSON giống hệt: `{"ok":true,"message":"Nếu địa chỉ hợp lệ, bạn sẽ nhận được email xác nhận."}` (không trả `id`, `status`, `already_confirmed`, `throttled`).
- `block-gutenberg/giaphahagia-blocks-site/gp-reminder-signup/render.php` & `resources/scripts/theme/components/gp-public-blocks.js`: cập nhật câu thông báo đồng nhất qua gettext `'laca'` và ưu tiên `json.message`.
- Kiểm chứng PHP thực tế:
  - `TEST_S3=PASS (uniform=yes, mails=1/1/2, db_unchanged_before=yes, tamper_http=400, expired_http=400, valid_http=200, db_updated_after=yes, sample_json={"ok":true,"message":"Nếu địa chỉ hợp lệ, bạn sẽ nhận được email xác nhận."})`

### S4 — Chặt quyền gửi đóng góp / tải ảnh / lấy guest-token khi tắt PublicAccess
- `gp/Rest/SubmissionsController.php`: `allowGuestOrMember()` đổi sang `PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW)` (fallback `requireCap(CAP_VIEW)` trả 401 cho khách, 403 cho subscriber/pending/locked); `/guest-token` đổi `permission_callback` sang `requireView`.
- `gp/Rest/GalleryController.php`: `allowPublicUpload()` đổi sang cùng cổng `PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW)`.
- `gp/Bootstrap.php`: đưa `/giapha/v1/guest-token` vào trong nhánh `if (PublicAccess::isEnabled())` (giữ `/reminders/confirm` và `/reminders/unsubscribe` ngoài nhánh để người đã đăng ký luôn xác nhận/huỷ được qua email).
- `gp/Frontend/PublicShortcodes.php`: đổi kiểm hiển thị link thành viên sang `PublicAccess::canView()`.
- Kiểm chứng PHP thực tế:
  - `TEST_S4=PASS (off_guest=401/401/401, off_sub=403/403/403, off_pending=403/403/403, off_member=200/201/201, on_guest=200/201/201)`

### Kiểm tra chung & dọn dữ liệu test
- `php -l` toàn bộ child theme: `PHP_LINT_EXIT=0 (checked 134 files)`
- `yarn typecheck:giapha`: `TYPECHECK_EXIT=0`
- `yarn test:giapha`: `59 passed, 59 total` (`921/921` tests), `TEST_EXIT=0`
- `yarn lint`: `[lint:scripts] ✖ 187 problems (0 errors, 187 warnings)`, `[lint:styles]` 0 lỗi → `YARN_LINT_EXIT=0`
- `yarn build`: `YARN_BUILD_EXIT=0` (`build:theme`, `build:blocks`, `build:giapha`, `critical`: home 36.1KB / page 29.8KB / single 31.1KB)
- `yarn i18n:giapha`: `I18N_SYNC_EXIT=0` (cập nhật `theme/languages/laca.pot`)
- Dữ liệu DB sau khi dọn sạch toàn bộ dữ liệu test:
  - `BASELINE_COUNTS={"gp_persons":46,"gp_person_private":26,"gp_relationships":74,"gp_events":5,"gp_gallery_albums":4,"gp_gallery":16,"gp_submissions":0,"gp_subscribers":0}`
- Phạm vi: chỉ sửa trong `lacadev-client-child`; parent `lacadev-client/`, `package.json`, `yarn.lock` không thay đổi; không có tiến trình nền chạy sót.

## REVIEW_FEEDBACK

## FINAL_REPORT

Claude review 26/12/2026: ĐẠT. S1–S4 đúng plan; tự kiểm `/health` khách chỉ còn `{ok,db,time}`, cổng `allowGuestOrMember` dùng `CAP_VIEW`, link đổi tuỳ chọn nhắc giỗ ký HMAC so bằng `hash_equals`; log Antigravity: php -l, typecheck, 921/921 test, lint exit 0, build exit 0, dữ liệu về baseline. Chưa commit.

### Danh sách tệp đã sửa (GP-08b — S1…S4)
- `app/src/GiaPha/Rest/HealthController.php` (S1)
- `doc/GIAPHA-PRODUCTION.md` (S1)
- `app/src/GiaPha/Services/SubmissionService.php` (S2)
- `app/src/GiaPha/Services/ReminderService.php` (S3)
- `app/src/GiaPha/Rest/RemindersController.php` (S3)
- `block-gutenberg/giaphahagia-blocks-site/gp-reminder-signup/render.php` (S3)
- `resources/scripts/theme/components/gp-public-blocks.js` (S3)
- `app/src/GiaPha/Rest/SubmissionsController.php` (S4)
- `app/src/GiaPha/Rest/GalleryController.php` (S4)
- `app/src/GiaPha/Bootstrap.php` (S4)
- `app/src/GiaPha/Frontend/PublicShortcodes.php` (S4)
- `theme/languages/laca.pot` (đồng bộ i18n qua `yarn i18n:giapha`)
