# STATUS: DONE

ITERATION: 1

# TASK: GP-14c (bảo mật batch) rồi GP-17 (cắt ảnh đại diện + nhiều ảnh mộ phần)

Làm GP-14c trước, xong GP-14c mới sang GP-17. Hai phần commit riêng.

---

# PHẦN GP-14c — Người mới trong batch phải gắn vào chi của trưởng chi

Bối cảnh: GP-14b DONE (`archive/GP-14b-TASK_STATE.md`, commit `83ee7de`). Rà soát bảo mật tự động sau commit đó báo 1 lỗi; reviewer đã đọc code và xác nhận là thật.

## LỖI (trung bình)
- `MemberService::createBatch`: với user không có CAP_EDIT, service chỉ kiểm `canEditPerson` cho các id ĐÃ TỒN TẠI xuất hiện trong quan hệ. Vì vậy trưởng chi lọt được 2 trường hợp:
  - `persons[]` không có `temp_id`, hoặc có `temp_id` nhưng không dính quan hệ nào: người mới tạo ra trôi nổi.
  - Mọi quan hệ chỉ nối giữa các người mới với nhau (vd T1 vợ chồng với T2): không chạy lần kiểm nào.
- Hậu quả: trưởng chi tạo được người không thuộc chi nào. Không đọc/sửa được dữ liệu người khác, nhưng vượt phạm vi chi.

## CURRENT_PLAN
- Trong `MemberService::createBatch` (service, để mọi nơi gọi đều được bảo vệ), khi user không có CAP_EDIT:
  1. Mỗi phần tử `persons[]` BẮT BUỘC có `temp_id`, thiếu thì 422 `persons.{idx}.temp_id`.
  2. Dựng đồ thị vô hướng từ `$preparedRels` (trước khi thêm `$extraBatchRels`). Mỗi `temp_id` phải nối được (trực tiếp hoặc qua người mới khác) tới ít nhất một người đã tồn tại mà `canEditPerson` = true. Có người mới không nối được thì 403 ("Thành viên mới phải được nối với người thuộc chi bạn quản lý.").
  3. Cạnh hợp lệ để "neo" là mọi loại quan hệ (con, vợ/chồng). Đây là cách người đó được tính vào chi theo `BranchService::computeMembership`: hậu duệ + vợ/chồng.
     - Ghi chú: một người mới làm CHA/MẸ của người trong chi sẽ không thuộc chi. Hiện đã chặn ở người khởi chi; người không phải khởi chi thì cha/mẹ là người trong chi nên không phát sinh. Không cần xử lý thêm.
- Admin/CAP_EDIT giữ nguyên hành vi.
- Test PHP-CLI (trưởng chi tạm `giapha_status=active`, dọn sạch sau test, ghi output thật):
  - người mới không có `temp_id` → 422;
  - 2 người mới chỉ nối với nhau → 403;
  - một người mới không dính quan hệ nào trong batch có quan hệ khác hợp lệ → 403;
  - con mới + vợ mới của con đó (con nối với người trong chi) → 201;
  - DB về baseline.
- Kiểm tra: `php -l`, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 errors). Nếu có câu mới thì chạy `yarn i18n:giapha` và xác nhận `messages.ts` không đổi.
- Ghi EXECUTION_LOG phần GP-14c rồi làm tiếp PHẦN GP-17 (chưa đổi STATUS). Không commit.
- Commit (reviewer làm sau DONE): `fix(giapha): require new batch members to attach to the branch`.

---

# PHẦN GP-17 — Cắt ảnh đại diện + nhiều ảnh mộ phần có xem phóng to

## YÊU CẦU NGƯỜI DÙNG (29/12/2026)
- "Khi thêm ảnh đại diện cho thành viên thì phải có phần crop hình chủ động cho quản trị. Hiện tại thêm hình đứng thì lại bị kéo dãn ra, không còn hình tròn nữa." Ảnh chụp: thẻ mindmap Hà Quang Hồng, chip vợ Lê Thị Bốn, ô Gia đình ở trang chi tiết. Ảnh đứng (dọc) bị méo/không tròn. Riêng avatar lớn ở đầu trang chi tiết vẫn tròn.
- "Hình ảnh mộ phần khi click vào sẽ mở to như album ảnh được, và cho thêm nhiều hình được."
- Người dùng đã chọn: **cài `react-easy-crop`** (DEPS_APPROVED: CÓ, chỉ package này, cài bằng `yarn add react-easy-crop` trong child theme, commit cả `package.json` + `yarn.lock`); **tối đa 10 ảnh mộ/người**.

