# STATUS: DONE

ITERATION: 1
TASK: GP-22 — Thư viện ảnh: nhắc cách lấy ngày, hộp thông báo SweetAlert2 khi tải ảnh, thêm ảnh vào album có sẵn

## CURRENT_PLAN

### Yêu cầu người dùng
1. Ô "Ngày chụp" để trống thì album lấy ngày chụp ghi trong ảnh (EXIF) — **giữ cách này**, chỉ thêm dòng nhắc để người gửi biết (hướng 1 đã chọn).
2. Khi đang tải/nén ảnh: hiện thông báo bằng **sweetalert2** để người gửi biết rõ đang làm gì; tải xong báo thành công rồi **tự đóng** hộp tải ảnh. Hiện tại chỉ hiện dòng chữ xanh "Đã tiếp nhận…" trong modal và modal đứng yên không đóng.
3. Người dùng **bổ sung ảnh vào album đã có** (hiện chưa có chức năng này).

### Hiện trạng (Claude đã kiểm)
- Form tải ảnh công khai: `block-gutenberg/giaphahagia-blocks-site/gp-gallery/render.php` (~dòng 300–380, ô ngày `#gp-up-date` ~dòng 340); xử lý gửi ở `resources/scripts/theme/components/gp-public-blocks.js` ~dòng 1240–1350 (`fetch(cfg.apiSubmit)`, thành công chỉ đặt `uploadMsg` + `uploadForm.reset()`).
- **Không nén ở trình duyệt**: máy chủ nén trong `MediaStorage` (đọc EXIF `taken_at` ở đó). Ngày album: `GalleryController.php:718` `$albumDate = $manualDate ?? ($uploaded[0]['opt']['taken_at'] ?? null)`. **Không thêm nén phía trình duyệt** (vẽ lại qua canvas làm mất EXIF → hỏng mục 1).
- `sweetalert2` đã có trong `package.json` của child (`^11.10.5`). Parent có mẫu tải động `lacadev-client/resources/scripts/theme/swal-lazy.js` (không import chéo sang parent).
- Ảnh có `status` riêng (`gp_gallery.status`), album có `status` riêng. Danh sách công khai chỉ lấy ảnh `approved` (`findImagesByAlbumIds`), nên ảnh `pending` nằm trong album `approved` sẽ không hiện ra ngoài.
- Dọn tự động: `GalleryModerationService::pruneExpiredPending()` bước 2 xoá **mọi ảnh pending quá hạn** (`GalleryRepository::findExpiredPending`, không lọc album) → ảnh bổ sung không duyệt cũng tự xoá sau 14 ngày, không cần sửa.
- Duyệt: `GET /gallery/pending` (`GalleryController.php:591`) chỉ trả album `status = pending` → **ảnh bổ sung vào album đã duyệt hiện sẽ không lọt vào màn duyệt**. `approveMany`/`rejectMany` (duyệt/xoá theo id ảnh) đã có. Màn duyệt: `resources/scripts/giapha/src/pages/ModerationPage.tsx` (cũng là màn của menu quản trị Thư viện ảnh).

### 1. Dòng nhắc dưới ô "Ngày chụp"
`gp-gallery/render.php`: dưới `#gp-up-date` thêm `<p id="gp-up-date-help" class="gp-form-help">` "Để trống thì lấy ngày chụp ghi trong ảnh; ảnh không có ngày thì lấy ngày tải lên." và `aria-describedby="gp-up-date-help"` trên input. Dùng class chữ phụ đã có (cùng kiểu dòng "Để lại nếu muốn Ban quản trị liên hệ lại."), không tạo style mới nếu đã có.

