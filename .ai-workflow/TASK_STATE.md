# STATUS: READY_FOR_DEV

ITERATION: 0

# TASK: GP-14c — Người mới trong batch phải gắn vào chi của trưởng chi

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
- Ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.
- Commit (reviewer làm sau DONE): `fix(giapha): require new batch members to attach to the branch`.

## EXECUTION_LOG

## REVIEW_FEEDBACK

## FINAL_REPORT
