# Nhật ký thay đổi (Changelog)

## [3.10.5] - 2026-12-23

### Bảo mật
- **Chống SSRF khi kiểm tra link nội bộ (`ContentAuditService.php`)**: Thay kiểm tra tiền tố URL bằng `isInternalUrl()` xác thực chặt scheme `http`/`https`, đúng host + cổng của `home_url()`, cấm userinfo/ký tự điều khiển; chuyển sang `wp_safe_remote_head()` với `redirection => 0`, bỏ `sslverify => false`, chỉ báo hỏng `404`/`410`, đổi key cache sang `lacadev_link_check_cache_v2`.
- **Siết quyền tải CSV danh sách FIM (`AdminPage.php`)**: `handleDownloadAdoptedCsv()` và nút tải CSV kiểm tra `self::currentUserCanManage()` (Super User) và trả HTTP 403 trước `check_admin_referer`.
- **Giới hạn cứng lưu lead & gom IPv6 `/64` (`ChatbotLead.php`)**: Bổ sung trần lưu DB 500 lead/ngày (`laca_chatbot_lead_store_cap`, trả `429` khi chạm trần mà không chèn thêm submission) và chuẩn hoá IPv6 theo subnet `/64` cho rate-limit (`rateKey()`).

## [3.10.4] - 2026-12-22

### Bảo mật
- **ChatbotLead reCAPTCHA & trần ngày an toàn**: Kiểm tra đúng `is_wp_error($verify) || $verify === false` cho filter `laca_verify_recaptcha` (trả 403 khi token sai); khi đạt trần ngày (`laca_chatbot_lead_daily_cap`), vẫn lưu submission và trả 200 cho khách nhưng tạm tắt gửi email/Discord và chỉ gửi 1 cảnh báo/ngày cho admin (tránh kẻ xấu làm cạn trần chặn khách thật).
- **FIM chuyển tiếp v2 (`Scanner.php` & `AdminPage.php`)**: Dùng `max(mtime, ctime)` để lọc file `vendor/` thay đổi trong 7 ngày gần nhất, lưu toàn bộ danh sách file đã nhận (tối đa 20.000 dòng, kèm hash 12 ký tự) vào option không autoload `laca_dh_fim_scope_v2_adopted` và bổ sung nút tải CSV trên trang Discord Hub.

### Hiệu năng
- **Font WOFF2 (`_fonts.scss`)**: Chuyển bộ font Quicksand sang WOFF2 subset (latin, latin-ext, vietnamese) kèm fallback TTF và `font-display: swap`, giảm ~71% dung lượng tải font.
- **Sẵn sàng LiteSpeed Cache (`CacheCompat.php` & `DeployReceiver.php`)**: Gửi `nocache_headers()` + `litespeed_control_set_nocache` cho user đăng nhập, preview, trang đăng nhập tuỳ biến, Client Portal (`?key=`), giỏ hàng/thanh toán/tài khoản WooCommerce; tự gọi `CacheCompat::purgeAll()` sau deploy và khi lưu cấu hình Laca Admin.

### Quốc tế hoá (i18n)
- **Chuyển toàn bộ Discord Hub `I18n` sang gettext**: Đổi `I18n::t(callable)` / `I18n::block(callable)` dùng `switch_to_locale()` + `__('...', 'laca')` kèm `unload_textdomain('laca')` khi chuyển locale, loại bỏ hoàn toàn chuỗi song ngữ ghi cứng trong code và đồng bộ toàn bộ bản dịch sang `en_US.po`/`.mo`/`.l10n.php`.

### Sửa lỗi
- **ContentAuditService cron**: Đăng ký lịch `weekly_midnight` sớm ngay trong constructor, lên lịch ở `init` (priority 20) theo múi giờ site (`wp_timezone()`) và tự lên lịch lại nếu gặp `invalid_schedule`.

## [3.10.3] - 2026-12-22