### 2. SweetAlert2 khi gửi ảnh (form công khai, cả khách lẫn quản trị)
- Tạo `resources/scripts/theme/components/gp-swal.js`: tải động `import(/* webpackChunkName: "sweetalert2" */ 'sweetalert2')` cache 1 promise (giống mẫu parent), export `loadSwal()`. Gọi `loadSwal()` sớm khi mở modal tải ảnh để lúc bấm Gửi thường đã sẵn. Không đưa sweetalert2 vào bundle chính.
- Chữ trong hộp lấy từ `cfg.i18n` (PHP in qua `data-gp-gallery`), **không ghi cứng chữ trong JS**. Màu nút xác nhận theo token chính của theme (`confirmButtonColor` lấy từ CSS variable/`getComputedStyle`, không hex cứng); font kế thừa site; đặt `customClass` để scope style trong `_gp-common.scss` nếu cần.
- Đổi `fetch` gửi ảnh sang **`XMLHttpRequest`** để có tiến độ upload:
  1. Bấm Gửi (đã qua kiểm tra hiện có: thiếu file, >10 file, thiếu họ tên → vẫn báo bằng dòng chữ trong form như cũ, không bật Swal).
  2. Mở Swal loading (không cho bấm ra ngoài/Esc đóng, `showConfirmButton: false`, `Swal.showLoading()`): tiêu đề "Đang tải ảnh lên…", nội dung "Đã tải 45% · 3 ảnh" + thanh tiến độ (`<progress>` trong `html`, cập nhật bằng `Swal.getHtmlContainer()`), dòng phụ "Vui lòng không đóng trang."
  3. Upload đạt 100% mà máy chủ chưa trả lời → đổi nội dung thành "Đang nén và xử lý ảnh…" (máy chủ đang nén) — giữ loading.
  4. Thành công → `Swal.fire({ icon: 'success', title: 'Đã gửi ảnh', text: <khách: 'Ảnh sẽ hiển thị sau khi Ban quản trị duyệt (không duyệt sẽ tự xoá sau 14 ngày).' | quản trị: 'Ảnh đã hiển thị trên thư viện.'>, timer: 3000, timerProgressBar: true, showConfirmButton: true, confirmButtonText: 'Đóng' })`; **đồng thời đóng modal tải ảnh** (dùng đúng hàm đóng modal hiện có), `reset` form, xoá chip người được gắn, xoá dòng `uploadMsg`. Quản trị: tải lại danh sách như hiện tại (`loadPage(1,false)`, hoặc nạp lại album đang xem ở mục 3).
  5. Lỗi (HTTP lỗi/mạng/timeout) → `Swal.fire({ icon: 'error', title: 'Chưa gửi được ảnh', text: <message từ server hoặc chữ lỗi mặc định> })`; **modal giữ nguyên dữ liệu đã nhập** để gửi lại; nút Gửi bật lại.
- Không còn để dòng xanh "Đã tiếp nhận…" đứng trong modal.

### 3. Thêm ảnh vào album có sẵn
**Giao diện (trình xem album công khai, `gp-public-blocks.js` ~dòng 590–760, markup trong `gp-gallery/render.php`):**
- Thanh trên của trình xem album thêm nút **"Thêm ảnh vào album"** (icon dấu cộng + chữ, cùng kiểu nút phụ đang có). Chỉ hiện khi khối thư viện đang cho phép gửi ảnh (cùng điều kiện đang hiện nút "Tải ảnh lên").
- Bấm → mở **cùng modal tải ảnh** ở chế độ "thêm vào album":
  - Tiêu đề modal: "Thêm ảnh vào album" + dòng tên album (đậm) bên dưới.
  - **Ẩn** các ô thuộc về album: Phân loại, Tiêu đề album, "Album này liên quan đến ai?" — ảnh mới theo phân loại/ngày của album. **Giữ**: Chọn ảnh, Ngày chụp (tuỳ chọn, kèm dòng nhắc mục 1 — áp cho từng ảnh mới, không đổi ngày album), Mô tả/chú thích, Họ tên người gửi*, SĐT/email.
  - Gửi kèm `album_id` (hidden input). Đóng modal hoặc mở "Tải ảnh lên" thường thì trả modal về chế độ tạo album mới (hiện lại các ô, xoá `album_id`, khôi phục tiêu đề).
  - Dùng chung luồng SweetAlert2 ở mục 2; câu thành công cho khách: "Ảnh sẽ được thêm vào album sau khi Ban quản trị duyệt."
- Trình xem album trong SPA (`GalleryAlbumGridAndViewer.tsx`) **không làm** trong đợt này.

