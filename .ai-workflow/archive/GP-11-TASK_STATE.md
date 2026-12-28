# STATUS: DONE

ITERATION: 3

TASK: GP-11 — Tư liệu gốc & ghi nguồn, bảng "Thông tin còn thiếu", phân quyền theo chi, mừng thọ

## YÊU CẦU NGƯỜI DÙNG (27/12/2026, chọn từ đề xuất của reviewer)
1. **Ghi nguồn:** trang "Tư liệu gốc" xem từng trang bản chụp sổ gia phả 1986, tờ tấu, sắc phong, văn bia; mỗi người ghi nguồn (vd "Sổ Hà Tuấn 1986, trang 42"), bấm là mở đúng trang.
2. **Bảng "Thông tin còn thiếu":** tự liệt kê ai chưa rõ mẹ (nhánh ông Hợi), chưa có thứ tự, đã mất chưa có ngày giỗ, đời 13 trở xuống chưa rõ còn sống hay đã mất; thanh "Gia phả hoàn thiện X%" theo từng chi; mỗi mục có nút "Tôi biết, đề xuất bổ sung".
3. **Phân quyền theo chi:** mỗi trưởng chi chỉ sửa được người thuộc chi mình; sửa ngoài chi phải qua duyệt.
4. **Mừng thọ:** tự nhắc người sắp tròn 70, 80, 90 tuổi theo tuổi âm; trang danh sách các cụ cao niên.
5. **Chọn nhanh địa chỉ cũ/mới** cho "Nơi ở hiện tại" (phần F).

## NGUYÊN TẮC CHUNG
- Chỉ sửa `lacadev-client-child` (+ DB local khi test). Không cài/gỡ package, không sửa parent, không commit, không chạy watcher sau khi xong.
- Không đọc/chép file trong thư mục `info/` vào theme. Ảnh tư liệu thật do người dùng tự tải lên qua giao diện sau khi xong; khi test dùng ảnh giả rồi xoá.
- Dữ liệu thật phải còn nguyên khi kết thúc: persons=54, relationships=89 (ngoại trừ dữ liệu chi ở phần C.6 là dữ liệu thật được giữ lại).
- Mọi chữ qua `__()`/`t()` domain `laca`, msgid tiếng Việt; cập nhật `.pot/.po/.mo` như các lượt trước.
- REST: `permission_callback` đúng cap, nonce `wp_rest`, sanitize đầu vào, escape đầu ra, ghi `AuditLog`, `DataVersion::bump()` khi đổi dữ liệu. Không N+1 query.
- Schema lên `DB_VERSION` 1.3.0 qua `dbDelta` như các bảng hiện có; migrate chạy an toàn khi chạy lại nhiều lần.
- UI theo token/thành phần hiện có của SPA (`@homielab/vui`, Tailwind v4), nền sáng mặc định, vùng bấm ≥ 44px, chữ ≥ 15px, có trạng thái đang tải/rỗng/lỗi; kiểm 1440 và 390.

## CURRENT_PLAN

### 0. Sửa tồn từ GP-10
- Toast "Hoàn tác" đang che nút "Sửa nhanh"/"Chi tiết" của popup xem nhanh và cụm zoom (`design/gp10/quick-card-deceased-1440.png`). Đặt toast ở vị trí không đè popup/cụm zoom (vd góc dưới trái trên desktop, trên thanh điều hướng dưới ở điện thoại).
- Popup xem nhanh tràn khỏi đáy màn hình khi mở thêm ô ngày mất: tự lật lên trên hoặc giới hạn chiều cao theo khung nhìn và cuộn bên trong; nút hành động luôn nhìn thấy.

### A. Tư liệu gốc & ghi nguồn
**Dữ liệu (bảng mới):**
- `gp_documents`: `id` CHAR(36), `title`, `kind` (`gia_pha|to_tau|sac_phong|van_bia|khac`), `author` NULL, `date_text` NULL (vd "22/4/1986"), `description` TEXT NULL, `visibility` (`public|members`, mặc định `public`), `cover_page_id` NULL, `sort_order`, `created_at`, `updated_at`.
- `gp_document_pages`: `id`, `document_id`, `page_label` VARCHAR(20) (số trang in trên sổ, vd "42"; có thể khác thứ tự ảnh), `sort_order`, `storage_path`, `width`, `height`, `transcript` TEXT NULL (chép lại nội dung, tuỳ chọn), timestamps. KEY (`document_id`, `sort_order`).
- `gp_person_sources`: `id`, `person_id`, `document_id`, `page_id` NULL, `field` (`all|name|birth|death|relations|note`, mặc định `all`), `quote` TEXT NULL (trích ngắn/ghi chú), timestamps. KEY `person_id`, KEY `page_id`. Xoá người/tài liệu/trang thì xoá nguồn liên quan.

**Ảnh trang:** tải nhiều ảnh một lần (JPG/PNG/WebP), qua `MediaStorage::uploadOptimized` (nén WebP, xoá EXIF), cạnh dài tối đa ~2400px để còn đọc được chữ khi phóng to, kèm bản nhỏ cho dải thumbnail. Tài liệu `members` thì ảnh phục vụ qua URL ký (`signUrl`) như ảnh riêng tư hiện có; `public` thì URL công khai. Không nhận PDF (máy chủ có thể không có Ghostscript) — giao diện ghi rõ "Hãy tải ảnh từng trang (JPG/PNG)".

**REST (`giapha/v1`):**
- `GET documents`, `GET documents/{id}` (kèm danh sách trang, và với mỗi trang: danh sách người được gắn) — khách xem được tài liệu `public`; `members` cần `giapha_view`.
- `POST/PATCH/DELETE documents`, `POST documents/{id}/pages` (multipart nhiều ảnh), `PATCH/DELETE documents/{id}/pages/{pageId}`, `POST documents/{id}/pages/reorder` — cap `giapha_manage`.
- `GET persons/{id}/sources`; `POST/PATCH/DELETE person-sources` — cap sửa người đó (xem phần C).
- `POST documents/{id}/pages/{pageId}/persons` — gắn nhiều người vào một trang cùng lúc (field mặc định `all`).

**Giao diện:**
- Trang **"Tư liệu gốc"** `/gia-pha/tu-lieu`: lưới thẻ tài liệu (ảnh bìa, tên, loại, năm, số trang). Thêm vào menu app và thanh điều hướng (mục trong menu ☰, không thêm nút thứ 5 vào thanh dưới).
- Trình xem `/gia-pha/tu-lieu/{id}?trang={page_label}`: ảnh trang lớn, phóng to/kéo (dùng lại `usePanZoom` + `FloatingZoomControls`), nút **"‹ Trang trước"** / **"Trang sau ›"** to, phím ←/→, dải ảnh nhỏ các trang, ô nhảy tới số trang; bảng bên (điện thoại: phía dưới) có "Chép lại nội dung" (nếu có) và **"Người được ghi trong trang này"** (bấm tên → chi tiết người). Đổi trang cập nhật URL để chia sẻ được.
- Quản trị (cap `giapha_manage`) ngay trong trình xem: tạo/sửa tài liệu, tải thêm trang, kéo thả sắp xếp, sửa số trang in, sửa chép lại, xoá trang/tài liệu (có xác nhận), **"Gắn người vào trang này"** (chọn nhiều người bằng `PersonSelector`, chọn mục: toàn bộ/tên/ngày sinh/ngày mất/quan hệ/ghi chú).
- **Trên người:** trang chi tiết có mục **"Nguồn tư liệu"**: các dòng "Sổ gia phả Hà Tuấn 1986 · trang 42 · (ngày mất)" + trích dẫn; bấm mở trình xem đúng trang. Popup xem nhanh hiện một dòng nhỏ "Nguồn: Sổ … tr. 42" nếu có. Người có quyền sửa thêm/xoá nguồn ngay ở mục này và trong form sửa đầy đủ (chọn tài liệu → trang → mục → trích dẫn).
- Form đóng góp (`ContributeMemberPage`) thêm ô **"Thông tin này bạn biết từ đâu?"** (tuỳ chọn, vd "Lời kể của bác Hà Văn X", "Sổ gia phả trang 42") lưu vào submission và hiện cho người duyệt.

### B. Bảng "Thông tin còn thiếu"
- Hàm thuần `utils/completeness.ts` (có test) tính từ snapshot, không thêm API đọc. Các kiểm tra (chỉ tính người ruột của họ, trừ khi ghi khác):
  1. **Chưa rõ mẹ/cha:** người có đúng 1 cha/mẹ trong khi cha/mẹ đó có ≥ 1 vợ/chồng ghi nhận (vd con ông Hợi) → "Chưa rõ con bà nào".
  2. **Chưa có thứ tự trong nhà:** thiếu `birth_order` mà có anh chị em.
  3. **Đã mất, chưa có ngày giỗ:** `is_deceased` mà không có ngày mất âm lịch (ngày + tháng) lẫn dương lịch.
  4. **Chưa xác nhận còn sống/đã mất:** đời ≥ ngưỡng (setting mới `life_status_check_from_generation`, mặc định 13), `is_deceased = 0` và chưa xác nhận (cột mới `persons.status_confirmed` TINYINT(1) DEFAULT 0; tự bật khi người có quyền tick đã mất/còn sống, sửa form, hoặc bấm "Xác nhận còn sống").
  5. **Chưa có vợ/chồng** dù đã có con.
  6. **Chưa có năm sinh.**
  7. **Còn sống mà tuổi > 105** → nghi nhập sai, cần xác nhận (dùng cho cả phần D).
- Điểm hoàn thiện = số kiểm tra đạt / số kiểm tra áp dụng, theo **từng chi** (phần C) và toàn dòng họ. Kiểm 1, 3, 4 có trọng số 2; còn lại 1. Ghi công thức trong mã và test.
- Trang **"Thông tin còn thiếu"** `/gia-pha/con-thieu` (ai cũng xem được, tôn trọng thiết lập ẩn bớt thông tin người còn sống):
  - Đầu trang: thanh **"Gia phả hoàn thiện 62%"** toàn dòng họ + từng chi (chọn chi để lọc).
  - Nhóm theo loại thiếu, mỗi nhóm có số lượng; mỗi dòng: họ tên đầy đủ, đường dẫn dòng dõi, đời, chỗ thiếu.
  - Khách/thành viên: nút **"Tôi biết, đề xuất bổ sung"** → `/gia-pha/dong-gop?edit=<id>&field=<loại>` (form mở sẵn đúng ô cần điền; với "chưa rõ mẹ" có sẵn danh sách các bà vợ của cha để chọn).
  - Người có quyền sửa người đó: sửa ngay tại dòng — chọn mẹ trong danh sách vợ của cha, nhập số thứ tự (gợi ý "→ gọi là Ba"), "Xác nhận còn sống" / "Đã mất", mở form ngày giỗ. Có "Hoàn tác" như GP-10.
- Thẻ trên trang chủ dashboard app và trang Danh sách: "Gia phả hoàn thiện X% · N mục cần bổ sung → Xem".