### Bảo mật
- **REST whitelist theo prefix (`Security.php`)**: Bổ sung cơ chế filter `laca_rest_public_route_prefixes` và whitelist các route con chatbot (`/laca/v1/chatbot/*`), Block Sync & Block Catalog (`/lacadev/v1/sync-block*`, `/lacadev/v1/blocks-catalog*`), và Shop webhook/address/order-status (`lix/v1`, `laca-shop/v1`) để không bị 401 khi bật chặn REST công khai.
- **PostAudio tự dọn audio khi bài không còn công khai**: Tự động xoá attachment audio do theme tạo và meta trạng thái khi bài chuyển nháp/riêng tư/đặt mật khẩu/tắt audio/xoá bài; `storeIfCurrent()` kiểm tra lại `generationBlocker()` trước khi lưu.
- **ChatbotLead chống spam & không gửi mail cho khách**: Chỉ gửi thông báo cho admin (`ContactFormEmailService::sendAll(..., false)`), hỗ trợ xác minh reCAPTCHA khi có token, giới hạn 5 lead/giờ/IP và trần toàn site 100 lead/ngày (`laca_chatbot_lead_daily_cap`).
- **ChatbotLive bỏ tự gắn nhóm Telegram**: Thay tự động lưu nhóm đầu tiên bằng danh sách nhóm để admin tự chọn (POST có nonce + `manage_options`), hỗ trợ mã ghép nối 1 lần `/connect <mã>` (15 phút) và khuyến nghị tắt "Allow Groups" trên @BotFather.
- **FIM giám sát toàn bộ `uploads/` & chuyển tiếp v2 có báo cáo**: Luôn quét file thực thi ở mọi cấp dưới `wp-content/uploads/` (kể cả trong `vendor/`, `node_modules/`, `.git/`), giữ `vendor/` trong phạm vi giám sát `CODE_DIRS`, chuyển chu kỳ sang `hourly` (`laca_fim_scan_schedule`) và gửi 1 báo cáo tóm tắt về kênh Security khi chuyển tiếp baseline v2 (`vendor_adopted`).

### Hiệu năng
- **PostViewTracker**: Chuyển lịch xả lượt xem sang `hourly` (`laca_view_flush_schedule`) và thoát sớm không đặt lock transient khi bộ đệm rỗng.
- **Dọn `performance.php` & bỏ toastr CDN**: Thay `define(WP_POST_REVISIONS)` ở `init` bằng filter `wp_revisions_to_keep`, sửa so sánh `memory_limit` bằng `wp_convert_hr_to_bytes()`, bỏ `gc_collect_cycles()`; bỏ toastr CDN ở `auth.php` chuyển sang SweetAlert2 toast.

### Sửa lỗi
- **PWA icon không còn 404 (`theme/setup/pwa.php`)**: Ưu tiên Site Icon → Custom Logo → tìm file tồn tại trong child theme rồi parent theme (`laca_pwa_icon_url`); bỏ mục icon nếu không tồn tại.
- **ContactFormAjaxHandler**: `showSwal()` hỗ trợ gọi `window.loadSwal()` khi SweetAlert2 tải động.
- **Bản dịch `en_US`**: Cập nhật đầy đủ bản dịch cho các chuỗi mới và chuỗi cảnh báo `FilePuller`.

## [3.10.2] - 2026-12-21

### Sửa lỗi
- **AI dịch block bỏ qua key `months`**: Thêm `'months'` vào danh sách key không dịch trong `AITranslationParser` để không làm hỏng dữ liệu biểu đồ mùa vụ dạng chuỗi 12 ký tự (`h`/`s`/`.`).

## [3.10.1] - 2026-12-17

### Sửa lỗi & Cải thiện
- **Gemini dùng model còn hoạt động**: `AITranslationHandler` chuyển sang API `v1beta`, thử lần lượt model admin nhập → `gemini-flash-latest` → `gemini-2.5-flash` (bản cũ gọi `v1/models/gemini-1.5-flash` đã ngừng nên AI dịch thuật có thể lỗi). Thêm ô **Gemini Model (tuỳ chọn)** trong Laca Admin › AI & API Key.
- **API mở rộng cho child theme**: `setJsonMode()`, `setTemperature()`, `getLastModel()`, `getLastFinishReason()`, `getLastUsage()` (tính cả token suy nghĩ của Gemini) để site con chấm bài/giải thích bằng AI và theo dõi chi phí.

