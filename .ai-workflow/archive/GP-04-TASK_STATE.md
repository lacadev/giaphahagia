# STATUS: DONE

ITERATION: 1

TASK: GP-04 — Mở công khai gia phả (khách xem không cần đăng nhập) + thay ghi công bằng "Xây dựng bởi lacadev.com" + lịch giỗ chạp tự động (child theme `lacadev-client-child`)

> Task trước: GP-01/02/03 DONE → `archive/GP-0{1,2,3}-TASK_STATE.md`.

## YÊU CẦU (từ người dùng, 2026-12-25)
> [ảnh footer app: "Nội dung có thể thiếu sót…", "Gia Phả OS bởi HomieLab", "Giao diện dùng Vietnam UI"] bỏ phần này đi
> trong web giaphahagia này chỉ để xây dựng bởi lacadev.com
> và sửa lại, gia phả không cần phải đăng nhập, bất kì ai xem cũng được

**Người dùng đã chọn (AskUserQuestion):**
- Phạm vi khách xem: **Toàn bộ trang xem** — cây/mindmap/bong bóng/danh sách, chi tiết & xem nhanh từng người, xưng hô, thống kê, giới thiệu dòng họ, phả ký, **sự kiện/lịch giỗ, thư viện ảnh**. Chỉ chức năng sửa và quản trị mới cần đăng nhập.
- Người còn sống: **Hiện như thành viên** — khách thấy y như thành viên đăng nhập (ngày sinh, ảnh, ghi chú). SĐT/nghề nghiệp/nơi ở **vẫn chỉ admin gia phả** thấy (giữ nguyên quy tắc hiện có).
- Google: **Không cho index** — giữ `noindex` cho `/gia-pha/*`.

## CURRENT_PLAN

### 0. Hiện trạng (Claude đã kiểm tra)
- `Frontend/AppRoute.php::handleTemplateRedirect()` chuyển khách chưa đăng nhập sang `wp_login_url()`.
- `Auth/Capabilities::can()` trả `false` khi chưa đăng nhập hoặc tài khoản không active. `Rest/BaseController::requireView()` dùng `can(CAP_VIEW)`.
- Route GET dùng `requireView`: `/snapshot`, `/persons/{id}` (GET), `/events` (GET), `/gallery` (GET). **Lưu ý:** `/events` POST, `/events/{id}` PATCH/DELETE hiện cũng dùng `requireView` (thành viên nào cũng tạo được sự kiện) → khi mở công khai **bắt buộc tách** để khách không ghi được.
- `Rest/BootstrapController` `permission_callback = requireLoggedIn`; trả `user{id,email,role,caps,status}`, `settings` (introduction, kinship_terms) chỉ khi active, `data_version`.
- `Rest/SnapshotController`: scope `private` (admin) / `basic`; transient theo `version|scope`; ETag theo `version|scope|userId|sigDay`. Ảnh ký HMAC theo `path|userId|exp` (`Services/MediaStorage::signUrl/verifyAndResolve`), `Rest/MediaController` `permission_callback=__return_true` rồi tự kiểm chữ ký.
- SPA: `components/Footer.tsx` (disclaimer + Gia Phả OS/HomieLab + Vietnam UI), `components/AboutContent.tsx` (mailto `giaphaos@homielab.com`), `utils/icsExport.ts` (PRODID `giapha-os`), `components/HeaderMenu.tsx` (menu tài khoản theo email), `components/PendingLockedScreen.tsx` (chặn toàn màn cho tài khoản chờ duyệt/bị khoá), `components/RequireCap.tsx`.
- Site công khai: `theme/header.php` dòng ~151 và ~210 chỉ hiện nút vào gia phả khi `is_user_logged_in()`; `theme/footer.php` `footer__bottom` chỉ có "© năm Tên site.".
- Giấy phép: `resources/scripts/giapha/LICENSE-giapha-os.txt` (MIT, Copyright (c) 2026 HomieLab) đã có trong mã nguồn.

### 1. Nguyên tắc
- Chỉ sửa trong `lacadev-client-child`. Không sửa parent, không xoá file, không cài package, không commit, không để dev server chạy nền.
- Câu chữ mới qua `__()`/`t()` domain `laca`, msgid tiếng Việt (`localExtraVi` → `yarn i18n:giapha`; PHP thì cập nhật `laca.pot`). Tên thương hiệu "lacadev.com" là tên riêng, không cần dịch nhưng câu bao quanh phải qua gettext (`sprintf(__('Xây dựng bởi %s', 'laca'), $link)` + translators comment).
- Mọi kiểm quyền ghi (tạo/sửa/xoá) vẫn yêu cầu đăng nhập + tài khoản active + capability như hiện tại. **Mở đọc không được nới bất kỳ quyền ghi nào.**
- Ghi file sửa vào `UPSTREAM.md` (phần SPA).

### 2. Phần A — Footer & ghi công
1. `components/Footer.tsx`: bỏ toàn bộ disclaimer, link Gia Phả OS, HomieLab, "Giao diện dùng Vietnam UI". Thay bằng **một dòng**: "Xây dựng bởi [lacadev.com](https://lacadev.com)" (`target="_blank" rel="noopener"`, class `vui-link`). Bỏ prop `showDisclaimer` và các chỗ truyền prop này (giữ type gọn, typecheck sạch). Khoá i18n mới `footerBuiltBy` = "Xây dựng bởi"; các khoá cũ (`footerDisclaimer`, `footerBy`, `footerUiKit`) để nguyên trong từ điển nếu xoá gây lệch sinh tự động — ghi rõ trong log.
2. `components/AboutContent.tsx` (trang "Giới thiệu" `/about`): bỏ mailto `giaphaos@homielab.com` và mọi ghi công HomieLab/Gia Phả OS hiển thị. Thay phần liên hệ bằng email/SĐT liên hệ của site (lấy từ Laca Theme → tab Liên hệ, truyền qua `AppAssets` config `contactEmail`/`contactPhone`; trống thì ẩn khối liên hệ) + "Xây dựng bởi lacadev.com". Đọc file trước, giữ phần mô tả chức năng nếu có.
3. `utils/icsExport.ts`: PRODID đổi từ `giapha-os` sang `-//lacadev.com//Gia pha//VI` (sửa test tương ứng).
4. Site công khai `theme/footer.php` `footer__bottom`: thêm sau dòng © một dòng/span "Xây dựng bởi lacadev.com" (link như trên, escape đúng, qua gettext). Style bằng token có sẵn, không hardcode màu.
5. **Giữ tuân thủ MIT mà không hiện ghi công trên giao diện:** giữ nguyên `LICENSE-giapha-os.txt` và ghi chú trong `UPSTREAM.md`; thêm `webpack.BannerPlugin` (có sẵn trong webpack, không cài gói mới) vào `resources/build/webpack.giapha.js` để `dist/giapha/app.js` mở đầu bằng comment `/*! Bao gồm mã từ Gia Phả OS (https://github.com/homielab/giapha-os) — Copyright (c) 2026 HomieLab — MIT License */`; xác nhận Terser giữ comment `/*!` (grep đầu file build).
6. grep lại toàn SPA (trừ test, `LICENSE-*`, `UPSTREAM.md`, comment mã) không còn chuỗi hiển thị "HomieLab", "Gia Phả OS", "Vietnam UI", "homielab.com".

### 3. Phần B — Mở đọc công khai (backend)
1. **`Auth/PublicAccess.php` (mới):**
   - `isEnabled(): bool` — đọc theme option Carbon Fields mới `giapha_public_view` (checkbox, **mặc định bật**) trong tab "Dòng họ" của Laca Theme (`theme/setup/theme-options.php`), nhãn "Cho phép khách xem gia phả không cần đăng nhập", help: "Tắt để chỉ thành viên đã đăng nhập mới xem được." Đọc qua helper `getOption()` của parent nếu đang dùng cho các field khác, cache trong request. Có filter `giapha_public_view_enabled` để override.
   - `canView(?int $userId = null): bool` = `isEnabled() || Capabilities::can(Capabilities::CAP_VIEW, $userId)`.
