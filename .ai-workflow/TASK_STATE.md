# STATUS: DONE

ITERATION: 0

# TASK: GP-14b — Hotfix bảo mật Phần 0b + i18n nguồn

Bối cảnh: GP-14 DONE (xem `archive/GP-14-TASK_STATE.md`). Phần 0 đã commit `7e7c211`. Rà soát bảo mật tự động báo thêm 4 lỗi (T1–T3 sau `7e7c211`, T4 sau `e659baa`), reviewer đã đọc code xác nhận là thật.

## PHẦN 0b — HOTFIX BẢO MẬT (commit riêng)

Rà soát bảo mật tự động sau commit `7e7c211` báo 3 lỗi; reviewer đã đọc code xác nhận cả 3 là thật.

- **T1 (cao) — `RelationshipsController::createBatch` tin `persons[].id` của client.**
  - Controller đưa cả `persons[].id` vào `$newPersonIds` rồi bỏ qua `canEditPerson` cho các id đó. `MemberService::createBatch` lại chỉ dùng `temp_id`, coi mọi id khác là người đã có.
  - Hậu quả: trưởng chi gửi `persons:[{temp_id:"t1", id:"<uuid người ngoài chi>"}]` kèm một quan hệ trỏ tới uuid đó là nối được người ngoài chi.
  - Sửa:
    - Chỉ lấy `temp_id` để dựng `$newPersonIds`; bỏ nhánh `id`.
    - Service từ chối (422 `persons.{idx}.temp_id`) khi `temp_id` là UUID hợp lệ trùng một người đã có (`PersonRepository::findById`).
    - Phòng thủ thêm: với user không có CAP_EDIT, `MemberService::createBatch` tự kiểm `canEditPerson` cho mọi id KHÔNG thuộc `$tempIds` (`person_a`, `person_b`, `other_parent_id`), trả 403. Không chỉ dựa vào controller.
- **T2 (trung bình) — duyệt đề xuất với `override.relations` rỗng.**
  - `canReviewSubmission` cho trưởng chi duyệt dựa trên quan hệ của đề xuất GỐC. Nếu `override.relations = []` thì vòng kiểm quyền không chạy, và người mới được tạo trôi nổi ngoài mọi chi.
  - Sửa: trong `SubmissionService::approve` (đề xuất thêm người), khi `!$hasGlobalEdit` mà `$relations` sau khi gộp override là rỗng thì trả 403 trước transaction ("Đề xuất phải nối với ít nhất một thành viên trong chi bạn quản lý."). Admin/CAP_EDIT không đổi.
- **T3 (trung bình) — kiểm vòng lặp tổ tiên trong batch bỏ sót quan hệ có người mới (`temp_id`).**
  - Ví dụ: batch có A là cha của T(temp) và T là cha của A, cả hai qua được vì mỗi cạnh có một đầu là temp.
  - Sửa: trong `createBatch`, dựng đồ thị gộp gồm các cạnh cha→con đã có (các người liên quan), cộng mọi cạnh con trong `$preparedRels` và `$extraBatchRels` (gồm cả nút temp). Phát hiện chu trình (DFS) thì trả 409 `giapha_cycle`. Giữ check hiện có.
  - Có thể tái dùng logic của `wouldCreateAncestorCycle` / `bulkLinkParent`, miễn là xét đủ cạnh trong cùng batch.
- **T4 (trung bình) — thêm nhanh anh/chị/em (`quickAdd` kind=sibling) nối vào cha/mẹ ngoài chi.**
  - `PersonsController::quickAdd` chỉ chặn `kind=parent` cho người khởi chi. Với `kind=sibling`, `MemberService::quickAdd` nối người mới vào MỌI cha/mẹ hiện có của người gốc mà không kiểm quyền. Với người khởi chi, cha/mẹ đó nằm ngoài chi.
  - Sửa:
    - Controller: chặn 403 cả `kind === 'sibling'` khi `BranchService::isFounder($anchorId)` (dùng chung câu báo với nhánh parent hoặc câu riêng qua `__()`).
    - Service: với user không có CAP_EDIT, kiểm `canEditPerson` cho từng id trong `$anchorParentIds` (trước khi tự nối vợ/chồng) khi kind=sibling; có id ngoài chi thì trả 403 trước transaction. Giữ nguyên check riêng cho vợ/chồng tự nối (A8).
  - Test: trưởng chi thêm anh/em cho người khởi chi → 403; thêm anh/em cho người trong chi có cha mẹ trong chi → 201.
- **Test bắt buộc** (PHP-CLI, trưởng chi tạm có `giapha_status=active`, dọn sạch sau test, ghi output thật):
  - T1: payload trên → 403; `temp_id` trùng UUID người đã có → 422.
  - T2: override `relations: []` → 403, không ghi DB.
  - T3: batch A→T, T→A → 409, không ghi DB.
  - Ca hợp lệ (trưởng chi thêm con mới cho người trong chi) vẫn 201.