### Bảo mật
- **Filter `laca_permissions_policy`**: site con mở từng quyền trình duyệt (vd `microphone=(self)` cho luyện nói) thay vì header cố định. Mặc định giữ nguyên `geolocation=(), microphone=(), camera=()`.

## [3.10.0] - 2026-12-02

### Tính năng mới
- **Chatbot Leads, FAQ, Logs & Telegram Live Chat**: Bổ sung thu lead từ chatbot, quản lý FAQ, nhật ký hội thoại, báo cáo chatbot mới (stat tiles & cards) và tích hợp hỗ trợ trực tuyến qua Telegram (cải thiện cấu hình danh tính và luồng thiết lập).
- **Nhà cung cấp Kira AI & gộp khoá AI về Laca Admin**: Hỗ trợ nhà cung cấp Kira AI và tập trung quản lý API key AI trong Laca Admin.
- **Tái cấu trúc Laca Admin & Laca SEO**: Gom nhóm menu Laca Admin theo tác vụ, chuyển checklist phát hành ra Dashboard, sắp xếp lại điều hướng Laca SEO theo trình tự cấu hình và bổ sung trang **"Hướng dẫn cấu hình"** dùng chung cho mọi site.
- **Lưu giữ ngắn hạn Contact Form Submissions (`SubmissionRetention`)**: Tự động quản lý thời gian lưu giữ dữ liệu form liên hệ để gọn DB.
- **Page nội dung archive CPT theo Polylang**: Hỗ trợ liên kết trang nội dung archive cho Custom Post Type theo từng ngôn ngữ Polylang.
- **Hợp nhất phát hành về repo chính `lacadev`**: Chuyển nguồn phát hành parent theme về repo `lacadev/lacadev.com` (phát hành bằng tag `lacadev-client-v*`), cập nhật đường dẫn bản gốc trong `FilePuller`.

### Bảo mật
- **Traffic Monitor, Request Firewall & IP Blocklist**: Giám sát lưu lượng bất thường, tường lửa request và danh sách chặn IP tích hợp sẵn trong theme.
- **Filter `laca_csp_media_src`**: Bổ sung filter cho phép site tuỳ biến nguồn `media-src` trong Content-Security-Policy.
- **Tách riêng kiểm tra Super User**: Tách kiểm tra quyền Super User khỏi `AdminSettings` và ẩn tài khoản Super User qua `login__not_in` thay cho raw SQL.

### Sửa lỗi & Cải thiện
- **Dynamic CPT form redirect**: Lưu cấu hình Dynamic CPT xong tự quay về đúng form thay vì nhảy trang khác.
- **2FA & Site Config Export**: Đọc đúng option bật 2FA tổng ở tab Đăng nhập; sửa markup checkbox trên trang xuất cấu hình Site Config.
- **Theme Options Cache fallback**: Tự động rơi về Carbon Fields khi snapshot thiếu khoá.
- **SVG Upload Guard**: Cho phép `$mimes` nullable trong `SvgUploadGuard::fixSvgFiletype` để tránh lỗi PHP 8+.
- **Giao diện quản trị & đăng nhập**: Hoàn thiện trang đăng nhập, bỏ footer credit mặc định và gạch chân hover thừa ở menu admin.

## [3.9.1] - 2026-11-14