### C. Phân quyền theo chi
**Dữ liệu:**
- `gp_branches`: `id`, `name` (vd "Chi ông Hà Văn Hanh"), `founder_person_id` (người khởi chi), `parent_branch_id` NULL (chi con/nhánh), `description` NULL, `sort_order`, timestamps.
- `gp_branch_managers`: `branch_id`, `user_id`, `created_at`; PK (`branch_id`, `user_id`).
- **Người thuộc chi** suy ra, không lưu: hậu duệ của người khởi chi (qua `biological_child|adopted_child`) cùng vợ/chồng của họ; người khởi chi và vợ/chồng thuộc chi. Thuộc nhiều chi lồng nhau thì tính chi có người khởi chi gần nhất. Người không thuộc chi nào chỉ quản trị chung sửa được. Viết `BranchService::branchOf(personId)` / `membersOf(branchId)` có cache theo `DataVersion`, có test.

**Quyền (server bắt buộc, không chỉ ẩn nút):**
- `Capabilities::canEditPerson(userId, personId)` = có `giapha_edit` (quản trị chung như hiện tại) **hoặc** là trưởng của chi chứa người đó (hoặc chi cha của chi đó).
- Áp vào mọi API ghi dữ liệu người: `PATCH/DELETE persons/{id}`, ảnh đại diện, ảnh mộ, `quick-add` (người gốc `anchor` phải thuộc chi; thêm cha/mẹ cho người khởi chi là ngoài chi → không cho), quan hệ (cả 2 người phải trong quyền, hoặc người mới thêm vào chi), nguồn tư liệu. Trưởng chi không được xoá người khởi chi, không sửa thông tin riêng tư (SĐT/nghề/nơi ở — vẫn chỉ `giapha_manage`), không vào trang quản trị chung.
- Trưởng chi đăng nhập dùng role hiện có (`giapha_member`) + phân công trong `gp_branch_managers`; không cần role mới. Khi sửa ngoài chi, giao diện hiện "Đề xuất" và lưu thành submission để duyệt (luồng duyệt hiện có); người duyệt là quản trị chung **hoặc** trưởng chi chứa người được đề xuất (trang Chờ duyệt lọc theo chi của họ).
- Snapshot/`me` trả thêm: `branches` (id, tên, người khởi chi, chi cha), map `person_id → branch_id`, và `editable_branch_ids` của người đang đăng nhập; giao diện dùng để hiện "Sửa nhanh" hay "Đề xuất" từng người (dùng chung cơ chế GP-10).

**Giao diện quản trị** (cap `giapha_manage`): trang **"Chi họ"** trong dashboard app: danh sách chi (tên, người khởi chi, số người, % hoàn thiện, trưởng chi), thêm/sửa/xoá chi (xoá chi không xoá người), chọn người khởi chi bằng `PersonSelector`, gán/gỡ trưởng chi (chọn tài khoản đã duyệt). Trên cây/Mindmap: người khởi chi có nhãn nhỏ "Khởi chi: Chi ông …"; bộ lọc "Chỉ xem chi …" ở toolbar.

**Dữ liệu thật (giữ lại sau test):** tạo chi **"Chi ông Hà Văn Hanh"**, người khởi chi Hà Văn Hanh (đời 12); chưa gán trưởng chi (người dùng tự gán). Hà Văn Tăng (đời 11) ở ngoài chi.

**Test bắt buộc:** user test là trưởng "Chi ông Hà Văn Hanh": sửa/quick-add người trong chi → 200; sửa Hà Văn Tăng hoặc người ở chi test khác → 403 qua API và giao diện hiện "Đề xuất" → tạo submission; thêm cha mẹ cho Hà Văn Hanh → 403; xoá Hà Văn Hanh → 403; xem SĐT → không có. Dọn user/chi test sau khi xong (giữ chi thật ở trên).

### D. Mừng thọ
- Hàm thuần `utils/longevity.ts` (có test; PHP tương ứng trong service cho email): **tuổi âm (tuổi mụ)** = năm âm lịch hiện tại − năm âm lịch sinh + 1. Năm âm lịch sinh tính từ ngày sinh dương lịch qua `solarToLunar`/`LunarCalendar` khi có đủ ngày tháng; chỉ có năm thì lấy năm đó và ghi "(ước tính)". Kèm năm Can Chi sinh.
- Mốc mừng thọ: setting `longevity_milestones` mặc định `70, 80, 90, 100` (quản trị sửa được); ngưỡng "cao niên" mặc định 70. Chỉ người còn sống (`is_deceased = 0`), có năm sinh, không dính kiểm tra 7 của phần B (tuổi > 105 chưa xác nhận thì không hiện mà đưa vào "Thông tin còn thiếu").
- Trang **"Mừng thọ"** `/gia-pha/mung-tho`:
  - **"Năm nay — Bính Ngọ (2026)"** và **"Năm tới — Đinh Mùi (2027)"**: người tròn mốc, ghi "Mừng thọ 80 tuổi (tuổi âm)", họ tên, ảnh, năm sinh + Can Chi, chi, dòng dõi; có ngày sinh âm lịch thì ghi ngày.
  - **"Các cụ cao niên"**: mọi người còn sống ≥ ngưỡng, xếp từ cao tuổi nhất, tuổi âm.
  - Tôn trọng thiết lập ẩn bớt thông tin người còn sống (bật thì trang chỉ cho thành viên đăng nhập; tắt thì ai cũng xem như hiện nay).
  - Thêm vào menu app và một thẻ trên dashboard app: "Năm tới có N cụ mừng thọ → Xem".
- **Nhắc tự động:** `ReminderService` thêm loại nhắc "mừng thọ": người đăng ký nhận tin có thêm lựa chọn "Nhắc mừng thọ" (mặc định bật cho người đăng ký mới; người cũ giữ nguyên lựa chọn hiện có + thêm cột/mặc định bật — ghi rõ cách migrate). Gửi **một email tổng hợp** vào ngày 1 tháng Chạp âm lịch hằng năm (trước Tết) liệt kê người tròn mốc trong năm âm lịch tới; nếu người có ngày sinh âm lịch thì gửi thêm lời nhắc 7 ngày trước ngày sinh. Dùng cron hiện có, chống gửi trùng (lưu khoá đã gửi theo năm/người), có link huỷ như email nhắc giỗ. Gửi kèm cho quản trị chung.
- Trang Sự kiện/Lịch của app hiện thêm mục "Mừng thọ" cho người có ngày sinh âm lịch trong năm.

DVHC_DATA_APPROVED: CÓ (người dùng đồng ý 27/12/2026 tải bộ dữ liệu đơn vị hành chính mở và gói vào theme — không phải cài package)

### F. Chọn nhanh "Nơi ở hiện tại": địa chỉ cũ (trước sáp nhập) và mới (sau 1/7/2025) (người dùng bổ sung 27/12/2026)
- Ô "Nơi ở hiện tại" (thông tin riêng tư, chỉ `giapha_manage`) trong form thành viên thành bộ chọn:
  - **Địa chỉ mới:** Tỉnh/Thành (34) → Xã/Phường/Đặc khu (2 cấp).
  - **Địa chỉ cũ:** Tỉnh/Thành (63) → Quận/Huyện → Xã/Phường/Thị trấn (3 cấp).
  - Ô "Số nhà, thôn/xóm, đường" nhập tay.
  - Mỗi ô chọn gõ tìm được, có dấu hoặc không dấu; vùng bấm ≥ 44px; trên điện thoại mở bảng trượt.
- **Chọn địa chỉ cũ → tự điền địa chỉ mới.** Xã cũ nhập nguyên vào 1 xã mới thì điền luôn. Xã cũ bị tách vào nhiều xã mới thì hiện "Xã này đã chia vào: A, B — chọn nơi đúng". Chọn thẳng địa chỉ mới vẫn được; khi đó hiện gợi ý "Trước đây gồm: …" (không tự điền ngược).
- Lưu: thêm vào `gp_person_private` các cột `residence_street` VARCHAR(255), `residence_old_ward_code` VARCHAR(10), `residence_new_ward_code` VARCHAR(10) (từ mã xã suy ra cấp trên). `current_residence` vẫn giữ dạng chữ ghép từ địa chỉ mới (vd "Thôn 3, Xã A, Thành phố Đà Nẵng") để xuất file/tìm kiếm cũ vẫn chạy; nếu có địa chỉ cũ thì nối "(trước đây: Xã X, Huyện Y, Tỉnh Z)". Dữ liệu nhập tay cũ giữ nguyên, có nút "Nhập tay" để không bắt buộc dùng bộ chọn.
- **Dữ liệu hành chính: bản gói sẵn + tự đồng bộ từ API** (người dùng muốn tự cập nhật khi có thay đổi):
  - **Bản gói sẵn** trong theme `resources/data/dvhc/` (danh mục cũ 3 cấp, mới 2 cấp, bảng chuyển đổi cũ → mới), để site chạy được ngay cả khi API ngừng.
  - **Đồng bộ phía máy chủ:** `DvhcSyncService` chạy WP-Cron **mỗi tháng** + nút **"Cập nhật danh mục địa chỉ ngay"** trong trang cài đặt app (cap `giapha_manage`), gọi `wp_remote_get` tới [provinces.open-api.vn](https://provinces.open-api.vn) (không cần key): bản v1 cho danh mục cũ 3 cấp, bản v2 cho danh mục mới 2 cấp (Antigravity mở tài liệu API, xác nhận endpoint và cấu trúc thật trước khi code). Chỉ tải danh mục, **không gửi bất kỳ địa chỉ nào của thành viên ra ngoài**. Trình duyệt không gọi API ngoài (không phải sửa CSP).
  - Kết quả đồng bộ lưu thành file JSON tách theo tỉnh trong `uploads/giapha-dvhc/` (ngoài theme để cập nhật theme không xoá), kèm `meta.json` (nguồn, thời điểm, số lượng). **Chỉ thay bản cũ khi dữ liệu mới hợp lệ**: đúng định dạng, số tỉnh mới = 34 (hoặc thay đổi hợp lý so với bản trước, lệch > 5% số xã thì không áp dụng mà báo quản trị), không rỗng; lỗi mạng/timeout (10s) thì giữ bản đang dùng và ghi log. Thứ tự dùng: bản đồng bộ hợp lệ → bản gói sẵn.
  - Trang cài đặt hiện: "Danh mục địa chỉ cập nhật lần cuối: 27/12/2026 · 34 tỉnh · 3.321 xã · nguồn provinces.open-api.vn", lần đồng bộ lỗi gần nhất (nếu có).
  - **Bảng chuyển đổi cũ → mới** giữ bản gói sẵn (sáp nhập 2025 đã cố định theo nghị quyết; API chưa chắc có bảng này): nguồn `converter_2025.json` của undertheseanlp/address (dữ liệu từ vietnamadminunits, MIT) — kiểm tra cấu trúc, độ đủ, có ghi xã bị tách, giấy phép. Xã mới xuất hiện sau đồng bộ mà chưa có trong bảng chuyển đổi thì vẫn chọn được ở "Địa chỉ mới", chỉ không tự điền từ địa chỉ cũ. Nếu API có endpoint chuyển đổi chính thức thì dùng đồng bộ cho cả bảng này.
  - **Không dùng** ESGOO (chưa rõ nguồn/giấy phép) và API của GHN/Viettel Post (cần token, mã riêng cho tính cước — site không giao hàng).
  - Lưu mã xã theo mã chuẩn của Tổng cục Thống kê (cùng hệ với provinces.open-api.vn) để đồng bộ sau không làm lệch dữ liệu đã lưu; xã bị đổi tên vẫn hiện tên mới theo mã.
  - Ghi nguồn, giấy phép, lịch đồng bộ, cách cập nhật tay vào `doc/GIAPHA-PRODUCTION.md`.
- Test: đồng bộ thành công (giả lập phản hồi API) → dùng bản mới; API lỗi/timeout/dữ liệu sai số lượng → giữ bản cũ; chạy 2 lần không ghi trùng; xã cũ → 1 xã mới; xã cũ bị tách → nhiều lựa chọn; tìm không dấu ("hoa vang" ra "Hòa Vang"); lưu/mở lại form; khách và người không có `giapha_manage` không nhận được các cột địa chỉ (kiểm snapshot/REST không lộ). E2E chụp `design/gp11/address-picker-1440.png`, `-390.png`.

### E. Kiểm tra (ghi output thật vào EXECUTION_LOG)
- Unit test: `completeness`, `longevity` (tuổi âm quanh Tết, chỉ có năm, > 105), `BranchService` (lồng chi, vợ/chồng, người ngoài chi), quyền `canEditPerson`, định dạng nguồn.
- PHP/REST: tài liệu public vs members (khách 403 với members), upload nhiều trang, xoá tài liệu xoá file + nguồn, các test quyền phần C, email mừng thọ chạy 2 lần không gửi trùng.
- E2E Puppeteer 1440 + 390: tạo tài liệu test 3 trang ảnh giả → gắn 2 người vào trang "42" → mở chi tiết người → bấm nguồn → trình xem mở đúng trang 42, ←/→ chạy, URL đổi; trang "Thông tin còn thiếu" hiện nhóm "Chưa rõ con bà nào" có các con ông Hợi, chọn mẹ ngay tại dòng rồi Hoàn tác; khách bấm "Tôi biết, đề xuất bổ sung" mở đúng form; trang "Mừng thọ" với 1 người test sinh năm 1947 (tròn 80 tuổi âm năm 2026) rồi xoá; trang "Chi họ". Chụp `design/gp11/*.png`.
- Dọn dữ liệu test: persons=54, relationships=89, documents=0, person_sources=0, submissions test=0, user test đã xoá; còn đúng 1 chi thật "Chi ông Hà Văn Hanh".
- `php -l`, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 lỗi), `yarn build` đều exit 0.
- Cập nhật `doc/GIAPHA-PRODUCTION.md`: cách tải tư liệu, cách tạo chi và gán trưởng chi, cron nhắc mừng thọ.
- Xong: đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng.

