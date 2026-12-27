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
Phải trả về `HTTP/2 404` (hoặc `403`). Hệ thống cũng có kiểm tra tự động trong trang **Sao lưu & Phục hồi**, trang **Chờ duyệt** và endpoint `/wp-json/giapha/v1/health` khi gọi bằng tài khoản quản trị `giapha_manage` (`"private_dir_exposed": false` là đạt; khách chưa đăng nhập không thấy cờ này).

## 2. Sao lưu tự động & Sao lưu cấp Hosting (DB + Tệp riêng tư)
- **Sao lưu ứng dụng tự động**: Cron hằng ngày lúc `02:00` (giờ VN) nén toàn bộ JSON gia phả vào thư mục **ngoài web root** `../giapha-backups/` (kèm hậu tố ngẫu nhiên 24 ký tự `gp-YYYYMMDD-HHMM-<random24>.zip`; chỉ rơi về `wp-content/uploads/giapha-private/backups/` nếu hosting khoá quyền ghi ngoài web root). Giữ 14 bản gần nhất + bản đầu mỗi tháng trong 12 tháng.
- **Sao lưu cấp hosting bắt buộc gồm cả hai**:
  1. Toàn bộ cơ sở dữ liệu WordPress, đặc biệt các bảng `wp_gp_*` (`wp_gp_persons`, `wp_gp_person_private`, `wp_gp_relationships`, `wp_gp_events`, `wp_gp_gallery`, `wp_gp_gallery_albums`, `wp_gp_gallery_persons`, `wp_gp_submissions`, `wp_gp_audit_log`, `wp_gp_subscribers`, `wp_gp_documents`, `wp_gp_document_pages`, `wp_gp_person_sources`, `wp_gp_branches`, `wp_gp_branch_managers`).
  2. Toàn bộ thư mục `wp-content/uploads/giapha-private/` (gồm ảnh riêng tư và trang tư liệu nội bộ `documents-private/`), `wp-content/uploads/giapha-media/` (gồm trang tư liệu công khai `documents/`) và thư mục `../giapha-backups/` ngoài web root.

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
   Phải có đủ 6 lịch: `giapha_cron_auto_backup`, `giapha_cron_prune_audit`, `giapha_cron_expire_submissions`, `giapha_cron_prune_pending_gallery`, `giapha_cron_anniversary_reminders`, `giapha_cron_dvhc_sync`.

## 5. Dữ liệu thật & cảnh báo về dữ liệu mẫu
- **Lưu ý quan trọng:** Trang đã được nhập **gia phả thật họ Hà** (từ bản gia phả giấy 1986, bắt đầu từ Đời thứ 11; tệp nguồn lưu ngoài web root tại `.ai-workflow/data/ha-gia-phai-hanh.json`, không đặt trong thư mục theme có thể tải trực tiếp qua HTTP) và đã gỡ bỏ `giapha_demo_manifest`. **KHÔNG chạy** `wp giapha demo seed` hoặc `wp giapha demo remove` trên trang này.
- Xem thêm quy trình quản lý dữ liệu mẫu (chỉ dùng cho môi trường thử nghiệm mới) tại `app/src/GiaPha/Demo/README.md`.

## 6. Giám sát sống (Uptime Monitoring)
- Endpoint kiểm tra sống công khai (không cache, không lộ dữ liệu nhạy cảm):
  ```text
  GET https://<ten-mien>/wp-json/giapha/v1/health
  ```
- Kết quả bình thường cho khách / dịch vụ giám sát: `HTTP 200` với JSON `{"ok":true,"db":true,"time":"..."}` (khi đăng nhập bằng tài khoản quản trị `giapha_manage`, phản hồi mới bổ sung thêm `private_dir_exposed` và `version`). Khi lỗi kết nối DB trả `HTTP 503`.
- Gắn URL này vào **UptimeRobot** hoặc **BetterStack** (chu kỳ kiểm tra 5 phút, kiểm từ khoá `"ok":true`) để nhận cảnh báo ngay khi trang hoặc cơ sở dữ liệu gặp sự cố.

