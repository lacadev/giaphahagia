# STATUS: DONE

ITERATION: 1

# GP-23 — Chuông thông báo cho quản trị viên (trang web + app gia phả) và email

## CURRENT_PLAN

### Mục tiêu
Quản trị viên vào trang là thấy ngay có việc cần xử lý: một biểu tượng chuông có số đếm ở header **trang công khai** (`theme/header.php`) và ở header **app gia phả** (`DashboardHeader.tsx`). Bấm chuông mở danh sách thông báo kiểu "Hoạt động" của Facebook. Đồng thời email báo quản trị không bỏ sót mục nào và liên kết trong email mở đúng trang.

**Chỉ quản trị viên** (`Capabilities::CAP_MANAGE`) mới thấy chuông và gọi được API. Khách, thành viên, trưởng chi: không có markup, không có request.

### 0. Lỗi có sẵn phải sửa trong đợt này
- `SubmissionService::notifyAdminsThrottled()` dùng `home_url('/gia-pha/cho-duyet')`, `ApprovalService::notifyAdmins()` dùng `home_url('/gia-pha/users')`. Router SPA chỉ có `/dashboard/cho-duyet` và `/dashboard/users` → hai link trong email đang ra **trang 404**. Sửa thành `/gia-pha/dashboard/cho-duyet?tab=…` và `/gia-pha/dashboard/users`. Tìm hết các `home_url('/gia-pha/...')` khác trong `app/src/GiaPha` và kiểm tra từng cái khớp router (`resources/scripts/giapha/src/router/Router.tsx`).

### 1. Nguồn thông báo (chỉ đọc từ bảng đang có — KHÔNG tạo bảng mới)
Service mới `app/src/GiaPha/Services/AdminNotificationService.php`, một hàm gom `collect(int $limit = 30): array` trả:
```
{ total: int, unread: int, seen_at: string|null,
  counts: { new_person, edit_person, photos, accounts, expiring },
  items: [ { id, type, actor, action, created_at (ISO UTC), url, unread: bool } ] }
```
| type | Lấy từ | actor / action (qua `__()`, domain `laca`) | url |
| --- | --- | --- | --- |
| `new_person` | `gp_submissions` type new_person, pending | tên người gửi / "đề xuất thêm thành viên %s" (tên người được thêm nếu có trong payload) | `/gia-pha/dashboard/cho-duyet?tab=new_person` |
| `edit_person` | `gp_submissions` type edit_person, pending | tên người gửi / "đề xuất sửa thông tin %s" | `…?tab=edit_person` |
| `photos` (album mới) | `gp_gallery_albums` status pending | người gửi / "gửi album ảnh "%1$s" (%2$d ảnh)" | `…?tab=photos` |
| `photos` (ảnh bổ sung) | ảnh pending thuộc album đã duyệt, **gom 1 dòng / album / lượt gửi (submission_id)** | người gửi / "thêm %1$d ảnh vào album "%2$s"" | `…?tab=photos` |
| `accounts` | user có `AccountStatus` pending | tên hiển thị / "đăng ký tài khoản, chờ duyệt" | `/gia-pha/dashboard/users` |
| `expiring` | ảnh/album chờ duyệt còn ≤ 2 ngày trước khi tự xoá (theo `gallery_pending_ttl_days`) | — / "%d ảnh chờ duyệt sẽ tự xoá trong %d ngày" (`_n`) | `…?tab=photos` |
- `total` = số **mục cần xử lý** = `SubmissionService::pendingCounts()['total']` (đã gồm photos theo `countAllPendingGroups`) + số tài khoản chờ duyệt. Dòng `expiring` là cảnh báo, **không cộng** vào `total`.
- `unread` = số item có `created_at > seen_at`. `seen_at` lưu user meta `gp_notif_seen_at` (UTC) của từng quản trị viên.
- Mỗi nguồn 1 truy vấn có `LIMIT`, sắp theo thời gian mới nhất; gộp lại, sort, cắt `$limit`. Không N+1 (lấy tên người được đề xuất trong payload đã có, không query thêm từng dòng).
- Cache nhẹ: `wp_cache` 30 giây theo key chung (không theo user, trừ phần `unread`/`seen_at` tính sau). Xoá cache ở chỗ đã có `invalidateGalleryCaches()` và khi tạo / duyệt / từ chối submission, duyệt / từ chối tài khoản.

