# Hướng Dẫn Cài Đặt & Vận Hành Theme `lacadev-client` + Child Theme Lên Hosting

Tài liệu triển khai thực tế cho các website khách hàng sử dụng parent theme **`lacadev-client`** kết hợp child theme **`lacadev-client-child`**.
Các thông số, hằng số, REST route và cron hook được đối chiếu trực tiếp từ mã nguồn `lacadev-client`.

---

## 1. Yêu Cầu Hosting

- [ ] **PHP**: ≥ 8.2 (khuyên dùng **PHP 8.2** hoặc **8.3**).
- [ ] **PHP Extensions bắt buộc theo mã nguồn**:
  - `sodium` — bắt buộc cho xác thực chữ ký Ed25519 khi tự động cập nhật parent theme từ hub, mã hoá `WebhookVault` (Discord Hub), `GscCrypto`.
  - `curl` — kết nối hub (`LacaDevTrackerClient`), nhận cập nhật theme, gửi webhook Discord/Telegram/SePay/vận chuyển, gọi AI.
  - `mbstring` — xử lý chuỗi UTF-8 tiếng Việt (LacaSeo, Chatbot, ContentAudit).
  - `gd` hoặc `imagick` — xử lý ảnh, WebP, thumbnail.
  - `zip` (`ZipArchive`) — giải nén gói cập nhật parent theme và đồng bộ block.
  - `openssl`, `intl`, `mysqli` (hoặc `pdo_mysql`), `json`, `fileinfo`.
- [ ] **Database**: MariaDB ≥ 10.6 hoặc MySQL ≥ 8.0 (`utf8mb4`).
- [ ] **Giới hạn PHP tối thiểu**:
  - `memory_limit`: tối thiểu `256M` (khuyên dùng `512M` nếu có WooCommerce hoặc AI Translation).
  - `max_execution_time`: tối thiểu `120` giây.
  - `upload_max_filesize` & `post_max_size`: tối thiểu `64M`.
- [ ] **Web Server**: LiteSpeed Enterprise / OpenLiteSpeed (khuyên dùng) hoặc Nginx + PHP-FPM.
- [ ] **Zend OPcache**: Bắt buộc bật.
- [ ] **HTTPS**: Chứng chỉ SSL hợp lệ (TLS 1.2 / 1.3), ép chuyển hướng HTTP → HTTPS.

---

## 2. Quy Trình Cài Đặt Lần Đầu

### 2.1. Thứ tự chuẩn bị & Upload
- [ ] Cài WordPress sạch trên hosting, tạo database `utf8mb4_unicode_ci`.
- [ ] Chuẩn bị **Parent theme (`lacadev-client`)**:
  - Lấy bản phát hành chính thức từ hub (`lacadev-client-<ver>.zip`) hoặc build từ nguồn với `composer install --no-dev --optimize-autoloader`.
  - Upload vào `wp-content/themes/lacadev-client/`.
- [ ] Chuẩn bị **Child theme (`lacadev-client-child`)**:
  - Build production trước khi upload:
    ```bash
    cd app/public/wp-content/themes/lacadev-client-child
    yarn install --frozen-lockfile
    yarn build
    ```
  - Upload vào `wp-content/themes/lacadev-client-child/`.
- [ ] **KHÔNG upload** lên hosting: `node_modules/`, `vendor/` dev, `.git/`, `.DS_Store`, file backup cục bộ.
- [ ] Phân quyền file/thư mục chuẩn:
  - Thư mục: `755`, File: `644`, `wp-config.php`: `640` hoặc `600`.
  - `wp-content/uploads/` và `wp-content/themes/lacadev-client/` (nếu dùng auto-update trong wp-admin): user web có quyền ghi.

### 2.2. Kích hoạt & Cấu hình lần đầu trong wp-admin
- [ ] Vào **Giao diện → Giao diện** kích hoạt **Child Theme (`lacadev-client-child`)** (KHÔNG kích hoạt trực tiếp parent `lacadev-client` trừ khi site không có child).
- [ ] Vào **Cài đặt → Đường dẫn tĩnh (Permalinks)** chọn `/%postname%/` và bấm **Lưu thay đổi**.
- [ ] Vào **Laca Admin** cấu hình lần lượt:
  - **Cài đặt chung / Thương hiệu**: logo sáng/tối, màu thương hiệu, thông tin liên hệ.
  - **SMTP**: cấu hình gửi mail và gửi thử 1 email.
  - **Bảo mật → Trang đăng nhập**: bật `laca_enable_custom_login` và đặt `laca_login_slug` (ghi nhớ slug trước khi lưu).
  - **AI & API Key**: nhập key nếu site sử dụng dịch AI / Chatbot.
  - **Kết nối Hub (Tracker / Remote Update / Block Sync)**: dán URL hub (`https://lacadev.com`) và các Secret Key do hub cấp (xem Mục 10).