## 7. Quản trị Tư liệu gốc & ghi nguồn (`/gia-pha/tu-lieu`)
- **Tạo tài liệu**: Đăng nhập bằng tài khoản quản trị (`giapha_manage`), mở **Tư liệu gốc → Thêm tư liệu mới**, chọn loại (`Sổ gia phả`, `Tờ tấu`, `Sắc phong`, `Văn bia`, `Tư liệu khác`) và quyền xem:
  - `Công khai`: mọi khách đều xem được, ảnh nén lưu ở `wp-content/uploads/giapha-media/documents/`.
  - `Chỉ thành viên đăng nhập` (`members`): ảnh lưu ở `wp-content/uploads/giapha-private/documents-private/` và chỉ phục vụ qua URL ký tạm thời (`signUrl`) khi đã đăng nhập có `giapha_view`.
- **Tải ảnh trang**: Chọn nhiều ảnh cùng lúc định dạng **JPG, PNG hoặc WebP** (không tải tệp PDF — máy chủ không phụ thuộc Ghostscript). Ảnh được tối ưu WebP, xoá EXIF, giữ cạnh dài tối đa `2400px` để phóng to đọc rõ chữ kèm thumbnail `360px`.
- **Biên mục & dẫn nguồn**: Trong trình xem, có thể sửa số trang in trên sổ (`page_label`), gõ phần **Chép lại nội dung**, kéo thả đổi thứ tự trang, chọn ảnh bìa, và bấm **Gắn người** để liên kết nhiều thành viên với trang đó. Khi mở trang chi tiết thành viên và bấm dòng nguồn, trình xem sẽ mở thẳng đúng trang qua URL chia sẻ `?trang=<số_trang>`.

## 8. Tạo Chi họ & phân công Trưởng chi (`/gia-pha/chi-ho`)
- **Tạo chi họ**: Vào **Chi họ → Thêm chi mới**, nhập tên chi (ví dụ: *Chi ông Hà Văn Hanh*), chọn **Người khởi chi** và chi cha (nếu là nhánh con). Thành viên thuộc chi được hệ thống tự động suy diễn từ người khởi chi xuống mọi hậu duệ (`biological_child`/`adopted_child`) cùng vợ/chồng của họ; khi chi lồng nhau, chi có người khởi chi gần nhất được ưu tiên.
- **Gán trưởng chi**: Bấm **Gán trưởng chi** và tick chọn một hoặc nhiều tài khoản thành viên đã được duyệt (`giapha_member` trạng thái `active`, không cần tạo role WordPress mới).
- **Phạm vi quyền trưởng chi** (ép buộc ở phía máy chủ REST API):
  - Được sửa trực tiếp, thêm con/vợ/chồng/anh chị em, gắn nguồn tư liệu và duyệt/từ chối đóng góp thuộc chi mình (và các nhánh con bên trong).
  - Bị chặn (`403`) khi sửa người ngoài chi, thêm cha/mẹ phía trên người khởi chi, hoặc xoá người khởi chi; các trường riêng tư (SĐT, nghề nghiệp, nơi ở) vẫn chỉ dành cho quản trị chung (`giapha_manage`).
  - Xoá chi chỉ gỡ cấu trúc chi và phân công trưởng chi, **không** xoá thành viên gia phả.

## 9. Mừng thọ & Cron nhắc mừng thọ tự động (`/gia-pha/mung-tho`)
- **Cấu hình mốc tuổi âm**: Vào **Sao lưu & Phục hồi → Cài đặt** để điều chỉnh:
  - `Kiểm tra còn sống từ đời` (mặc định `13` — dùng cho bảng **Thông tin còn thiếu** `/gia-pha/con-thieu`).
  - `Mốc mừng thọ (tuổi âm)` (mặc định `70, 80, 90, 100`).
  - `Ngưỡng các cụ cao niên` (mặc định `70`).