## NGUYÊN TẮC
- Chỉ sửa child theme. Câu chữ qua `__()` domain `laca`, tiếng Việt. Câu mới của SPA thêm vào `localExtraVi` trong `tools/generate-messages.mjs` hoặc dùng `__()` trực tiếp; chạy `yarn i18n:giapha` và xác nhận `messages.ts` không rơi khoá.
- UI theo token sẵn có (`@homielab/vui`, `app.css`), không hardcode màu. Dùng skill `evon:ui-ux` cho modal cắt ảnh và lightbox (lối "việc nhỏ hơn một màn": dựng theo bố cục mặc định của khối nổi, không cần wireframe).
- Bảo mật: nonce/cap như các endpoint ảnh hiện có; kiểm MIME + kích thước; đường dẫn ảnh mộ đi qua `MediaStorage` (ký URL) giống `grave_photo_path`; ai xem được ảnh mộ hiện nay thì xem được bộ ảnh mới, không rộng hơn.

## CURRENT_PLAN

### K1. Sửa ảnh đại diện bị méo (làm trước, độc lập với cắt ảnh)
- Tìm đúng nguyên nhân bằng Puppeteer (1440 và 390). Đo `getComputedStyle` của `<img>` avatar ở:
  - thẻ mindmap (`MindmapNode` / `PersonAvatarCircle`);
  - chip vợ/chồng;
  - ô Gia đình trang chi tiết (`FamilyNodeCard` hoặc tương đương);
  - `PersonCard`, `RelationshipList`, `PersonQuickCard`, `MemberTableView`.
  Ghi width/height/object-fit/border-radius thực tế vào log. Nghi vấn: CSS ngoài layer (vd `img { max-width:100% }` của theme cha, hoặc `height:auto`) thắng utility trong `@layer utilities`; `.gp-av` không có `overflow:hidden`.
- Sửa tận gốc ở một chỗ dùng chung:
  - `.gp-av` thêm `overflow: hidden`;
  - `.gp-av > img` có `width:100%; height:100%; object-fit:cover; border-radius:inherit`, đặt sao cho thắng CSS ngoài layer.
  - Mọi nơi tự render `<Image src={avatar...}>` chuyển sang `PersonAvatarCircle`, hoặc dùng cùng quy tắc.
  - Hoa sen (`.gp-av-lotus`) nằm ngoài vòng tròn: nếu `overflow:hidden` cắt mất thì bọc ảnh trong một lớp con có `overflow:hidden` thay vì đặt trên `.gp-av`.
- Kết quả: mọi avatar ảnh dọc/ngang đều tròn đúng, không méo, ở mọi kích thước.

### K2. Khung cắt ảnh đại diện
- Component mới `components/media/AvatarCropDialog.tsx` dùng `react-easy-crop`:
  - khung tròn (`cropShape='round'`), `aspect=1`;
  - kéo bằng chuột/ngón tay, phóng to bằng thanh trượt (1×–3×) + con lăn + chụm hai ngón;
  - nút "Xoay 90°", "Huỷ", "Dùng ảnh này".
  - Modal theo `useModalA11y` (focus trap, Esc đóng), vừa màn 390px.
- Xuất ảnh: vẽ vùng đã chọn ra canvas vuông 512×512 (WebP chất lượng 0,85; trình duyệt không hỗ trợ WebP thì JPEG 0,88), rồi đi tiếp luồng hiện có (`resizeAvatar` nếu cần, `uploadPersonAvatar`). Server không đổi định dạng lưu.
- Gắn vào:
  - `components/member/MemberAvatarField.tsx`: chọn file thì mở dialog cắt; xác nhận thì preview tròn rồi lưu như cũ. Thêm nút "Cắt lại" khi đã có ảnh. Ảnh hiện tại là URL ký cùng origin: tải về blob rồi mở dialog. Lỗi CORS/taint thì báo câu i18n và yêu cầu chọn lại file.
  - Form đề xuất của khách (`ContributeMemberPage`) nếu có trường avatar: dùng cùng dialog.