### 2. REST (`app/src/GiaPha/Rest/NotificationsController.php`, đăng ký trong `RestRoutes.php`)
- `GET /giapha/v1/notifications` → `collect()`. `permission_callback`: `Capabilities::can(CAP_MANAGE)`. Header `Cache-Control: private, no-store`.
- `POST /giapha/v1/notifications/seen` → cập nhật `gp_notif_seen_at` = thời gian hiện tại; trả `{ seen_at, unread: 0 }`. Cùng quyền + nonce REST chuẩn.
- Không nhận tham số tự do nào ngoài `limit` (absint, 1–50).

### 3. Giao diện chuông — dùng chung một bố cục cho cả hai nơi
Việc nhỏ hơn một màn → dựng theo bố cục mặc định dưới đây (không cần wireframe), theo token của site (`_variables.scss` cho trang công khai, token Tailwind/vui hiện có cho SPA).
- **Nút chuông**: tròn 40px, cùng kiểu với nút `Aa` / tìm kiếm cạnh nó. Icon chuông (lucide `Bell` ở SPA; SVG inline cùng nét ở trang công khai).
  - Badge đỏ (token màu nguy hiểm/nhấn đang có) ở góc trên phải, hiện `total`; > 99 thì `99+`; `total = 0` thì không badge.
  - Có `unread > 0` thì badge nổi bật hơn (ví dụ thêm vòng `ring` cùng màu nền header); không có unread thì badge vẫn hiện số nhưng không chấm động. Không animation lắc chuông.
  - `aria-label` động: "Thông báo, %d mục cần xử lý" (`_n`), `aria-haspopup="dialog"`, `aria-expanded`.
- **Bảng thả xuống** (desktop): rộng 380px, neo dưới chuông, căn phải, bo + viền như các popup hiện có (ví dụ popup `Aa`), max-height 70vh, cuộn trong.
  - Đầu bảng: tiêu đề "Thông báo" + dòng phụ "%d mục cần xử lý"; bên phải link "Mở trang duyệt" → `/gia-pha/dashboard/cho-duyet`.
  - Mỗi dòng (cả dòng là một `<a>`): ô icon tròn 36px theo `type` (người + dấu cộng / bút / ảnh / tài khoản / đồng hồ), màu nền nhạt khác nhau theo type lấy từ token; nội dung `<strong>actor</strong> action` (2 dòng tối đa, cắt `…`); dòng dưới là thời gian tương đối ("5 phút trước", dùng `Intl.RelativeTimeFormat` theo locale trang, không ghi cứng chữ). Dòng chưa đọc: nền tô nhạt + chấm tròn màu nhấn bên phải.
  - Trạng thái: đang tải (3 dòng khung chờ), rỗng ("Không có mục nào cần xử lý" + icon tick), lỗi ("Không tải được thông báo" + nút "Thử lại").
  - Cuối bảng nếu `total > items.length`: "Xem tất cả %d mục" → trang duyệt.
- **Mobile (< `$sm` / `sm`)**: chuông vẫn nằm trên thanh header (không đưa vào menu overlay). Bảng mở thành panel toàn chiều rộng dưới header (left/right 8px), max-height `calc(100dvh - header - 16px)`.
- **Hành vi**:
  - Tải số đếm khi trang mở (1 request), khi tab được focus lại (`visibilitychange`), và mỗi 60 giây khi tab đang hiện. Dừng khi tab ẩn.
  - Mở bảng → tải danh sách (nếu dữ liệu cũ > 30 giây) rồi gọi `POST /seen` một lần; chấm chưa đọc vẫn giữ trên các dòng trong lần mở này, lần mở sau mới bỏ.
  - Đóng bằng Esc (trả focus về chuông), bấm ngoài, hoặc bấm một dòng. Tab đi qua được các dòng.
  - Trong SPA: bấm dòng dùng điều hướng nội bộ (`Link`/router), không reload. Sau khi duyệt/từ chối ở `ModerationPage` hoặc duyệt tài khoản ở trang users → phát `window.dispatchEvent(new Event('gp:notifications-refresh'))`; chuông nghe sự kiện này để cập nhật ngay.
  - `ModerationPage`: đọc `?tab=` (new_person | edit_person | photos) để mở đúng tab khi vào từ chuông/email; tab không hợp lệ → mặc định như cũ.