## EXECUTION_LOG

### Ghi chú quan trọng về baseline dữ liệu thật trước khi bắt đầu GP-11
- Khi bắt đầu GP-11, người dùng đã tự nhập thêm thành viên thật ngoài bản 54/89 ở GP-10 (vào đầu phiên là 80 người / 127 quan hệ; trong quá trình chạy kiểm thử người dùng bổ sung thêm lên **84 người / 131 quan hệ / 1 submission chờ duyệt thật**).
- Toàn bộ bài test PHP/REST và Puppeteer E2E đều chạy trên bản ghi tạo tạm mang tiền tố `GP11` rồi dọn sạch bằng teardown, **tuyệt đối không xoá bất kỳ dữ liệu thật nào**.
- Baseline cuối cùng khớp nguyên vẹn trước/sau mọi bài test:
  `{"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}` (duy nhất 1 chi thật: `"Chi ông Hà Văn Hanh"`, `founder_person_id = aa000000-0000-4000-8000-000000000002`, 83 thành viên trong chi; `Hà Văn Tăng` đời 11 ở ngoài chi).

---

### Phần 0 — Sửa tồn từ GP-10
- **`UndoToast.tsx`**: đổi vị trí trên desktop sang góc dưới trái (`md:inset-x-auto md:bottom-6 md:left-6 md:mx-0 md:w-96`) và trên điện thoại nằm phía trên thanh điều hướng dưới (`bottom-[calc(4.5rem+env(safe-area-inset-bottom))]`), không còn đè popup xem nhanh và cụm zoom góc dưới phải.
  - Kiểm chứng E2E 1440px: `PASS: Undo toast positioned bottom-left on desktop (left=24)`.
- **`hoverCardPosition.ts` & `PersonQuickCard.tsx`**:
  - Bổ sung tham số `bottomMargin` cho `computeHoverCardPosition()` để tính khoảng trống đáy (chừa 84px trên mobile, 24px trên desktop) khi lật popup lên trên hoặc kẹp trong khung nhìn.
  - Tách `PersonQuickCard` thành thân cuộn (`min-h-0 flex-1 overflow-y-auto`) + chân ghim nút hành động (`shrink-0 bg-raised`) kèm `max-h-[min(78vh,calc(100vh-96px))]` và `ResizeObserver` tự tính lại toạ độ ngay khi mở rộng 2 ô ngày/giờ mất → nút hành động luôn nhìn thấy.

---

### Phần A — Tư liệu gốc & ghi nguồn
- **Schema `DB_VERSION = 1.3.0`** (`app/src/GiaPha/Database/Schema.php`): tạo qua `dbDelta` idempotent (chạy `Schema::install()` 2 lần liên tiếp không lỗi):
  - `wp_gp_documents`, `wp_gp_document_pages`, `wp_gp_person_sources`.
- **Media & REST (`giapha/v1`)**:
  - `MediaStorage.php`: thêm 2 bucket `documents` (công khai) và `documents-private` (chỉ thành viên, qua URL ký `signUrl`), tối ưu WebP xoá EXIF, giữ cạnh dài tối đa `2400px` + thumbnail `360px`; di chuyển tệp tự động nếu đổi `visibility`.
  - `DocumentRepository.php`, `PersonSourceRepository.php`, `DocumentsController.php`: đầy đủ `GET/POST/PATCH/DELETE /documents`, `POST /documents/{id}/pages` (tải nhiều ảnh JPG/PNG/WebP, chặn PDF trả `400`), `PATCH/DELETE /documents/{id}/pages/{pageId}`, `POST /documents/{id}/pages/reorder`, `POST /documents/{id}/pages/{pageId}/persons`, `GET /persons/{id}/sources`, `POST/PATCH/DELETE /person-sources`.
  - Xoá người (`MemberService::deletePerson`) / xoá tài liệu / xoá trang đều xoá sạch tệp ảnh trên đĩa và các dòng `wp_gp_person_sources` liên quan; `SnapshotController` trả kèm map `person_sources` tóm tắt (1 truy vấn, không N+1).
- **Giao diện SPA**:
  - `DocumentsPage.tsx` (`/gia-pha/tu-lieu`), `DocumentViewerPage.tsx` (`/gia-pha/tu-lieu/:id?trang=...` — phóng to/kéo dùng lại `usePanZoom` + `FloatingZoomControls`, nút `Trang trước` / `Trang sau`, phím `←`/`→`, dải ảnh nhỏ kéo thả sắp xếp, ô nhảy trang, đổi trang cập nhật URL chia sẻ, bảng "Chép lại nội dung" & "Người được ghi trong trang này", quản trị tải nhiều ảnh/sửa/xoá/gắn nhiều người qua `PersonSelector`).
  - `PersonSourcesSection.tsx` gắn vào `MemberDetailContent.tsx` và `MemberForm.tsx`; dòng nguồn tóm tắt trong `PersonQuickCard.tsx` bấm mở đúng trang.
  - `ContributeMemberPage.tsx` thêm ô `"Thông tin này bạn biết từ đâu?"` (`source_note`) lưu vào submission và hiển thị cho người duyệt trong `ModerationPage.tsx`.

---

### Phần B — Bảng "Thông tin còn thiếu"
- **Cột & cài đặt mới**: `persons.status_confirmed TINYINT(1) DEFAULT 0` (tự bật khi người có quyền tạo mới / sửa trạng thái sống-mất / bấm "Xác nhận còn sống"); cài đặt `life_status_check_from_generation` (mặc định `13`).
- **Hàm thuần `src/utils/completeness.ts` + `completeness.test.ts`**:
  - Đủ 7 kiểm tra (`missing_second_parent` [trọng số 2], `deceased_missing_death_date` [2], `unconfirmed_life_status` [2], `missing_birth_order` [1], `missing_spouse_with_children` [1], `missing_birth_year` [1], `suspect_over_105` [1]).
  - Công thức ghi rõ trong mã nguồn & unit test: `round(passedWeight / totalWeight * 100)` cho toàn dòng họ và từng chi (chi cha gộp cả chi con).
- **Giao diện**:
  - `CompletenessPage.tsx` (`/gia-pha/con-thieu`): thanh `"Gia phả hoàn thiện X%"` toàn dòng họ & từng chi (lọc theo chi / theo loại thiếu), nhóm các mục kèm đường dẫn dòng dõi; khách bấm `"Tôi biết, đề xuất bổ sung"` mở `/gia-pha/dong-gop?edit=<id>&field=<type>` (nhóm chưa rõ mẹ có sẵn danh sách các bà vợ của cha); người có quyền sửa xử lý ngay tại dòng (chọn mẹ, nhập thứ tự có gợi ý `"→ gọi là Ba"`, xác nhận còn sống / đã mất, nhập ngày giỗ, năm sinh) kèm toast `"Hoàn tác"` 10 giây.
  - Thẻ tóm tắt `"Gia phả hoàn thiện X% · N mục cần bổ sung → Xem"` gắn trên `DashboardHomePage.tsx` và `MemberList.tsx`.

---

### Phần C — Phân quyền theo chi
- **Bảng & Service**:
  - `wp_gp_branches`, `wp_gp_branch_managers`; seed 1 lần chi thật `"Chi ông Hà Văn Hanh"` (`founder_person_id = Hà Văn Hanh` đời 12, chưa gán trưởng chi).
  - `BranchRepository.php`, `BranchService.php` (thuật toán thuần `computeMembership()` hậu duệ + vợ/chồng, chi lồng nhau ưu tiên người khởi chi gần nhất, `membersOf` chi cha gồm cả chi con, cache static + transient theo `DataVersion`).
  - `BranchesController.php` (`GET/POST/PATCH/DELETE /branches`, `PUT /branches/{id}/managers`).