2. **`Rest/BaseController`:** `requireView()` dùng `PublicAccess::canView()` (trả 401/403 như cũ khi tắt công khai). Thêm `requireMember()` = `requireCap(CAP_VIEW)` (bắt buộc đăng nhập + active).
3. **`Rest/EventsController`:** GET `/events` giữ `requireView`; **POST/PATCH/DELETE đổi sang `requireMember`** (logic chủ sở hữu/manage giữ nguyên). Payload sự kiện trả cho khách không chứa email/tên đăng nhập người tạo (hiện chỉ `created_by` id — xác nhận; nếu có trường nhạy cảm khác thì bỏ với khách).
4. **`Rest/GalleryController`, `PersonsController` GET:** giữ `requireView` (giờ là công khai). Mọi route ghi giữ `requireEdit`/`requireManage`.
5. **`Rest/SnapshotController`:** khách (`userId=0`) dùng scope `basic` (không có trường riêng tư) — cùng transient với thành viên là đúng vì dữ liệu giống nhau. Ký ảnh với `userId=0`.
6. **`Services/MediaStorage::verifyAndResolve` / `MediaController`:** đọc code hiện tại; đảm bảo chữ ký `u=0` được chấp nhận **chỉ khi** `PublicAccess::isEnabled()`; chữ ký `u>0` giữ quy tắc hiện có. Tắt công khai thì URL ảnh của khách hết hiệu lực.
7. **`Rest/BootstrapController`:** `permission_callback` = công khai khi `PublicAccess::isEnabled()`, còn lại `requireLoggedIn`. Khách nhận `user: null` (hoặc `{ id: 0, role: 'guest', caps: [], status: 'guest' }` — chọn một, đồng bộ type TS), `settings` đầy đủ (`introduction`, `kinship_terms`) và `data_version`. Tài khoản chờ duyệt/bị khoá: khi công khai bật thì cũng nhận `settings`/`data_version` để xem như khách, kèm `status` để SPA hiện banner. `Cache-Control: private, no-store` giữ nguyên.
8. **`Frontend/AppRoute.php`:** khi `PublicAccess::isEnabled()` **không** chuyển hướng sang đăng nhập; vẫn `status_header(200)`, `nocache_headers()`, **giữ `X-Robots-Tag: noindex, nofollow`** và thẻ meta robots noindex trong `app-shell.php`. Khi tắt công khai: giữ hành vi chuyển hướng cũ.
9. **`Frontend/AppAssets.php`** config cho SPA: thêm `isLoggedIn`, `loginUrl` (= `wp_login_url(<url hiện tại>)` — SPA tự nối `redirect_to` theo URL lúc bấm), `registerUrl` (nếu `users_can_register`), `contactEmail`, `contactPhone`, `publicView`. Nonce REST vẫn cấp cho khách (nonce `wp_rest` của user 0 hợp lệ).
10. Các route chỉ admin (`/users`, `/data/*`, `/settings`) giữ nguyên — kiểm tra lại bằng curl không cookie trả 401.

### 4. Phần C — Mở đọc công khai (SPA)
1. **Phiên khách:** `lib/session/UserProvider.tsx`/`components/UserProvider.tsx` chấp nhận khách: `user = null`, `isGuest = true`, `isAdmin = false`, `caps = []`. Mọi nơi đọc `user.email`/`user.role` phải an toàn với `null` (typecheck bắt).
2. **Header app (`DashboardHeader.tsx`, `HeaderMenu.tsx`):** khách thấy nút **"Đăng nhập"** (`vui-btn`, icon `LogIn`) → `loginUrl` có `redirect_to` = URL hiện tại; nếu có `registerUrl` thì trong menu có "Đăng ký". Khách vẫn có menu điều hướng (Bảng điều khiển, Cây gia phả, Giới thiệu dòng họ, Phả ký, Tra cứu danh xưng, Thống kê, Sự kiện, Thư viện ảnh, Về trang chủ, Giới thiệu) — làm dạng nút menu "☰" cho khách thay cho avatar; không có mục Quản trị viên, không có Đăng xuất.
3. **Ẩn mọi hành động ghi với khách và người chưa có quyền:** thêm thành viên, sửa/xoá thành viên, quản lý quan hệ, tải ảnh lên/sửa/xoá ảnh, tạo/sửa/xoá sự kiện, chỉnh danh xưng (`KinshipTermsEditor`), kiểm tra dữ liệu/gộp trùng, nhập/xuất sao lưu. Dùng `RequireCap`/kiểm tra caps sẵn có; rà từng màn trong mục 6 và ghi danh sách nút đã ẩn vào log. Chức năng chỉ đọc (xuất PNG/PDF, in, xuất `.ics`, xem nhanh, chế độ Xưng hô) **giữ cho khách**.
4. **Route cần quyền** (`/dashboard/users`, `/dashboard/data`, `/dashboard/lineage` (sắp thứ tự), `/dashboard/members/new`, `/dashboard/members/:id/edit`): khách vào → chuyển sang `loginUrl` với `redirect_to` đúng trang đó (tải lại trang, không render 403). Đã đăng nhập mà thiếu quyền → giữ màn "không có quyền" như hiện tại.
5. **`PendingLockedScreen.tsx`:** khi công khai bật, không chặn toàn màn nữa; thay bằng banner mỏng ở đầu trang ("Tài khoản của bạn đang chờ duyệt — bạn đang xem với quyền khách." / "Tài khoản đã bị khoá — bạn đang xem với quyền khách."), app vẫn dùng được như khách. Khi công khai tắt: giữ màn chặn cũ.
6. **Trang tổng quan `DashboardHomePage.tsx`:** khách thấy các thẻ xem; ẩn thẻ/hành động quản trị. Nếu `registerUrl` có thì hiện một dòng mời "Là con cháu họ Hà? Đăng ký để đóng góp thông tin." (câu qua `t()`, tên họ lấy từ `siteName`/setting, không ghi cứng "Hà").
7. **Site công khai `theme/header.php`** (2 chỗ `is_user_logged_in()` ~151, ~210): nút "Vào gia phả" → `/gia-pha/` hiện cho **mọi người** khi `PublicAccess::isEnabled()`; nút Đăng nhập/Đăng ký giữ nguyên cho khách. Shortcode `[giapha_link_dang_ky]` giữ nguyên.

### 5. Hiệu năng & an toàn
- Snapshot công khai dùng đúng transient hiện có (không thêm query). Không thêm REST route mới ngoài thay đổi quyền.
- Không có endpoint ghi nào nhận request khách: liệt kê toàn bộ route `giapha/v1` với method + permission trước/sau vào log (bảng).
- `noindex` giữ ở header HTTP và meta.

### 6. Kiểm tra bắt buộc (ghi output thật vào EXECUTION_LOG)
**curl không cookie (khách):**
- `/gia-pha/`, `/gia-pha/members?view=tree`, `/gia-pha/members/de000000-0000-4000-8000-000000000001`, `/gia-pha/events`, `/gia-pha/gallery` → 200, có `X-Robots-Tag: noindex`.
- `GET /wp-json/giapha/v1/bootstrap`, `/snapshot`, `/events`, `/gallery` → 200; snapshot **không** có `phone_number`/`occupation`/`current_residence` (grep = 0).
- Một URL ảnh đại diện lấy từ snapshot của khách → 200 `image/webp`.
- `POST /events`, `PATCH /persons/{id}`, `POST /relationships`, `POST /gallery`, `GET /users`, `GET /settings`, `GET /data/export` (hoặc route tương đương) → 401/403. Dán status từng cái.
- `/gia-pha/members/new` khách → chuyển tới wp-login có `redirect_to`.
**Tắt công khai** (bỏ tick option qua WP-CLI `wp eval` hoặc admin, rồi bật lại): khách vào `/gia-pha/` → 302 wp-login; `/snapshot` → 401; URL ảnh `u=0` → 404. Ghi rõ đã bật lại.
**Đăng nhập:**
- Admin gia phả (`demo-quantri`) vẫn thấy SĐT/nghề nghiệp/nơi ở, vẫn sửa được.
- `demo-thanhvien` tạo được sự kiện; khách không.
- Tài khoản chờ duyệt (`demo-choduyet` hoặc tương đương) thấy banner + xem như khách.
**Chrome headless (1440 + 390), khách:** trang chủ site có nút "Vào gia phả"; app: tổng quan, cây (hover + chế độ Xưng hô chạy), chi tiết người, sự kiện, thư viện ảnh, giới thiệu `/about`, footer chỉ còn "Xây dựng bởi lacadev.com"; không còn nút sửa nào; 0 lỗi console, 0 HTTP ≥ 400 (trừ các request cố ý kiểm 401).
**Lệnh:** `php -l` mọi PHP đã sửa · `yarn i18n:giapha` · `yarn typecheck:giapha` · `yarn test:giapha` (thêm test: `PublicAccess` không có — test PHP không bắt buộc; test TS cho UserProvider khách nếu có logic thuần, test `icsExport` PRODID) · `yarn lint` (0 lỗi) · `yarn build` (exit 0) · `head -c 300 dist/giapha/app.js` thấy banner MIT · grep chuỗi ghi công cũ = 0 · `git -C ../lacadev-client status --short` = 0.