### 4. Trang công khai (`theme/header.php` + JS mới)
- Chỉ in markup khi `current_user_can` tương đương `Capabilities::can(Capabilities::CAP_MANAGE)` — đặt giữa nút tìm kiếm và nút "Vào gia phả" (thanh desktop và thanh mobile, không phải overlay).
- Markup mang `data-*`: URL API (`rest_url('giapha/v1/notifications')`), nonce `wp_create_nonce('wp_rest')`, URL `admin-ajax.php`, và toàn bộ câu chữ (đi qua `esc_attr__` / `_n` — không chữ trần trong JS).
- JS mới `resources/scripts/theme/components/gp-admin-notifications.js`, khởi tạo từ entry theme hiện có (chỗ đang init `gp-public-blocks`), chỉ chạy khi có `[data-gp-notif]`.
  - Trang có thể bị LiteSpeed cache → nonce có thể cũ: nếu API trả 403 `rest_cookie_invalid_nonce` thì lấy nonce mới qua `admin-ajax.php?action=rest-nonce` (có sẵn trong WP core) rồi thử lại **một lần**.
  - Escape mọi chuỗi từ API khi dựng HTML (dùng `textContent` hoặc hàm escape có sẵn trong `gp-public-blocks.js`).
- SCSS: thêm vào file component header/`_gp-common.scss` theo token (`rem()`, `resFont`, biến màu), không hardcode hex.

### 5. App gia phả (SPA)
- Component mới `components/AdminNotificationBell.tsx` (+ hook `hooks/useAdminNotifications.ts`), gắn vào `DashboardHeader.tsx` trước `GlobalMemberSearch`, chỉ render khi `isAdmin` (dùng đúng cờ quản trị đang dùng ở `ModerationPage`/`UserProvider`).
- Endpoint mới trong `lib/api/endpoints.ts` (`getNotifications`, `markNotificationsSeen`) + type.
- Popover theo đúng component/pattern popup đang có trong app (ví dụ `HeaderMenu`/`AppA11yControl`): portal, focus, Esc.
- Câu chữ qua `__()`/`_n()`/`sprintf` của `@wordpress/i18n`, domain `laca`.

### 6. Email báo quản trị
- `notifyAdminsThrottled()` hiện chặn 15 phút và **bỏ hẳn** các mục đến trong lúc bị chặn. Đổi thành gộp:
  - Mục mới đến khi đang trong khung chặn → `wp_schedule_single_event(lock_expiry + 30s, 'gp_admin_notify_digest')` (chỉ đặt nếu chưa có lịch). Hook này gửi 1 email tổng hợp nếu có mục mới kể từ lần gửi trước (lưu option `gp_admin_notify_last_sent`).
  - Email (cả email ngay và email gộp) liệt kê tối đa 10 mục mới nhất từ `AdminNotificationService` (mỗi dòng: actor + action + thời gian theo giờ site), tổng số mục cần xử lý, và link `/gia-pha/dashboard/cho-duyet`.
  - Gửi **từng quản trị viên một**, bọc `switch_to_locale(get_user_locale($admin))` … `restore_previous_locale()` như `ApprovalService` đang làm. Không gửi trùng khi `admin_email` cũng là email của một admin.
- Email tài khoản mới (`ApprovalService::notifyAdmins`) giữ gửi ngay; chỉ sửa link (mục 0).
- Đăng ký hook digest trong `CronScheduler::register()` cạnh các hook hiện có.

### 7. i18n
- Mọi câu mới qua domain `laca`; câu có biến dùng `sprintf` + `/* translators: */`; số nhiều dùng `_n`.
- `yarn i18n:giapha`, cập nhật `theme/languages/laca.pot`, thêm bản dịch vào `en_US.po`, `wp i18n make-mo`.

### 8. Kiểm tra bắt buộc
- `php -l` mọi file PHP sửa/tạo; `yarn typecheck:giapha`, `yarn test:giapha` (thêm test cho hàm thuần nếu có: format `99+`, ghép item), `yarn lint`, `yarn build`.
- REST: khách → 401/403; thành viên thường → 403; admin → 200 đúng cấu trúc; `POST /seen` rồi `GET` → `unread = 0`; tạo 1 submission mới → `unread = 1`, `total` +1.
- Đếm khớp: `total` bằng tổng ở `ModerationPage` + tài khoản chờ duyệt.
- Email: dùng filter `pre_wp_mail` (hoặc bắt `wp_mail` trong script test) để ghi lại thư thay vì gửi thật; kiểm: gửi 2 submission trong 15 phút → 1 email ngay + 1 lịch digest; chạy hook digest → email gộp liệt kê cả 2; link trong email mở được (HTTP 200, không phải trang 404 của SPA).
- Puppeteer, lưu `.ai-workflow/design/gp23/`:
  - Trang chủ khi là admin: chuông có badge (1366 và 390); mở bảng (có dòng chưa đọc, có đủ ≥ 3 loại); trạng thái rỗng; trạng thái lỗi (chặn API).
  - Trang chủ khi là khách và khi là thành viên thường: không có chuông, không có request `notifications`.
  - SPA `/gia-pha/dashboard`: chuông, mở bảng, bấm một dòng → vào đúng tab của trang duyệt; duyệt 1 mục → badge giảm ngay không cần reload.
  - Không tràn ngang ở 390px.