**Máy chủ (`GalleryController::submitPublic`, ~dòng 612–800):**
- Nhận tham số tuỳ chọn `album_id` (UUID, validate theo `UUID_PATTERN`). Có `album_id`:
  - Album phải tồn tại và `status = approved`; không thì 404 "Không tìm thấy album ảnh." (không cho gắn vào album pending/đã xoá).
  - **Không tạo album mới**, bỏ qua `title`/`category`/`person_ids` từ request; ảnh mới nhận `album_id`, `category` của album, `sort_order` tiếp sau ảnh cuối của album, `taken_at`/`event_date` = EXIF của từng ảnh, không có thì `taken_at` nhập tay, không có nữa thì `null` (**không** đổi `event_date`/`cover_id` của album).
  - Khách (không có CAP_MANAGE): ảnh `status = pending`, gắn `submission_id`, `submitter_name/contact` như luồng hiện tại; vẫn qua đủ form_token, reCAPTCHA, honeypot, giới hạn tần suất, tối đa 10 ảnh/lần, ≤ 15 MB/ảnh như hiện tại.
  - Quản trị: ảnh `approved` ngay.
  - Ghi AuditLog như khi tạo ảnh hiện tại; xoá transient/cache danh sách album nếu luồng hiện tại có xoá.
- Không có `album_id` → giữ nguyên hành vi tạo album mới như hiện tại.

**Màn duyệt (`ModerationPage.tsx` + API):**
- `GET /gallery/pending` trả thêm nhóm **ảnh bổ sung chờ duyệt**: album `approved` có ảnh `pending`. Gợi ý: thêm key `additions: [{ album: {id,title,category,event_date,cover_url,approved_count}, images: [pending images…] }]` (giữ nguyên `items` hiện có để không vỡ giao diện cũ). Dùng 1–2 query (không query trong vòng lặp).
- Giao diện: mục mới "Ảnh bổ sung vào album đã có" phía dưới (hoặc tab cạnh) danh sách album chờ duyệt: mỗi nhóm hiện tên album + "đang có N ảnh", lưới ảnh chờ duyệt kèm người gửi/ngày gửi, chọn bỏ từng ảnh (giống `toggleDropImage`), nút **"Duyệt ảnh đã chọn"** (gọi `approveMany` qua `/gallery/moderate` với id ảnh) và **"Từ chối tất cả"** (`rejectMany`, có xác nhận vì xoá vĩnh viễn tệp). Duyệt xong ảnh xuất hiện trong album công khai.
- Số đếm "chờ duyệt" ở menu/badge (nếu đang có) phải tính cả ảnh bổ sung.
- Kiểm tra `approveMany` có đặt `approved_by/approved_at` và không đổi album; nếu nó đang đụng tới trường album thì chỉnh cho đúng với ảnh bổ sung.

### 4. i18n
Mọi chữ mới (dòng nhắc, chữ Swal, nút, tiêu đề modal, màn duyệt) qua `__()`/`esc_html__()`, chữ cho JS public truyền qua `data-gp-gallery` `i18n`; chữ có biến dùng `sprintf` + `/* translators: */`. Chạy `yarn i18n:giapha`, thêm bản dịch en_US vào `theme/languages/en_US.po`, `wp i18n make-mo`.

### 5. Kiểm tra bắt buộc (ghi kết quả vào EXECUTION_LOG)
1. `php -l` file PHP đã sửa; `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 errors), `yarn build`. Xác nhận sweetalert2 nằm ở chunk riêng, không nằm trong bundle theme chính.
2. PHP-CLI hoặc REST thật:
   - `album_id` của album approved + khách → ảnh pending đúng album, album giữ nguyên `event_date`/`cover_id`/số ảnh công khai;
   - `album_id` của album pending / UUID không tồn tại → 404;
   - quản trị gửi → ảnh approved ngay;
   - `GET /gallery/pending` có `additions`; `approveMany` một phần + `rejectMany` phần còn lại → tệp bị từ chối đã xoá khỏi đĩa.
3. Puppeteer (khách chưa đăng nhập + quản trị), chụp vào `.ai-workflow/design/gp22/`:
   - form có dòng nhắc ngày;
   - Swal "Đang tải ảnh lên…" có %, chuyển "Đang nén và xử lý ảnh…" (dùng ảnh ~5 MB hoặc giới hạn băng thông để kịp chụp), Swal thành công tự đóng sau 3 s, modal tải ảnh đã đóng, form đã reset;
   - lỗi (giả lập server 500/ngắt mạng) → Swal lỗi, modal còn dữ liệu;
   - nút "Thêm ảnh vào album" trong trình xem → modal chế độ thêm (ẩn 3 ô, có tên album) → gửi → màn duyệt có nhóm ảnh bổ sung → duyệt → ảnh hiện trong album công khai; mở lại "Tải ảnh lên" thường thì modal về chế độ tạo album;
   - 390px: Swal và modal không tràn ngang.
4. **Dữ liệu tạm:** ghi id mọi album/ảnh/submission/audit log do test tạo; sau test xoá đúng các id đó (DB + tệp trên đĩa), kiểm lại số album/ảnh về đúng như trước test (hiện local: albums=1, gallery=16 — tự đếm lại trước khi bắt đầu) và ghi SQL xác nhận.
5. Không còn `console.log`/code debug; không sửa parent theme, plugins, uploads (ngoài tệp tạm do app tạo rồi xoá).

Xong thì ghi `## EXECUTION_LOG`, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng lại. **Không commit, không ghi FINAL_REPORT.**

