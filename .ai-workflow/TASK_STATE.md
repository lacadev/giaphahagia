# STATUS: DONE

ITERATION: 0

# TASK: GP-17c — Chặn khôi phục mượn đường dẫn ảnh của người khác (bảo mật)

## CURRENT_PLAN

### Lỗi (đã xác minh)
`POST /persons/restore` (`Rest/PersonsController::restore` → `MemberService::restorePerson`) nhận nguyên gói khôi phục từ client. `restorePerson` chấp nhận `person.avatar_path`, `person.grave_photo_path` và `grave_photos[].path` chỉ cần khớp regex `avatars/…`/`graves/…`. Trưởng chi có thể:
1. khôi phục một người GIẢ (UUID mới, nối với người trong chi mình) kèm đường dẫn ảnh của người ở chi khác;
2. xoá người giả → `deletePerson` hẹn `CronScheduler::scheduleDeferredMediaDelete` → file ảnh thật của người kia bị xoá.
Ngoài ra `created_by` và số ảnh trong gói không được kiểm.

### Sửa
1. **Danh sách cho phép phía server** (`Services/CronScheduler.php`):
   - Thêm `public static function getDeferredMediaPaths(string $personId): array` đọc transient `giapha_deferred_media_{personId}` (mảng đường dẫn, rỗng nếu không có).
2. **`MemberService::restorePerson`**:
   - Ngay đầu, lấy `$allowedPaths = CronScheduler::getDeferredMediaPaths($id)` (TRƯỚC khi gọi `cancelDeferredMediaDelete`).
   - `avatar_path`, `grave_photo_path`, mỗi `grave_photos[].path`: chỉ nhận nếu vẫn qua regex cũ VÀ `in_array($path, $allowedPaths, true)`; không có trong danh sách thì bỏ qua (không lỗi, người vẫn được khôi phục nhưng không có ảnh đó).
   - `grave_photos`: bỏ trùng đường dẫn, dừng khi đủ `GravePhotoRepository::MAX_PHOTOS_PER_PERSON`; bỏ `created_by` từ client (truyền `null`); `id` từ client chỉ dùng nếu là UUID và chưa tồn tại trong bảng (nếu không thì để repo tự sinh); `created_at` từ client bỏ qua (dùng giờ hiện tại).
   - Nhánh F3 (gói cũ chỉ có `grave_photo_path`) cũng áp cùng kiểm tra danh sách cho phép.
3. **Phòng thủ chiều sâu khi xoá file** — thêm `MediaStorage::isPathReferenced(string $relPath, ?string $exceptPersonId = null, ?string $exceptPhotoId = null): bool` (kiểm `wp_gp_persons.avatar_path`, `wp_gp_persons.grave_photo_path`, `wp_gp_grave_photos.path`; loại trừ dòng đang xoá):
   - `CronScheduler::runDeferredMediaDelete`: chỉ xoá file nào không còn được tham chiếu.
   - `MemberService::deleteGravePhotoItem`, nhánh legacy `deleteGravePhoto`, `addGravePhotos` (dọn khi lỗi không cần), và chỗ xoá avatar cũ khi đổi avatar (`uploadPersonAvatar`/tương tự — grep `MediaStorage::deleteFile(` trong `MemberService.php` và `DataTransferService.php`): trước `deleteFile`, bỏ qua nếu `isPathReferenced` còn true.
4. Không đổi giao diện; câu chữ mới (nếu có) qua `__()` domain `laca`.

### Kiểm tra
- `php -l` các file sửa.
- PHP-CLI (trưởng chi tạm `giapha_status=active`, dọn về baseline; tạo file ảnh tạm trong `giapha-private/graves/` và `avatars/` rồi dọn):
  1. Người A (trong chi khác) có ảnh mộ P. Trưởng chi khôi phục người giả nối vào chi mình với `grave_photos=[{path: P}]` và `person.avatar_path`/`grave_photo_path` = đường dẫn của A → 201 nhưng người giả KHÔNG có ảnh (count 0, avatar_path null).
  2. Xoá người giả rồi chạy `runDeferredMediaDelete` → file P vẫn còn.
  3. Luồng thật: xoá một người có 3 ảnh mộ + avatar rồi khôi phục bằng đúng gói trả về → đủ 3 ảnh, đúng thứ tự, avatar còn; transient đã bị xoá.
  4. Gói có 12 ảnh hợp lệ (đều trong transient) → chỉ nhận 10.
  5. `deleteGravePhotoItem` khi đường dẫn còn được một dòng khác tham chiếu → dòng bị xoá nhưng file còn.
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (không đổi TS thì vẫn chạy cho chắc), `yarn i18n:giapha` nếu thêm câu (xác nhận `messages.ts` không đổi).