- Không giữ ảnh gốc trên server (chỉ lưu ảnh đã cắt), như hiện nay.

### K3. Nhiều ảnh mộ phần (tối đa 10/người)
- DB (`Schema.php`, DB_VERSION 1.4.0 → 1.5.0, dbDelta) — bảng mới `{prefix}gp_grave_photos`:
  - cột: `id` (UUID), `person_id`, `path` VARCHAR(255), `sort_order` INT, `created_by`, `created_at`;
  - index `person_id`.
  - Migration: mỗi người có `grave_photo_path` thì chèn 1 dòng `sort_order=0`. Idempotent: không chèn trùng nếu đã có dòng cùng path.
  - Giữ cột `grave_photo_path` làm "ảnh đại diện mộ" = ảnh đầu tiên, luôn đồng bộ khi thêm/xoá/đổi thứ tự. Nhờ vậy `GravesPage`, snapshot và export cũ chạy như cũ.
- Repository `Models/GravePhotoRepository.php` + service trong `MemberService` (hoặc `GravePhotoService`):
  - list theo person;
  - thêm nhiều file một lần: chặn quá 10 ảnh → 422 "Mỗi người tối đa 10 ảnh mộ phần.";
  - xoá một ảnh (xoá file qua `MediaStorage`);
  - đổi thứ tự.
  - Mọi thao tác trong `Transaction` + `DataVersion::bump()` + `AuditLog`.
- REST (`PersonsController`, cùng cap/nonce và kiểm `canEditPerson` như `/grave-photo` hiện có):
  - `GET persons/{id}/grave-photos`: trả `[{id, url (ký), sort_order}]`; quyền xem giống `grave_photo_url` hiện nay (khách xem được khi PublicAccess bật).
  - `POST persons/{id}/grave-photos`: multipart nhiều `files[]`, nén phía client bằng `resizeGalleryImage`; server kiểm MIME ảnh + giới hạn dung lượng như endpoint cũ.
  - `DELETE persons/{id}/grave-photos/{photoId}`.
  - `PATCH persons/{id}/grave-photos/order`: body `{ids: [...]}`, phải đúng tập ảnh của người đó.
  - Giữ endpoint `/grave-photo` cũ chạy (thêm = thêm vào cuối danh sách; xoá = xoá ảnh đầu), không phá client cũ.
- Snapshot: thêm `grave_photo_count` cho mỗi người (để hiện "+N ảnh"), không gửi cả mảng URL trong snapshot. Trang chi tiết tự gọi GET khi mở.
- Xoá thành viên / gộp thành viên (`mergePersons`, `DataTransferService`, backup/import): xử lý bảng mới. Xoá người thì xoá ảnh; gộp thì chuyển ảnh sang người giữ lại, cắt bớt nếu vượt 10. Backup/export có kèm danh sách ảnh mộ nếu cơ chế backup hiện có kèm `grave_photo_path`.

### K4. Giao diện ảnh mộ
- Trang chi tiết, khối "Mộ phần" (`MemberDetailContent.tsx` ~dòng 1034):
  - ảnh đầu lớn;
  - bên dưới là dải ảnh nhỏ (tối đa 4 ô, ô cuối "+N" khi còn nhiều hơn), giống cách album trong thư viện ảnh hiện "+N".
  - Bấm ảnh nào thì mở lightbox tại ảnh đó.
- Lightbox: tái dùng hoặc tách phần chung từ `GalleryLightbox.tsx` thành component xem ảnh tổng quát (không có nút sửa/xoá album, không tag người):
  - Esc đóng, mũi tên trái/phải và vuốt trên điện thoại để chuyển;
  - hiện "3/7";
  - focus trap qua `useModalA11y`;
  - tên người + "Mộ phần" làm tiêu đề.
- Form sửa (`MemberDeathFields.tsx`, chỉ người có quyền sửa):
  - thay ô 1 ảnh bằng lưới quản lý: thêm nhiều ảnh (input `multiple`), xoá từng ảnh (xác nhận), đổi thứ tự bằng nút ↑/↓ (không cần kéo thả);
  - hiện "x/10";
  - đang tải hiện tiến độ từng ảnh.
- `GravesPage`: thẻ mộ hiện huy hiệu "+N ảnh" khi `grave_photo_count > 1`. Bấm ảnh thì mở cùng lightbox (gọi GET).