## EXECUTION_LOG

### Tóm tắt thực hiện GP-22
1. **Dòng nhắc dưới ô "Ngày chụp"**:
   - `block-gutenberg/giaphahagia-blocks-site/gp-gallery/render.php`: thêm `<small id="gp-up-date-help" class="gp-form-help">` ("Để trống thì lấy ngày chụp ghi trong ảnh; ảnh không có ngày thì lấy ngày tải lên.") dưới `#gp-up-date` và `aria-describedby="gp-up-date-help"` trên input. Giữ nguyên luồng không nén phía trình duyệt để bảo toàn EXIF.
2. **SweetAlert2 khi tải ảnh (cả khách và quản trị)**:
   - Tạo `resources/scripts/theme/components/gp-swal.js`: tải động `import(/* webpackChunkName: "sweetalert2" */ 'sweetalert2')` có cache promise (`loadSwal()`), gọi sớm khi mở modal tải ảnh; `getThemePrimaryColor()` đọc màu từ CSS variable / `.btn-pill--primary` (không hardcode hex).
   - Cập nhật `resources/build/webpack.production.js` & `webpack.development.js`: đặt `output.publicPath = 'auto'` (với `WebpackManifestPlugin({ publicPath: '' })` giữ nguyên key manifest) để chunk động SweetAlert2 nạp đúng URL `/wp-content/themes/lacadev-client-child/dist/588.js` trên mọi route công khai.
   - `resources/scripts/theme/components/gp-public-blocks.js`: đổi `fetch` sang `XMLHttpRequest` có tiến độ upload (`sendUploadXhr`), giữ kiểm tra form inline như cũ; hiện Swal loading (`allowOutsideClick: false`, `allowEscapeKey: false`, `showConfirmButton: false`, `Swal.showLoading()`) với `<progress>` + `"Đã tải X% · N ảnh"` → chuyển `"Đang nén và xử lý ảnh…"` khi đạt 100%; thành công đóng modal, `reset()` form, xoá chip người liên quan & `uploadMsg`, hiện Swal success tự đóng sau 3s (`timer: 3000`, `timerProgressBar: true`, nút `"Đóng"` màu token chính); lỗi hiện Swal error, giữ nguyên modal & dữ liệu đã nhập, bật lại nút gửi.
   - `block-gutenberg/giaphahagia-blocks-site/gp-gallery/style.scss` & `resources/styles/theme/components/_gp-common.scss`: căn chỉnh tầng `z-index` (`.gp-album-viewer: 9990` < `.gp-gallery-modal: 10000` < `.swal2-container: 10050`), style tiến độ Swal và bố cục nút/phụ đề modal.