- Dữ liệu test (submission, album, ảnh, user test, audit log, option/user meta, lịch cron) ghi lại theo id và xoá đúng theo id; xoá lịch `gp_admin_notify_digest` nếu còn; xác nhận bằng SQL so với số đếm trước test.
  - **Không đụng** album `cc50bc8a-277b-4ba7-847f-c74c23d9cfcf` ("test") và ảnh `03a47b0c-5d44-44c0-8ea3-6d3079945877` (người gửi "An") — dữ liệu người dùng tự thử. Chúng là dữ liệu mẫu tốt để chụp bảng thông báo.

### 9. Kết thúc
Ghi `EXECUTION_LOG` (file đã sửa, kết quả kiểm tra, id dữ liệu test đã xoá), đổi STATUS thành `READY_FOR_REVIEW`. Không commit. Không ghi `FINAL_REPORT`.

## EXECUTION_LOG

### Tóm tắt thực hiện GP-23
1. **Sửa đường dẫn `/gia-pha/...` bị lệch router (Mục 0)**:
   - `app/src/GiaPha/Services/SubmissionService.php`: đổi `home_url('/gia-pha/cho-duyet')` thành `home_url('/gia-pha/dashboard/cho-duyet?tab=...')` (email ngay) và `home_url('/gia-pha/dashboard/cho-duyet')` (email tổng hợp).
   - `app/src/GiaPha/Services/ApprovalService.php`: đổi cả 2 chỗ `home_url('/gia-pha/users')` (email + trang HTML xác nhận duyệt) thành `home_url('/gia-pha/dashboard/users')`.
   - `app/src/GiaPha/Admin/GiaPhaAdminMenu.php`: đổi `spaPendingUrl` từ `/gia-pha/cho-duyet` thành `/gia-pha/dashboard/cho-duyet?tab=photos`.
   - Đã rà soát toàn bộ `home_url('/gia-pha/...')` còn lại trong `app/src/GiaPha/` (`PublicShortcodes`, `ReminderService`, `IcsFeedService`: `/gia-pha/members/...`, `/gia-pha/mung-tho` đều khớp `toUpstreamPathname()` → `/dashboard/members/...`, `/dashboard/mung-tho` của `Router.tsx`).
2. **Dịch vụ gom thông báo & REST (Mục 1–2, không tạo bảng DB mới)**:
   - Tạo `app/src/GiaPha/Services/AdminNotificationService.php`:
     - `collect(int $limit = 30, ?int $userId = null)` đọc trực tiếp từ `gp_submissions`, `gp_gallery_albums`, `gp_gallery` (ảnh bổ sung gom 1 dòng / album / `submission_id`), `WP_User_Query` (`AccountStatus::STATUS_PENDING`), và cảnh báo ảnh chờ duyệt sắp tự xoá (`<= 2` ngày theo `gallery_pending_ttl_days`, không cộng vào `total`). Mỗi nguồn 1 truy vấn có `LIMIT` (0 N+1; gom batch `target_id` cho `edit_person`).
     - Cache thô 30 giây qua `wp_cache` (key `gp_admin_notifications_raw_v1`, nhóm `giapha`), dịch chuỗi theo locale lúc format; xoá cache ở `GalleryController::invalidateGalleryCaches()`, `GalleryModerationService::invalidateCaches()`, `SubmissionService::insertRow()` / `markReviewed()`, `AccountStatus::setStatus()`, `UsersController::delete()`.
     - `seen_at` lưu user meta `gp_notif_seen_at` (UTC ISO) theo từng quản trị viên.
   - Tạo `app/src/GiaPha/Rest/NotificationsController.php` & đăng ký trong `RestRoutes.php`:
     - `GET /giapha/v1/notifications?limit=1..50` và `POST /giapha/v1/notifications/seen`, bảo vệ bằng `requireManage` (`Capabilities::CAP_MANAGE`), trả header `Cache-Control: private, no-store`.