---

## 3. Cấu Hình `wp-config.php` Khuyến Nghị

Thêm khối sau vào `wp-config.php` (trước dòng `/* That's all, stop editing! Happy publishing. */`):

- [ ] Cấu hình chuẩn production:

```php
// 1. Tắt debug hiển thị ra frontend; chỉ ghi log khi cần
define('WP_DEBUG', false);
define('WP_DEBUG_LOG', true);
define('WP_DEBUG_DISPLAY', false);

// 2. Chặn chỉnh sửa file theme/plugin trực tiếp trong wp-admin
define('DISALLOW_FILE_EDIT', true);

// 3. Giới hạn revision và chu kỳ autosave
define('WP_POST_REVISIONS', 3);
define('AUTOSAVE_INTERVAL', 120);

// 4. Bộ nhớ cho PHP/WordPress (nâng lên 512M nếu chạy WooCommerce)
define('WP_MEMORY_LIMIT', '256M');
define('WP_MAX_MEMORY_LIMIT', '512M');

// 5. Tắt WP-Cron giả (chuyển sang System Cron thật ở Mục 4)
define('DISABLE_WP_CRON', true);

// 6. Ép HTTPS cho trang đăng nhập và quản trị
define('FORCE_SSL_ADMIN', true);

// 7. Bật khi sử dụng LiteSpeed Cache / Redis Object Cache
// define('WP_CACHE', true);
```

### Các hằng số riêng mà `lacadev-client` đọc từ `wp-config.php`

| Hằng số | Kiểu | Chức năng |
| --- | --- | --- |
| `LACA_CRYPTO_KEY` | `string` | Khoá mã hoá cố định cho `WebhookVault` / `GscCrypto`. |
| `LACA_SHOP_DISABLED` | `bool` | Đặt `true` để tắt hoàn toàn `ShopModule` kể cả khi WooCommerce đang kích hoạt. |
| `LACA_SHOP_NAMING` | `string` | Tuỳ biến nhãn/tên gọi module Shop (nếu dùng). |
| `LACA_GITHUB_REPO` | `string` | Tên repo GitHub `owner/repo` để gắn link workflow kéo thay đổi trong cảnh báo FIM. |
| `LACA_PROD_URL` | `string` | URL production chuẩn dùng cho công cụ đồng bộ prod ↔ local. |
| `LACA_TRACKER_ALLOW_LOCAL` | `bool` | Cho phép Tracker Client gửi dữ liệu về hub khi test trên môi trường local (không cần đặt trên prod). |
| `LACA_TM_DISABLE` | `bool` | Đặt `true` để tắt khẩn cấp Traffic Monitor. |
| `LACA_SECURITY_BYPASS` | `bool` | Đặt `true` để tạm gỡ các lớp chặn bảo mật của theme khi cứu hộ (gỡ ngay sau khi xử lý xong). |
| `LACA_SEO_FORCE_FRONTEND` | `bool` | Ép LacaSeo xuất meta frontend khi có plugin SEO khác. |

> **Lưu ý:** **KHÔNG** tự khai báo `LACA_CSP_NONCE` trong `wp-config.php` — theme tự sinh nonce ngẫu nhiên cho từng request trong `SecurityHeaders.php` (đặt cố định sẽ làm lộ/đoán được CSP nonce). Tương tự, `LACADEV_HUB_SCHEMA_VERSION` do theme tự quản lý nội bộ, không cần khai báo trong `wp-config.php`.

---

## 4. Cron Thật (System Cron)

- [ ] Sau khi đặt `define('DISABLE_WP_CRON', true);`, tạo Cron Job trên cPanel / DirectAdmin / crontab Linux chạy mỗi 5 phút:

```bash
# Cách 1: gọi qua HTTP
*/5 * * * * wget -q -O - "https://domain-khach.com/wp-cron.php?doing_wp_cron" >/dev/null 2>&1

# Cách 2: gọi trực tiếp PHP CLI
*/5 * * * * /usr/local/bin/php /home/<user>/public_html/wp-cron.php >/dev/null 2>&1
```

### Bảng toàn bộ Cron Hook `lacadev-client` đăng ký