3. **Thêm ảnh vào album có sẵn**:
   - Giao diện công khai (`gp-gallery/render.php` + `gp-public-blocks.js`): thêm nút `"Thêm ảnh vào album"` (`[data-gp-av-add-photos]`) trên thanh điều khiển trình xem album (cùng điều kiện hiển thị với nút `"Tải ảnh lên"`). Mở chung modal tải ảnh ở chế độ thêm (tiêu đề `"Thêm ảnh vào album"`, dòng tên album đậm, `album_id` ẩn, ẩn 3 ô thuộc album: Phân loại / Tiêu đề album / Người liên quan); đóng modal hoặc mở `"Tải ảnh lên"` thường tự khôi phục chế độ tạo album mới.
   - Máy chủ (`app/src/GiaPha/Rest/GalleryController.php`, `Models/GalleryAlbumRepository.php`, `Services/GalleryModerationService.php`, `Services/SubmissionService.php`, `Admin/GiaPhaAdminMenu.php`):
     - `GalleryController::submitPublic`: nhận `album_id` tuỳ chọn (UUID), bắt buộc album tồn tại và `status = approved` (không thì 404 `"Không tìm thấy album ảnh."`); không tạo album mới, bỏ qua `title`/`category`/`person_ids`, gán `category` của album và `sort_order` nối tiếp, giữ `taken_at`/`event_date` từng ảnh theo EXIF → tay → `null`, không đổi `event_date`/`cover_id` của album; khách tạo ảnh `pending` + submission, quản trị tạo `approved` ngay; ghi AuditLog qua `GalleryRepository::insert` và xoá cache danh sách album.
     - `GalleryModerationService::syncAlbumStatuses`: không ghi đè `cover_id`/`reviewed_by`/`reviewed_at` của album vốn đã `approved` khi duyệt/từ chối ảnh bổ sung.
     - `GET /gallery/pending`: trả thêm `additions: [{ album: {id,title,category,event_date,cover_url,approved_count}, images: [...] }]` bằng truy vấn theo lô (0 N+1). Các bộ đếm pending (`listAlbums`, `SubmissionService`, `GiaPhaAdminMenu`) tính gộp cả album chờ duyệt và album có ảnh bổ sung chờ duyệt (`countAllPendingGroups()`).
   - Màn duyệt (`resources/scripts/giapha/src/lib/api/endpoints.ts`, `pages/ModerationPage.tsx` và đồng bộ `resources/scripts/admin/gallery/PendingModerator.js`): thêm mục `"Ảnh bổ sung vào album đã có"` với chọn bỏ từng ảnh, `"Duyệt ảnh đã chọn"` (`approve`/`reject`), `"Từ chối tất cả"` (`reject` có xác nhận).
4. **i18n**: chạy `yarn i18n:giapha` (`messages.ts` không đổi), thêm đầy đủ bản dịch tiếng Anh vào `theme/languages/en_US.po`, biên dịch `theme/languages/en_US.mo` bằng `wp i18n make-mo`.

### Danh sách file đã tạo / sửa (chỉ trong `lacadev-client-child`)
- Tạo mới:
  - `resources/scripts/theme/components/gp-swal.js`
- Chỉnh sửa:
  - `app/src/GiaPha/Admin/GiaPhaAdminMenu.php`
  - `app/src/GiaPha/Models/GalleryAlbumRepository.php`
  - `app/src/GiaPha/Rest/GalleryController.php`
  - `app/src/GiaPha/Services/GalleryModerationService.php`
  - `app/src/GiaPha/Services/SubmissionService.php`
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery/render.php`
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery/style.scss`
  - `resources/build/webpack.development.js`
  - `resources/build/webpack.production.js`
  - `resources/scripts/admin/gallery/PendingModerator.js`
  - `resources/scripts/giapha/src/lib/api/endpoints.ts`
  - `resources/scripts/giapha/src/pages/ModerationPage.tsx`
  - `resources/scripts/theme/components/gp-public-blocks.js`
  - `resources/styles/theme/components/_gp-common.scss`
  - `theme/languages/laca.pot`, `theme/languages/en_US.po`, `theme/languages/en_US.mo` (cùng output phụ của `yarn i18n:giapha` trong `resources/scripts/giapha/tools/out/`)

### Kết quả kiểm tra (Mục 5)

#### 1. Cú pháp, Typecheck, Unit Test, Lint, Build & Tách chunk SweetAlert2
- `php -l` trên cả 6 file PHP đã sửa: `No syntax errors detected` (exit 0).
- `yarn typecheck:giapha`: exit 0 (`Done in 22.64s`).
- `yarn test:giapha`: exit 0 (toàn bộ bộ test Jest pass).
- `yarn lint` (`lint:scripts` + `lint:styles`): exit 0 (0 errors).
- `yarn build` (`build:theme`, `build:blocks`, `build:giapha`, `critical`): exit 0 (`Done in 72.28s`).
- Kiểm tra tách chunk SweetAlert2:
  - `grep -ci 'swal2-popup' dist/theme.js dist/child.js dist/588.js`:
    - `dist/theme.js: 0`
    - `dist/child.js: 0`
    - `dist/588.js: 1` (77 KB — chunk tải động riêng; `child.js` gọi `i.e(588)` khi mở modal).
  - Trong Puppeteer: `swalBeforeModal = 0`; khi bấm mở modal mới tải `HTTP 200 http://giaphahagia.local/wp-content/themes/lacadev-client-child/dist/588.js`.