- **Nâng cấp mật mã AEAD (`Crypto` v2 & `GscCrypto` v2)**: Chuyển toàn bộ mã hoá dữ liệu nhạy cảm từ AES-256-CBC không MAC sang `sodium_crypto_secretbox` (`laca:v2:` / `laca:gsc:v2:`), dẫn xuất khoá bằng HKDF-SHA256 từ `AUTH_KEY` + `SECURE_AUTH_SALT` (hoặc hằng `LACA_CRYPTO_KEY` base64 32 byte) và từ chối mã hoá khi thiếu khoá hợp lệ. **Ghi chú vận hành**: cơ chế migration lười (lazy rehash) tự động nâng cấp dữ liệu cũ ngay khi đọc/lưu trên production; để chuyển đổi chủ động toàn bộ DB một lần, chạy `wp laca crypto migrate [--dry-run]`. **Cảnh báo quan trọng**: việc xoay/đổi `AUTH_KEY` hoặc `SECURE_AUTH_SALT` trong `wp-config.php` sẽ làm mất khả năng giải mã toàn bộ dữ liệu đã mã hoá — khuyến nghị khai báo hằng `LACA_CRYPTO_KEY` cố định (32 byte ngẫu nhiên mã hoá base64) trong `wp-config.php`.
- **Snapshot không pop-stack & hoàn tác `pre-rollback`**: `ThemeSnapshot::restore()` giữ nguyên bản snapshot sau khi khôi phục (thay cho hành vi pop-stack ở 3.9), tự động chụp bản đang chạy thành loại `pre-rollback` trước khi ghi đè, chọn bản `update` mới nhất cũ hơn phiên bản hiện tại khi gọi mặc định (`laca_snapshot_no_older` nếu hết bản cũ hơn), giữ tối đa 3 bản `update` + 2 bản `pre-rollback`, và hiển thị cột `type` trong `wp laca-theme snapshots`.
- **Tôn trọng `category` của Gutenberg Block trong bucket**: `gutenberg-blocks.php` ưu tiên trường `category` khai báo trong `block.json` cho cả block đặt trong thư mục `*-blocks-site/`, chỉ rơi về tên bucket khi `block.json` không khai báo `category`.
- **AJAX Handler `laca_footer_contact_submit`**: Bổ sung `FooterContactHandler` xử lý form liên hệ chân trang và popup dự án (kiểm tra nonce `laca_footer_contact_nonce`, giới hạn tần suất 5 lần/10 phút theo IP, kiểm tra định dạng SĐT Việt Nam, tự khởi tạo form trong `ContactFormTable`, lưu submission và gửi email thông báo; khi bản ghi đã lưu DB thành công nhưng gửi email gặp sự cố, hệ thống ghi `error_log` và vẫn trả phản hồi thành công 200 — khác có chủ đích với `ContactFormAjaxHandler` — nhằm ưu tiên không làm gián đoạn trải nghiệm thu lead và tránh khách gửi lặp gây trùng dữ liệu), đồng thời chuyển câu chữ dự phòng JS sang `data-msg-*` đa ngôn ngữ và sửa lỗi DOM clobbering `form.getAttribute('action')`.

## 3.9 (13/11/2026)

- **Parent tự mang asset riêng (`dist/`)**: Bundle `admin`, `login`, `editor`, `laca-seo`, `laca-seo-editor` và `vendors` đi kèm gói Parent Theme với cache-busting `filemtime`. Từ 3.9 parent tự mang asset admin/login/SEO; entry tương ứng ở child sẽ gỡ ở 4.0.
- **Đóng gói tất định & xác minh 2 lớp**: Phát hành qua `tools/release/build-package.sh` (`.distignore`, `composer install --no-dev`), ký manifest bằng Ed25519 (`ReleaseVerifier`) và kiểm tra SHA-256 trước khi cài đặt.
- **Snapshot, Rollback & Báo cáo Fleet**: Tự động chụp snapshot Parent Theme trước khi nâng cấp, hỗ trợ khôi phục qua WP-CLI (`wp laca-theme rollback`) hoặc từ xa (`rollback_theme`), gửi trạng thái `theme_update_result` về Hub và cảnh báo khi Child Theme cần build lại (`ChildBuildNotice`). *(Ghi chú pop-stack ban đầu đã được thay thế từ bản `[3.9.1]` bằng cơ chế giữ nguyên snapshot kèm bản sao lưu `pre-rollback`.)*
- **Đồng bộ Block chọn lọc an toàn**: Xác thực HMAC-SHA256, allowlist đuôi file, kiểm checksum từng file, kiểm tra dependency (`parent`, `functions`, `ajax`), chống ghi đè tuỳ biến cục bộ (`409 local_modified`) và hỗ trợ snapshot/rollback từng block.
- **Gia cố bảo mật & quản trị hệ thống**: Hoàn thiện bộ công cụ xuất/nhập cấu hình (`SiteConfig`), đồng bộ môi trường (`LacaSyncCommand`), kiểm soát đăng nhập, khử trùng SVG (`enshrined/svg-sanitize`), khôi phục kiểm tra nonce đăng nhập/đăng ký và loại bỏ DOM XSS trang cấu hình.