### 7. Ngoài phạm vi
- Cho Google index `/gia-pha` (người dùng chọn không).
- Ẩn bớt thông tin người còn sống với khách (người dùng chọn hiện như thành viên) — nếu sau này cần, làm qua tuỳ chọn riêng.
- Rate limit API công khai.

### 8. Rủi ro
- Lọt quyền ghi cho khách nếu chỉ đổi `requireView` mà quên các route ghi đang dùng nó (Events) → mục 3.3 + bảng route mục 5 bắt buộc.
- Ảnh riêng tư: sau thay đổi, ai có URL ảnh hợp lệ đều xem được trong thời hạn chữ ký — đúng với lựa chọn công khai; thư mục `giapha-private` vẫn phải chặn truy cập trực tiếp (rule nginx khi deploy, đã ghi ở GP-01).
- Code SPA giả định luôn có `user` → crash với khách: typecheck + chạy thử headless không cookie.

### 9. Quy trình
Làm A → B → C → D (mục 10) trong một lượt, ghi EXECUTION_LOG theo từng phần (file đã sửa, bảng route, output lệnh/curl, ảnh chụp). Xong (hoặc bị chặn) thì đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng lại.

### 10. Phần D — Lịch giỗ chạp tự động (bổ sung, 2026-12-25)

**Yêu cầu người dùng:**
> ở lịch giỗ chạp thì sẽ tự động hiển thị danh sách giỗ chạp trong năm theo ngày mất, hiển thị được ngày Dương lịch và Âm Lịch, có hiển thị rõ là giỗ, giáp năm, 49 ngày...
> ví dụ: ông A mất ngày Dương Lịch là 12/10/2025 (Âm Lịch 21/08/2025) thì khi ở năm 2026 tôi xem thì sẽ thấy được ngày DL và ÂL của ông A giỗ vào ngày nào thứ nào...
> danh sách sẽ hiển thị kiểu: Tháng 1: ông B / Tháng 2: Bà C / …

**Hiện trạng:** trang `/lich-gio-chap/` là nội dung HTML tĩnh do seeder tạo (`app/src/GiaPha/Demo/data/pages/lich-gio-chap.html`, bảng gõ tay). Thuật toán âm lịch chỉ có ở SPA (`utils/lunar-vn.ts` — thuật toán Hồ Ngọc Đức, `utils/lunarCalendar.ts` — `solarToLunar`, `lunarToSolar`, `lunarAnniversaryInYear`, `lunarYearName`; `utils/eventHelpers.ts::computeEvents` — quy tắc giỗ: ưu tiên `death_lunar_*`, cờ tháng nhuận suy từ ngày DL, giỗ đầu ở năm âm lịch sau năm mất, ngày 30 rơi vào tháng thiếu thì lùi về ngày cuối tháng). PHP chưa có bộ đổi lịch.

**Cách làm: render phía server bằng shortcode** (trang công khai, không cần JS, không phụ thuộc SPA):

1. **`app/src/GiaPha/Services/LunarCalendar.php` (mới):** port 1:1 `lunar-vn.ts` + các hàm cần dùng của `lunarCalendar.ts` (`solarToLunar`, `lunarToSolar`, `leapMonthOf`, `lunarMonthStart`, `lunarAnniversaryInYear`, `lunarYearName` — can chi). Múi giờ +7. Giữ tên hàm/ý nghĩa tham số như bản TS để đối chiếu; comment đầu file ghi nguồn thuật toán (Hồ Ngọc Đức) và "port từ utils/lunar-vn.ts".
2. **Kiểm tra khớp TS ↔ PHP (bắt buộc):**
   - Script `app/src/GiaPha/Demo/tools/lunar-fixtures.php` (chạy bằng `wp eval-file`) sinh `resources/scripts/giapha/src/utils/__fixtures__/lunar-php.json`: ≥ 500 ngày DL (mỗi ngày mùng 1 và 15 của mọi tháng 1900–2100 lấy mẫu đều + toàn bộ các ngày trong 2025–2027) → kết quả `solarToLunar` của PHP; và ≥ 200 bộ (năm ÂL, tháng, ngày, nhuận) → `lunarAnniversaryInYear` của PHP, gồm tháng nhuận (vd 2025 nhuận tháng 6, 2023 nhuận tháng 2) và ngày 30.
   - Jest `utils/lunarParity.test.ts` đọc fixture và so với hàm TS: **0 lệch**. Ghi số mẫu vào log.
3. **`app/src/GiaPha/Services/DeathAnniversaryService.php` (mới):** `forYear(int $solarYear): array` trả các mục trong năm DL đó, sắp theo ngày DL:
   - Nguồn: người `is_deceased` trong `gp_persons` (đọc qua `PersonRepository`, một query, chỉ cột cần dùng: id, full_name, gender, generation, is_in_law, death_year/month/day, death_lunar_year/month/day). **Không** đọc bảng riêng tư.
   - Ngày mất ÂL: ưu tiên `death_lunar_*`; thiếu thì đổi từ ngày DL; cờ nhuận suy như `computeEvents`.
   - **Loại mốc** (tính cả ngày mất là ngày thứ 1, theo tục lệ):
     | Loại | Cách tính | Nhãn hiển thị |
     |---|---|---|
     | 49 ngày (chung thất) | ngày mất DL + 48 ngày | "49 ngày" |
     | 100 ngày (tốt khốc) | ngày mất DL + 99 ngày | "100 ngày" |
     | Giỗ đầu | ngày/tháng ÂL mất, năm ÂL mất + 1 | "Giỗ đầu (giáp năm)" |
     | Giỗ hết | năm ÂL mất + 2 | "Giỗ hết (đại tường)" |
     | Giỗ thường | năm ÂL mất + n, n ≥ 3 | "Giỗ lần thứ {n}" |
     49/100 ngày chỉ tính khi biết đủ ngày/tháng/năm mất DL (hoặc đổi được từ ÂL đủ năm). Giỗ dùng `lunarAnniversaryInYear` cho năm ÂL `Y-1` và `Y`, giữ những mốc có ngày DL nằm trong năm `Y` (hiếm khi một người có 2 mốc trong cùng năm DL — vẫn liệt kê cả hai).
   - Mỗi mục: `person_id`, `name`, `gender`, `generation`, `is_in_law`, `type`, `n` (số lần giỗ), ngày DL (`Y-m-d`), thứ (`wp_date('l')` theo locale vi), ngày ÂL (ngày, tháng, có "nhuận", năm can chi), ngày mất gốc (DL + ÂL) để hiện phụ.
   - **Không rõ ngày**: người đã mất chỉ có năm mất (hoặc không có ngày) → trả riêng danh sách `unknown` (tên + năm mất nếu có), không tính mốc.
   - Cache: transient `giapha_gio_{DataVersion}_{Y}`, 12 giờ; dữ liệu đổi thì DataVersion đổi nên tự hết hạn.