## KIỂM TRA BẮT BUỘC (GP-17)
- `php -l`; `yarn typecheck:giapha`; `yarn test:giapha`; `yarn lint` (0 errors); `yarn build`; `yarn i18n:giapha` (messages.ts không rơi khoá).
- Jest cho:
  - hàm tính vùng cắt → canvas (thuần);
  - giới hạn 10 ảnh phía client;
  - dải "+N".
- PHP-CLI (dọn sạch sau test):
  - migration chèn đúng ảnh cũ, chạy lại không trùng;
  - thêm 11 ảnh → 422;
  - đổi thứ tự với id lạ → 422;
  - trưởng chi ngoài chi → 403;
  - xoá ảnh đầu thì `grave_photo_path` chuyển sang ảnh kế;
  - khách (PublicAccess bật) GET được, khách không POST được.
- Puppeteer 1440 + 390, 0 lỗi console, ảnh lưu `.ai-workflow/design/gp17/`:
  - avatar ảnh dọc tròn đúng ở mindmap, chip vợ, ô Gia đình (TRƯỚC/SAU);
  - mở dialog cắt, kéo + zoom, lưu, avatar mới tròn;
  - trang Lê Thị Bốn: thêm 3 ảnh mộ, mở lightbox, chuyển ảnh, Esc đóng.
  - Dữ liệu thật: dùng ảnh test rồi xoá, trả lại đúng ảnh mộ hiện có của Lê Thị Bốn.
- Baseline DB sau test: 84 người / 133 quan hệ (hoặc ghi rõ nếu GP-14c thay đổi).
- Commit (reviewer làm sau DONE): `feat(giapha): add avatar cropping and multiple grave photos`.
- Xong cả hai phần: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### PHẦN GP-14c — Người mới trong batch phải gắn vào chi của trưởng chi
- **Đã sửa**: `app/src/GiaPha/Services/MemberService.php` (`createBatch`):
  - Với user không có `CAP_EDIT`: bắt buộc mọi phần tử trong `persons[]` phải có `temp_id` (thiếu trả HTTP 422 `persons.{idx}.temp_id`).
  - Dựng đồ thị vô hướng từ `$preparedRels` (trước khi thêm `$extraBatchRels`) và duyệt BFS từ tất cả thành viên đã tồn tại (đã qua `canEditPerson`) trong `$preparedRels`: mọi `temp_id` phải nối được tới ít nhất một thành viên thuộc chi (trực tiếp hoặc qua người mới khác), nếu có `temp_id` không nối được → trả HTTP 403 (`"Thành viên mới phải được nối với người thuộc chi bạn quản lý."`).
- **Kết quả kiểm tra GP-14c**:
  - `php -l MemberService.php`: `No syntax errors detected`.
  - `yarn i18n:giapha`: `laca.pot` cập nhật 2 câu mới; `git diff --exit-code -- resources/scripts/giapha/src/lib/i18n/messages.ts` xác nhận `messages.ts` không đổi.
  - **PHP-CLI** (`scratch/gp14c-php-tests.php`, trưởng chi tạm `giapha_status=active`, dọn sạch về baseline):
```text
Baseline DB: persons=84, rels=133, subs=1, branches=1
PASS: Setup: created temp branch manager #253
PASS: Case 1: new person missing temp_id rejected with 422 (got 422), no DB write
PASS: Case 2: two new persons linked only to each other rejected with 403 (got 403), no DB write
PASS: Case 3: unlinked new person in batch with another valid rel rejected with 403 (got 403), no DB write
PASS: Case 4: new son (linked to in-branch child) + new wife of son succeeds with 201 (got 201)
PASS: Cleanup verified: persons=84, rels=133, subs=1, branches=1
SUMMARY: 6 passed, 0 failed
```

### PHẦN GP-17 — Cắt ảnh đại diện + nhiều ảnh mộ phần có xem phóng to

#### K1. Chẩn đoán & sửa ảnh đại diện bị méo (ảnh dọc 300×600)
- **Nguyên nhân gốc** (đo bằng `scratch/gp17-k1-diagnose.mjs before` tại 1440 và 390):
  - `.gp-av` dùng `display: inline-grid; overflow: visible;` không khóa track chiều cao, khiến `<img>` với tỷ lệ gốc `300×600` (dọc) tự giãn chiều cao theo `height: auto` của trình duyệt thành `36×72` (mindmap node), `32×64` / `24×48` (chip vợ), `48×96` (ô Gia đình trang chi tiết) và tràn ra khỏi khung tròn `.gp-av`.
  - Đo `getComputedStyle` **TRƯỚC khi sửa**:
```text
[before] mindmap-1440:
  node: rect=36.0x72.0 (parent=36.0x36.0), width=36px, height=72px, maxWidth=100%, objectFit=cover, parentOverflow=visible, isCircle=false
  wife-chip: rect=32.0x64.0 (parent=32.0x32.0), width=32px, height=64px, maxWidth=100%, objectFit=cover, parentOverflow=visible, isCircle=false
[before] detail-1440 (ô Gia đình):
  rect=48.0x96.0 (parent=48.0x48.0), width=48px, height=96px, maxWidth=100%, objectFit=cover, parentOverflow=visible, isCircle=false
[before] list-1440:
  rect=36.0x72.0 (parent=36.0x36.0), width=36px, height=72px, parentOverflow=visible, isCircle=false
[before] mindmap-390:
  wife-chip: rect=24.0x48.0 (parent=24.0x24.0), width=24px, height=48px, parentOverflow=visible, isCircle=false
```
- **Đã sửa**:
  - `resources/scripts/giapha/src/components/PersonAvatarCircle.tsx`: bọc `<img>` / chữ cái trong `<span className='gp-av-clip'>` để giữ `.gp-av-lotus` không bị cắt.
  - `resources/scripts/giapha/styles/app.css`: thêm `.gp-av-clip { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; display: grid; place-items: center; }` và quy tắc ngoài layer `.gp-av-clip > img, .gp-av > img, .gp-av-img` ép `width: 100%; height: 100%; max-width: none; object-fit: cover; border-radius: inherit`.
  - Gắn `gp-av-img` đồng bộ cho các chỗ tự render `<img>` avatar: `PersonCard.tsx`, `RelationshipList.tsx`, `PersonQuickCard.tsx`, `kinship/PersonAvatar.tsx`, `PersonSelectorParts.tsx`, `MemberDetailCover.tsx`, `MemberAvatarField.tsx`, `ContributeMemberPage.tsx`.
- **Đo `getComputedStyle` SAU khi sửa** (`scratch/gp17-k1-diagnose.mjs after`):
```text
[after] mindmap-1440 & mindmap-390:
  node: rect=36.0x36.0 (parent=36.0x36.0), width=36px, height=36px, maxWidth=none, objectFit=cover, borderRadius=999px, parentOverflow=hidden, isCircle=true
  wife-chip (390): rect=24.0x24.0 (parent=24.0x24.0), width=24px, height=24px, maxWidth=none, objectFit=cover, borderRadius=999px, parentOverflow=hidden, isCircle=true
[after] detail-1440 & detail-390 (ô Gia đình):
  rect=48.0x48.0 (parent=48.0x48.0), width=48px, height=48px, maxWidth=none, objectFit=cover, borderRadius=999px, parentOverflow=hidden, isCircle=true
[after] list-1440 & list-390:
  rect=36.0x36.0 (parent=36.0x36.0), width=36px, height=36px, maxWidth=none, objectFit=cover, borderRadius=999px, parentOverflow=hidden, isCircle=true
```

#### K2. Khung cắt ảnh đại diện (`react-easy-crop`)
- Cài `react-easy-crop@6.3.0` (`package.json`, `yarn.lock`), import `@import 'react-easy-crop/react-easy-crop.css';` trong `resources/scripts/giapha/styles/app.css`.
- Tạo mới:
  - `resources/scripts/giapha/src/utils/avatarCrop.ts`: toán học tính vùng cắt + xoay thuần, `readBlobAsDataUrl` (tương thích CSP `img-src 'self' data: https: http:`, không dùng `blob:` URL), `renderCroppedAvatarToFile` xuất vuông `512×512` (WebP 0,85 / fallback JPEG 0,88), bắt lỗi CORS/taint.
  - `resources/scripts/giapha/src/components/media/AvatarCropDialog.tsx`: `cropShape='round'`, `aspect={1}`, zoom 1×–3×, nút "Xoay 90°", "Huỷ", "Dùng ảnh này", `useModalA11y`, vừa cả 390px và 1440px.