#### 2. Kiểm tra REST thật (`http://giaphahagia.local/wp-json/giapha/v1/`)
- **A1 (khách gửi ảnh với `album_id = 3b43fec7-1dd3-4f02-9b53-be9c88d4a3c0` đã duyệt)**: HTTP `201`, `status = "pending"`, `is_addition = true`, `count = 2`; album giữ nguyên `event_date = "2026-11-06"`, `cover_id = "7c61f594-d742-4c57-94bd-d60f6c90446f"`, số ảnh công khai vẫn `16`.
- **A2 (UUID không tồn tại `00000000-0000-4000-8000-000000000099`)**: HTTP `404` (`"Không tìm thấy album ảnh."`).
- **A3 (`album_id` của album `pending` vừa tạo `423c253d-e767-4079-81a4-83fed6b765ac`)**: HTTP `404` (`"Không tìm thấy album ảnh."`).
- **A4 (quản trị gửi với `album_id` đã duyệt)**: HTTP `201`, `status = "approved"`, `is_addition = true`, ảnh hiện ngay (`publicCountAfter = 17`), `cover_id` giữ nguyên.
- **A5 & A6 (`GET /gallery/pending` + `approve` 1 ảnh + `reject` 1 ảnh)**:
  - `GET /gallery/pending` trả `additions` có 1 nhóm (2 ảnh chờ duyệt của album `3b43fec7-...`).
  - Ảnh duyệt (`1f4caf4b-5c3a-4638-9eb3-47094117d2ca`) chuyển `status = "approved"`, `approved_by = 1`, `approved_at = "2026-12-30 05:46:29"`, album `cover_id` giữ nguyên.
  - Ảnh từ chối (`7f0d853c-5055-4a51-87ff-e22c909e2f67`) chuyển `status = "rejected"` và cả tệp chính lẫn thumb trên đĩa đã xoá (`rejectedDiskFilesDeleted = true`).

#### 3. Kiểm tra Puppeteer (khách + quản trị + 390px) — ảnh lưu tại `.ai-workflow/design/gp22/`
- `01-modal-date-help.png`: `#gp-up-date` có `aria-describedby="gp-up-date-help"`, dòng nhắc `"Để trống thì lấy ngày chụp ghi trong ảnh; ảnh không có ngày thì lấy ngày tải lên."` hiển thị rõ ràng.
- `02-swal-uploading.png`: gửi ảnh 4.42 MB (bóp băng thông upload CDP 700 KB/s) → Swal `"Đang tải ảnh lên…"`, hiển thị `"Đã tải 2% · 1 ảnh"` + thanh `<progress>` + `"Vui lòng không đóng trang."`.
- `03-swal-processing.png`: upload đạt 100% → chuyển `"Đang nén và xử lý ảnh…"` trong lúc máy chủ nén.
- `04-swal-success.png`: thành công → Swal `"Đã gửi ảnh"`, nút `"Đóng"` màu token chính (`rgb(138, 28, 28)`), modal tải ảnh đã đóng (`uploadModalHidden = true`), form đã reset (`nameReset = true`), `uploadMsg` trống (`uploadMsgEmpty = true`), Swal tự đóng sau ~3s (`swalAutoClosed = true`).
- `05-swal-error.png`: mô phỏng HTTP 500 → Swal `"Chưa gửi được ảnh"`, đóng Swal thì modal vẫn mở (`modalStillOpen = true`), dữ liệu giữ nguyên (`"Dữ liệu phải giữ nguyên khi lỗi"`, `"Khách test lỗi 500"`), nút gửi bật lại (`submitEnabled = true`).
- `06-modal-add-to-album.png`: mở album `"Giáp năm chú 9 (Sử)"` → bấm `"Thêm ảnh vào album"` → modal đổi tiêu đề `"Thêm ảnh vào album"`, hiện tên album đậm, `album_id` ẩn đúng UUID, ẩn đủ 3 ô thuộc album (`albumOnlyCount = 3, albumOnlyAllHidden = true`), gửi thành công báo `"Ảnh sẽ được thêm vào album sau khi Ban quản trị duyệt."`.
- `07-moderation-additions.png`: đăng nhập quản trị vào `/gia-pha/dashboard/cho-duyet` (tab `Album ảnh`) → hiển thị mục `"Ảnh bổ sung vào album đã có"` cho `"Giáp năm chú 9 (Sử)"` → bấm `"Duyệt ảnh đã chọn"` → mở lại album trên `/thu-vien-anh/` thấy ảnh mới xuất hiện ngay (`thumbCount = 19`). Mở lại nút `"Tải ảnh lên"` thường → modal trả về đúng chế độ tạo album mới (`"Tải album ảnh lên thư viện dòng họ"`, 3 ô hiện lại, `album_id = ""`).
- `08-mobile-390-modal.png` & `09-mobile-390-swal.png`: viewport `390×844` — modal (`358px`) và Swal (`366px`) đều `scrollWidth = 390 <= innerWidth = 390` (0 tràn ngang).
- Console errors: `0`, Page errors: `0`; `grep console.` trên toàn bộ file JS/TS đã tạo/sửa: `0`.