3. **Chuông trang công khai (Mục 3–4)**:
   - `theme/header.php`: chỉ in markup `[data-gp-notif]` khi `Capabilities::can(CAP_MANAGE)` (giữa nút tìm kiếm và nút "Vào gia phả", nằm ngay trên thanh header cả desktop & mobile); truyền URL API, nonce, `admin-ajax.php`, locale và toàn bộ chuỗi i18n qua `data-*`.
   - Tạo `resources/scripts/theme/components/gp-admin-notifications.js` (khởi tạo trong `resources/scripts/theme/index.js`): polling khi tải trang, khi `visibilitychange` (tab hiện) và mỗi 60s (dừng khi tab ẩn), nghe sự kiện `gp:notifications-refresh`; tự làm mới nonce qua `admin-ajax.php?action=rest-nonce` và thử lại 1 lần nếu gặp 403 `rest_cookie_invalid_nonce` do LiteSpeed cache; dựng DOM an toàn bằng `textContent` + `Intl.RelativeTimeFormat`; giữ chấm chưa đọc trong lần mở hiện tại, `POST /seen` 1 lần, Esc trả focus về nút chuông; tự tính `top` panel mobile theo đáy `.header` để không bị thanh WP Admin Bar che.
   - SCSS (`resources/styles/theme/components/_gp-common.scss`, `resources/styles/theme/layout/_header.scss`): dựng theo token theme (không hardcode hex), căn lại khoảng cách & kích thước nút header ở `< $xs` để không tràn ngang ở 390px.
4. **Chuông app gia phả SPA (Mục 3 & 5)**:
   - Tạo `resources/scripts/giapha/src/utils/notifications.ts` (+ `notifications.test.ts`), `hooks/useAdminNotifications.ts`, `components/AdminNotificationBell.tsx`; thêm `getNotifications` / `markNotificationsSeen` trong `lib/api/endpoints.ts`.
   - Gắn `<AdminNotificationBell />` vào `DashboardHeader.tsx` trước `<GlobalMemberSearch />`, chỉ render khi `isAdmin`.
   - `ModerationPage.tsx`: đọc `?tab=new_person|edit_person|photos` để mở đúng tab khi vào từ chuông/email; phát `window.dispatchEvent(new Event('gp:notifications-refresh'))` sau mọi thao tác duyệt/từ chối (và ở `AdminUserList.tsx` sau duyệt/khoá/xoá tài khoản).
5. **Email báo quản trị & Cron digest (Mục 6)**:
   - `SubmissionService.php`: nâng cấp `notifyAdminsThrottled()` — khi đang trong khung chặn 15 phút thì đánh dấu có mục mới và hẹn 1 lịch `gp_admin_notify_digest` ở `lock_expiry + 30s`; `sendAdminDigestEmail()` gửi email gộp nếu còn mục mới kể từ `gp_admin_notify_last_sent`.
   - Cả email ngay lẫn email gộp đều liệt kê tối đa 10 mục mới nhất từ `AdminNotificationService`, tổng số mục chờ xử lý, gửi từng quản trị viên với `switch_to_locale()` / `restore_previous_locale()`, chống gửi trùng `admin_email`.
   - Sửa lỗi phát hiện trong lúc test: `SuperUserVisibility` của theme cha lọc bỏ Super Admin khỏi `get_users()` khi khách gửi/đăng ký hoặc chạy WP-Cron → cập nhật `SubmissionService::resolveAdminEmailRecipients()` và `ApprovalService::getActiveAdmins()` truy vấn trực tiếp `wp_usermeta` (`capabilities`) + `AccountStatus::isActive()` để không bỏ sót quản trị viên.
   - Đăng ký hook `gp_admin_notify_digest` trong `CronScheduler::register()`.
6. **i18n (Mục 7)**: chạy `yarn i18n:giapha`, thêm đầy đủ bản dịch en_US (gồm cả `msgid_plural` cho `_n`) vào `theme/languages/en_US.po`, biên dịch `theme/languages/en_US.mo` bằng `wp i18n make-mo`.