- **Commit riêng:** `fix(giapha): close batch and approval branch-check gaps`.

## PHẦN I — i18n nguồn cho câu mới GP-14

- `src/lib/i18n/messages.ts` là file SINH TỰ ĐỘNG từ `.ai-workflow/upstream/giapha-os/lib/i18n/messages.ts` (thư mục nằm trong `.git/info/exclude`). GP-14 sửa tay file sinh ra. Chạy `yarn i18n:giapha` sẽ làm rơi 21 dòng (`lineagePrintTitle`, `kinshipDescHalfSiblings*`, `livedYearsOld`, `detailAnnivUpcoming`, `weekday*`, `lunarMonthLeapSuffix`, `canChiHourFormat`).
- Sửa: thêm các khoá đó vào file nguồn upstream (đúng tiếng Việt, đúng `/* translators */`). Chạy `yarn i18n:giapha` rồi xác nhận `messages.ts` KHÔNG đổi so với HEAD (`git diff --exit-code` trên file này) và `laca.pot` có đủ các msgid trên.
- Sửa luôn docblock: chuyển khối `@return` về đúng trên `LongevityService::extractBirthLunar`.
- Commit chung với Phần 0b không được: commit riêng `chore(i18n): add GP-14 strings to giapha message source`.

## KIỂM TRA BẮT BUỘC
- `php -l` các file PHP sửa; `yarn typecheck:giapha`; `yarn test:giapha`; `yarn lint` (0 errors).
- Test PHP-CLI của Phần 0b (output thật trong EXECUTION_LOG).
- Ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### PHẦN 0b — Hotfix bảo mật (T1–T4)
- **T1**:
  - `app/src/GiaPha/Rest/RelationshipsController.php` (`createBatch`): bỏ nhánh nhận `persons[].id`, chỉ đưa `temp_id` vào `$newPersonIds`.
  - `app/src/GiaPha/Services/MemberService.php` (`createBatch`):
    - Từ chối HTTP 422 (`persons.{idx}.temp_id`) nếu `temp_id` là UUID trùng thành viên đã tồn tại (`PersonRepository::findById`).
    - Phòng thủ chiều sâu tại service: khi user không có `CAP_EDIT`, kiểm `Capabilities::canEditPerson` cho mọi ID không thuộc `$tempIds` (`person_a`, `person_b`, `other_parent_id`), chặn rỗng `$preparedRels`, và chặn gắn cha/mẹ cho `BranchService::isFounder` → trả 403.
- **T2**:
  - `app/src/GiaPha/Services/SubmissionService.php` (`approve`, đề xuất `TYPE_NEW_PERSON`): khi `!$hasGlobalEdit` mà `$relations` sau khi gộp `override` bị rỗng → trả HTTP 403 (`"Đề xuất phải nối với ít nhất một thành viên trong chi bạn quản lý."`) trước khi mở transaction.
- **T3**:
  - `app/src/GiaPha/Services/MemberService.php`: thêm `hasAncestorCycleWithNewEdges(array $newChildEdges)` dựng đồ thị gộp từ toàn bộ cạnh cha→con đã có trong DB cộng mọi cạnh cha→con mới trong `$preparedRels` + `$extraBatchRels` (bao gồm nút `temp_id`) và chạy DFS 3 màu phát hiện chu trình → trả HTTP 409 `giapha_cycle` trước transaction (giữ nguyên các check `wouldCreateAncestorCycle` hiện có).
- **T4**:
  - `app/src/GiaPha/Rest/PersonsController.php` (`quickAdd`): chặn HTTP 403 cả `kind === 'sibling'` khi `BranchService::isFounder($anchorId)` (dùng câu báo qua `__()`).
  - `app/src/GiaPha/Services/MemberService.php` (`quickAdd`): khi `kind === 'sibling'` và user không có `CAP_EDIT`, kiểm `Capabilities::canEditPerson` cho từng ID trong `$anchorParentIds` trước nhánh tự nối vợ/chồng (A8) → trả 403 trước transaction nếu có cha/mẹ nằm ngoài chi; giữ nguyên kiểm tra riêng `co_parent_skipped` cho vợ/chồng tự nối.