- **Lịch gửi nhắc tự động**: Chạy chung trong cron hằng ngày `giapha_cron_anniversary_reminders` (lúc `06:00` giờ VN — đã thiết lập ở mục 4):
  1. **Ngày 1 tháng Chạp âm lịch hằng năm (01/12 ÂL)**: gửi một email tổng hợp danh sách tất cả các cụ tròn mốc mừng thọ trong năm âm lịch sắp tới.
  2. **Trước ngày sinh âm lịch 7 ngày**: với các cụ tròn mốc có ghi đầy đủ ngày/tháng sinh dương lịch (quy đổi sang âm lịch), hệ thống gửi thêm lời nhắc trước 7 ngày.
  3. **Chống gửi trùng & huỷ nhận tin**: Mọi lượt gửi được ghi khoá vào option `giapha_longevity_sent_keys` (theo năm âm lịch / từng cụ) nên chạy lại cron không bao giờ gửi trùng. Người nhận là các email đã xác nhận có bật `Nhắc mừng thọ` (`notify_longevity = 1`, kèm link huỷ nhận tin trong email) cùng các quản trị viên `giapha_manage` đang hoạt động.

## 10. Danh mục Đơn vị hành chính cũ/mới (ĐVHC) & đồng bộ tự động
- **Nguồn dữ liệu & giấy phép:**
  1. **Danh mục ĐVHC 63 tỉnh/3 cấp (v1) và 34 tỉnh/2 cấp sau 1/7/2025 (v2)**: từ [provinces.open-api.vn](https://provinces.open-api.vn) (API công khai không cần khoá, dự án `hongquan/vn-open-api-provinces` / `vietnam-provinces` mã nguồn GPL-3.0-or-later, dữ liệu gốc Cục Thống kê `danhmuchanhchinh.nso.gov.vn`, mã số chuẩn Tổng cục Thống kê).
  2. **Bảng chuyển đổi xã cũ → xã mới 2025 (gồm cả xã bị tách)**: từ `tranngocminhhieu/vietnamadminunits` (`data/processed/convert_legacy_2025_with_location_and_default_ward.csv`), giấy phép **MIT License**.
  - Bản gói sẵn lưu tại `resources/data/dvhc/` (file JSON tách theo tỉnh) để site luôn hoạt động kể cả khi mất kết nối API ngoài.
- **Đồng bộ hằng tháng phía máy chủ (`DvhcSyncService`):**
  - Chạy qua WP-Cron `giapha_cron_dvhc_sync` (chu kỳ mỗi tháng lúc `04:00` giờ VN) hoặc bấm **Cập nhật danh mục địa chỉ ngay** trong **Sao lưu & Phục hồi → Danh mục địa chỉ hành chính** (chỉ `giapha_manage`).
  - Máy chủ gọi `wp_remote_get` (timeout 10 giây) tới `provinces.open-api.vn/api/v1/?depth=3` và `/api/v2/?depth=2` — chỉ tải danh mục công khai, **không gửi địa chỉ thành viên ra ngoài**; trình duyệt không gọi API bên thứ 3.
  - Kết quả hợp lệ (đủ 34 tỉnh mới, 63 tỉnh cũ, lệch số xã ≤ 5% so với bản đang dùng, không rỗng) được ghi hoán đổi nguyên tử vào `wp-content/uploads/giapha-dvhc/` (nằm ngoài thư mục theme nên không mất khi cập nhật theme). Nếu API lỗi/timeout/sai số lượng thì **giữ nguyên bản cũ** và ghi thông báo lỗi gần nhất trong trang cài đặt.
- **Cách cập nhật tay (khi cần):**
  - Qua giao diện: đăng nhập quản trị → **Sao lưu & Phục hồi → Danh mục địa chỉ hành chính → Cập nhật danh mục địa chỉ ngay**.
  - Qua WP-CLI: `wp eval '\App\GiaPha\Services\DvhcSyncService::syncNow();'`.
- **Quyền riêng tư:** Toàn bộ endpoint `/wp-json/giapha/v1/dvhc/*` và 3 cột `residence_street`, `residence_old_ward_code`, `residence_new_ward_code` (trong bảng `wp_gp_person_private`) chỉ dành cho `giapha_manage`, không bao giờ lộ ra cho khách, thành viên thường hoặc trưởng chi.