## 3.8 (10/11/2026)

- **Cập nhật theme lồng cấp & bảo mật kênh tải**: Sửa lỗi cập nhật cấu trúc lồng cấp `lacadev-client/theme`, sao lưu nguyên thư mục gốc khi nâng cấp, bổ sung ký số HMAC-SHA256 khi tải gói và gửi tracker log chuẩn JSON.
- **Nâng cấp trải nghiệm quản trị**: Đồng bộ cải tiến AI, tối ưu giao diện Laca Admin UX và chính sách CSP.

## 3.7 (09/11/2026)
- **Trang đăng nhập theo giờ**: Nền phong cảnh núi đồi nhiều lớp, rừng thông, mây trôi, lều và lửa trại; mặt trời/mặt trăng đi theo vòng cung theo múi giờ của site, có 4 tông màu bình minh / ngày / hoàng hôn / đêm.
- **Form đăng nhập đổi theo ngày/đêm**: Card kính sáng ban ngày, kính tối buổi tối (logo trắng), màu nhấn xanh rừng / vàng lửa trại; chữ đủ tương phản, card gọn hơn.
- **Câu chữ trang đăng nhập dịch qua file .po**: Không còn ghi cứng tiếng Việt/Anh trong JS; ô ghi đè trong Theme Options vẫn được ưu tiên.
- **Lưu ý cập nhật**: Nền mới chỉ hiện sau khi build lại theme con (`yarn build`); site chưa build vẫn giữ nền sao cũ.

## 3.6 (09/11/2026)
- **Dashboard mới**: Khối "Bảng điều khiển" ở đầu trang gồm số liệu (bài viết, trang, form liên hệ chưa đọc, bảo trì), Việc cần làm và Thao tác nhanh; bỏ banner Welcome, widget Site Health tiếng Anh và các ô trống "Drag boxes here".
- **Thanh lưu dính đáy**: Các trang cài đặt (Laca Admin, Laca Theme, Tối ưu hóa…) bỏ card "Actions" bên phải; nút Lưu và trạng thái tự lưu nằm ở thanh dưới cùng.
- **Laca Theme dùng tab dọc**: 10 tab hiện hết một lúc thay vì xuống 2 dòng.
- **Danh sách bài viết**: Gộp 3 cột SEO thành 1 (điểm + tình trạng tiêu đề/mô tả + nút "Sửa SEO" mở Quick Edit); bảng hết cuộn ngang.
- **Kiểm tra bảo mật**: Mục chưa đạt ghi kết quả thật lên trước, kèm tiêu chí và cách sửa; điểm ghi 0/n cho mục chưa đạt.
- **Gọn hơn**: Bỏ emoji ở tiêu đề trang và widget; hộp mô tả lặp tiêu đề rút thành 1 dòng.
- **Admin tiếng Việt mặc định**: User chưa tự chọn ngôn ngữ thấy admin tiếng Việt khi site có gói ngôn ngữ vi (không đổi ngôn ngữ frontend).