- Tích hợp vào `components/member/MemberAvatarField.tsx` (kèm nút "Cắt lại" tải URL ký cùng origin về blob → data URL, báo lỗi i18n nếu không tải/taint) và `pages/ContributeMemberPage.tsx`.

#### K3. Nhiều ảnh mộ phần (tối đa 10/người)
- `app/src/GiaPha/Database/Schema.php`: nâng `DB_VERSION` từ `1.4.0` lên `1.5.0`, thêm bảng `{prefix}gp_grave_photos (id, person_id, path, sort_order, created_by, created_at)` với index `person_id`, và `migrateLegacyGravePhotos()` idempotent.
- Tạo mới `app/src/GiaPha/Models/GravePhotoRepository.php` (`MAX_PHOTOS_PER_PERSON = 10`, CRUD, `countMapAll()`, `updateSortOrders()`, `syncPersonCoverPath()`).
- Cập nhật `app/src/GiaPha/Services/MemberService.php`: `listGravePhotos`, `addGravePhotos` (chặn vượt 10 → 422), `deleteGravePhotoItem` (đồng bộ lại `grave_photo_path` về ảnh đầu tiên còn lại), `reorderGravePhotos` (kiểm đúng tập ID → 422), giữ tương thích `/grave-photo` cũ, xử lý ảnh mộ khi `deletePerson`/`restorePerson`, trả `updated_at` để form sửa đồng bộ optimistic lock.
- Cập nhật `app/src/GiaPha/Rest/PersonsController.php`: đăng ký `GET/POST persons/{id}/grave-photos`, `DELETE persons/{id}/grave-photos/{photo_id}`, `PATCH persons/{id}/grave-photos/order` (dùng cùng `requireView` / `requireEditOrBranch` + `canEditPerson`).
- Cập nhật `app/src/GiaPha/Models/PersonRepository.php` và `app/src/GiaPha/Rest/SnapshotController.php`: bổ sung `grave_photo_count`.
- Cập nhật `app/src/GiaPha/Services/DataTransferService.php`: `mergePersons` chuyển ảnh mộ sang người giữ lại (cắt trần 10 ảnh, xoá file thừa sau commit, đồng bộ `grave_photo_path`). Ghi chú: JSON backup hiện có cố tình để `grave_photo_url => null` (không gói đường dẫn media).

#### K4. Giao diện ảnh mộ & Lightbox
- Tạo mới:
  - `resources/scripts/giapha/src/utils/gravePhotos.ts` (`MAX_GRAVE_PHOTOS`, `checkGravePhotoAddLimit`, `buildGravePhotoStrip`, `movePhotoInList`).
  - `resources/scripts/giapha/src/components/media/PhotoLightbox.tsx` (xem ảnh phóng to tổng quát: Esc, mũi tên trái/phải, vuốt cảm ứng, đếm `X/Y`, tiêu đề `{tên} — Mộ phần`, `useModalA11y`).
  - `resources/scripts/giapha/src/components/media/GravePhotoGallery.tsx` (ảnh đầu lớn + dải tối đa 4 ô nhỏ có `+N`, bấm mở lightbox đúng vị trí) gắn vào `context/MemberDetailContent.tsx`.
  - `resources/scripts/giapha/src/components/media/GravePhotoManager.tsx` (chọn nhiều ảnh, tiến độ từng ảnh, `x/10`, huy hiệu "Ảnh chính", nút ↑/↓ đổi thứ tự, xác nhận xoá; hỗ trợ cả tạo mới và sửa) gắn vào `MemberDeathFields.tsx`, `MemberForm.tsx`, `utils/memberForm/{types,submit,save}.ts`.
- Cập nhật `pages/GravesPage.tsx` (huy hiệu `+N ảnh` khi `grave_photo_count > 1`, bấm ảnh mở `PhotoLightbox` tải từ `GET /persons/{id}/grave-photos`), `types/index.ts`, `lib/api/endpoints.ts`.
- Tạo test Jest `resources/scripts/giapha/src/utils/gp17.test.ts` (6 test: tính vùng cắt/xoay, giới hạn 10 ảnh, dải `+N`, đổi thứ tự).