### Danh sách file đã tạo / sửa (GP-23, chỉ trong `lacadev-client-child`)
- Tạo mới:
  - `app/src/GiaPha/Services/AdminNotificationService.php`
  - `app/src/GiaPha/Rest/NotificationsController.php`
  - `resources/scripts/theme/components/gp-admin-notifications.js`
  - `resources/scripts/giapha/src/components/AdminNotificationBell.tsx`
  - `resources/scripts/giapha/src/hooks/useAdminNotifications.ts`
  - `resources/scripts/giapha/src/utils/notifications.ts`
  - `resources/scripts/giapha/src/utils/notifications.test.ts`
- Chỉnh sửa:
  - `app/src/GiaPha/Admin/GiaPhaAdminMenu.php`
  - `app/src/GiaPha/Auth/AccountStatus.php`
  - `app/src/GiaPha/Rest/GalleryController.php`
  - `app/src/GiaPha/Rest/RestRoutes.php`
  - `app/src/GiaPha/Rest/UsersController.php`
  - `app/src/GiaPha/Services/ApprovalService.php`
  - `app/src/GiaPha/Services/CronScheduler.php`
  - `app/src/GiaPha/Services/GalleryModerationService.php`
  - `app/src/GiaPha/Services/SubmissionService.php`
  - `resources/scripts/giapha/src/components/AdminUserList.tsx`
  - `resources/scripts/giapha/src/components/DashboardHeader.tsx`
  - `resources/scripts/giapha/src/lib/api/endpoints.ts`
  - `resources/scripts/giapha/src/pages/ModerationPage.tsx`
  - `resources/scripts/theme/index.js`
  - `resources/styles/theme/components/_gp-common.scss`
  - `resources/styles/theme/layout/_header.scss`
  - `theme/header.php`
  - `theme/languages/laca.pot`, `theme/languages/en_US.po`, `theme/languages/en_US.mo`

### Kết quả kiểm tra (Mục 8)
- **Cú pháp, Typecheck, Unit Test, Lint, Build**:
  - `php -l` trên toàn bộ 12 file PHP tạo/sửa: `No syntax errors detected` (exit 0).
  - `yarn typecheck:giapha`: exit 0 (`Done in 6.98s`).
  - `yarn test:giapha`: exit 0 (PASS toàn bộ suite, gồm `notifications.test.ts`: `99+`, `toSpaNotificationHref`, `parseModerationTabParam`, `formatRelativeTime`).
  - `yarn lint` (`lint:scripts` + `lint:styles`): exit 0 (0 errors).
  - `yarn build` (`build:theme`, `build:blocks`, `build:giapha`, `critical`): exit 0 (`Done in 68.89s`).
- **REST & Khớp số đếm**:
  - Khách `GET /giapha/v1/notifications` → HTTP `401`.
  - Thành viên thường (`giapha_member` active) → HTTP `403`.
  - Quản trị viên → HTTP `200`, `Cache-Control: no-cache, must-revalidate, max-age=0, no-store, private`; `total` khớp chính xác `submissions.counts.total + counts.accounts`.
  - `POST /notifications/seen` → `unread = 0`; tạo 2 submission mới → `total` +2 (`3 → 5`), `unread = 2`, có đủ 4 loại (`new_person`, `edit_person`, `photos`, `accounts`).
- **Email & Digest Cron (chặn bằng `pre_wp_mail`, không gửi thư thật)**:
  - `ApprovalService::notifyAdmins()`: gửi email chứa đúng link `/gia-pha/dashboard/users` (mở thực tế HTTP `200`, không 404).
  - Gửi 2 submission trong khung 15 phút: gửi đúng `1` email ngay (`[Gia phả họ Hà] Có Đóng góp thành viên mới chờ duyệt`, link `/gia-pha/dashboard/cho-duyet?tab=new_person`, không gửi trùng recipient) và đặt lịch `gp_admin_notify_digest` (`timestamp = 1798614063`).
  - Chạy `do_action('gp_admin_notify_digest')`: gửi `1` email gộp (`[Gia phả họ Hà] Tổng hợp 5 mục chờ duyệt`) liệt kê cả 2 submission (`Hà Văn Test GP23` và `Lê Thị Đề Xuất Sửa`) kèm link `/gia-pha/dashboard/cho-duyet`.