- **Ép quyền phía server**:
  - `Capabilities::canEditPerson`, `canDeletePerson` (chặn trưởng chi xoá người khởi chi), `canEditAnyBranch`, `canReviewSubmission`.
  - Áp dụng trên `PersonsController` (PATCH/DELETE/avatar/grave-photo/quick-add chặn thêm cha mẹ cho người khởi chi), `RelationshipsController`, `DocumentsController` (person-sources), `SubmissionsController` (trưởng chi chỉ thấy và duyệt/từ chối submission thuộc chi mình; ngoài chi trả `403`). Trường riêng tư vẫn chỉ trả khi có `giapha_manage`.
- **Giao diện**:
  - `BranchesPage.tsx` (`/gia-pha/chi-ho`, cap `giapha_manage`): danh sách chi (tên, người khởi chi, số thành viên, % hoàn thiện, trưởng chi), tạo/sửa/xoá chi (xoá chi không xoá người), gán/gỡ trưởng chi từ tài khoản đã duyệt.
  - Toàn bộ UI thao tác nhanh (`PersonQuickCard`, `QuickActionMenu`, `QuickEditToggle`, `FamilyNodeCard`, `MindmapNode`, `MemberTableView`, `MemberDetailPage`, `RequireCap`) dùng `canEditPerson(id)` / `canDeletePerson(id)` theo từng người.
  - Trên cây & Mindmap: nhãn `"Khởi chi: Chi ông …"` trên người khởi chi và bộ lọc `"Chỉ xem chi …"` trên thanh công cụ (`MembersViews.tsx`).

---

### Phần D — Mừng thọ & nhắc tự động
- **Hàm thuần & Service**:
  - `src/utils/longevity.ts` + `longevity.test.ts` và `app/src/GiaPha/Services/LongevityService.php`: tuổi âm = `targetLunarYear - birthLunarYear + 1` (quy đổi qua `solarToLunar`/`LunarCalendar` khi đủ ngày tháng, ghi `(ước tính)` khi chỉ có năm), kèm Can Chi năm sinh, loại trừ người chưa xác nhận tuổi > 105.
  - Cài đặt quản trị trong `AutoBackupAndSettingsPanel.tsx`: `longevity_milestones` (mặc định `70, 80, 90, 100`), `longevity_senior_age` (mặc định `70`), `life_status_check_from_generation` (mặc định `13`).
- **Giao diện**:
  - `LongevityPage.tsx` (`/gia-pha/mung-tho`): mục `"Năm nay — Bính Ngọ (2026)"`, `"Năm tới — Đinh Mùi (2027)"`, `"Các cụ cao niên"`, tôn trọng thiết lập `privacy_hide_living_for_guests`.
  - Thẻ `"Năm tới có N cụ mừng thọ → Xem"` trên `DashboardHomePage.tsx`.
  - Tab `"Mừng thọ"` trong `EventsList.tsx` cho người có ngày sinh âm lịch trong năm.
- **Nhắc tự động (`ReminderService::sendLongevityReminders`)**:
  - Bổ sung cột `wp_gp_subscribers.notify_longevity TINYINT(1) NOT NULL DEFAULT 1` (migrate qua `dbDelta`: người đăng ký cũ giữ nguyên cài đặt giỗ và mặc định bật `notify_longevity = 1`; form đăng ký `gp-reminder-signup` có checkbox bật sẵn để người đăng ký mới chủ động chọn).
  - Chạy trong cron hằng ngày `giapha_cron_anniversary_reminders` (06:00 giờ VN): gửi 1 email tổng hợp vào ngày mùng 1 tháng Chạp âm lịch + nhắc trước 7 ngày trước ngày sinh âm lịch cho các cụ tròn mốc; chống gửi trùng qua option `giapha_longevity_sent_keys`; gửi cho người đăng ký bật `notify_longevity` (kèm link huỷ) + quản trị chung `giapha_manage`.

---

### Phần F — Chọn nhanh "Nơi ở hiện tại" (ĐVHC cũ / mới) & Đồng bộ tự động
- **Kiểm tra nguồn dữ liệu & giấy phép (đạt yêu cầu trước khi code):**
  1. **Danh mục ĐVHC v1 (63 tỉnh, 3 cấp) & v2 (34 tỉnh, 2 cấp sau 1/7/2025):** kiểm tra trực tiếp OpenAPI tại `https://provinces.open-api.vn/api/v1/openapi.json` và `/api/v2/openapi.json` (không cần API key; dự án `hongquan/vn-open-api-provinces` / `vietnam-provinces`, mã nguồn GPL-3.0-or-later, dữ liệu gốc Cục Thống kê `danhmuchanhchinh.nso.gov.vn`, mã số chuẩn Tổng cục Thống kê).
     - `GET /api/v1/?depth=3`: **63 tỉnh/thành, 696 quận/huyện, 10.051 xã/phường** (1,21 MB).
     - `GET /api/v2/?depth=2`: **34 tỉnh/thành, 3.321 xã/phường/đặc khu** (613 KB).
     - Endpoint chuyển đổi `/api/v2/w/{code}/to-legacies/` chỉ tra lẻ từng xã (không có bulk endpoint) → giữ bảng chuyển đổi đóng gói sẵn như kế hoạch.
  2. **Bảng chuyển đổi cũ → mới 2025:** kiểm tra repo `tranngocminhhieu/vietnamadminunits` — giấy phép **MIT License** (`Copyright (c) 2025 Tran Ngoc Minh Hieu`), tệp `data/processed/convert_legacy_2025_with_location_and_default_ward.csv`.
     - Đối chiếu trực tiếp với mã GSO từ `provinces.open-api.vn`: `missingV2 = 0` (100% mã xã mới khớp chuẩn GSO), ánh xạ **10.025 / 10.051** xã cũ hợp lệ, trong đó **470 xã bị tách** (`isDividedWard`) sang nhiều xã mới (vd `Phường Cống Vị` mã `7` → `Phường Giảng Võ` `25` & `Phường Ngọc Hà` `8`; `Xã Duy Trinh` mã `20617` → `Xã Duy Xuyên, Thành phố Đà Nẵng` mã `20623`).
- **Dữ liệu đóng gói sẵn trong theme (`resources/data/dvhc/`, tổng 1,1 MB tách theo từng tỉnh):**
  - `meta.json`, `LICENSE.txt`, `new/provinces.json`, `new/p/{code}.json`, `new/ward-to-province.json`, `old/provinces.json`, `old/p/{code}.json`, `old/ward-to-province.json`, `convert/old-to-new.json`, `convert/new-to-old.json`.
- **Schema & Backend (`DB_VERSION = 1.3.1`, migrate `dbDelta` chạy 2 lần idempotent):**
  - `Schema.php`: thêm `residence_street VARCHAR(255)`, `residence_old_ward_code VARCHAR(10)`, `residence_new_ward_code VARCHAR(10)` vào `wp_gp_person_private` (chỉ đọc/ghi khi có cap `giapha_manage` qua `PrivateDetailsRepository`, `PersonRepository`, `Validator`, và chặn trong `SubmissionService`).
  - `DvhcSyncService.php`: đồng bộ hằng tháng qua WP-Cron `giapha_cron_dvhc_sync` (đăng ký trong `CronScheduler.php`, lịch `monthly` lúc `04:00` VN) + nút cập nhật tay; gọi `wp_remote_get` timeout 10s, kiểm tra nghiêm ngặt (34 tỉnh mới, 63 tỉnh cũ, lệch số xã ≤ 5%, không rỗng, kiểm hash tránh ghi trùng), ghi hoán đổi nguyên tử vào `wp-content/uploads/giapha-dvhc/`; lỗi giữ nguyên bản đang dùng và ghi log trạng thái vào option `giapha_dvhc_sync_status`. Thứ tự dùng: bản đồng bộ hợp lệ → bản gói sẵn; trình duyệt không gọi API ngoài.
  - `DvhcController.php`: 6 endpoint `/giapha/v1/dvhc/{index,new/{code},old/{code},resolve,status,sync}`, toàn bộ khoá `giapha_manage`.
- **Giao diện SPA:**
  - `src/utils/dvhcHelpers.ts` + `dvhcHelpers.test.ts`: tìm tiếng Việt có dấu/không dấu (`"hoa vang"` → `"Huyện Hòa Vang"`), chuyển đổi xã cũ → 1 xã mới hoặc nhiều xã mới khi bị tách, ghép chuỗi `current_residence` kèm `(trước đây: …)`.
  - `src/components/member/AddressPicker.tsx` gắn vào `MemberPrivateFields.tsx` & `MemberForm.tsx`: chọn nhanh cũ 3 cấp / mới 2 cấp, gõ tìm không dấu, vùng bấm ≥ 44px, trên điện thoại (< 640px) mở bảng trượt từ đáy, chọn xã cũ tự điền xã mới (xã bị tách hiện cảnh báo + nút chọn nơi đúng), chọn thẳng xã mới hiện `"Trước đây gồm: …"`, nút `"Nhập tay"` giữ nguyên dữ liệu nhập tay cũ.
  - `AutoBackupAndSettingsPanel.tsx`: mục **"Danh mục địa chỉ hành chính (ĐVHC cũ / mới)"** hiện ngày cập nhật, `34 tỉnh · 3.321 xã · nguồn provinces.open-api.vn`, lỗi gần nhất (nếu có) và nút **"Cập nhật danh mục địa chỉ ngay"**.

---

### Phần E — Kết quả kiểm tra thật (nguyên văn)

#### 1. Static checks, Unit tests & Build (sau khi bổ sung Phần F)
- `php -l` (toàn bộ `app/`, `theme/`, `block-gutenberg/`):
  ```text
  PHP_LINT_OK (exit 0)
  ```
- Schema `1.3.1` idempotent migration (chạy `Schema::install()` 2 lần):
  ```text
  DB_VER=1.3.1
  PRIVATE_COLS=person_id,phone_number,occupation,current_residence,created_at,updated_at,residence_street,residence_old_ward_code,residence_new_ward_code
  ```
- `tsc -p resources/scripts/giapha/tsconfig.json --noEmit`:
  ```text
  TSC_OK (exit 0)
  ```
- `wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js` (bao gồm `dvhcHelpers.test.ts`, `memberFormInit.test.ts`, `completeness.test.ts`, `longevity.test.ts`, `branchHelpers.test.ts`, `sourceFormat.test.ts`, `UserProvider.test.ts` + toàn bộ 59 suite sẵn có):
  ```text
  Test Suites: 66 passed, 66 total
  Tests:       959 passed, 959 total
  Snapshots:   0 total
  JEST_OK (exit 0)
  ```
- `wp-scripts lint-js 'resources/scripts' 'block-gutenberg'` & `stylelint 'resources/styles/**/*.{css,scss}'`:
  ```text
  ESLINT_OK (0 errors, exit 0)
  STYLELINT_OK (0 errors, exit 0)
  ```