#### Kết quả kiểm tra GP-17 (verbatim)
- **`php -l`** (7 file PHP):
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Database/Schema.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/GravePhotoRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/PersonRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/PersonsController.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/SnapshotController.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MemberService.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/DataTransferService.php
```
- **PHP-CLI K3** (`scratch/gp17-k3-php-tests.php`):
```text
PASS: Schema upgraded to DB_VERSION 1.5.0
PASS: Table wp_gp_grave_photos exists
Baseline DB: persons=84, rels=133, subs=1, branches=1, grave_photos=0
PASS: Migration inserted 1 legacy row (sort_order=0) and 2nd run inserted 0 duplicates
PASS: Added 3 grave photos in 1 batch
PASS: Added 7 more grave photos -> total 10/10
PASS: 11th grave photo rejected with 422 (got 422)
PASS: Reorder with unknown photo ID rejected with 422 (got 422)
PASS: Valid reorder updated person grave_photo_path to new first photo
PASS: Deleting first grave photo promoted 2nd photo to grave_photo_path
PASS: Out-of-branch manager POST grave-photos blocked with 403 (got 403)
PASS: Out-of-branch manager PATCH grave-photos/order blocked with 403 (got 403)
PASS: Guest (PublicAccess on) GET grave-photos returns 200 with 9 signed URLs
PASS: Guest CANNOT pass requireEditOrBranch for POST grave-photos
PASS: mergePersons transferred grave photos and capped total at 10
PASS: Cleanup verified: persons=84, rels=133, subs=1, branches=1, grave_photos=0
SUMMARY: 15 passed, 0 failed
```
- **i18n + Typecheck + Jest + Lint + Build** (trong `lacadev-client-child`, toàn chuỗi exit 0):
```text
$ node resources/scripts/giapha/tools/sync-i18n.mjs
{"keys":1341,"pluralPairs":15,"upstreamPoEntries":1323,"giaphaPotEntries":2373,...}
git diff --exit-code -- resources/scripts/giapha/src/lib/i18n/messages.ts -> exit 0 (không rơi khoá)
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit -> Done in 7.11s
$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
  Test Suites: 75 passed, 75 total
  Tests:       1048 passed, 1048 total (gồm gp17.test.ts)
$ run-s -cl lint:scripts lint:styles
  [lint:scripts] 0 errors (306 pre-existing warnings)
  [lint:styles ] 0 errors