- **Puppeteer E2E** (8 ảnh lưu tại `.ai-workflow/design/gp23/`, 0 page errors):
  - Khách & thành viên thường trên `/`: `hasBell = false`, `notifReqs = 0`.
  - Admin trên `/` (1366 & 390): chuông hiện badge `5`, mở bảng thấy 5 dòng thuộc 4 loại (gồm 2 dòng chưa đọc + 2 dòng dữ liệu thật của người dùng "An"/"AN"), Esc đóng và trả focus về chuông; 390px `scrollWidth = 390 <= innerWidth = 390`, bảng neo sạch ngay dưới header (`01`–`03`).
  - Trạng thái rỗng (`04-home-empty-state.png`) & trạng thái lỗi API 500 (`05-home-error-state.png`): hiển thị đúng icon/nút "Thử lại".
  - Admin trên SPA `/gia-pha/dashboard` (`06`–`08`): bấm dòng `edit_person` điều hướng nội bộ không reload (`noReloadPreserved = true`) sang `/gia-pha/dashboard/cho-duyet?tab=edit_person` mở đúng tab `"Đề xuất sửa"`; bấm "Từ chối" → badge giảm ngay `5 → 4` không cần reload; mobile 390px `scrollWidth = 390 <= innerWidth = 390`.
- **Dọn dữ liệu test theo ID & xác nhận SQL**:
  - Đã xoá đúng theo ID: users `[266, 267]`, submissions `["834db3e1-4d6d-4332-b2db-27f531b45eda", "3dc7152b-e08a-4147-af10-0dfe7b3c9354"]`, audit log `[1133]`; xoá user meta `gp_notif_seen_at` của user 1, transient `gp_submission_admin_notify_lock`, options `gp_admin_notify_last_sent` / `gp_admin_notify_digest_pending` và lịch cron `gp_admin_notify_digest` (`wp_next_scheduled = false`).
  - SQL sau dọn khớp 100% baseline: `albums=2`, `gallery=18`, `submissions=3`, `users=1`, `audit_log=581`, `MAX(id)=1127`; album `"test"` (`cc50bc8a-277b-4ba7-847f-c74c23d9cfcf`) và ảnh của người gửi `"An"` (`03a47b0c-5d44-44c0-8ea3-6d3079945877`) **nguyên vẹn (`intact = 1`)**.

### Lượt 2 — F1, F2
- **F1 — Hiện đầy đủ chữ khách nhập trên ảnh bổ sung (cả SPA lẫn WP Admin)**:
  - `resources/scripts/giapha/src/pages/ModerationPage.tsx`: trong lưới ảnh bổ sung (`Ảnh bổ sung vào album đã có`), hiển thị dạng chữ thuần (JSX text node, không HTML): tiêu đề ảnh (1 dòng cắt `…`, có `title` đầy đủ), mô tả (tối đa 3 dòng cắt `…` kèm nút `"Xem thêm"` / `"Thu gọn"` mở toàn bộ), ngày chụp (`Ngày chụp: %s`), và dòng người gửi + liên hệ (`submitter_contact`) + ngày gửi.
  - `resources/scripts/admin/gallery/PendingModerator.js` & `resources/styles/admin/gallery.scss`: đồng bộ hiển thị cùng bộ trường (tiêu đề 1 dòng, mô tả 3 dòng + `"Xem thêm"`/`"Thu gọn"`, ngày chụp, người gửi · liên hệ · ngày gửi) dưới mỗi ảnh bổ sung trong WP Admin (`admin.php?page=giapha-gallery-pending`).
  - i18n: chạy `yarn i18n:giapha`, thêm `"Ngày chụp: %s"` → `"Taken: %s"` vào `theme/languages/en_US.po`, biên dịch `theme/languages/en_US.mo`.
- **F2 — Giải trình về audit log 1134–1139 lúc 13:47:58–13:48:00 & `gp_notif_seen_at` (06:47:37Z)**:
  - **Không** phải do agent thực hiện: lượt kiểm tra cuối của agent ở Lượt 1 (`task-10242`) kết thúc lúc `06:45:48Z` (`13:45:48`), và lệnh dọn dữ liệu + xác nhận SQL hoàn tất ngay lúc `13:45:55` với `audit_log=581`, `MAX(id)=1127`, `admin_seen_at=null`, album `cc50bc8a-…` ("test") và ảnh `03a47b0c-…` ("An") nguyên vẹn. Sau `13:46`, agent đã dừng lượt, không có tác vụ nền hay script nào chạy lúc `13:47–13:48` (các thao tác mở chuông lúc `13:47:37` và duyệt lúc `13:47:58–13:48:00` phát sinh từ phiên trình duyệt ngoài lượt chạy của agent — nhiều khả năng người dùng trực tiếp thử chuông và bấm duyệt).
  - Theo đúng yêu cầu F2: **không tự hoàn tác**, giữ nguyên trạng thái album/ảnh, giữ nguyên `audit_log` 1134–1139 và `gp_notif_seen_at` của user 1 để người dùng tự quyết định.