- Full build (`i18n:giapha`, `build:theme`, `build:blocks`, `build:giapha`, `critical`):
  ```text
  [1/2] generate-messages.mjs -> keys: 1324, giaphaPotEntries: 1948
  [2/2] Updating theme/languages/laca.pot
  BUILD_THEME_OK / BUILD_BLOCKS_OK / BUILD_GIAPHA_OK (app.css 338 KiB, app.js 510 KiB, app.asset.php 93 bytes)
  ✅ critical-home.css (37.0 KB), critical-page.css (29.0 KB), critical-single.css (27.4 KB)
  FULL_BUILD_ALL_OK (exit 0)
  ```

#### 2. Kiểm tra PHP / REST / BranchService / Longevity Cron (51/51 PASS)
```text
BASELINE={"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}
PASS: BranchService: ancestor outside branch has no branch
PASS: BranchService: parent founder in b_parent
PASS: BranchService: founder spouse in b_parent
PASS: BranchService: nested founder wins b_child
PASS: BranchService: nested spouse in b_child
PASS: BranchService: nested grandchild in b_child
PASS: BranchService: parent branch membersOf includes child branch
PASS: Real seeded branch "Chi ông Hà Văn Hanh" exists
PASS: Found real person Hà Văn Tăng
PASS: Real Hà Văn Hanh is in Chi ông Hà Văn Hanh
PASS: Real Hà Văn Tăng (đời 11) is outside Chi ông Hà Văn Hanh
PASS: POST /documents (public) -> 201
PASS: POST /documents (members) -> 201
PASS: POST /documents/{id}/pages rejects PDF -> 400
PASS: POST /documents/{id}/pages (3 PNGs) -> 201
PASS: Uploaded 3 pages
PASS: Page 2 has label "42"
PASS: Uploaded page file exists on disk
PASS: POST /pages/{pageId}/persons -> 201
PASS: GET /persons/{id}/sources returns attached source
PASS: Guest sees public doc in GET /documents
PASS: Guest does NOT see members doc in GET /documents
PASS: Guest GET /documents/{public} -> 200
PASS: Guest GET /documents/{members} -> 403
PASS: DELETE /documents/{public} -> 200
PASS: DELETE /documents/{members} -> 200
PASS: Deleting document deleted page image from disk
PASS: Deleting document cascaded delete of person_sources
PASS: Created temp branch manager user
PASS: Assigned temp user as manager of Chi ông Hà Văn Hanh
PASS: Created IN-branch edit submission via SubmissionService
PASS: Created OUT-of-branch edit submission via SubmissionService
PASS: Branch manager PATCH person IN branch -> 200
PASS: Branch manager quick-add child IN branch -> 201
PASS: Branch manager PATCH Hà Văn Tăng (outside branch) -> 403
PASS: Branch manager PATCH person in other branch -> 403
PASS: Branch manager quick-add parent above founder Hà Văn Hanh -> 403
PASS: Branch manager DELETE founder Hà Văn Hanh -> 403
PASS: Branch manager GET person has NO private fields (phone_number/occupation)
PASS: Branch manager GET /submissions -> 200
PASS: Branch manager sees IN-branch pending submission
PASS: Branch manager does NOT see OUT-of-branch pending submission
PASS: Branch manager approves IN-branch submission -> 200
PASS: Branch manager approving OUT-of-branch submission -> 403
PASS: Longevity digest run 1 on lunar 2026-12-01 (2027-01-08) sent=2, digest_count=1
PASS: Longevity digest email mentions GP11 Test Cụ Thọ 80 (80 tuổi âm)
PASS: Longevity digest email includes unsubscribe link
PASS: Longevity digest run 2 on same date skips duplicate (0 emails sent)
PASS: Longevity 7-day birthday reminder on 2027-05-10 sent=2, birthday_count=1
PASS: Longevity 7-day birthday run 2 skips duplicate
AFTER={"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}
PASS: DB counts returned to exact baseline after cleanup
ALL_GP11_PHP_TESTS_PASSED
```

#### 2b. Kiểm tra PHP / REST / `DvhcSyncService` / Bảo mật phần F (27/27 PASS)
```text
BASELINE={"persons":84,"relationships":131,"documents":0,"branches":1}
PASS: WP-Cron giapha_cron_dvhc_sync is scheduled (monthly)
PASS: Initial active_source is bundled
PASS: Bundled catalog has 34 new provinces and 3321 new wards
PASS: Bundled catalog has 63 old provinces and 10051 old wards
PASS: Mocked sync run 1 succeeded and wrote new synced catalog
PASS: After sync, active_source switches to synced
PASS: Resolving stored GSO code 20623 returns newly synced ward name
PASS: Resolving old ward 20617 (Xã Duy Trinh) maps to 1 new ward
PASS: Resolving split old ward 7 (Phường Cống Vị) returns 2 target new wards
PASS: Sync run 2 with identical data returns unchanged=true
PASS: API timeout returns WP_Error
PASS: After timeout: keeps synced catalog and records last_error
PASS: After timeout: active synced data remains intact
PASS: Wrong province count (10 instead of 34) is rejected
PASS: >5% ward count drift is rejected
PASS: After rejected syncs: valid synced catalog remains untouched
PASS: Cleanup restored clean bundled catalog
PASS: Admin POST /persons with structured residence fields -> 201
PASS: Admin GET /persons/{id} returns residence_street + old/new ward codes
PASS: Guest GET /persons/{id} leaks NO residence columns
PASS: Guest GET /snapshot leaks NO residence columns
PASS: Guest GET /dvhc/index -> 401
PASS: Guest POST /dvhc/sync -> 401
PASS: Non-admin member GET /persons/{id} leaks NO residence columns
PASS: Non-admin member GET /dvhc/index -> 403
PASS: Non-admin member POST /dvhc/sync -> 403
AFTER={"persons":84,"relationships":131,"documents":0,"branches":1}
PASS: DB counts returned to exact baseline after Part F PHP tests
ALL_PART_F_PHP_TESTS_PASSED
```

#### 3. Kiểm tra E2E Puppeteer (1440px + 390px + Guest Incognito)
```text
FIXTURE_READY
PASS: Logged in as temp E2E admin
PASS: Dashboard home displays completeness + longevity highlight cards
PASS: Documents list shows test document
PASS: Documents list shows 3 trang
PASS: Member detail shows formatted source line with trang 42
PASS: Clicking source opened viewer directly on page 42 (url=http://giaphahagia.local/gia-pha/tu-lieu/84c8d839-caca-4c63-a2bd-7f66a2f5af3e?trang=42, val=42)
PASS: Document viewer lists both attached persons on page 42
PASS: ArrowRight navigated to page 43 and updated URL (http://giaphahagia.local/gia-pha/tu-lieu/84c8d839-caca-4c63-a2bd-7f66a2f5af3e?trang=43)
PASS: ArrowLeft returned to page 42 and updated URL (http://giaphahagia.local/gia-pha/tu-lieu/84c8d839-caca-4c63-a2bd-7f66a2f5af3e?trang=42)
PASS: Completeness page shows progress header
PASS: Completeness page shows Chi ông Hà Văn Hanh
PASS: Completeness page has missing_second_parent rows with inline mother picker (con ông Hợi)
PASS: Inline mother fix succeeded (inline-save-mother-aa000000-0000-4000-8000-000000000051) and displayed Undo toast
PASS: Undo toast positioned bottom-left on desktop (left=24)
PASS: Clicking Hoàn tác restored missing_second_parent row cleanly
PASS: Longevity page lists GP11 Cụ Thọ 80 (Test) under Năm nay — Bính Ngọ (2026) as 80 tuổi âm
PASS: Longevity page lists GP11 Cụ Thọ 80 (Test) under Các cụ cao niên
PASS: Branches page lists Chi ông Hà Văn Hanh
PASS: Tree view displays branch filter selector and Khởi chi badge on Hà Văn Hanh
PASS: Mobile 390px has no horizontal overflow
PASS: Guest "Tôi biết, đề xuất bổ sung" opened prefilled form (http://giaphahagia.local/gia-pha/dong-gop?edit=aa000000-0000-4000-8000-000000000051&field=missing_second_parent)
PASS: Zero console/page errors (console=0, page=0)
ALL_GP11_E2E_PASSED
TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}
```

#### 3b. Kiểm tra E2E Puppeteer Phần F — Bộ chọn địa chỉ cũ/mới & Cài đặt ĐVHC (1440px + 390px)
```text
PARTF_FIXTURE_READY
PASS: Old ward Duy Trinh auto-filled new address: Xã Duy Xuyên, Thành phố Đà Nẵng
PASS: Composed residence preview matches spec
PASS: Saved member with structured old/new residence
PASS: Reopening edit form restored street, old ward, and new ward accurately
PASS: Accent-insensitive "hoa vang" matched "Huyện Hòa Vang"
PASS: Split commune Phường Cống Vị displays both target wards (Giảng Võ, Ngọc Hà)
PASS: Picking split option filled new ward: Phường Ngọc Hà
PASS: Mobile 390px AddressPicker has no horizontal overflow
PASS: Settings page shows DVHC status: Danh mục địa chỉ cập nhật lần cuối: 27/12/2026 · 34 tỉnh · 3.321 xã · nguồn provinces.open-api.vn
PASS: Zero console/page errors (console=0, page=0)
ALL_PART_F_E2E_PASSED
PARTF_TEARDOWN_OK persons=84 rels=131 docs=0 branches=1
```

#### 4. Ảnh chụp giao diện đã kiểm tra trực quan (`.ai-workflow/design/gp11/`)
- `dashboard-1440.png`
- `documents-1440.png`, `document-viewer-1440.png`, `document-viewer-390.png`, `member-sources-1440.png`
- `completeness-1440.png`, `completeness-390.png`, `contribute-prefill-1440.png`
- `branches-1440.png`, `branches-390.png`, `tree-branch-1440.png`
- `longevity-1440.png`, `longevity-390.png`
- `address-picker-1440.png`, `address-picker-390.png`

#### 5. Cập nhật tài liệu vận hành
- Đã cập nhật `app/public/wp-content/themes/lacadev-client-child/doc/GIAPHA-PRODUCTION.md`: bổ sung các bảng & thư mục mới vào mục sao lưu, thêm lịch cron thứ 6 (`giapha_cron_dvhc_sync`), và thêm mục 7 (Tư liệu gốc & ghi nguồn), mục 8 (Chi họ & phân công trưởng chi), mục 9 (Mừng thọ & cron nhắc mừng thọ tự động), mục 10 (Danh mục ĐVHC cũ/mới, giấy phép, đồng bộ hằng tháng & cập nhật tay).

---

### Lượt 1 — R1…R4