| Cron Hook | Tần suất mặc định | Chức năng |
| --- | --- | --- |
| `laca_flush_view_counts` | `five_minutes` (sẽ chuyển `hourly` từ 3.10.3) | Xả bộ đệm lượt xem bài viết vào `_gm_view_count`. |
| `laca_tracker_hourly_scan` | `hourly` | Quét thay đổi plugin/theme/core gửi nhật ký về hub (`LacaDevTrackerClient`). |
| `laca_tracker_daily_digest` | `daily` | Gửi báo cáo bảo trì tổng hợp hàng ngày về hub. |
| `laca_tracker_heartbeat` | `twicedaily` | Gửi tín hiệu sống (heartbeat) + phiên bản về hub. |
| `laca_discord_hub_fim_scan` | `laca_dh_15min` (từ 3.10.3: `hourly`, filter `laca_fim_scan_schedule`) | Quét toàn vẹn file code (FIM) khi bật Discord Hub; từ 3.10.3 quét cả `vendor/` trong `CODE_DIRS`, luôn quét file thực thi ở mọi cấp trong `wp-content/uploads/` và tự chuyển tiếp baseline 1 lần (`Scope::SCOPE_VERSION = 2`). |
| `laca_discord_hub_update_check` | `twicedaily` | Kiểm tra bản cập nhật gửi về Discord Hub. |
| `laca_discord_hub_flush` | Theo hàng đợi | Xả hàng đợi thông báo Discord Hub. |
| `laca_cf_purge_submissions` | `daily` | Dọn lịch sử Form liên hệ quá hạn. |
| `laca_chatbot_log_purge` | `daily` | Dọn log hội thoại Frontend Chatbot quá hạn. |
| `laca_tm_digest` | `hourly` | Tổng hợp thống kê Traffic Monitor. |
| `laca_tm_daily_cleanup` | `daily` | Dọn dữ liệu log cũ của Traffic Monitor. |
| `laca_tm_rdap_scan` | Định kỳ (khi bật) | Tra cứu ASN/mạng cho IP nghi vấn. |
| `lacadev_weekly_deep_audit` | `weekly_midnight` | Quét kiểm tra chất lượng nội dung toàn site. |
| `laca_db_cleaner_scheduled` | Theo lịch cấu hình | Dọn rác database nếu bật lịch trong Database Cleaner. |
| `laca_release_checklist_dns` | Single event (khi bấm kiểm tra) | Kiểm tra bản ghi DNS (SPF/DKIM/DMARC) nền cho Laca Admin → Checklist phát hành (`ReleaseChecklist::DNS_HOOK`). |
| `laca_post_audio_generate_event` | Single event (sau khi lưu bài) | Xếp hàng tạo file audio đọc bài viết TTS (`PostAudioManager`). |
| `laca_post_audio_poll_event` | Single event (lặp lại mỗi 15–60s tới khi xong) | Kiểm tra tiến trình render audio TTS cho đến khi hoàn tất (`PostAudioManager`). |

---

## 5. Page Cache (LiteSpeed Cache / Nginx FastCGI)

Theme đã sẵn sàng cho Full-Page Cache:
- Request xem trang bài viết **0 lần ghi DB**, đếm view qua beacon `POST /wp-json/laca/v1/view`, làm tươi nonce khi tương tác form qua `GET /wp-json/laca/v1/nonce` (`FreshNonceHandler`).
- `CacheCompat::setCacheHeaders()` tự gửi `nocache_headers()` + `litespeed_control_set_nocache` cho user đăng nhập, preview, trang đăng nhập tuỳ biến (`laca_login_slug`), và các trang WooCommerce/Shop động (`is_cart()`, `is_checkout()`, `is_account_page()`).
- `CacheCompat::purgeAll()` tự chạy sau deploy (`DeployReceiver::finish()`) và khi lưu Theme Options / Laca Admin.

### Cấu hình từng bước trong plugin LiteSpeed Cache (khuyên dùng)
- [ ] **Cache → Cache**: Enable Cache **ON**, Cache Logged-in Users **OFF**, Cache REST API **OFF**.
- [ ] **Cache → TTL**: Default Public Cache TTL **`86400`** (1 ngày), Default Front Page TTL **`3600`** (1 giờ).
- [ ] **Cache → Purge**: Purge All On Upgrade **ON**, giữ Auto Purge mặc định.
- [ ] **Cache → Excludes**:
  - **Do Not Cache URIs**: `/wp-json/`, `/wp-admin/`, `/wp-login.php`, `/<laca_login_slug>`, và nếu có WooCommerce: `/gio-hang`, `/cart`, `/thanh-toan`, `/checkout`, `/tai-khoan`, `/my-account`.
  - **Do Not Cache Query Strings**: `preview`, `lacadev_no_critical`
  - **Do Not Cache Cookies**: `wordpress_logged_in_`, `wp-postpass_`, `comment_author_`, `wordpress_no_cache`, và nếu có WooCommerce: `woocommerce_cart_hash`, `woocommerce_items_in_cart`, `wp_woocommerce_session_`.
