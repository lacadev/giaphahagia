# Quy trình gỡ dữ liệu mẫu khi đưa Gia phả lên production

> **CẢNH BÁO:** Trang này đã chuyển sang **dữ liệu gia phả thật họ Hà** (GP-09, tệp nguồn đặt ngoài web root tại `.ai-workflow/data/ha-gia-phai-hanh.json`) và đã xoá option `giapha_demo_manifest`. **KHÔNG chạy `wp giapha demo seed` hay `wp giapha demo remove` trên site đã có dữ liệu thật.**

Bộ dữ liệu mẫu được theo dõi qua option `giapha_demo_manifest`, nhờ đó có thể gỡ **riêng phần dữ liệu gia phả mẫu** mà vẫn giữ nguyên bố cục trang công khai, bài viết, menu và Theme Options đã tinh chỉnh.

## 1. Sao lưu trước khi thao tác
Luôn xuất bản sao lưu cơ sở dữ liệu (và thư mục `wp-content/uploads/giapha-media/` nếu đã có ảnh thật):

```bash
wp db export backup-truoc-khi-go-mau.sql
```

## 2. Chạy thử (`--dry-run`) để xem trước danh sách sẽ gỡ
Lệnh chạy thử **không ghi cơ sở dữ liệu** và **không xoá tệp**:

```bash
# Xem trước phạm vi chỉ gỡ dữ liệu gia phả mẫu (khuyên dùng)
wp giapha demo remove --yes --chi-gia-pha --dry-run

# Xem trước phạm vi gỡ toàn bộ dữ liệu mẫu (gồm cả trang, bài, menu, Theme Options)
wp giapha demo remove --yes --dry-run
```

## 3. Gỡ riêng dữ liệu gia phả mẫu
Sau khi kiểm tra số liệu chạy thử khớp kỳ vọng, chạy một trong hai cách:

- **WP-CLI:**
  ```bash
  wp giapha demo remove --yes --chi-gia-pha
  ```
- **Giao diện quản trị WordPress:**
  Mở **Công cụ → Dữ liệu mẫu Gia phả**, kiểm tra bảng số liệu, tích **"Tôi đã sao lưu cơ sở dữ liệu"** và bấm **"Gỡ dữ liệu gia phả mẫu"**.

Phạm vi `--chi-gia-pha` sẽ gỡ:
- Thành viên mẫu (`wp_gp_persons`), quan hệ liên quan (`wp_gp_relationships`), thông tin riêng tư (`wp_gp_person_private`)
- Sự kiện dòng họ mẫu (`wp_gp_events`)
- Ảnh thư viện mẫu (`wp_gp_gallery`, `wp_gp_gallery_persons` và tệp trong `uploads/giapha-media/`)
- Tài khoản mẫu `demo-*`
- Đồng thời cập nhật lại `giapha_demo_manifest` (bỏ các mục đã gỡ), **giữ nguyên** Trang chủ, Giới thiệu, Lịch giỗ, Tin tức, Menu, Chuyên mục và Theme Options.

## 4. Nhập dữ liệu thật của dòng họ
1. Vào `/gia-pha/members/new` để thêm cụ thủy tổ hoặc vào `/gia-pha/data` để nhập từ file sao lưu JSON/GEDCOM/CSV.
2. Cập nhật nội dung bài viết giới thiệu, địa chỉ nhà thờ họ và thông tin liên hệ trong **Laca Theme → Theme Options**.

## Lưu ý về thành viên tự thêm ngoài dữ liệu mẫu
Những thành viên do quản trị viên tự thêm tay (không nằm trong `giapha_demo_manifest`, ví dụ cụ **Hà Duy An**) **sẽ được giữ lại** khi gỡ dữ liệu mẫu. Tuy nhiên, mọi mối quan hệ nối trực tiếp giữa thành viên đó với các thành viên mẫu (ví dụ quan hệ cha–con với **Hà Văn Tổ** mẫu) sẽ bị gỡ theo khi thành viên mẫu bị xoá — cần nối lại với dữ liệu thật sau khi nhập.

> Xem thêm danh mục vận hành production đầy đủ (rule Nginx chặn `uploads/giapha-private`, 2FA, reCAPTCHA, system cron, giám sát uptime) tại `doc/GIAPHA-PRODUCTION.md`.