#### R1 — Thanh chọn kiểu xem + nút chức năng cố định khi cuộn & nút "Thêm thành viên"
- **Thanh cố định hợp nhất (`MembersViews.tsx`, `ViewToggle.tsx`, `BaseToolbar.tsx`, `MemberListToolbar.tsx`, `RootSelector.tsx`, `PersonSelector.tsx`, `PersonSelectorParts.tsx`, `TreeSearchBox.tsx`, `QuickEditToggle.tsx`, `TreeKinshipBar.tsx`, `MembersPage.tsx`, `ExportButton.tsx`):**
  - Dính ngay dưới `DashboardHeader` (`sticky top-14 sm:top-16 z-25 border-b border-line bg-raised print:hidden`), dưới header (`z-30`) và popup/menu/toast (`z-50`/`z-55`/`z-60`), nền đặc + viền dưới mảnh, không bóng nặng. Đổi `<main>` sang `overflow-x-clip` để cuộn cửa sổ giữ `position: sticky` hoạt động trên cả 3 chế độ (Danh sách, Sơ đồ cây, Mindmap) mà không ảnh hưởng kéo/zoom.
  - Desktop (`>= md`, 1 hàng gọn `height=61px`): `[Danh sách | Sơ đồ cây | Mindmap]` · `Gốc hiển thị` · `Chi` · ô `"Tìm trên sơ đồ"` · **`"Thêm thành viên"`** (hoặc `"Đề xuất thêm thành viên"` với khách/người không có quyền sửa → `/gia-pha/dong-gop`) · `"Chỉnh sửa/Đóng góp nhanh"` · nút **`"Công cụ"`** (popover gom Thu nhỏ/%/Phóng to/Về giữa, Xuất file, Xưng hô, Hiển thị & Bộ lọc).
  - Điện thoại (`< md`, 1 hàng gọn `height=65px <= 112px`): `[Danh sách | Cây | Mindmap]` (icon + chữ ngắn) + `"Thêm"` / `"Đề xuất"` + `"Công cụ"` (mở bảng trượt chứa tìm trên sơ đồ, gốc hiển thị, lọc chi, chỉnh sửa nhanh, zoom/mở rộng, xuất file, xưng hô, bộ lọc).
- **Hộp chọn bước đầu `QuickAddMemberLauncher.tsx`:**
  - Người có quyền sửa (toàn cục hoặc trưởng chi) bấm `"Thêm thành viên"` → mở hộp **"Thêm người này là … của …"** (Con / Vợ chồng / Cha mẹ / Anh chị em + `PersonSelector`), nối trực tiếp vào `QuickAddModal` của GP-10 (có Hoàn tác & focus). Trưởng chi ưu tiên người trong chi; chọn ngoài chi hoặc thêm cha/mẹ cho người khởi chi tự chuyển thành đề xuất (`/gia-pha/dong-gop?related=<id>&kind=<kind>`). Có nút **"Chưa rõ quan hệ — mở form đầy đủ"** → `/gia-pha/members/new` (hoặc `/gia-pha/dong-gop` nếu chỉ là trưởng chi).

#### R2 — Bộ chọn địa chỉ: đồng bộ tỉnh mới khi đổi xã cũ / tỉnh cũ / huyện cũ
- **`dvhcHelpers.ts` & `dvhcHelpers.test.ts`**: `resolveOldWardTargets()` trả thêm `commonProvinceCode` (mã tỉnh mới chung nếu mọi xã ứng viên cùng 1 tỉnh như Hà Nội `'1'`, hoặc `''` nếu tách sang nhiều tỉnh khác nhau / không có ứng viên).
- **`AddressPicker.tsx`**:
  - Đổi tỉnh cũ hoặc huyện cũ → xoá xã cũ, kết quả chuyển đổi, tỉnh mới và xã mới đang chọn.
  - Đổi xã cũ → xoá xã mới đang chọn; xã cũ 1→1 tự điền tỉnh mới + xã mới; xã cũ bị tách (vd `Phường Cống Vị, Quận Ba Đình, Hà Nội`) đồng bộ `Tỉnh / Thành mới` sang `Thành phố Hà Nội` (không còn giữ tỉnh cũ `Đà Nẵng`) và để trống `Xã / Phường mới` chờ chọn đúng phường.

#### R3 — "Thông tin còn thiếu" & form đóng góp: danh sách chọn mẹ mặc định để trống
- **`CompletenessPage.tsx`**: ô chọn mẹ mặc định `""` (`"— Chọn bà —"` / `"— Chọn ông —"` / `"— Chọn cha / mẹ —"`), nút `"Chọn mẹ này"` bị khoá (`disabled`) cho tới khi người dùng chọn rõ 1 bà, có guard chặn lưu nếu trống.
- **`ContributeMemberPage.tsx`**: danh sách vợ của cha mặc định `""` (`"— Chọn bà —"`).

#### R4 — Gắn album với một hoặc nhiều người, hiện trong popup xem nhanh
- **Schema `DB_VERSION = 1.3.2` (`Schema.php`):** tạo bảng `wp_gp_gallery_album_persons (album_id, person_id, PRIMARY KEY (album_id, person_id), KEY person_id)` qua `dbDelta` idempotent.
- **Backend (`GalleryAlbumRepository.php`, `GalleryController.php`, `GalleryModerationService.php`, `MemberService.php`, `SnapshotController.php`):**
  - `POST/PATCH /giapha/v1/gallery/albums` nhận `person_ids` (kiểm tồn tại trong `gp_persons`, tối đa 50, cap `giapha_manage`), ghi `AuditLog`, `DataVersion::bump()`.
  - Xoá album hoặc xoá người (`MemberService::deletePerson`) tự xoá sạch liên kết trong `gp_gallery_album_persons`.
  - `POST /giapha/v1/gallery/submit` lưu `person_ids` khách chọn cùng album chờ duyệt; `approve_album` nhận và áp `edits.person_ids`.
  - `GET /giapha/v1/gallery?member=<id>` lọc theo cả `gp_gallery_album_persons` lẫn tag ảnh cũ.
  - `GET /giapha/v1/snapshot` trả map `person_albums: { [person_id]: { count, albums: [tối đa 3 album approved mới nhất] } }` bằng 2 truy vấn, 0 N+1; album chờ duyệt không bao giờ lộ ra khách.
- **Giao diện quản trị & đóng góp:**
  - wp-admin "Thư viện ảnh" (`PersonMultiPicker.js`, `AlbumsManager.js`, `AlbumEditModal.js`, `PendingModerator.js`, `gallery.scss`): thêm bộ chọn nhiều **"Người liên quan"** (tìm có/không dấu, hiện đời + dòng dõi phân biệt trùng tên) trong tạo album, sửa album và duyệt album chờ.
  - SPA (`AlbumPersonsPicker.tsx`, `GalleryAlbumGridAndViewer.tsx`, `UploadTagField.tsx`, `ModerationPage.tsx`): gắn/sửa người liên quan trực tiếp trên album và ở trang Chờ duyệt; trình xem album hiện dòng **"Người liên quan:"** bấm mở chi tiết người.
  - Block công khai `/thu-vien-anh/` (`gp-gallery/render.php`, `gp-public-blocks.js`, `gp-gallery/style.scss`): thêm bộ lọc **"Theo người"** (`?member=<id>`), dòng **"Người liên quan:"** bấm mở `/gia-pha/members/<id>` trong trình xem album, và ô tuỳ chọn **"Album này liên quan đến ai?"** trong modal gửi ảnh công khai.
- **Hiển thị trên gia phả:**
  - **`PersonQuickCard.tsx` + `quickCardAlbums.ts` + `quickCardAlbums.test.ts`**: mục **"Album ảnh"** tối đa 3 ảnh bìa nhỏ kích thước cố định `72×72px` (`loading="lazy"`, `alt` = tên album, không giật bố cục khi ảnh tải) kèm tên + năm và `"+N album"` nếu > 3; bấm mở `/thu-vien-anh/?album=<id>`. Không có album thì ẩn hẳn mục này.
  - **`MemberDetailContent.tsx`**: mục **"Album liên quan"** dùng lại lưới thẻ album có `+N` của thư viện (`GalleryAlbumGridAndViewer`).

#### Kết quả kiểm tra nguyên văn (Lượt 1 — R1…R4)
1. **Static checks, Unit tests & Build:**
```text
PHP_LINT_OK
TYPECHECK_OK
Test Suites: 67 passed, 67 total
Tests:       962 passed, 962 total
✖ 234 problems (0 errors, 234 warnings)
LINT_OK
BUILD_ALL_OK (build:theme, build:blocks + admin-gallery + gp-gallery, build:giapha, critical; i18n:giapha updated laca.pot)
```

2. **PHP/REST tests (R4):**
```text
PASS: Schema DB_VERSION migrated to 1.3.2 idempotently
PASS: Table wp_gp_gallery_album_persons exists
BASELINE={"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
PASS: POST /gallery/albums rejects nonexistent person_id -> 400
PASS: POST /gallery/albums rejects > 50 person_ids -> 400
PASS: POST /gallery/albums with 2 person_ids -> 201
PASS: Created album returns 2 person_ids
PASS: Created album returns 2 persons summaries
PASS: Guest GET /snapshot -> 200
PASS: Guest snapshot shows exactly 1 approved album for Person A (pending excluded)
PASS: Guest snapshot shows 1 approved album for Person B
PASS: Guest snapshot album id matches approved album
PASS: Guest GET /gallery?member=A returns only approved album (pending excluded)
PASS: PATCH /gallery/albums/{id} updated person_ids -> 200
PASS: Updated album now linked only to Person A
PASS: Snapshot map removed Person B immediately
PASS: MemberService::deletePerson(A) succeeded
PASS: Deleting Person A automatically removed all gp_gallery_album_persons rows
ALL_R4_PHP_TESTS_PASSED
AFTER={"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
PASS: DB counts returned to exact baseline after R4 PHP tests
```

3. **E2E Puppeteer (R1, R2, R3 — 1440px + 390px + Guest):**
```text
BASELINE {"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}
PASS: Logged in as temp E2E admin
PASS: Desktop tree toolbar position is sticky (sticky)
PASS: Desktop sticky toolbar sits right below header (bar.top=64, header.bottom=65)
PASS: Desktop sticky toolbar is compact single row (height=61px)
PASS: Search box does not overlap Add button (searchRight=932, addBtnLeft=940)
PASS: Desktop 1440px has no horizontal overflow
PASS: Desktop "Công cụ" popover groups Zoom, Về giữa, Xuất file, Xưng hô, and Filters
PASS: QuickAddMemberLauncher shows relation prompt and full-form fallback
PASS: Quick add created "GP11 R1 Child Test" and showed Undo toast
PASS: Child saved to DB (persons=86)
PASS: Clicking Hoàn tác removed test child cleanly (persons=85)
PASS: List view sticky toolbar remains pinned at scrollY=800 (top=64, height=61)
PASS: Mobile 390px List sticky bar pinned (scrollY=800, top=56, height=65px <= 112, overflowX=false)
PASS: Mobile 390px Tree sticky bar compact (top=56, height=65px <= 112, overflowX=false)
PASS: Mobile "Công cụ" sheet contains tree search
PASS: After picking Duy Trinh, new province auto-filled: Thành phố Đà Nẵng
PASS: Switching old province to Hà Nội cleared stale Đà Nẵng (now: "Chọn tỉnh/thành mới…")
PASS: After picking split ward Phường Cống Vị, new province synced to Hà Nội ("Thành phố Hà Nội")
PASS: New ward cleared waiting for split choice ("Chọn xã/phường mới…")
PASS: Split alert lists Giảng Võ and Ngọc Hà
PASS: Completeness mother select defaults to empty "— Chọn bà —"
PASS: "Chọn mẹ này" button is disabled before selecting a mother
PASS: Selecting mother "Nguyễn Thị Bảy" enabled "Chọn mẹ này" button
PASS: ContributeMemberPage mother select defaults to empty "— Chọn bà —"
PASS: Guest sees "Đề xuất thêm thành viên" linking to /gia-pha/dong-gop
PASS: Zero console/page errors (console=0, page=0)
ALL_GP11_R1_R3_E2E_PASSED
TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"document_pages":0,"person_sources":0,"submissions":1,"branches":1}
```