Xong: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### GP-17c — Chặn khôi phục mượn đường dẫn ảnh của người khác (bảo mật)
- **Đã sửa**:
  - `app/src/GiaPha/Services/CronScheduler.php`:
    - Thêm `getDeferredMediaPaths(string $personId): array` đọc transient `giapha_deferred_media_{personId}` (trả danh sách đường dẫn sạch duy nhất, rỗng nếu không có).
    - `runDeferredMediaDelete`: chỉ gọi `MediaStorage::deleteFile($relPath)` khi `!MediaStorage::isPathReferenced($relPath)`.
  - `app/src/GiaPha/Services/MediaStorage.php`:
    - Thêm `isPathReferenced(string $relPath, ?string $exceptPersonId = null, ?string $exceptPhotoId = null): bool` kiểm tra cả `wp_gp_persons` (`avatar_path`, `grave_photo_path`) và `wp_gp_grave_photos` (`path`), hỗ trợ loại trừ dòng đang xoá.
  - `app/src/GiaPha/Services/MemberService.php`:
    - `restorePerson`: lấy `$allowedPaths = CronScheduler::getDeferredMediaPaths($id)` trước khi huỷ deferred delete; chỉ nhận `avatar_path`, `grave_photo_path`, từng `grave_photos[].path` và nhánh F3 khi vừa khớp regex bucket vừa nằm trong `$allowedPaths` (không có thì bỏ qua êm); lọc trùng đường dẫn, cắt trần `GravePhotoRepository::MAX_PHOTOS_PER_PERSON` (10), bỏ qua `created_by` và `created_at` từ client (`null`), chỉ tái dùng `id` từ client nếu là UUID hợp lệ và chưa tồn tại trong `wp_gp_grave_photos`.
    - Bọc kiểm `!MediaStorage::isPathReferenced(...)` trước `MediaStorage::deleteFile(...)` tại `uploadAvatar` (xoá ảnh cũ), `deleteAvatar`, `deleteGravePhotoItem` và nhánh legacy `deleteGravePhoto`.
  - `app/src/GiaPha/Services/DataTransferService.php`:
    - Bọc kiểm `!MediaStorage::isPathReferenced(...)` trước `MediaStorage::deleteFile(...)` tại `restoreBackup` (dọn orphan avatars) và `mergePersons` (xoá avatar thừa / ảnh mộ vượt trần 10).
  - Không đổi UI, không thêm câu chữ hiển thị mới, không cài/gỡ package.

- **Kết quả kiểm tra (verbatim)**:
  - **`php -l`** (4 file PHP sửa):
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/CronScheduler.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MediaStorage.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MemberService.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/DataTransferService.php
```
  - **PHP-CLI bảo mật GP-17c** (`scratch/gp17c-php-tests.php`, đủ 5 kịch bản + dọn về baseline):
```text
Baseline DB: persons=84, rels=133, subs=1, branches=1, grave_photos=0
PASS: Found at least 1 branch in DB
PASS: Created temp branch manager user
PASS: Case 1: Branch manager restore returned 201 (got 201)
PASS: Case 1: Forged person has NO stolen media (avatar_path=null, grave_photo_path=null, grave_count=0)
PASS: Case 2: Deleted forged person
PASS: Case 2: Victim grave photo P and avatar still exist on disk after runDeferredMediaDelete
PASS: Case 3: Deleted real person B and got restore bundle
PASS: Case 3: Deferred transient holds all 4 paths (got 4)
PASS: Case 3: Restored person B from real bundle
PASS: Case 3: Restored avatar_path and grave_photo_path match originals
PASS: Case 3: All 3 grave photos restored in exact order with created_by=null
PASS: Case 3: Deferred transient cleared after restore
PASS: Case 4: Restored person C with 12 allowed grave photos
PASS: Case 4: Only 10 grave photos accepted (got 10)
PASS: Case 5: deleteGravePhotoItem deleted D1 row
PASS: Case 5: Shared grave file still exists on disk because D2 still references it
PASS: Case 5: deleteGravePhotoItem deleted last referencing row D2
PASS: Case 5: Shared grave file removed from disk once unreferenced
PASS: Cleanup verified: persons=84, rels=133, subs=1, branches=1, grave_photos=0
SUMMARY: 19 passed, 0 failed
```
  - **`yarn typecheck:giapha` + `yarn test:giapha` + `yarn lint`**:
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit -> Done in 6.70s
$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
  Test Suites: 76 passed, 76 total
  Tests:       1050 passed, 1050 total
  Done in 4.48s
$ run-s -cl lint:scripts lint:styles
  [lint:scripts] 0 errors (306 pre-existing warnings)
  [lint:styles ] 0 errors
  Done in 12.87s
```

## REVIEW_FEEDBACK

## FINAL_REPORT

Review (Claude): GP-17c ĐẠT 100%.
- restorePerson chỉ nhận avatar_path / grave_photo_path / grave_photos[].path có trong transient giapha_deferred_media_{id} (đọc trước khi huỷ hẹn xoá); bỏ trùng, trần 10 ảnh, bỏ created_by/created_at từ client, id client chỉ dùng khi là UUID chưa tồn tại.
- MediaStorage::isPathReferenced chặn xoá file còn được tham chiếu ở cron xoá hoãn, đổi/xoá avatar, xoá ảnh mộ, dọn backup và gộp người.
- PHP-CLI 19/19 (người giả không mượn được ảnh, file nạn nhân còn sau cron, khôi phục thật đủ 3 ảnh đúng thứ tự, trần 10, file dùng chung chỉ xoá khi hết tham chiếu). Claude tự chạy lại php -l 4 file sạch.