4. **Shortcode `[giapha_lich_gio]`** trong `Frontend/PublicShortcodes.php`:
   - Thuộc tính: `nam` (mặc định năm hiện tại theo giờ VN), `su_kien="co|khong"` (mặc định `co`: gộp thêm sự kiện dòng họ từ `gp_events` vào cùng danh sách, nhãn "Sự kiện dòng họ" — sự kiện `yearly_lunar` đổi bằng `LunarCalendar`, `yearly_solar`/một lần theo ngày DL), `qua_khu="hien|an"` (mặc định `hien`, mốc đã qua làm mờ).
   - Chọn năm: link `‹ {Y-1}` · **{Y}** · `{Y+1} ›` dùng query `?nam=` (`absint`, chặn trong 1900–2100, ưu tiên query hơn thuộc tính); không JS.
   - **Hiển thị theo tháng Dương lịch** đúng mẫu người dùng: tiêu đề `Tháng 1`, `Tháng 2`… (bỏ tháng trống); mỗi dòng: **thứ, ngày DL** (vd "Thứ Hai, 12/10/2026") · **ÂL** (vd "21/8 năm Bính Ngọ") · **nhãn loại** (badge màu theo loại: 49/100 ngày, giỗ đầu, giỗ hết, giỗ thường, sự kiện) · **tên** (link `/gia-pha/members/{id}` khi `PublicAccess::isEnabled()`; xưng "Cụ ông/Cụ bà" không thêm — chỉ tên) · phụ: "Đời {n} · mất {dd/mm/yyyy} (ÂL {dd/mm})". Mốc sắp tới gần nhất được đánh dấu "Sắp tới · còn {x} ngày".
   - Cuối: khối "Chưa rõ ngày mất" (nếu có) + ghi chú nhỏ cách tính (49/100 ngày tính cả ngày mất; giỗ theo âm lịch; tháng thiếu thì giỗ ngày cuối tháng).
   - Trạng thái rỗng: "Chưa có dữ liệu ngày mất trong năm {Y}."
   - Khi `PublicAccess::isEnabled()` tắt và khách chưa đăng nhập: không liệt kê tên, hiện "Đăng nhập để xem lịch giỗ của dòng họ." + nút đăng nhập.
   - Markup BEM `gp-gio`, `gp-gio__month`, `gp-gio__item`, `gp-gio__badge--{type}`…; `<section aria-labelledby>`, mỗi tháng một `<h2>`/`<h3>` đúng cấp trong trang, danh sách `<ol>`; dùng `<time datetime="Y-m-d">`. Escape đủ. SCSS trong `resources/styles/` của child, dùng token/`rem()`/`resFont()`/`maxWidth()`, có bản mobile (390px: mỗi mục xếp dọc, không tràn ngang).
   - Mọi câu chữ qua `__()`/`_n()`/`sprintf` + translators comment; tên thứ/tháng lấy từ `wp_date()`/locale vi, không mảng ghi cứng.
5. **Trang demo:** sửa `Demo/data/pages/lich-gio-chap.html`: giữ đoạn giới thiệu + thay bảng tĩnh bằng `[giapha_lich_gio]`; nếu muốn giữ phần "sinh hoạt thường niên" thì để shortcode tự gộp sự kiện (đã có trong `gp_events` từ seeder) thay cho bảng gõ tay. Re-seed local `wp giapha demo remove --yes && wp giapha demo seed` (được phép, chỉ dữ liệu demo). Kiểm tra seeder đã có ít nhất: một người mất trong 2025 đủ ngày (để thấy "Giỗ đầu" 2026), một người mất gần đây đủ ngày (để thấy 49/100 ngày trong năm đang xem), một người mất tháng nhuận, một người mất ngày 30 ÂL, một người chỉ có năm mất. Thiếu thì bổ sung dữ liệu mẫu trong `family.json` (ghi rõ người nào, ngày nào).
6. **Ví dụ của người dùng phải đúng:** thêm test (jest, phía TS qua fixture, hoặc script PHP kiểm in ra log) cho người mất **12/10/2025 DL**: tính ra ngày ÂL tương ứng bằng thuật toán (người dùng ghi "21/08/2025" — kiểm lại và ghi kết quả thật vào log; nếu thuật toán ra khác thì ghi rõ khác bao nhiêu, không sửa thuật toán cho khớp số người dùng đoán), rồi ngày **Giỗ đầu 2026** (DL + thứ + ÂL), mốc 49 ngày và 100 ngày (rơi cuối 2025 → không hiện khi xem 2026; hiện khi xem 2025).

**Kiểm tra Phần D (ghi output thật):**
- `yarn test:giapha` có `lunarParity.test.ts` pass (số mẫu, 0 lệch).
- `php -l` các file mới.
- curl `/lich-gio-chap/` (khách) → 200; có tiêu đề các tháng, có ít nhất các nhãn "Giỗ đầu (giáp năm)", "Giỗ lần thứ", "Sự kiện dòng họ"; `/lich-gio-chap/?nam=2025` có "49 ngày"/"100 ngày" của người mất 2025; `?nam=abc` và `?nam=99999` không lỗi (rơi về năm mặc định / chặn khoảng).
- Đối chiếu 3 mục bất kỳ trên trang với trang Sự kiện của app (`/gia-pha/events`) cho cùng năm: ngày DL/ÂL giỗ trùng khớp.
- Chụp 1440 + 390 trang `/lich-gio-chap/` năm 2026 và 2025.
- Tắt công khai → khách thấy thông báo đăng nhập thay vì danh sách; bật lại.

**Ngoài phạm vi Phần D:** đổi nhãn loại giỗ trong trang Sự kiện của app (giữ nguyên SPA); xuất lịch giỗ ra `.ics` từ trang công khai.

## EXECUTION_LOG

### Phần A — Footer & ghi công

**Các file đã sửa (trong `lacadev-client-child`):**
- `resources/scripts/giapha/tools/generate-messages.mjs`: thêm khoá `footerBuiltBy` (`Xây dựng bởi`) và các khoá cho `/about`, phiên khách, banner công khai vào `localExtraVi` → sinh lại `src/lib/i18n/messages.ts` và `theme/languages/laca.pot` qua `yarn i18n:giapha`. Ghi chú: các khoá cũ từ upstream (`footerDisclaimer`, `footerBy`, `footerUiKit`) được giữ nguyên trong từ điển sinh tự động để không lệch quy trình `generate-messages.mjs`, nhưng không còn được render ở bất kỳ component nào.
- `resources/scripts/giapha/src/components/Footer.tsx`: bỏ prop `showDisclaimer`, bỏ disclaimer, link Gia Phả OS, HomieLab, Vietnam UI; thay bằng một dòng `Xây dựng bởi lacadev.com` (`target="_blank" rel="noopener noreferrer"`, class `vui-link`).
- `resources/scripts/giapha/src/components/DashboardLayout.tsx`: bỏ `showDisclaimer={true}` khi gọi `<Footer />`.
- `resources/scripts/giapha/src/components/AboutContent.tsx` + `src/pages/AboutPage.tsx`: bỏ `mailto:giaphaos@homielab.com` và toàn bộ ghi công upstream; thay khối liên hệ bằng `contactEmail`/`contactPhone` lấy từ Laca Theme → Liên hệ (trống thì ẩn khối liên hệ) + dòng `Xây dựng bởi lacadev.com`.
- `resources/scripts/giapha/src/utils/icsExport.ts` + `icsExport.test.ts`: đổi `PRODID` sang `-//lacadev.com//Gia pha//VI` và domain UID mặc định sang `lacadev.com`.
- `theme/footer.php` + `resources/styles/theme/layout/_footer.scss`: thêm dòng `Xây dựng bởi lacadev.com` sau dòng `©` trong `.footer__bottom`, đi qua `sprintf(esc_html__('Xây dựng bởi %s', 'laca'), ...)` kèm comment `translators:`, style bằng biến token có sẵn (`$white`, `$accentSoft`, không hardcode hex).
- `resources/build/webpack.giapha.js`: thêm `webpack.BannerPlugin` với banner MIT `/*! Bao gồm mã từ Gia Phả OS (https://github.com/homielab/giapha-os) — Copyright (c) 2026 HomieLab — MIT License */` (`raw: true, entryOnly: true`) và cấu hình `patchMinimizers()` giữ comment `/^!|translators:/i` trong `TerserPlugin`. Giữ nguyên `resources/scripts/giapha/LICENSE-giapha-os.txt` và cập nhật `UPSTREAM.md`.

**Kiểm tra Phần A:**
- `head -c 200 dist/giapha/app.js`:
  ```text
  /*! Bao gồm mã từ Gia Phả OS (https://github.com/homielab/giapha-os) — Copyright (c) 2026 HomieLab — MIT License */!function(){var e,n,t,a,r={6576:function(e,n,t){"use strict";var a=t(3380)
  ```
- Grep chuỗi ghi công hiển thị cũ trong `resources/scripts/giapha/src/` (trừ `*.test.*`, `messages.ts`, comment):
  ```text
  0 MATCHES
  ```

---

### Phần B — Mở đọc công khai (backend PHP)