4. **E2E Puppeteer (R4 — 1440px + 390px):**
```text
BASELINE {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
PASS: Logged in as temp E2E admin
PASS: QuickCard shows Album ảnh section with title and year ("Album ảnhGiỗ cụ A năm 2026 (Test)2026")
PASS: QuickCard album links to /thu-vien-anh/?album=2d6b9674-cbd0-48bd-a72c-c0ddd0063432
PASS: QuickCard thumbnail has fixed 72px height, lazy loading, and alt="Giỗ cụ A năm 2026 (Test)"
PASS: Public gallery viewer opened correct album: "Giỗ cụ A năm 2026 (Test)"
PASS: Public album viewer lists 2 clickable related persons (GP11 R4 Cụ A, GP11 R4 Cụ B)
PASS: Public gallery ?member= filter selects person A and shows linked album
PASS: MemberDetailPage renders "Album liên quan" with the linked album card
PASS: Mobile 390px QuickCard with albums has no horizontal overflow
PASS: After deleting album, "Album ảnh" section no longer appears in QuickCard
PASS: Zero console/page errors (console=0, page=0)
ALL_GP11_R4_E2E_PASSED
R4_TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
```

5. **Ảnh chụp mới / cập nhật đã kiểm tra trực quan (`.ai-workflow/design/gp11/`):**
- `sticky-toolbar-1440.png`, `sticky-toolbar-390.png`
- `address-picker-1440.png`
- `completeness-1440.png`
- `quick-card-albums-1440.png`, `quick-card-albums-390.png`

---

### Lượt 2 — R5

#### Thay đổi thực hiện
1. **Mặc định hiển thị Mindmap & giữ đúng đích các link chủ động:**
   - `utils/viewMode.ts` & `utils/viewMode.test.ts`: đổi `DEFAULT_VIEW_MODE` sang `'mindmap'` (vào `/gia-pha/members` không có `?view=` mở Mindmap trên cả desktop và điện thoại).
   - `MobileBottomNav.tsx`: dùng `parseViewMode`, giữ `"Danh sách"` → `/dashboard/members?view=list`, đổi `"Sơ đồ"` → `/dashboard/members?view=mindmap`.
   - `gp-hero/block.json`, `gp-hero/render.php`, `gp-cta/block.json`, `gp-cta/render.php`: đặt URL mặc định của nút `"Danh sách thành viên"` thành `/gia-pha/members?view=list`, giữ `"Xem cây gia phả"` → `/gia-pha/members?view=tree`, thêm `<input type="hidden" name="view" value="list">` cho ô tìm kiếm hero để tìm `?q=` mở đúng chế độ Danh sách.
2. **Khách chưa đăng nhập (`isGuest`) không thấy nút/chữ "Đề xuất" hay "Đóng góp nhanh" bên ngoài:**
   - `MembersViews.tsx`: ẩn nút `"Đề xuất thêm thành viên"` / `"Đề xuất"` trên thanh cố định (cả desktop & mobile) và ẩn `QuickEditToggle` với `isGuest`.
   - `QuickEditToggle.tsx`: trả về `null` khi `isGuest`.
   - `MindmapNode.tsx`, `FamilyNodeCard.tsx`, `MemberTableView.tsx`: không hiển thị nút `"⋯ Đề xuất"` / cột thao tác trên thẻ hoặc dòng khi `isGuest` (kể cả khi `localStorage` từng bật `quickEditMode`).
   - Giữ nguyên: nút `"Đóng góp thành viên"` trên header (`DashboardHeader.tsx`), trang `/gia-pha/dong-gop`, các nút đề xuất trong popup xem nhanh (`PersonQuickCard.tsx`: `"Báo đã mất"`, `"⋯ Đề xuất"`) và trang chi tiết người (`MemberDetailContent.tsx`: `"Đề xuất sửa"`).
3. **Bố cục Mindmap trên điện thoại (`< md`, giữ nguyên desktop `>= md`):**
   - `MindmapTree.tsx`: `< md` dùng `w-full max-w-full overflow-x-clip` để không bao giờ cuộn ngang; `>= md` giữ nguyên `min-w-max overflow-x-auto`.
   - `PersonAvatarCircle.tsx`: thêm kích thước `size='2xs'` (`24×24px`) cho avatar vợ/chồng trên điện thoại; giữ `size='sm'` (`36×36px`) cho avatar chính.
   - `MindmapNode.tsx`:
     - Thẻ rộng hết phần còn lại của hàng (`w-full min-w-0`), thụt lề `14px` mỗi đời (`pl-3.5`) cho đời 1–6 và tự giảm còn `8px` (`pl-2`) khi sâu `> 6` cấp; đường nối mảnh `1px`.
     - Nút mở/thu nhánh đặt **bên trong thẻ**, bên trái avatar, vùng bấm `44×44px` (`min-h-11 min-w-11`), hiện số con khi thu gọn (badge số trên nút + pill `"▸ N người con"`).
     - Tên `16px` đậm (`text-base font-bold`), nhãn `"Đời X"` nhỏ đặt cạnh tên (`md:order-first` giữ nguyên thứ tự desktop), nhãn `"Khởi chi: …"` xuống dòng riêng.
     - Vợ/chồng xếp **dưới tên trong cùng thẻ** (`MobileSpouseRow`), mỗi người một hàng `min-h-11` gồm avatar `24px`, nhãn nhỏ (`Vợ cả`/`Vợ kế`/`Chồng`/`Vợ`) và **họ tên đầy đủ** tự xuống dòng, chạm mở popup của người đó.
     - Mặc định không có nút `"⋯"` trên thẻ; khi người đã đăng nhập bật `"Chỉnh sửa nhanh"` trên điện thoại, chỉ hiện 1 nút icon `"⋯"` `40×40px` không chữ có `aria-label` ở góc phải thẻ.

#### Kết quả kiểm tra nguyên văn (Lượt 2 — R5)
1. **Static checks, Unit tests & Build:**
```text
PHP_LINT_OK
TYPECHECK_OK
Test Suites: 67 passed, 67 total
Tests:       962 passed, 962 total
✖ 234 problems (0 errors, 234 warnings)
LINT_OK
BUILD_ALL_OK (build:theme, build:blocks, build:giapha, critical; i18n:giapha updated laca.pot)
```

2. **E2E Puppeteer (R5 — 1440px, 390px, 360px; khách + quản trị có/không bật Chỉnh sửa nhanh):**
```text
BASELINE {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
PASS: Default /gia-pha/members opens Mindmap on 1440px (active="MindmapMindmap")
PASS: Header preserves "Đóng góp thành viên" link for guests
PASS: Guest 1440px (mindmap) has ZERO "Đề xuất" text / quick-edit toggle / propose sticky button (hits=[])
PASS: Guest 1440px (tree) has ZERO "Đề xuất" text / quick-edit toggle / propose sticky button (hits=[])
PASS: Guest 1440px (list) has ZERO "Đề xuất" text / quick-edit toggle / propose sticky button (hits=[])
PASS: Mobile 390px default opens Mindmap (active="MindmapMindmap")
PASS: MobileBottomNav "Sơ đồ" links to ?view=mindmap (/gia-pha/members?view=mindmap)
PASS: Mobile 390px Mindmap has ZERO horizontal overflow (scrollW=390 <= innerW=390)
PASS: Mobile 390px renders 4 spouse rows all inside viewport (maxRight=369 <= 390)
PASS: Guest 390px Mindmap has ZERO "Đề xuất" outside popup
PASS: Guest tapping card on 390px opens QuickCard with Đề xuất, Xưng hô, and Chi tiết
PASS: Guest MemberDetailPage retains "Đề xuất sửa" action
PASS: Mobile 360px deep Mindmap has ZERO horizontal overflow (scrollW=360 <= innerW=360)
PASS: Mobile 360px keeps all 13 spouse rows inside viewport (maxRight=339 <= 360)
PASS: Logged in as temp admin
PASS: Admin 390px Mindmap has zero ⋯ buttons on cards before enabling Quick Edit
PASS: Admin 390px Quick Edit shows icon-only 40x40 ⋯ buttons with aria-label (count=13, size=40x40, aria="Sửa nhanh Hà Văn Tăng")
PASS: Admin 390px Quick Edit Mindmap has ZERO horizontal overflow (scrollW=390 <= 390)
PASS: Zero console/page errors (console=0, page=0)
ALL_GP11_R5_E2E_PASSED
R5_TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
```

3. **Ảnh chụp đã kiểm tra trực quan (`.ai-workflow/design/gp11/`):**
- `mindmap-mobile-360.png`
- `mindmap-mobile-390.png`
- `mindmap-mobile-quickedit-390.png`
- `mindmap-1440.png`

---

### Lượt 3 — R6

#### Thay đổi thực hiện
- **`MindmapNode.tsx`**:
  - Đưa nút lớp phủ mở popup xuống dưới (`absolute inset-0 z-0`) và đặt hàng nội dung ở trên (`pointer-events-none relative z-10`) để chạm vào tên/avatar/vùng trống vẫn bấm xuyên xuống lớp phủ mở popup, còn mọi phần tử tương tác con (nút mở/thu nhánh trên mobile `mindmap-mobile-toggle-*`, nút `"⋯"` 40×40 trên mobile `quick-edit-btn-mobile-*`, nút `"⋯ Sửa"` trên desktop `quick-edit-btn-*`, cụm vợ/chồng desktop `<SpouseChips />`, dòng vợ/chồng mobile `MobileSpouseRow`) đều có `pointer-events-auto relative z-20` nằm thực sự trên lớp phủ.
  - Bỏ nhãn lặp `"▸ N người con"` (chỉ giữ số con gọn ngay trên nút mở/thu nhánh `› N` kèm `aria-label` đầy đủ).
- **`FamilyNodeCard.tsx` & `PersonAvatarCircle.tsx`**:
  - Rà và đồng bộ lớp phủ thẻ về `z-10`, giữ nút `"⋯ Sửa"` là phần tử con trực tiếp `pointer-events-auto relative z-30` trên lớp phủ; bỏ `pointer-events-auto` dư trên `.gp-av-lotus` để chạm bất kỳ điểm nào trên avatar cũng ăn vào nút thẻ.

