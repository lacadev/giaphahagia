# STATUS: READY_FOR_DEV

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

## REVIEW_FEEDBACK

## FINAL_REPORT