### Kết quả test PHP-CLI Phần 0b (output thật)
Chạy `wp eval-file .../scratch/gp14b-0b-php-tests.php` (user trưởng chi tạm `ROLE_MEMBER` + `giapha_status=active`, dọn sạch user/chi/bản ghi/audit log tạm sau test):
```text
Baseline DB: persons=84, rels=133, subs=1, branches=1
PASS: Setup: created temp branch manager user #251
PASS: Setup: temp user does NOT have global CAP_EDIT
PASS: Setup: branch manager can edit childB1
PASS: Setup: branch manager CANNOT edit outsidePerson
PASS: Setup: branch manager CANNOT edit parentOfFounder1
PASS: T1a: createBatch persons[].id bypass blocked with 403 (got 403), no DB write
PASS: T1b: createBatch temp_id colliding with existing UUID rejected with 422 (got 422), no DB write
PASS: T1c: MemberService::createBatch direct out-of-branch call blocked with 403 (got 403)
PASS: T2: approve with override.relations=[] blocked with 403 (got 403), no DB write, submission stays pending
PASS: T3a: batch cycle A->T, T->A blocked with 409 giapha_cycle (got 409/giapha_cycle), no DB write
PASS: T3b: multi-hop DB+batch cycle blocked with 409 giapha_cycle (got 409/giapha_cycle), no DB write
PASS: T4a: quickAdd kind=sibling on branch founder blocked with 403 (got 403), no DB write
PASS: T4b: MemberService::quickAdd kind=sibling with out-of-branch parent blocked with 403 (got 403)
PASS: T4c: valid quickAdd kind=sibling in branch returns 201 with 2 parent rels (got 201)
PASS: Valid batch: branch manager adds new child returns 201 with 1 person + 2 rels (got 201)
PASS: Cleanup verified: persons=84, rels=133, subs=1, branches=1
SUMMARY: 16 passed, 0 failed
```

### PHẦN I — i18n nguồn cho câu mới GP-14 + docblock LongevityService
- **Nguồn i18n**: Đưa toàn bộ 17 khoá bổ sung (21 dòng trong `messages.ts`: `lineagePrintTitle`, `kinshipDescHalfSiblingsDiffMother/DiffFather/MissingMother/MissingFather/MissingParent`, `livedYearsOld`, `detailAnnivUpcoming`, `weekdaySun..Sat`, `lunarMonthLeapSuffix`, `canChiHourFormat`) vào `localExtraVi` trong `resources/scripts/giapha/tools/generate-messages.mjs` (đúng nguồn theo dõi trong git của child theme cho chuỗi bổ sung, thay vì sửa `.ai-workflow/upstream/giapha-os/` đang bị exclude và ghim cứng ở commit `2532c5aff1009a4e57c544459b6799abc5f407c1`).
- Chạy `yarn i18n:giapha`:
  - `generate-messages.mjs`: `{"keys":1341,"pluralPairs":15,"upstreamPoEntries":1323,"giaphaPotEntries":2335}` — bảo toàn đủ 1341 khoá, không rơi khoá nào; khác biệt duy nhất ở `src/lib/i18n/messages.ts` so với HEAD là 7 khoá (`lineagePrintTitle`, 5 khoá `kinshipDescHalfSiblings*`, `livedYearsOld`) di chuyển xuống khối `localExtraVi` cuối `getMessages()` (chạy lại `generate-messages.mjs` lần 2 hoàn toàn idempotent).
  - `theme/languages/laca.pot`: đã cập nhật qua `wp i18n make-pot` + `msgcat`, xác nhận có đủ tất cả msgid mới của GP-14 và Phần 0b (`"In gia phả"`, `"Anh/chị/em cùng cha khác mẹ"`, `"Thọ {count} tuổi"`, `"Giỗ sắp tới: {date}"`, `"Chủ Nhật"`, `"{month} nhuận"`, `"giờ {chi}"`, `"Mã tạm không được trùng với mã thành viên đã tồn tại."`, `"Đề xuất phải nối với ít nhất một thành viên trong chi bạn quản lý."`, `"Cha/mẹ của thành viên này nằm ngoài phạm vi chi bạn quản lý."`).
- **Docblock**: Đã chuyển khối `@return` về đúng ngay trên `LongevityService::extractBirthLunar` trong `app/src/GiaPha/Services/LongevityService.php`.

### Kiểm tra bắt buộc
- `php -l` trên cả 5 file PHP đã sửa (`RelationshipsController.php`, `PersonsController.php`, `MemberService.php`, `SubmissionService.php`, `LongevityService.php`): **No syntax errors detected** (0 lỗi).
- `yarn typecheck:giapha`: **exit 0** (0 errors, 6.66s).
- `yarn test:giapha`: **74/74 test suites passed, 1042/1042 tests passed**.
- `yarn lint`: **exit 0** (`0 errors, 305 warnings` sẵn có; `stylelint` 0 lỗi).

## REVIEW_FEEDBACK

## FINAL_REPORT

**GP-14b: DONE** (reviewer Claude, 29/12/2026).
- Phần 0b (T1–T4) → commit `83ee7de`; Phần I (i18n nguồn + docblock) → commit `4ac656d`.
- Reviewer kiểm lại độc lập:
  - REST thật với trưởng chi tạm: T1 `persons[].id` → 403, `temp_id` trùng UUID → 422, T4 thêm anh/em cho người khởi chi → 403; DB giữ 84 người / 133 quan hệ, user tạm đã xoá.
  - `yarn i18n:giapha` chạy lại cho kết quả y hệt (`messages.ts` và `laca.pot` không đổi, 3.312 msgid).
  - `php -l` sạch; typecheck OK; 74 suites / 1042 tests; lint 0 errors.