**Các file đã thêm/sửa:**
- `app/src/GiaPha/Auth/PublicAccess.php` (mới): `isEnabled()` (đọc option `giapha_public_view` / `_giapha_public_view`, mặc định bật khi chưa từng lưu, dùng helper `getOption()`, cache trong request + `clearCache()`, có filter `giapha_public_view_enabled`), `canView(?int $userId = null)`.
- `theme/setup/theme-options.php`: thêm checkbox `giapha_public_view` trong tab `Dòng họ` (mặc định bật, nhãn `"Cho phép khách xem gia phả không cần đăng nhập"`, help `"Tắt để chỉ thành viên đã đăng nhập mới xem được."`).
- `app/src/GiaPha/Rest/BaseController.php`: `requireView()` dùng `PublicAccess::canView()` (trả 401/403 như cũ khi tắt công khai); thêm `requireMember()` = `requireCap(Capabilities::CAP_VIEW)`.
- `app/src/GiaPha/Rest/EventsController.php`: giữ `GET /events` dùng `requireView`; tách `POST /events`, `PATCH /events/{id}`, `DELETE /events/{id}` sang `requireMember`. Xác nhận `EventRepository::formatForApi()` chỉ trả `created_by` dạng ID số (không lộ email/username).
- `app/src/GiaPha/Rest/BootstrapController.php`: `permission_callback = requireBootstrap` (công khai khi `PublicAccess::isEnabled()`). Khách nhận `user: null` + `settings` đầy đủ + `data_version`. Tài khoản `pending`/`locked` khi công khai bật cũng nhận `settings` + `data_version` kèm `user.status` để SPA hiển thị banner mỏng. Giữ `Cache-Control: private, no-store`.
- `app/src/GiaPha/Rest/SnapshotController.php`, `GalleryController.php`, `Services/MemberService.php`: khách và tài khoản chưa active dùng `$signingUserId = 0`, scope `basic` (không đọc/trả trường riêng tư).
- `app/src/GiaPha/Services/MediaStorage.php`: `signUrl()` và `verifyAndResolve()` cho phép `u=0` **chỉ khi** `PublicAccess::isEnabled()`; chữ ký `u>0` giữ quy tắc kiểm `Capabilities::can(CAP_VIEW, $userId)`. Khi tắt công khai, URL ảnh `u=0` lập tức trả 404.
- `app/src/GiaPha/Frontend/AppRoute.php`: chỉ redirect khách sang `wp_login_url()` khi `!PublicAccess::isEnabled()`; vẫn gửi `status_header(200)`, `nocache_headers()`, `X-Robots-Tag: noindex, nofollow`, giữ `<meta name="robots" content="noindex,nofollow">` trong `theme/giapha/app-shell.php`.
- `app/src/GiaPha/Frontend/AppAssets.php`: bổ sung `isLoggedIn`, `registerUrl` (khi `users_can_register`), `contactEmail`, `contactPhone`, `publicView` trong `#giapha-root[data-config]`.
- `app/src/GiaPha/Bootstrap.php`: whitelist các route GET chỉ đọc (`/giapha/v1/bootstrap`, `/giapha/v1/snapshot`, `/giapha/v1/events`, `/giapha/v1/gallery` và prefix `/giapha/v1/persons/`) qua filter `laca_rest_public_routes` / `laca_rest_public_route_prefixes` của parent **chỉ khi** `PublicAccess::isEnabled()` và HTTP method là `GET`/`HEAD` (mọi request ghi vẫn bị chặn ở cả tường chặn parent lẫn `permission_callback`).

**Bảng kiểm soát quyền toàn bộ route `giapha/v1` (trước → sau):**

| Route | Method | Quyền trước | Quyền sau |
|---|---|---|---|
| `/giapha/v1/bootstrap` | GET | `requireLoggedIn` | `requireBootstrap` (công khai khi bật; `requireLoggedIn` khi tắt) |
| `/giapha/v1/snapshot` | GET | `requireView` (`CAP_VIEW`) | `requireView` (`PublicAccess::canView()`, scope `basic` cho khách) |
| `/giapha/v1/persons/{id}` | GET | `requireView` (`CAP_VIEW`) | `requireView` (`PublicAccess::canView()`, không trả private) |
| `/giapha/v1/persons` | POST | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/persons/generations` | POST | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/persons/{id}` | PATCH, DELETE | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/persons/{id}/avatar` | POST, DELETE | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/persons/lunar` | POST | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/relationships` | POST | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/relationships/batch` | POST | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/relationships/{id}` | PATCH, DELETE | `requireEdit` | `requireEdit` (giữ nguyên) |
| `/giapha/v1/events` | GET | `requireView` (`CAP_VIEW`) | `requireView` (`PublicAccess::canView()`) |
| `/giapha/v1/events` | POST | `requireView` | **`requireMember`** (`CAP_VIEW`, bắt buộc đăng nhập + active) |
| `/giapha/v1/events/{id}` | PATCH, DELETE | `requireView` + owner/manage | **`requireMember`** + owner/manage |
| `/giapha/v1/gallery` | GET | `requireView` (`CAP_VIEW`) | `requireView` (`PublicAccess::canView()`) |
| `/giapha/v1/gallery` | POST | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/gallery/{id}` | PATCH, DELETE | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/media` | GET | `__return_true` + HMAC (`u>0` active) | `__return_true` + HMAC (`u=0` chỉ khi công khai bật; `u>0` active) |
| `/giapha/v1/settings/introduction` | PUT/POST/PATCH | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/settings/kinship-terms` | PUT/POST/PATCH | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/users` | GET, POST | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/users/{id}` | PATCH, DELETE | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/data/export` | GET | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/data/restore`, `/append`, `/merge` | POST | `requireManage` | `requireManage` (giữ nguyên) |
| `/giapha/v1/data/merge-preview` | GET | `requireManage` | `requireManage` (giữ nguyên) |

---

### Phần C — Mở đọc công khai (SPA + header site công khai)

**Các file đã thêm/sửa:**
- `src/lib/config.ts`: thêm `registerUrl`, `contactEmail`, `contactPhone`, `isLoggedIn`, `publicView` và hàm thuần `buildLoginUrl()`.
- `src/lib/api/endpoints.ts`: `BootstrapResponse.user` kiểu `BootstrapUser | null`.
- `src/lib/session/UserProvider.tsx` + `UserProvider.test.ts` (mới): tách hàm thuần `deriveUserSession()`, cung cấp `isGuest`, `isActive`, `canView`, `isAdmin`, `isEditor`, `publicView`.
- `src/lib/store/SnapshotProvider.tsx`: chuyển điều kiện tải snapshot từ `isActive` sang `canView` để khách và tài khoản chờ duyệt/bị khoá (khi công khai bật) tải được snapshot `basic`.
- `src/router/Router.tsx` + `src/components/PendingLockedScreen.tsx` + `src/components/DashboardLayout.tsx`: khi công khai bật, không chặn toàn màn; hiển thị `PublicStatusBanner` mỏng ở đầu trang cho tài khoản `pending`/`locked`. Khi công khai tắt, giữ `PendingLockedScreen` chặn toàn màn.
- `src/components/RequireCap.tsx`: khách truy cập route cần quyền (`/dashboard/users`, `/dashboard/data`, `/dashboard/lineage`, `/dashboard/members/new`, `/dashboard/members/:id/edit`) tự động chuyển hướng nguyên trang sang `buildLoginUrl(window.location.href)` (`wp-login.php?redirect_to=...`).
- `src/components/DashboardHeader.tsx` + `src/components/HeaderMenu.tsx`: khách thấy nút **"Đăng nhập"** (`vui-btn`, icon `LogIn`, tự cập nhật `redirect_to` theo URL hiện tại) + nút menu `☰` chứa đầy đủ link chỉ đọc (`Bảng điều khiển`, `Cây gia phả`, `Giới thiệu dòng họ`, `Phả ký`, `Tra cứu danh xưng`, `Thống kê`, `Sự kiện`, `Thư viện ảnh`, `Về trang chủ`, `Giới thiệu`, và `Đăng ký` nếu có `registerUrl`), không có mục Quản trị viên / Đăng xuất.
- `src/pages/EventsPage.tsx` + `src/components/EventsList.tsx`: thêm prop `canCreate={isActive}` để ẩn nút `+ Thêm sự kiện` với khách và tài khoản chưa duyệt; giữ nút xuất `.ics`.
- `src/components/BaseToolbar.tsx` + `src/components/BubbleMapTree.tsx`: mở `<ExportButton />` (xuất PNG/PDF — chức năng chỉ đọc) cho khách.
- `src/components/modal/MemberDetailModal.tsx`: giữ link `Xem` (trang chi tiết) cho khách, chỉ ẩn nút `Sửa` theo `canEdit`.
- `src/pages/DashboardHomePage.tsx`: ẩn khu vực quản trị với khách; khi `isGuest && registerUrl` hiển thị dòng mời `"Là con cháu {siteName}? Đăng ký để đóng góp thông tin."` (lấy động từ `siteName`).
- `theme/header.php`: ở cả thanh tiêu đề desktop và overlay di động, hiện nút **"Vào gia phả"** (`/gia-pha/`) cho mọi người khi `PublicAccess::isEnabled()` cạnh nút **"Đăng nhập"**.