#### 4. Dọn dữ liệu tạm & xác nhận SQL về đúng baseline
- **Các ID tạm đã tạo trong lượt kiểm thử cuối và đã xoá đúng theo ID (DB + tệp trên đĩa qua `MediaStorage::deleteFile`)**:
  - `albumIds`: `423c253d-e767-4079-81a4-83fed6b765ac`, `e99d8d67-576c-4215-ac3a-a526572e8f82`
  - `imageIds`: `1f4caf4b-5c3a-4638-9eb3-47094117d2ca`, `7f0d853c-5055-4a51-87ff-e22c909e2f67`, `e40db06c-9dbf-4333-95bf-9370ef514018`, `11a33248-0ae2-4bd3-9d3f-36c4e33e34fe`, `db3f3af7-b9f9-42b9-9f4e-7785920aef76`, `a355889f-b1e8-42ef-84a8-9ada3fce9610` (7 đường dẫn tệp đĩa đã xoá, `leftover_files = []`, 0 tệp ngày hôm nay còn sót trong `giapha-private/gallery/2026/` và `pending/2026/`)
  - `submissionIds`: `48d56317-b78c-40c6-8227-515130517ea8`, `fb05ba95-1d07-4ecb-b51b-a4d486328572`, `c9320ce8-5e90-4ad5-9eb7-61b492b95381`, `c39f15b6-cb3e-49d0-8d2a-6521326e0827`
  - `auditLogIds`: `1111, 1112, 1113, 1114, 1115, 1116, 1117, 1118, 1119, 1120, 1121, 1122, 1123, 1124`
- **SQL xác nhận sau khi dọn (khớp 100% baseline ban đầu)**:
  - `gp_gallery_albums`: `1` (`3b43fec7-1dd3-4f02-9b53-be9c88d4a3c0`, `event_date = "2026-11-06"`, `cover_id = "7c61f594-d742-4c57-94bd-d60f6c90446f"`, `status = "approved"`)
  - `gp_gallery`: `16`
  - `gp_submissions`: `1`
  - `gp_audit_log`: `578` (`MAX(id) = 977`)

### Lượt 2 — F1
- **Sửa code (chỉ trong `lacadev-client-child`)**:
  - `resources/scripts/theme/components/gp-swal.js`: reset `swalPromise = null` trong `.catch()` khi import chunk `sweetalert2` thất bại để lần thử sau (khi mạng/chunk hồi phục) có thể tải lại thay vì kẹt ở promise bị reject.
  - `resources/scripts/theme/components/gp-public-blocks.js`:
    - Tách `let Swal = null; try { Swal = await loadSwal(); } catch ( e ) { Swal = null; }` ra trước `try` chính của sự kiện `submit`.
    - Khi `Swal === null`: hiện tiến độ `formatSwalProgress(pct, files.length)` rồi `i18n.swalProcessing` trong `uploadMsg`; khi thành công **không đóng modal**, `reset()` form (giữ lại `album_id` ẩn nếu đang ở chế độ thêm ảnh), xoá chip người liên quan và hiện `uploadMsg` class `is-ok` với `swalSuccessCreateText` / `swalSuccessAddText`; khi lỗi hiện `uploadMsg` class `is-err`; không dùng `window.alert`.
    - Mọi lời gọi `Swal.fire(...)` và `updateProgressUi` đều có nhánh bảo vệ khi `Swal === null`.