- [ ] **Cache → ESI**: **OFF**.
- [ ] **Page Optimization**: tắt CSS/JS Minify, Combine và Load JS Deferred của plugin (tránh xung đột với Webpack build & WOFF2 của theme).
- [ ] **Image Optimization**: tắt WebP Replacement của plugin nếu đã dùng tính năng WebP của theme.
- [ ] **Lưu ý về `TrafficTracker`**: khi bật Page Cache, lượt truy cập HIT cache không đi qua PHP `init` nên `TrafficTracker` chỉ ghi nhận request động/MISS.
- [ ] **Kiểm tra sau khi bật**: `curl -sI https://domain-khach.com/ | grep -i x-litespeed-cache` — lần 2 phải trả `x-litespeed-cache: hit`.

---

## 6. Object Cache (Redis / LSMCD)

- [ ] Bật **Redis** (hoặc **LSMCD** trên LiteSpeed) và kết nối qua plugin Object Cache.
- [ ] Lợi ích trực tiếp:
  - `PostViewTracker` đếm view & chống trùng trong RAM thay vì tạo hàng nghìn dòng trong `wp_options`.
  - Giảm đáng kể truy vấn options/transients/meta, đặc biệt quan trọng trên site có **WooCommerce** hoặc đa ngôn ngữ (Polylang).

---

## 7. OPcache & PHP-FPM

- [ ] Cấu hình khuyến nghị trong `php.ini` / `10-opcache.ini`:

```ini
opcache.enable=1
opcache.enable_cli=0
opcache.memory_consumption=256
opcache.interned_strings_buffer=16
opcache.max_accelerated_files=20000
opcache.validate_timestamps=1
opcache.revalidate_freq=60
opcache.save_comments=1
```

- [ ] **Bắt buộc `opcache.save_comments=1`** cho Carbon Fields.
- [ ] Khi deploy FTP hoặc chạy auto-update parent theme, giữ `validate_timestamps=1` (hoặc reset OPcache sau khi cập nhật).

---

## 8. Tối Ưu Server & `.htaccess` Mẫu (LiteSpeed / Apache)

- [ ] Bật **HTTP/2** (và **HTTP/3 / QUIC** nếu có).
- [ ] Bật nén **Brotli** / **Gzip** cho HTML, CSS, JS, JSON, SVG, font TTF/WOFF2.
- [ ] Khối `.htaccess` mẫu cho cache tài nguyên tĩnh (tham khảo, đặt ngoài khối `# BEGIN WordPress`):

```apache
<IfModule mod_expires.c>
    ExpiresActive On
    ExpiresByType text/css "access plus 1 year"
    ExpiresByType application/javascript "access plus 1 year"
    ExpiresByType font/ttf "access plus 1 year"
    ExpiresByType font/woff2 "access plus 1 year"
    ExpiresByType image/webp "access plus 1 year"
    ExpiresByType image/avif "access plus 1 year"
    ExpiresByType image/svg+xml "access plus 1 year"
    ExpiresByType image/png "access plus 1 year"
    ExpiresByType image/jpeg "access plus 1 year"
</IfModule>
```

---

## 9. Bảo Mật Hosting

Tham khảo chi tiết tại [`SECURITY-HARDENING-GUIDE.md`](./SECURITY-HARDENING-GUIDE.md):

- [ ] Tắt **XML-RPC** ở tầng server/WAF (`<Files xmlrpc.php> Require all denied </Files>`).
- [ ] Chặn thực thi PHP trong `wp-content/uploads/`:
  ```apache
  <FilesMatch "\.(php|phtml|phar|php[3-8]|inc|sh|cgi|pl|py)$">
      Require all denied
  </FilesMatch>
  ```
- [ ] Bật **Trang đăng nhập ẩn** (`laca_enable_custom_login`) và **Rate-limit đăng nhập** trong Laca Security.
- [ ] Không cấp quyền ghi cho user web lên `wp-config.php`.

---

## 10. Cấu Hình Riêng Cho Site Khách (`lacadev-client` + Child)

- [ ] **Kết nối về Hub (`lacadev.com`)**:
  - Vào **Laca Admin** nhập URL Hub (`https://lacadev.com`), **Tracker Secret Key**, **Block Sync Secret Key** (nếu dùng đồng bộ block từ hub).
  - Kiểm tra kết nối qua nút test hoặc `wp laca-theme status`.