**Danh sách nút/hành động ghi đã kiểm tra ẩn với khách (và giữ chức năng chỉ đọc):**
- Ẩn: `Thêm thành viên` (`MemberListToolbar`, `MemberList`), `Chỉnh sửa` / `Xoá` thành viên (`MemberDetailPage`, `MemberDetailModal`), `Thêm quan hệ` / `Thêm nhiều con` / `Thêm vợ/chồng` / xoá quan hệ (`RelationshipManager`), `+ Thêm sự kiện` & click sửa sự kiện tuỳ chỉnh (`EventsList`), `+ Thêm ảnh` & sửa/xoá trong lightbox (`GalleryClient`, `GalleryLightbox`), nút `Chỉnh sửa` giới thiệu dòng họ (`FamilyIntroduction`), `KinshipTermsEditor` (`KinshipPage`), toàn bộ thẻ & menu mục Quản trị (`DashboardHomePage`, `HeaderMenu`, `MemberSearchDialog`).
- Giữ: Xuất PNG/PDF (`ExportButton` trên Cây, Mindmap, Bong bóng), In (`PrintButton`), Xuất `.ics` (`EventsList`), Popup xem nhanh khi hover (`PersonQuickCard`), Chế độ Xưng hô trực tiếp trên cây (`TreeKinshipBar`).

---

### Phần D — Lịch giỗ chạp tự động (`[giapha_lich_gio]`)

**Các file đã thêm/sửa:**
- `app/src/GiaPha/Services/LunarCalendar.php` (mới): port 1:1 thuật toán âm lịch Hồ Ngọc Đức từ `utils/lunar-vn.ts` + `utils/lunarCalendar.ts` (UTC+7; `solarToLunar`, `lunarToSolar`, `leapMonthOf`, `lunarMonthStart`, `lunarAnniversaryInYear`, `lunarYearName`).
- `app/src/GiaPha/Models/PersonRepository.php`: thêm `findDeceasedForCalendar()` (1 query, chỉ đọc cột công khai của `gp_persons`, không đọc bảng riêng tư).
- `app/src/GiaPha/Services/DeathAnniversaryService.php` (mới): `forYear(int $solarYear, bool $includeCustomEvents = true)` tính mốc 49 ngày (`+48`), 100 ngày (`+99`), Giỗ đầu (`+1`), Giỗ hết (`+2`), Giỗ lần thứ `n` (`n >= 3`), gộp sự kiện từ `gp_events`, tách danh sách `unknown`, cache transient `giapha_gio_{DataVersion}_{Y}` (12 giờ).
- `app/src/GiaPha/Frontend/PublicShortcodes.php`: đăng ký `[giapha_lich_gio]` (thuộc tính `nam`, `su_kien`, `qua_khu`; query `?nam=` chặn khoảng `1900–2100`, rơi về năm mặc định khi không hợp lệ; chuyển năm `‹ Y-1 · Y · Y+1 ›` không cần JS; nhóm theo tháng Dương lịch; tên thứ qua `wp_date('l')` locale `vi`; làm nổi bật mốc sắp tới gần nhất; khối `Chưa rõ ngày mất` + ghi chú cách tính; cổng kiểm quyền khi tắt công khai không lộ tên).
- `resources/styles/theme/components/_anniversary-calendar.scss` (mới) + `resources/styles/child.scss`: BEM `.gp-gio*`, dùng toàn bộ biến token trong `_variables.scss` + `rem()`/`resFont()`/`maxWidth($sm)`, 0 mã màu hardcode, xếp dọc trên 390px.
- `app/src/GiaPha/Demo/tools/lunar-fixtures.php` (mới) + `resources/scripts/giapha/src/utils/__fixtures__/lunar-php.json` + `resources/scripts/giapha/src/utils/lunarParity.test.ts` (mới).
- `app/src/GiaPha/Demo/data/pages/lich-gio-chap.html`: thay bảng tĩnh bằng `<!-- wp:shortcode -->[giapha_lich_gio]<!-- /wp:shortcode -->`.
- `app/src/GiaPha/Demo/data/family.json` (cập nhật 6 cụ đã mất để đủ các mốc kiểm thử, sau đó re-seed bằng `wp giapha demo remove --yes && wp giapha demo seed`):
  - `0012` **Hà Thị Cúc** (đời 3): mất `12/10/2025` DL (`21/08/2025` ÂL — đúng ngày ví dụ người dùng) → 2025 có `49 ngày` (`29/11/2025`); 2026 có `100 ngày` (`19/01/2026`) và `Giỗ đầu (giáp năm)` (`01/10/2026`).
  - `0016` **Vũ Thị Hoa** (đời 3): mất `25/07/2025` DL (`01/06/2025` ÂL **tháng 6 nhuận**) → 2025 có `49 ngày` (`11/09/2025`) & `100 ngày` (`01/11/2025`); 2026 có `Giỗ đầu (giáp năm)` (`14/07/2026`, tháng 6 thường).
  - `0015` **Hà Văn Lộc** (đời 3): mất `10/11/2026` DL (`02/10/2026` ÂL) → 2026 có `49 ngày` (`28/12/2026`, mốc `Sắp tới · còn 3 ngày` so với 25/12/2026).
  - `0017` **Bùi Văn Tâm** (đời 3): mất `10/06/2024` DL (`05/05/2024` ÂL) → 2025 có `Giỗ đầu (giáp năm)`; 2026 có `Giỗ hết (đại tường)` (`19/06/2026`).
  - `0013` **Phạm Văn Đức** (đời 3): mất `02/02/2011` DL (`30/12/2010` ÂL — **ngày 30 ÂL**) → 2026 giỗ vào `16/02/2026` (`29/12` năm Ất Tỵ vì tháng Chạp Ất Tỵ thiếu 29 ngày).
  - `0044` **Hà Văn Đạo** (đời 3): chỉ có `death_year: 1998`, không có ngày/tháng → hiện trong khối `Chưa rõ ngày mất`.

**Kết quả kiểm khớp PHP ↔ TS (`lunarParity.test.ts`):**
- `solarToLunar`: **2.319 mẫu** (mùng 1 & 15 mọi tháng 1900–2100 bước 4 năm + toàn bộ 1.095 ngày 2025–2027) → **0 lệch**.
- `lunarAnniversaryInYear`: **278 mẫu** (gồm tháng nhuận 2023/2025/2028/2031/2033 và ngày 30 đủ 12 tháng 2024–2030) → **0 lệch**.
- `lunarYearName` (Can Chi 1900–2100): **201 mẫu** → **0 lệch**.
- **Ví dụ người dùng (mất 12/10/2025 Dương lịch):**
  - Đổi âm lịch bằng thuật toán Hồ Ngọc Đức (UTC+7): **21/08/2025 ÂL (Ất Tỵ, không nhuận)** — trùng khớp 100% với ngày `21/08/2025` người dùng nêu.
  - **49 ngày (+48 ngày):** `Thứ Bảy, 29/11/2025` (ÂL `10/10` năm Ất Tỵ) → hiện ở `?nam=2025`, không hiện ở năm 2026.
  - **100 ngày (+99 ngày):** `Thứ Hai, 19/01/2026` (ÂL `1/12` năm Ất Tỵ) → rơi sang đầu năm 2026 nên hiện ở Tháng 1 năm 2026 (12/10 + 99 ngày = 19/01 năm sau).
  - **Giỗ đầu (giáp năm) 2026:** `Thứ Năm, 01/10/2026` (ÂL `21/8` năm Bính Ngọ).

---

### Kết quả kiểm tra tổng hợp (output thật)