- **Kiểm tra build & lint**:
  - `yarn lint` (`lint:scripts` + `lint:styles`): exit 0 (0 errors).
  - `yarn build` (`build:theme`, `build:blocks`, `build:giapha`, `critical`): exit 0 (`Done in 55.99s`).
- **Kiểm tra Puppeteer (chặn & bỏ chặn `**/dist/588.js`)**:
  - Baseline trước test: `albums=2`, `gallery=18`, `submissions=3`, `audit_log=581`, `MAX(id)=1127` (có album `cc50bc8a-277b-4ba7-847f-c74c23d9cfcf` "test" và ảnh `03a47b0c-5d44-44c0-8ea3-6d3079945877` của "An"/"AN").
  - **Chặn `dist/588.js` (`req.abort()`)**: gửi ảnh vẫn trả HTTP `201`, không có Swal, modal giữ nguyên mở (`modalStillOpen = true`), form đã reset (`titleReset = true`, `nameReset = true`), `uploadMsg` class `gp-gallery-upload-form__msg is-ok` hiện `"Ảnh sẽ hiển thị sau khi Ban quản trị duyệt (không duyệt sẽ tự xoá sau 14 ngày)."`, nút gửi bật lại. Đã chụp `.ai-workflow/design/gp22/10-no-swal-fallback.png`.
  - **Bỏ chặn `dist/588.js` (trên cùng trang không cần reload)**: `588.js` nạp `HTTP 200`, gửi ảnh trả HTTP `201`, Swal `"Đã gửi ảnh"` hiện bình thường và đóng modal tải ảnh (`uploadModalHidden = true`).
- **Dọn dữ liệu test F1 theo đúng ID & xác nhận SQL**:
  - Đã xoá đúng 2 album (`ff4aa9f6-a7ea-4dd4-bf9e-c6d066268dda`, `de94d201-649b-4105-8bc7-a416ebec4b5d`), 2 ảnh (`dca220d2-de12-4a2c-a059-5ca2b9f53533`, `5ab2a06d-d0db-496a-b79e-7a61cfdcefb2` + 2 tệp đĩa `pending/2026/c496eaca-...webp`, `pending/2026/43862898-...webp`, `leftover_files = []`), 2 submission (`b5d5ef18-803b-4a04-8076-e10bd929afa9`, `89aaffcb-c3ef-47e5-8eb2-064389f1b651`), 4 dòng audit log (`1128, 1129, 1130, 1131`).
  - SQL sau dọn: `albums=2`, `gallery=18`, `submissions=3`, `audit_log=581`, `MAX(id)=1127`; album `cc50bc8a-277b-4ba7-847f-c74c23d9cfcf` ("test") và ảnh `03a47b0c-5d44-44c0-8ea3-6d3079945877` ("An"/"AN") **nguyên vẹn (`intact = 1`)**.

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-22 DONE sau 2 lượt review (F1 đã sửa).
- Dòng nhắc dưới "Ngày chụp": để trống thì lấy ngày chụp trong ảnh (EXIF), không có thì lấy ngày tải lên.
- SweetAlert2 (chunk riêng `dist/588.js`, tải khi mở modal): tiến độ % → "Đang nén và xử lý ảnh…" → "Đã gửi ảnh" tự đóng sau 3 giây, đóng modal + reset form; lỗi giữ dữ liệu. Chunk lỗi thì vẫn gửi được ảnh, báo bằng dòng chữ trong modal.
- Thêm ảnh vào album đã duyệt: `album_id` trong `POST /gallery/submit`; khách → chờ duyệt, quản trị → hiện ngay; không đổi ảnh bìa/ngày album. `GET /gallery/pending` có `additions`; mục "Ảnh bổ sung vào album đã có" ở SPA và WP admin; số đếm gộp.
- `publicPath: 'auto'` cho bundle child (manifest giữ key cũ, font CSS vẫn `../fonts/`).
- Kiểm: php -l, typecheck, test, lint, build sạch; REST A1–A6; Puppeteer 10 ảnh `design/gp22/`; dữ liệu test xoá theo id, DB về baseline (album "test" + ảnh của "An" do người dùng tự thử, giữ nguyên).
- Deploy: upload cả `dist/588.js` cùng `child.js`.