- [ ] **Cập nhật Parent Theme tự động có chữ ký Ed25519**:
  - Parent `lacadev-client` tự kiểm tra bản mới tại `https://lacadev.com/wp-json/laca/v1/theme-package/lacadev-client` và xác thực chữ ký Ed25519 bằng PHP extension `sodium` trước khi giải nén.
  - Đảm bảo hosting cho phép outbound HTTPS tới `lacadev.com` và thư mục `wp-content/themes/lacadev-client/` có quyền ghi.
- [ ] **Build Child Theme & Critical CSS**:
  - Mọi tuỳ biến giao diện riêng của khách chỉ viết trong `lacadev-client-child`.
  - Khi đổi CSS/JS ở child: chạy `yarn build` trong `lacadev-client-child`.
  - Khi đổi Header/Hero ở child: bật site local/staging chạy ổn định rồi chạy `yarn critical` trong `lacadev-client-child` để sinh lại `dist/critical/*.css` trước khi deploy.
- [ ] **WooCommerce / Shop (`ShopModule`)**:
  - `ShopModule` tự động kích hoạt khi plugin **WooCommerce** đang bật, và tự tắt hoàn toàn (không đăng ký hook/route) khi site không cài WooCommerce.
  - Nếu cần tắt `ShopModule` dù có WooCommerce: thêm `define('LACA_SHOP_DISABLED', true);` vào `wp-config.php`.
  - Nếu dùng SePay / Webhook vận chuyển: đảm bảo không chặn POST tới `/wp-json/laca/v1/...` ở tường lửa WAF/Cloudflare.

---

## 11. Kiểm Tra Sau Cài Đặt

- [ ] **Kiểm tra HTTP status, Cache header & TTFB**:
  ```bash
  curl -sI -w "TTFB: %{time_starttransfer}s | Total: %{time_total}s\n" https://domain-khach.com/ | grep -iE "HTTP/|cache|litespeed|TTFB"
  ```
  - Mục tiêu: `HTTP/2 200`, `x-litespeed-cache: hit`, **TTFB < 0.2s**.
- [ ] **Kiểm tra trạng thái theme & Cron (nếu có SSH + WP-CLI)**:
  ```bash
  wp theme list
  wp laca-theme status
  wp cron event list --fields=hook,recurrence,next_run_relative
  ```
- [ ] **Kiểm tra trong wp-admin**:
  - **Công cụ → Tình trạng website (Site Health)**: không có lỗi nghiêm trọng.
  - **Laca Admin → Checklist phát hành**: hoàn tất toàn bộ mục ưu tiên cao trước khi bàn giao khách.
  - Kiểm tra trang chủ, bài viết, trang liên hệ, giỏ hàng/thanh toán (nếu có Shop): 0 lỗi console, gửi form thử thành công.

### Bảng lỗi thường gặp & cách xử lý

| Triệu chứng | Nguyên nhân phổ biến | Cách khắc phục |
| --- | --- | --- |
| Auto-update parent báo lỗi xác thực chữ ký | Thiếu PHP extension `sodium` hoặc file zip bị hỏng | Bật extension `sodium`, kiểm tra kết nối HTTPS tới `lacadev.com`. |
| Giỏ hàng / Thanh toán hiện sai dữ liệu người khác | Page Cache lưu nhầm trang WooCommerce | Loại trừ `/cart`, `/checkout`, `/my-account` và cookie `woocommerce_*` khỏi cache (Mục 5). |
| Form liên hệ lỗi Nonce | Page Cache lưu HTML > 12h hoặc cache `/wp-json/laca/v1/nonce` | Loại trừ `/wp-json/laca/v1/` khỏi cache, đặt TTL < 12h. |
| Giao diện child bị vỡ sau cập nhật | Chưa chạy `yarn build` trong child hoặc chưa purge cache | Chạy `yarn build` ở child, upload `dist/`, Purge All Cache. |
| Carbon Fields trắng / mất field | `opcache.save_comments=0` | Đặt `opcache.save_comments=1` trong `php.ini`. |

---

## 12. Bảo Trì Định Kỳ

- [ ] **Hàng tuần**:
  - Kiểm tra thông báo cập nhật parent `lacadev-client` và plugin; kiểm tra **Email Log / Login Log**.
  - Kiểm tra log PHP (`error.log`) không phát sinh Fatal/Warning mới.
- [ ] **Hàng tháng**:
  - Xác nhận bản backup tự động (DB + `uploads/`) hoạt động.
  - Cập nhật WordPress core, WooCommerce (nếu có) và các plugin sau khi kiểm tra tương thích.
  - Dọn media rác / kiểm tra dung lượng đĩa và trạng thái Traffic Monitor.