**1. Lệnh kiểm tra mã nguồn, test, lint, build:**
- `php -l` toàn bộ 19 file PHP mới/sửa: `No syntax errors detected` (19/19).
- `yarn i18n:giapha`: `{"keys":1269,"pluralPairs":15,"upstreamPoEntries":1249,"giaphaPotEntries":1253}` — cập nhật `theme/languages/laca.pot` thành công.
- `yarn typecheck:giapha`: `Done in 4.35s` (0 lỗi).
- `yarn test:giapha`: `Test Suites: 58 passed, 58 total | Tests: 932 passed, 932 total` (gồm `lunarParity.test.ts`, `UserProvider.test.ts`, `icsExport.test.ts`).
- `yarn lint`: `lint:scripts` 0 errors (160 warnings upstream có sẵn), `lint:styles` 0 errors 0 warnings.
- `yarn build` (`build:theme`, `build:blocks`, `build:giapha`, `critical.js`): exit 0.
- `git -C ../lacadev-client status --short -- .`: rỗng (0 thay đổi ở parent).

**2. `curl` không cookie (khách):**
```text
--- GET /gia-pha/ ---
HTTP/1.1 200 OK | X-Robots-Tag: noindex, nofollow | <meta name="robots" content="noindex,nofollow">
--- GET /gia-pha/members?view=tree ---
301 -> /gia-pha/members/?view=tree -> HTTP/1.1 200 OK | X-Robots-Tag: noindex, nofollow
--- GET /gia-pha/members/de000000-0000-4000-8000-000000000001 ---
301 -> .../0001/ -> HTTP/1.1 200 OK | X-Robots-Tag: noindex, nofollow
--- GET /gia-pha/events ---
301 -> /gia-pha/events/ -> HTTP/1.1 200 OK | X-Robots-Tag: noindex, nofollow
--- GET /gia-pha/gallery ---
301 -> /gia-pha/gallery/ -> HTTP/1.1 200 OK | X-Robots-Tag: noindex, nofollow
```
- REST GET công khai:
  - `GET /wp-json/giapha/v1/bootstrap` → `200` (`user: null`, `hasIntroduction: true`, `data_version: "1798216033-212336"`)
  - `GET /wp-json/giapha/v1/snapshot` → `200` (`45 persons`, `71 relationships`, grep `phone_number|occupation|current_residence` = **0**)
  - `GET /wp-json/giapha/v1/persons/de000000-0000-4000-8000-000000000001` → `200` (grep trường riêng tư = **0**)
  - `GET /wp-json/giapha/v1/events` → `200` (`5` sự kiện)
  - `GET /wp-json/giapha/v1/gallery` → `200` (`4` ảnh, URL ký `u=0`)
  - Ảnh ký `u=0` (`/wp-json/giapha/v1/media?f=gallery/2026/...webp&u=0&exp=...&sig=***`) → `200`, `Content-Type: image/webp`, `6072 bytes`.
- REST ghi / quản trị bị chặn (không cookie):
  - `POST /events`: **401** · `PATCH /events/{id}`: **401** · `DELETE /events/{id}`: **401**
  - `POST /persons`: **401** · `PATCH /persons/{id}`: **401** · `POST /relationships`: **401**
  - `POST /gallery`: **401** · `GET /users`: **401** · `PUT /settings/introduction`: **401** · `GET /data/export`: **401**
- `/gia-pha/members/new` (khách trên trình duyệt): tự chuyển sang `http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fgiaphahagia.local%2Fgia-pha%2Fmembers%2Fnew%2F`.
- `/lich-gio-chap/`:
  - 2026: `200`, đủ 10 tháng có sự kiện (22 mục), có `49 ngày`, `100 ngày`, `Giỗ đầu (giáp năm)`, `Giỗ hết (đại tường)`, `Giỗ lần thứ`, `Sự kiện dòng họ`, `Sắp tới`, `Chưa rõ ngày mất`.
  - `?nam=2025`: `200`, `Lịch giỗ chạp năm 2025`, có `49 ngày`, `100 ngày`, `Giỗ đầu (giáp năm)`.
  - `?nam=abc` và `?nam=99999`: `200`, rơi về `Lịch giỗ chạp năm 2026`, không lỗi.

**3. Kiểm tra tắt công khai (`_giapha_public_view = ''`) rồi bật lại (`'yes'`):**
- Khi tắt: `/gia-pha/` → `302` tới `wp-login.php?redirect_to=...`; `/wp-json/giapha/v1/snapshot` → `401`; URL ảnh khách `u=0` → `404`; `/lich-gio-chap/` → `200` hiện `"Đăng nhập để xem lịch giỗ của dòng họ."` (không lộ tên `Hà Văn Tổ`).
- Đã bật lại `_giapha_public_view = 'yes'` và xác nhận `/gia-pha/` trả lại `200`.

**4. Kiểm tra tài khoản đăng nhập:**
- `demo-quantri` (admin): `/snapshot` → `200`, có `phone_number` (trường riêng tư), trang chi tiết hiện nút Sửa.
- `demo-thanhvien` (active member): `/gia-pha/events` hiện nút `Thêm sự kiện`; `POST /events` → `201`, dọn sạch bằng `DELETE /events/{id}` → `200`.
- `demo-choduyet` (pending): thấy banner mỏng `"Tài khoản của bạn đang chờ duyệt — bạn đang xem với quyền khách."`, xem được tổng quan như khách, `POST /events` → `403`.

**5. Đối chiếu 3 mốc giữa `/lich-gio-chap/` (PHP) và `/gia-pha/events` (SPA TS) năm 2026:**
- **Hà Văn Tổ** (`Giỗ lần thứ 76`): PHP `2026-04-26` (`10/3/2026` ÂL) ↔ `/gia-pha/events` khớp 100%.
- **Hà Thị Cúc** (`Giỗ đầu (giáp năm)`): PHP `2026-10-01` (`21/8/2026` ÂL) ↔ `/gia-pha/events` khớp 100%.
- **Vũ Thị Hoa** (`Giỗ đầu (giáp năm)`, mất tháng 6 nhuận 2025): PHP `2026-07-14` (`1/6/2026` ÂL) ↔ `/gia-pha/events` khớp 100%.

**6. Chrome Headless (1440px & 390px, khách + pending):**
- `consoleErrors`: `[]` (0 lỗi), `httpErrors`: `[]` (0 lỗi), `overflowX`: `false` trên tất cả màn 1440px & 390px.
- Footer SPA: `"Xây dựng bởi lacadev.com"`; Footer site công khai: `"© 2026 Gia phả họ Hà. Xây dựng bởi lacadev.com"`; Trang chủ có nút `"Vào gia phả"` + `"Đăng nhập"`.
- Cây gia phả (khách): hover hiện `#gp-person-quick-card` (không có thông tin riêng tư), bấm `Xưng hô` kích hoạt chế độ Xưng hô (`Tắt xưng hô`), có nút `Xuất file`, ẩn `Thêm thành viên`.
- Ảnh chụp kiểm chứng (lưu trong thư mục scratch của phiên):
  - `gp04-home-guest-1440.png`
  - `gp04-spa-dashboard-guest-1440.png`, `gp04-spa-dashboard-guest-390.png`
  - `gp04-spa-tree-guest-1440.png`, `gp04-spa-tree-kinship-guest-1440.png`
  - `gp04-spa-detail-guest-1440.png`, `gp04-spa-events-guest-1440.png`, `gp04-spa-gallery-guest-1440.png`, `gp04-spa-about-guest-1440.png`
  - `gp04-spa-pending-banner-1440.png`
  - `gp04-lich-gio-2026-1440.png`, `gp04-lich-gio-2026-390.png`, `gp04-lich-gio-2025-1440.png`, `gp04-lich-gio-2025-390.png`

---

### Lượt 1 — L1

