# Hướng dẫn vận hành Production — Gia phả họ Hà

Tài liệu danh mục bắt buộc cần thiết lập khi đưa trang Gia phả họ Hà lên máy chủ chạy thật (production).

## 1. BẮT BUỘC TRÊN NGINX: Chặn truy cập trực tiếp thư mục riêng tư

> **QUAN TRỌNG (việc quản trị máy chủ phải tự làm):** Apache đã có `.htaccess` (`Require all denied`), nhưng **Nginx không đọc `.htaccess`**. Nếu thiếu khối cấu hình dưới đây, người lạ có thể tải trực tiếp ảnh riêng tư (hoặc bản sao lưu fallback) theo URL trong `wp-content/uploads/giapha-private/`.

Thêm ngay khối sau vào block `server { ... }` của Nginx rồi reload (`nginx -t && systemctl reload nginx`):

```nginx
location ^~ /wp-content/uploads/giapha-private/ {
    deny all;
    return 404;
}
```

Sau khi reload, kiểm tra:
```bash
curl -I https://<ten-mien>/wp-content/uploads/giapha-private/index.php
```
Phải trả về `HTTP/2 404` (hoặc `403`). Hệ thống cũng có kiểm tra tự động trong trang **Sao lưu & Phục hồi**, trang **Chờ duyệt** và endpoint `/wp-json/giapha/v1/health` (`"private_dir_exposed": false` là đạt).

## 2. Sao lưu tự động & Sao lưu cấp Hosting (DB + Tệp riêng tư)
- **Sao lưu ứng dụng tự động**: Cron hằng ngày lúc `02:00` (giờ VN) nén toàn bộ JSON gia phả vào thư mục **ngoài web root** `../giapha-backups/` (kèm hậu tố ngẫu nhiên 24 ký tự `gp-YYYYMMDD-HHMM-<random24>.zip`; chỉ rơi về `wp-content/uploads/giapha-private/backups/` nếu hosting khoá quyền ghi ngoài web root). Giữ 14 bản gần nhất + bản đầu mỗi tháng trong 12 tháng.
- **Sao lưu cấp hosting bắt buộc gồm cả hai**:
  1. Toàn bộ cơ sở dữ liệu WordPress, đặc biệt các bảng `wp_gp_*` (`wp_gp_persons`, `wp_gp_person_private`, `wp_gp_relationships`, `wp_gp_events`, `wp_gp_gallery`, `wp_gp_gallery_albums`, `wp_gp_gallery_persons`, `wp_gp_submissions`, `wp_gp_audit_log`, `wp_gp_subscribers`).
  2. Toàn bộ thư mục `wp-content/uploads/giapha-private/` và thư mục `../giapha-backups/` ngoài web root.

## 3. Bảo mật tài khoản quản trị & duyệt thành viên
- **Xác thực 2 lớp (2FA)**: Vào **Laca Admin → Bảo mật → Đăng nhập**, bật **Xác thực 2 lớp (2FA)** bắt buộc cho tài khoản Quản trị viên (`administrator`).
- **Tài khoản mới phải được duyệt**: Giữ cơ chế `AccountStatus` + `ApprovalService` (tài khoản đăng ký mới luôn ở trạng thái `pending` cho tới khi quản trị viên bấm duyệt).
- **Google reCAPTCHA v3**:
  1. Đăng ký khoá v3 tại `https://www.google.com/recaptcha/admin/create` cho tên miền chạy thật.
  2. Vào **Laca Admin → Google reCAPTCHA**, dán `Site Key`, `Secret Key`, đặt ngưỡng điểm `0.5`, bật cho Đăng nhập, Đăng ký và Form liên hệ.
  3. Toàn bộ biểu mẫu khách của gia phả (đóng góp thành viên, đề xuất sửa, tải ảnh, đăng ký nhắc giỗ) sẽ tự động kích hoạt xác thực reCAPTCHA v3 cùng honeypot, kiểm tra thời gian điền form và giới hạn tần suất.

## 4. Cron thật trên máy chủ (System Cron)
WP-Cron mặc định chỉ chạy khi có lượt truy cập, dễ trễ giờ gửi nhắc giỗ (`06:00`) hoặc sao lưu (`02:00`). Khuyến nghị:
1. Thêm vào `wp-config.php`:
   ```php
   define('DISABLE_WP_CRON', true);
   ```
2. Thêm vào `crontab` của user chạy web/PHP (chạy mỗi 5 phút):
   ```cron
   */5 * * * * cd /path/to/wordpress && /usr/bin/wp cron event run --due-now >/dev/null 2>&1
   ```
3. Kiểm tra danh sách lịch định kỳ của gia phả:
   ```bash
   wp cron event list | grep giapha
   ```
   Phải có đủ 5 lịch: `giapha_cron_auto_backup`, `giapha_cron_prune_audit`, `giapha_cron_expire_submissions`, `giapha_cron_prune_pending_gallery`, `giapha_cron_anniversary_reminders`.

## 5. Gỡ dữ liệu mẫu trước khi nhập gia phả thật
- Chạy kiểm tra trước (không ghi DB):
  ```bash
  wp giapha demo remove --yes --chi-gia-pha --dry-run
  ```
- Gỡ riêng dữ liệu gia phả mẫu (giữ nguyên trang, menu, bài viết, Theme Options):
  ```bash
  wp giapha demo remove --yes --chi-gia-pha
  ```
- Xem thêm chi tiết trong `app/src/GiaPha/Demo/README.md`.

## 6. Giám sát sống (Uptime Monitoring)
- Endpoint kiểm tra sống công khai (không cache, không lộ dữ liệu nhạy cảm):
  ```text
  GET https://<ten-mien>/wp-json/giapha/v1/health
  ```
- Kết quả bình thường: `HTTP 200` với JSON `{"ok":true,"db":true,"private_dir_exposed":false,"version":"1.2.0","time":"..."}`. Khi lỗi kết nối DB trả `HTTP 503`.
- Gắn URL này vào **UptimeRobot** hoặc **BetterStack** (chu kỳ kiểm tra 5 phút, kiểm từ khoá `"ok":true`) để nhận cảnh báo ngay khi trang hoặc cơ sở dữ liệu gặp sự cố.