$ yarn build (build:theme + build:blocks + build:giapha + critical.js) -> Done in 48.88s (exit 0)
```
- **Puppeteer E2E 1440 + 390** (`scratch/gp17-e2e.mjs` + `scratch/gp17-e2e-cleanup.php`):
```text
--- 1. K2 AvatarCropDialog E2E ---
--- 2. K3/K4 Upload 3 Grave Photos on Lê Thị Bốn ---
K2 saved cropped avatar check: [{"natural":"512x512","rect":"88.0x88.0","isCircle":true},{"natural":"512x512","rect":"48.0x48.0","isCircle":true},{"natural":"640x480","rect":"383.3x240.0","isCircle":false},{"natural":"640x480","rect":"88.3x88.3","isCircle":true},{"natural":"640x480","rect":"88.3x88.3","isCircle":true}]
K4 detail (1440): hero + 2 thumbs
K4 lightbox (1440): 1/3 -> 2/3 -> Esc closed OK
K4 detail (390): hero + 2 thumbs
K4 lightbox (390): 1/3 -> 2/3 -> Esc closed OK
CONSOLE_ERRORS: 0 []
CLEANUP DB: persons=84, rels=133, subs=1, branches=1, grave_photos=0
```
- **Ảnh chụp đã lưu & kiểm tra trực quan trong `.ai-workflow/design/gp17/`**:
  - `before-mindmap-1440.png`, `before-mindmap-390.png`, `before-detail-family-1440.png`, `before-detail-family-390.png`
  - `after-mindmap-1440.png`, `after-mindmap-390.png`, `after-detail-family-1440.png`, `after-detail-family-390.png`
  - `crop-dialog-1440.png`, `crop-dialog-390.png`
  - `grave-manager-1440.png`, `grave-detail-1440.png`, `grave-detail-390.png`, `grave-lightbox-1440.png`, `grave-lightbox-390.png`

### Lượt 2 — F1–F3
- **F1** (`resources/scripts/giapha/src/components/media/GravePhotoManager.tsx`, `handleFilesPick` nhánh sửa): gọi `onChanged?.(res.updated_at)` ngay sau mỗi lần `uploadPersonGravePhotos` thành công bên trong vòng lặp (bỏ gọi sau vòng lặp), đảm bảo `MemberForm` luôn giữ `updated_at` mới nhất dù ảnh kế tiếp bị lỗi giữa chừng.
- **F2** (`resources/scripts/giapha/src/utils/memberForm/save.ts`, bước 2b): sau `uploadPersonGravePhotos(currentPersonId, gravePhotoFiles)`, cập nhật `savedUpdatedAt = res.updated_at ?? savedUpdatedAt` và đưa `updated_at: savedUpdatedAt ?? createdPerson.updated_at` vào `createdPerson` cùng `grave_photo_url`, `grave_photo_count`.
- **F3** (`app/src/GiaPha/Services/MemberService.php`, `restorePerson`): trong transaction khôi phục, khi gói khôi phục cũ có `$gravePhotosRaw === []` nhưng `$personData['grave_photo_path']` khác rỗng → gọi `GravePhotoRepository::insert($id, $personData['grave_photo_path'], 0, null)` rồi `GravePhotoRepository::syncPersonCoverPath($id)` (đồng thời lọc an toàn đường dẫn `graves/` cho `$gravePhotosRaw`).
- **Kết quả kiểm tra Lượt 2 (verbatim)**:
  - `php -l app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MemberService.php`: `No syntax errors detected`.
  - **PHP-CLI F3** (`scratch/gp17-f3-php-test.php`):
```text
Baseline DB: persons=84, rels=133, subs=1, branches=1, grave_photos=0
PASS: restorePerson succeeded for legacy bundle without grave_photos key
PASS: GravePhotoRepository::countByPersonId === 1 (got 1)
PASS: wp_gp_grave_photos row has matching path and sort_order=0
PASS: GET /persons/{id}/grave-photos returned 200 (got 200)
PASS: GET /persons/{id}/grave-photos returned 1 photo (got 1)
PASS: Returned photo id is table row UUID (1e125748-b48b-46e5-acd2-3f456dd88efd) and != person_id (fbf59481-0fed-4342-994a-764d88d0b54c)
PASS: Restored person retains synced grave_photo_path
PASS: Cleanup verified: persons=84, rels=133, subs=1, branches=1, grave_photos=0
SUMMARY: 8 passed, 0 failed
```
  - **Typecheck + Jest + Lint + Build** (trong `lacadev-client-child`, toàn chuỗi exit 0):
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit -> Done in 6.68s
$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
  Test Suites: 75 passed, 75 total
  Tests:       1048 passed, 1048 total
  Done in 4.45s
$ run-s -cl lint:scripts lint:styles
  [lint:scripts] 0 errors (306 pre-existing warnings)
  [lint:styles ] 0 errors
  Done in 13.08s
$ yarn build (build:theme + build:blocks + build:giapha + critical.js) -> Done in 52.76s (exit 0)
```

## REVIEW_FEEDBACK

## FINAL_REPORT

Review lượt 2 (Claude): GP-14c + GP-17 ĐẠT 100%.
- GP-14c: trưởng chi thêm hàng loạt thì mọi người mới phải có temp_id (thiếu → 422) và nối được tới người trong chi (không → 403). PHP-CLI 6/6.
- GP-17 K1: avatar ảnh dọc hết méo (gp-av-clip + quy tắc ngoài layer), đo trước/sau ở 1440/390.
- K2: AvatarCropDialog (react-easy-crop 6.3.0), xuất 512×512 WebP, nút "Cắt lại".
- K3: bảng wp_gp_grave_photos (DB 1.5.0), tối đa 10 ảnh/người, migrate idempotent, REST list/add/delete/order, merge/xoá/khôi phục. PHP-CLI 15/15.
- K4: GravePhotoGallery + PhotoLightbox + GravePhotoManager, badge "+N ảnh" ở trang Mộ phần.
- F1–F3 đã sửa: updated_at cập nhật sau từng ảnh, tạo mới kèm ảnh mộ trả updated_at mới, khôi phục gói cũ đưa ảnh mộ vào bảng (PHP-CLI 8/8).
- Claude tự chạy lại: php -l sạch, typecheck OK, 75 suites / 1048 tests, lint 0 lỗi.