## 3.5 (09/11/2026)
- **Giao diện Laca Admin gọn hơn**: Dock gom còn 6 nhóm (không còn nhóm chỉ 1 mục), checklist phát hành thu gọn mặc định, thanh tab con có tiêu đề nhóm ở trên, trang Tối ưu hóa dùng nhãn tiếng Việt.
- **Màu trạng thái**: Đạt / cảnh báo / lỗi có màu riêng (xanh lá / cam / đỏ) thay vì cùng tông đen; vòng điểm kiểm tra bảo mật hiển thị đúng.
- **Sửa lỗi hiển thị**: Chân trang không còn bị dock che; bỏ cột Categories bị trùng và ẩn sẵn cột ít dùng ở danh sách bài viết; logo widget "Giới thiệu" và admin bar không còn bị vỡ.
- **Hướng dẫn**: Gộp "Hướng dẫn" vào menu "HD Sử dụng"; tài khoản Khách hàng mở được trang HD Sử dụng.

## 3.4 (07/11/2026)
- **Menu "Quản lý người dùng"**: Xác thực 2 bước (2FA) và Login Log (nhật ký đăng nhập thất bại) chuyển thành trang riêng trong nhóm Quản lý người dùng của Laca Admin. Login Log trước đây đã ghi log nhưng bị ẩn khỏi menu.
- **Menu "Super User" riêng**: Quản lý Super User tách khỏi trang Bảo mật thành menu độc lập. Link cũ tới tab 2FA/Super User tự chuyển sang trang mới.
- **Yêu cầu hỗ trợ**: Chỉ người dùng có quyền sửa bài viết mới thấy nút và widget gửi yêu cầu hỗ trợ.

## 3.3 (03/11/2026)
- **Trung tâm hỗ trợ khách hàng**: Widget dashboard và nút truy cập nhanh trên admin bar cho phép khách gửi yêu cầu hỗ trợ (lỗi, nội dung, tính năng...) có ký số HMAC-SHA256, đính kèm ảnh chụp màn hình từ Media Library và theo dõi trực tiếp trạng thái phản hồi từ kỹ thuật viên.
- **Báo cáo vận hành hàng tháng**: Tự động tổng hợp số liệu bài viết, trang mới, sự kiện bảo mật và dữ liệu hiệu suất Google Analytics 4 / Search Console định kỳ gửi về trung tâm điều hành.
- **Vai trò "Khách hàng" (`laca_client`)**: Bổ sung vai trò phân quyền an toàn cho khách tự quản lý nội dung (bài viết, trang, media, menu, form, SEO) và tự động ẩn các khu vực kỹ thuật nhạy cảm (plugins, themes, users, tools, cài đặt hệ thống).
- **Trang hướng dẫn sử dụng trực quan**: Tích hợp trang tài liệu ngắn gọn cho khách ngay trong menu quản trị.
- **Giám sát sao lưu & Cập nhật plugin**: Tự động nhận diện sao lưu của các plugin phổ biến (UpdraftPlus, All-in-One WP Migration, v.v.) và ghi nhận nhật ký cập nhật plugin trong heartbeat gửi về Hub.

## 3.2 (03/11/2026)
- **Bảo mật & Xác thực đa tầng**: Tách riêng 4 API key theo mục đích sử dụng (Tracker, Catalog, Remote, Portal) và hỗ trợ xác thực chữ ký số HMAC-SHA256 chống giả mạo, replay attack.
- **Kênh cập nhật an toàn**: Tải gói theme cập nhật qua endpoint bảo vệ tại trung tâm điều hành `lacadev.com` thay vì link công khai.
- **Chuẩn hoá kết nối**: Tối ưu hoá đường dẫn canonical REST API (`/wp-json/*`), tăng tính ổn định khi đồng bộ block và cập nhật từ xa.
- **Tương thích ngược**: Hỗ trợ chuyển tiếp mượt mà cho các site khách chưa nâng cấp key mới qua cơ chế Legacy Authentication.

## 3.1 (12/10/2026)
- Cập nhật cơ chế đồng bộ Block Gutenberg và ghi nhận hoạt động tự động.
- Nâng cấp giao diện quản trị Laca Admin Settings.