**Các file đã thêm/sửa (chỉ trong `lacadev-client-child`, không sửa parent):**
- `resources/styles/login-child.scss` (mới): áp cùng bộ quy tắc của `form#loginform` (nền trong suốt, `padding: 0 2rem 1.75rem`, label, input, `.user-pass-wrap`/`.user-pass1-wrap`, `#reg_passmail`, `.pw-weak`, nút `input#wp-submit`) cho `form#registerform`, `form#lostpasswordform`, `form#resetpassform` bằng toàn bộ biến CSS `--lf-*` và `--laca-font` của parent (không hardcode màu, không đụng `form#loginform`).
- `resources/build/webpack/entry.js`: thêm entry `'login-child': utils.srcStylesPath('login-child.scss')` → sinh `dist/styles/login-child.css` (22K).
- `theme/setup/assets.php`:
  - `child_enqueue_login_assets()` trên `login_enqueue_scripts` priority `20`, nạp `dist/styles/login-child.css` với dependency `['theme-login-css-bundle']` (chỉ trên `wp-login.php`).
  - `child_login_register_labels_script()` trên `login_footer` priority `999`, chỉ chạy khi `sanitize_key(wp_unslash($_GET['action'])) === 'register'`, đi qua `__()` + `wp_json_encode()` (domain `laca`) để đặt label `"Tên đăng nhập"` / placeholder `"Ví dụ: nguyenvana"`, label `"Email"` / placeholder `"email@vidu.com"`, và khôi phục link `#nav a` đầu tiên về `"Đăng nhập"`. Không đụng trang đăng nhập hay quên mật khẩu.
- Xử lý kèm 2 ghi nhận không chặn ở lịch giỗ:
  - `resources/styles/theme/components/_anniversary-calendar.scss`: đặt `margin: 0 !important;` cho `.gp-gio__month-title` để xoá dải trống phía trên tiêu đề `Tháng N` (`marginTop: 0px`).
  - `app/src/GiaPha/Frontend/PublicShortcodes.php`: thêm `rel="nofollow"` cho link chuyển năm trước/sau `?nam=`.

**Kết quả kiểm tra L1 (output thật):**
- `php -l theme/setup/assets.php` & `PublicShortcodes.php`: `No syntax errors detected`.
- `yarn i18n:giapha`: thành công (`laca.pot` đã cập nhật).
- `yarn lint`: `lint:scripts` 0 errors, `lint:styles` 0 errors 0 warnings.
- `yarn build`: exit 0 (`dist/styles/login-child.css` 22K).
- `git -C ../lacadev-client status --short -- .`: rỗng (0 thay đổi ở parent).
- **Chrome Headless (1440px & 390px) + đo độ tương phản WCAG (trên nền card kính tối `rgba(12, 20, 44, 0.82)`):**
  - `wp-login.php` (so ảnh trước/sau `gp04-l1-login-before-1440.png` ↔ `gp04-l1-login-after-1440.png`): giữ nguyên hoàn toàn (`Ai đang ghé trạm?`, `Điền tên hoặc email vào đây nhé`, tương phản label **14.74:1**, nút submit **8.14:1**, `overflowX: false` ở 1440 & 390, 0 lỗi console).
  - `wp-login.php?action=register` (`gp04-l1-register-after-1440.png`, `gp04-l1-register-after-390.png`): form thẻ tối đồng bộ đăng nhập; `Tên đăng nhập` (placeholder `Ví dụ: nguyenvana`, tương phản **14.74:1**), `Email` (placeholder `email@vidu.com`, tương phản **14.74:1**), `#reg_passmail` (tương phản **8.87:1**), nút `Đăng ký` (tương phản **8.14:1**), `#nav` = `["Đăng nhập", "Bạn quên mật khẩu?"]`, `overflowX: false` ở 1440 & 390, 0 lỗi console.
  - `wp-login.php?action=lostpassword` (`gp04-l1-lostpassword-after-1440.png`, `gp04-l1-lostpassword-after-390.png`): form thẻ tối đồng bộ đăng nhập; giữ label của parent (`Ai đang ghé trạm?` / `Điền tên hoặc email vào đây nhé`), tương phản label **14.74:1**, nút `Lấy mật khẩu mới` **8.14:1**, `overflowX: false` ở 1440 & 390, 0 lỗi console.
- **Đăng ký thử qua form `#registerform` & dọn dẹp:**
  - Gửi `user_login = gp04testreg`, `user_email = gp04testreg@example.test` → chuyển sang `http://giaphahagia.local/wp-login.php?checkemail=registered`; kiểm tra WP-CLI xác nhận tạo user ID `190`, role `["giapha_member"]`, `AccountStatus = "pending"`.
  - Đã xoá user test bằng `wp user delete 190 --yes` và xác nhận `get_user_by('login', 'gp04testreg')` = `GONE` (`cleanedUp: true`).
- **Kiểm tra 2 ghi nhận lịch giỗ trên `/lich-gio-chap/`:** `.gp-gio__month-title` `marginTop = 0px`; 2 link năm `‹ 2025` và `2027 ›` có `rel="nofollow"`.

## REVIEW_FEEDBACK

## FINAL_REPORT

**GP-04 — ĐẠT (review lượt 2, 2026-12-26).** Bản có đủ feedback lượt 1: `/private/tmp/claude-501/s/086752764612/scratchpad/TASK_STATE.gp04-before-done.md` (thư mục tạm).

### Kết quả
- **A — Ghi công:** footer app và footer site chỉ còn "Xây dựng bởi lacadev.com"; trang `/about` dùng liên hệ của site; PRODID `.ics` đổi sang lacadev.com. Tuân thủ MIT giữ trong `LICENSE-giapha-os.txt`, `UPSTREAM.md` và banner `/*! … */` đầu `dist/giapha/app.js`.
- **B/C — Gia phả công khai:** khách xem toàn bộ trang xem (cây, chi tiết, xưng hô, thống kê, phả ký, sự kiện, thư viện ảnh); người còn sống hiện như với thành viên; SĐT/nghề nghiệp/nơi ở vẫn chỉ admin gia phả; `/gia-pha/*` giữ `noindex`. Tạo sự kiện tách sang `requireMember`. Tuỳ chọn "Cho phép khách xem gia phả không cần đăng nhập" trong Laca Theme → Dòng họ (mặc định bật; tắt thì quay về bắt đăng nhập, URL ảnh của khách hết hiệu lực).
- **D — Lịch giỗ tự động:** shortcode `[giapha_lich_gio]` trên `/lich-gio-chap/`: nhóm theo tháng DL, thứ + ngày DL + ngày ÂL can chi, nhãn 49 ngày / 100 ngày / Giỗ đầu (giáp năm) / Giỗ hết (đại tường) / Giỗ lần thứ N / Sự kiện dòng họ, chọn năm, đánh dấu mốc sắp tới, khối "Chưa rõ ngày mất". Bộ âm lịch PHP khớp bản TS (2.319 + 278 + 201 mẫu, 0 lệch).
- **L1 — Trang đăng ký/quên mật khẩu:** `login-child.css` (child) áp kiểu thẻ tối cho `#registerform`, `#lostpasswordform`, `#resetpassform`; trang đăng ký đổi nhãn "Tên đăng nhập"/"Email". Trang đăng nhập không đổi. Kèm: bỏ dải trống trên tiêu đề tháng ở lịch giỗ, `rel="nofollow"` cho link chọn năm.

### Reviewer tự kiểm
Lượt 1: `typecheck` exit 0 · `test:giapha` 932/932 · `lint` 0 lỗi · `build` exit 0 · curl khách: GET đọc = 200, mọi route ghi/quản trị = 401 (kể cả `?rest_route=`), snapshot không có trường riêng tư · đối chiếu tay ví dụ 12/10/2025 (ÂL 21/8 Ất Tỵ; 49 ngày 29/11/2025; 100 ngày 19/01/2026; giỗ đầu Thứ Năm 01/10/2026). Lượt 2: `lint` 0 lỗi · `build` exit 0 · `php -l assets.php` sạch · trang đăng ký nạp `login-child.css` và có nhãn "Tên đăng nhập" · user test 190 đã xoá · đã xem ảnh trang đăng ký 1440 · parent không đổi.

### Còn lại / cho người dùng
- **Lỗi gốc ở parent:** CSS login của `lacadev-client` chỉ định dạng `form#loginform` → mọi site dùng parent đều vỡ trang đăng ký/quên mật khẩu. Bản vá ở child chỉ chữa site này; sửa tận gốc cần sửa parent + phát hành bản mới (chờ người dùng quyết).
- `/lich-gio-chap/` được Google index (tên và ngày mất người đã mất có thể lên kết quả tìm kiếm) — thêm `noindex` nếu người dùng muốn.
- Ghi nhận cũ: `margin: 0 !important` ở `.gp-gio__month-title` (chấp nhận), `sw.js` so cứng `/gia-pha`.
- Các mục từ GP-02 vẫn còn: xoá file thừa, rule nginx cho `uploads/giapha-private`, gỡ dữ liệu mẫu trước khi lên site thật, chưa commit.