#### Kết quả kiểm tra nguyên văn (Lượt 3 — R6)
1. **Static checks, Unit tests & Build:**
```text
PHP_LINT_OK
TYPECHECK_OK
Test Suites: 67 passed, 67 total
Tests:       962 passed, 962 total
✖ 234 problems (0 errors, 234 warnings)
LINT_OK
BUILD_ALL_OK (build:theme, build:blocks, build:giapha, critical; i18n:giapha updated laca.pot)
```

2. **E2E Puppeteer với `page.touchscreen.tap` và `document.elementFromPoint` (390px + 360px + 1440px):**
```text
BASELINE {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
PASS: No duplicate "▸ N người con" badge alongside toggle button count
PASS: 390px elementFromPoint at toggle center (67,422) hits toggle button directly (hit=svg, target=Mở nhánh của Hà Văn Cầm (8 người con))
PASS: 390px touchscreen.tap on toggle expanded branch (aria-expanded=true) with NO popup
PASS: Expanded branch rendered children of Hà Văn Cầm
PASS: 390px second touchscreen.tap collapsed branch (aria-expanded=false) with NO popup
PASS: 390px elementFromPoint on person name hits card overlay button (Hà Văn Cầm)
PASS: 390px touchscreen.tap on person name opened QuickCard popup
PASS: 390px elementFromPoint on spouse row hits spouse button directly (Vợ: Đoàn Thị Khái)
PASS: 390px touchscreen.tap on spouse row opened spouse QuickCard popup
PASS: 360px elementFromPoint at toggle center hits toggle button directly
PASS: 360px touchscreen.tap expanded branch without popup and zero overflow (scrollW=360 <= 360)
PASS: Logged in as temp admin
PASS: 390px elementFromPoint at ⋯ center hits ⋯ button directly (Sửa nhanh Hà Văn Tăng)
PASS: 390px touchscreen.tap on ⋯ opened QuickActionMenu with NO QuickCard popup
PASS: 1440px elementFromPoint at desktop Mindmap arrow hits toggle directly (Nhánh Hà Văn Cầm)
PASS: 1440px desktop click on Mindmap arrow expanded branch with NO popup
PASS: 1440px second desktop click on Mindmap arrow collapsed branch cleanly
PASS: 1440px Mindmap elementFromPoint at ⋯ Sửa hits button directly (Sửa nhanh Hà Văn Tăng)
PASS: 1440px FamilyTree elementFromPoint at ⋯ Sửa hits button directly (Sửa nhanh Hà Văn Tăng)
PASS: Zero console/page errors (console=0, page=0)
ALL_GP11_R6_E2E_PASSED
R6_TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"gallery_album_persons":0,"submissions":1,"branches":1}
```

3. **Ảnh chụp đã kiểm tra trực quan (`.ai-workflow/design/gp11/`):**
- `mindmap-mobile-expanded-390.png`

---

### Commit & push
- **Quét secret trước khi commit:** chỉ khớp tên khoá cấu hình (`secret_key` trong `GuestGuard.php`, lệnh grep trong `TASK_STATE.md`, ghi chú tên option trong `GP-08-TASK_STATE.md`), **0 giá trị bí mật thật**.
- **Loại trừ trong `.gitignore`:** `/app/giapha-backups/`, `/info/`, `/.ai-workflow/data/`, `*.po~` (không commit dữ liệu gia phả thật, bản sao lưu, bản build `dist/`, hay tệp `en_US.po~`).
- **Danh sách 9 commit mới (`git log --oneline 184d3bb..HEAD`):**
```text
3e0082b chore: update AI workflow state and GP-09 to GP-11 references
abd148b docs(giapha): update production guide
942ca36 chore(i18n): update laca translations template
763e007 feat(blocks): add gallery teaser and member list entry points
3c8c986 feat(child): add admin gallery manager and compact footer
c228f06 feat(giapha): add quick edit, sticky toolbar and mobile mindmap
91c0e4d feat(giapha): add bundled administrative units data
6b23459 feat(giapha): add sources, branches, longevity and quick-add APIs
9ad2e85 chore(git): ignore family source data and editor backups
```
- **Kiểm tra sau commit:** full build (`build:theme`, `build:blocks`, `build:giapha`, `critical`) + lint (`lint:scripts` 0 errors, `lint:styles` 0 errors) đều exit 0; `git status --short` sạch trước khi push.
- **Kết quả `git push origin master`:**
```text
To github.com:lacadev/giaphahagia.git
   184d3bb..3e0082b  master -> master
```

## REVIEW_FEEDBACK

## FINAL_REPORT
Hoàn thành toàn bộ GP-11 (Phần 0, A, B, C, D, F, E):
- Schema lên `DB_VERSION 1.3.1` (`gp_documents`, `gp_document_pages`, `gp_person_sources`, `gp_branches`, `gp_branch_managers`, `persons.status_confirmed`, `subscribers.notify_longevity`, `gp_person_private.residence_street`, `residence_old_ward_code`, `residence_new_ward_code`), migrate idempotent, seed 1 chi thật `"Chi ông Hà Văn Hanh"`.
- Bộ dữ liệu ĐVHC gói sẵn trong `resources/data/dvhc/` (từ `provinces.open-api.vn` + `tranngocminhhieu/vietnamadminunits` MIT) kết hợp `DvhcSyncService` đồng bộ hằng tháng phía máy chủ kèm kiểm tra hợp lệ/giữ bản cũ khi lỗi và nút cập nhật tay.
- Tất cả kiểm tra tĩnh (`php -l`, `tsc`, `eslint`, `stylelint`), 66/66 suite Jest (959 tests), 78/78 kiểm tra PHP/REST/Cron/DVHC (51 + 27), và toàn bộ E2E Puppeteer (1440px + 390px + khách) đều pass với 0 lỗi console/page.
- Dữ liệu test đã dọn sạch hoàn toàn; dữ liệu thật hiện có (`84` người, `131` quan hệ, `1` submission thật, `1` chi `"Chi ông Hà Văn Hanh"`, `0` tư liệu test) còn nguyên vẹn.
- Không sửa parent theme, không cài/gỡ package, không đọc/chép thư mục `info/`, không commit, không còn tiến trình chạy nền.

GP-11 đạt (review 27/12/2026, sau lượt 3):
- Tư liệu gốc + ghi nguồn từng người; "Thông tin còn thiếu" (7 kiểm tra, % theo chi); phân quyền theo chi (chi thật "Chi ông Hà Văn Hanh", quyền chặn phía server); mừng thọ (tuổi âm, email mùng 1 tháng Chạp); bộ chọn địa chỉ cũ/mới + đồng bộ hằng tháng provinces.open-api.vn, bảng chuyển đổi MIT.
- Lượt 1–3: thanh dính + "Thêm thành viên", sửa tỉnh mới, ô chọn mẹ trống, album gắn người hiện trong popup; mặc định Mindmap, Mindmap điện thoại gọn; khách không thấy "Đề xuất" bên ngoài; nút mở/thu nhánh không còn bị lớp phủ đè.
- Reviewer chạy lại: typecheck exit 0, jest 962/962, `yarn lint` exit 0; khách không đọc được địa chỉ/SĐT/trưởng chi; dữ liệu thật giữ nguyên (84 người, 131 quan hệ).

## COMMIT_PLAN (GP-08b → GP-11 — người dùng cho phép Antigravity commit + push sau khi review DONE, từ 27/12/2026)
Repo gốc `/Users/lacadev/Documents/wordpress/giaphahagia`, nhánh `master`, remote `origin`. Code từ GP-08b đến GP-11 chưa commit (~180 file).

1. Trước khi commit: `git status`, `git diff --stat`; quét secret (`grep -rIE "(sk-[A-Za-z0-9]{20}|AIza[0-9A-Za-z_-]{30}|-----BEGIN (RSA|PRIVATE)|secret_key|recaptcha.*secret)"` trên file sắp commit — chỉ được thấy tên biến/khoá cấu hình, không có giá trị thật). Có giá trị thật → dừng, ghi log.
2. **Không commit:** `app/giapha-backups/`, `info/`, `.ai-workflow/data/` (dữ liệu gia phả thật dạng JSON), `theme/languages/*.po~`, `dist/`/build tái sinh (repo không track), file test tạm. Thêm vào `.gitignore` gốc: `/.ai-workflow/data/` và `*.po~` (giữ 2 dòng `/app/giapha-backups/`, `/info/` đã có).
3. Chia commit theo nhóm, `git add <đường dẫn cụ thể>` (không `git add -A`), Conventional Commits tiếng Anh, header ≤ 72 ký tự, body gạch đầu dòng nêu cái gì/tại sao. Gợi ý (gộp/tách hợp lý nếu file chồng chéo, mỗi commit phải build được):
   - `chore(git): ignore family source data and editor backups` — `.gitignore`.
   - `fix(giapha): harden health, reminder prefs and guest gates` — phần vá bảo mật GP-08b nếu tách được; không tách được thì nêu trong body của commit backend.
   - `feat(giapha): add sources, branches, longevity and quick-add APIs` — `app/src/GiaPha/**` (Schema 1.3.2, REST, services, cron, đồng bộ ĐVHC, menu admin).
   - `feat(giapha): add bundled administrative units data` — `resources/data/dvhc/**` (kèm `LICENSE.txt`, `meta.json`; body ghi nguồn provinces.open-api.vn + vietnamadminunits MIT).
   - `feat(giapha): add quick edit, sticky toolbar and mobile mindmap` — `resources/scripts/giapha/**` (+ test).
   - `feat(child): add admin gallery manager and compact footer` — `resources/scripts/admin/**`, `resources/styles/admin/**`, `resources/build/webpack.blocks.js`, `theme/footer.php`, `resources/styles/theme/**`, `resources/scripts/theme/**`, `theme/giapha/app-shell.php`.
   - `feat(blocks): add gallery teaser and member list entry points` — `block-gutenberg/giaphahagia-blocks-site/**`.
   - `chore(i18n): update laca translations template` — `theme/languages/laca.pot` (+ `.po/.mo` nếu đổi).
   - `docs(giapha): update production guide` — `doc/GIAPHA-PRODUCTION.md`, `app/src/GiaPha/Demo/README.md`.
   - `chore: update AI workflow state and GP-09 to GP-11 references` — `.ai-workflow/TASK_STATE.md`, `.ai-workflow/archive/**`, `.ai-workflow/design/gp09..gp11/**`.
   - Mỗi commit kết thúc bằng dòng: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (đúng quy ước repo đang dùng).
4. Sau khi commit xong: `yarn build` + `yarn lint` ở child theme vẫn exit 0; `git status` sạch (trừ file bị loại ở bước 2); `git push origin master` (không `--force`, không rebase; bị từ chối thì dừng, ghi log).
5. Ghi vào EXECUTION_LOG mục "Commit & push": danh sách `git log --oneline` các commit mới + kết quả push.