- **Kiểm tra Lượt 2**:
  - `yarn typecheck:giapha`: exit 0 (`Done in 6.74s`).
  - `yarn lint` (`lint:scripts` + `lint:styles`): exit 0 (0 errors).
  - `yarn build` (`build:theme`, `build:blocks`, `build:giapha`, `critical`): exit 0 (`Done in 52.83s`).
  - **Puppeteer F1** (tạo 1 ảnh bổ sung vào album `3b43fec7-1dd3-4f02-9b53-be9c88d4a3c0` có tiêu đề `anh-ky-niem-le-gio-to-2025`, mô tả > 220 ký tự chứa `<b>thẻ b phải hiện nguyên chữ không in đậm</b>` và `<script>alert("xss")</script>`, `taken_at=2025-04-12`, liên hệ `0909123456`):
    - SPA (`09-additions-with-text.png`): hiện đủ tiêu đề, mô tả cắt 3 dòng với chuỗi `<b>...</b>` dạng chữ thuần (`boldOrScriptNodes = 0`), nút `"Xem thêm"` chuyển sang `"Thu gọn"` hoạt động đúng, ngày chụp và liên hệ rõ ràng.
    - WP Admin (`10-additions-with-text-wpadmin.png`): hiện đủ tiêu đề, mô tả cắt 3 dòng dạng chữ thuần (`boldOrScriptNodes = 0`), nút `"Xem thêm"`, ngày chụp và liên hệ.
- **Dọn dữ liệu test Lượt 2 theo đúng ID & xác nhận SQL**:
  - Đã xoá đúng theo ID: ảnh `2f17d42c-8b2f-4cda-a5d8-0a167821c4c5` (+ tệp đĩa `pending/2026/5b1926c2-b647-4226-9539-0e83a4ee0256-Tv19Xp0U0B.webp`, `leftover_files = []`), submission `6ef4e0b4-4bcf-42e3-8d4b-802ea60023ee`, audit log `[1140]`; dọn `_gp_rl_%`, transient/options thông báo và cron `gp_admin_notify_digest` (`wp_next_scheduled = false`).
  - SQL sau dọn khớp 100% baseline đầu Lượt 2: `albums=2`, `gallery=18`, `submissions=3`, `audit_log=587`, `MAX(id)=1139` (không đụng 1134–1139 hay `gp_notif_seen_at`).

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-23 DONE sau 2 lượt review.
- Chuông thông báo chỉ cho CAP_MANAGE: header trang công khai (vanilla JS, nonce tự làm mới qua `rest-nonce`) và header SPA (`AdminNotificationBell`). Badge = số mục cần xử lý (đóng góp thành viên, đề xuất sửa, album/ảnh bổ sung, tài khoản chờ duyệt); cảnh báo ảnh sắp tự xoá không cộng vào số. Danh sách kiểu "Hoạt động", dòng chưa xem tô nhạt, bấm vào đúng tab trang duyệt; cập nhật mỗi 60s, khi quay lại tab và ngay sau khi duyệt.
- REST `GET /giapha/v1/notifications`, `POST /notifications/seen` (user meta `gp_notif_seen_at`); `AdminNotificationService` đọc bảng có sẵn, không bảng mới, cache 30s.
- Email: sửa link 404 (`/gia-pha/dashboard/cho-duyet`, `/gia-pha/dashboard/users`); mục đến trong khung chặn 15 phút gom vào cron digest `gp_admin_notify_digest`; mỗi admin 1 email theo locale, liệt kê 10 mục mới nhất; người nhận lấy thẳng từ usermeta để không bị SuperUserVisibility lọc mất.
- F1: màn duyệt ảnh bổ sung (SPA + WP admin) hiện tiêu đề, mô tả (3 dòng + Xem thêm), ngày chụp, liên hệ dạng chữ thường trước khi duyệt.
- F2: người dùng xác nhận tự duyệt album "test" và ảnh của "An" lúc 13:47, giữ nguyên.
- Kiểm: php -l, typecheck, test, lint, build sạch; REST 401/403/200; email chặn bằng `pre_wp_mail`; Puppeteer 10 ảnh `design/gp23/`; dữ liệu test xoá theo id.
- Lưu ý vận hành: digest chạy bằng WP-Cron (cần có lượt truy cập hoặc cron hệ thống); nên cấu hình SMTP để email không vào Spam.
