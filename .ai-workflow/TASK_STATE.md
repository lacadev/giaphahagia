# STATUS: READY_FOR_DEV

ITERATION: 0

TASK: GP-16 — Tình trạng hôn nhân + nối mẹ/cha khi thêm con (làm trước GP-14; GP-14 xem `archive/GP-14-PLAN-chua-lam.md`)

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)

> mặc định nếu có 1 vợ thì tự động nối với con, nếu có nhiều vợ thì khi nhập con bắt buộc chọn mẹ,
> nếu là con nuôi hay con rơi thì cũng hiển thị bắt chọn

> (bổ sung) nếu có con nhưng vợ chồng đã li dị thì sao? → người dùng đồng ý gộp phần tình trạng
> hôn nhân (đang chung sống / goá / đã ly hôn; khách không thấy chữ "ly hôn") vào GP-16.

Bối cảnh: Hà Duy An, Hà Duy Bình (con ông Hà Văn Vũ, ông chỉ có 1 vợ là bà Ngô Thị Hường) không hiện
mẹ ở ô Gia đình vì lúc nhập chỉ nối với cha.

## NGUYÊN TẮC

- Làm xong ghi `## EXECUTION_LOG` (file đã sửa, kết quả lệnh kiểm tra, ảnh chụp), đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` rồi dừng. Không commit (reviewer commit + push sau khi DONE).

- Chỉ sửa trong child theme. Chữ hiển thị qua `__()` domain `laca`, msgid tiếng Việt.
- Không thêm loại quan hệ mới trong DB. "Con rơi" = `biological_child` + `note` của quan hệ
  cha/mẹ→con mang mã máy `ngoai_gia_thu` (không phải chữ hiển thị; chỉ dùng mã này, không dịch).
- Không cập nhật dữ liệu cũ hàng loạt tự động: việc nối bù chỉ chạy khi admin bấm và xác nhận.

## CURRENT_PLAN

### H0. Tình trạng hôn nhân (làm trước H1, vì H1 dựa vào nó)

Nguyên tắc nghiệp vụ: gia phả ghi huyết thống. Ly hôn KHÔNG xoá quan hệ vợ chồng và KHÔNG đụng
quan hệ cha mẹ – con. Chỉ đánh dấu tình trạng.

- DB (`Database/Schema.php`): thêm 2 cột vào bảng relationships, chỉ có nghĩa với `marriage`:
  `status VARCHAR(12) NOT NULL DEFAULT 'active'` (`active` | `widowed` | `divorced`) và
  `ended_year SMALLINT NULL`. Tăng `DB_VERSION` lên `1.4.0`; dbDelta chỉ THÊM cột, không sửa/xoá
  dữ liệu cũ. Repository, `Validator` (whitelist status; `ended_year` 1000..năm hiện tại; quan hệ
  không phải `marriage` thì bỏ qua 2 trường), REST (`RelationshipsController`), snapshot, backup
  JSON, GEDCOM (`DIV` / `DATE` cho ly hôn) đều đọc/ghi 2 trường này. Import JSON cũ không có
  trường thì mặc định `active`.
- `widowed` tự suy ra được nếu vợ/chồng đã mất; vẫn cho chọn tay. Không tự ghi DB.
- Form vợ/chồng (Thêm nhanh, Sửa nhanh, Sửa quan hệ, trang Thêm/Sửa thành viên): thêm ô
  "Tình trạng" (Đang chung sống / Goá / Đã ly hôn) + "Năm" (tuỳ chọn, hiện khi khác Đang chung sống).
- Nhãn (`utils/spouseLabel.ts`, `compareSpouses` trong `treeHelpers.ts`):
  - Có vợ/chồng đã ly hôn và có người sau → gọi "Vợ trước" / "Vợ sau" (chồng tương tự), KHÔNG gọi
    "Vợ cả / Vợ kế" (đó là lấy nhiều vợ cùng lúc). Ghi chú thứ bậc đã nhập tay vẫn thắng.
  - Sắp xếp: theo thứ bậc/ghi chú như cũ; khi không có thứ bậc thì người đã ly hôn đứng trước
    (lấy trước), người đang chung sống sau.
- Cây / mindmap / ô Gia đình: đường nối vợ chồng đã ly hôn vẽ nét đứt, nhãn "Vợ trước". Con vẫn
  nằm dưới đúng cặp cha – mẹ như hiện tại.
- Khách chưa đăng nhập: chỉ thấy "Vợ trước / Chồng trước", KHÔNG thấy chữ "Đã ly hôn" và năm ly
  hôn. Thành viên đã đăng nhập và admin thấy đủ. Lọc ở server (snapshot / REST cho khách trả
  `status` đã đổi `divorced` → `former`, không trả `ended_year`), không chỉ ẩn ở client.
- Lịch giỗ dòng họ: vợ/chồng đã ly hôn KHÔNG tự đưa vào lịch giỗ chung; thêm công tắc trong Cài
  đặt gia phả "Đưa vợ/chồng đã ly hôn vào lịch giỗ" (mặc định tắt). Trang cá nhân của con vẫn
  hiện ngày giỗ mẹ/cha ruột.
- Xưng hô (`utils/kinship`): con gọi vợ sau của cha (không phải mẹ ruột) là "Dì" (mẹ kế), chồng
  sau của mẹ là "Dượng"; chiều ngược lại là "Con". Anh chị em cùng cha khác mẹ: thứ tự Hai/Ba/Bốn
  đếm chung theo cha (giữ cách miền Trung hiện có). Có test.
- Bản in (`printBook.ts`, `lineageBook.ts`): ghi "vợ trước" thay "vợ cả" khi đã ly hôn; bản in
  không in chữ "ly hôn" (bản in để ở nhà thờ họ, coi như công khai).
- Dữ liệu cũ: trang Kiểm tra dữ liệu thêm nhóm "Ghi chú vợ chồng có chữ ly hôn/ly dị/chồng
  trước/vợ trước": mỗi dòng nút "Chuyển sang tình trạng Đã ly hôn" (xác nhận từng dòng hoặc cả nhóm,
  có AuditLog). Không tự đổi.

### H1. Một luật chung "người con thuộc loại nào, mẹ/cha còn lại là ai"

Tạo `utils/relationships/coParent.ts` (thuần, có test) dùng chung cho mọi form:

- Input: người neo (cha hoặc mẹ đã biết), danh sách vợ/chồng của người neo (đã sắp theo
  `compareSpouses`), loại con (`ruot` | `nuoi` | `roi`), lựa chọn hiện tại.
- Output: `{ mode: 'auto' | 'required' | 'none', options, defaultValue, error? }`.

| Loại con | Người neo có 0 vợ/chồng | Có đúng 1 | Có từ 2 trở lên |
|---|---|---|---|
| **Con ruột** (mặc định) | `none`: chỉ nối người neo | Người đó **đang chung sống** (`active`) → `auto`: tự nối, hiện dòng "Mẹ: bà X (tự động)" kèm nút "Không phải con bà X" (bấm thì đổi sang con rơi). Người đó đã ly hôn hoặc goá → `required` | `required`: bắt chọn 1 trong các vợ/chồng (người đang chung sống xếp đầu), hoặc "Chưa rõ con bà nào" |
| **Con nuôi** | `required`: chọn "Chỉ ông/bà này nhận nuôi" | `required`: chọn "Cả hai cùng nhận nuôi" hoặc "Chỉ ông/bà này" | `required`: chọn vợ/chồng nào cùng nhận nuôi hoặc "Chỉ ông/bà này" |
| **Con rơi** (ngoài giá thú) | `required`: chọn người mẹ/cha (tìm người có sẵn), hoặc "Chưa rõ mẹ/cha" | như cột trái; **không** đưa vợ/chồng chính thức vào danh sách gợi ý đầu | như cột trái |

- "Từ 2 trở lên" tính cả vợ/chồng đã ly hôn và đã goá (con có thể là con của vợ trước).
- Nhãn đổi theo giới người neo: neo là nam thì "Mẹ", neo là nữ thì "Cha".
- Con nuôi: quan hệ `adopted_child` cho người neo, và cho vợ/chồng được chọn.
- Con rơi: `biological_child` + note `ngoai_gia_thu` trên CẢ hai quan hệ cha→con và mẹ→con (nếu có mẹ).

### H2. Áp luật cho mọi chỗ thêm con (frontend)

Cả 5 chỗ dùng cùng ô "Loại con" (Con ruột / Con nuôi / Con rơi) + ô chọn mẹ/cha theo H1:

1. `components/quick/QuickAddModal.tsx`: đã có phần lớn. Thêm ô Loại con; 1 vợ thì tự tích sẵn
   (giữ `data-testid='qa-single-spouse-checkbox'`) và thay bằng dòng "tự động" theo H1.
2. `components/member/MemberRelationshipsField.tsx` + `utils/memberForm/relationships.ts` (trang
   Thêm/Sửa thành viên, vai `child_of`): hiện `coParentIds` là tích tuỳ chọn. Đổi theo H1: 1 vợ thì
   tự nối; ≥2 thì bắt chọn; đã có `childKind` thì thêm `roi`.
3. `components/relationship/AddRelationshipForm.tsx` + `AddRelationshipSection.tsx` (Sửa quan hệ,
   hướng "con"): thêm ô mẹ/cha còn lại theo H1; khi lưu tạo đủ 1–2 quan hệ (dùng `createBatch` hoặc
   gọi tuần tự có hoàn tác).
4. `components/relationship/BulkAddChildrenForm.tsx` / `BulkAddChildrenSection.tsx`: ô "Chọn người
   mẹ/cha còn lại" theo H1 (≥2 vợ thì bắt buộc, 1 vợ thì chọn sẵn).
5. `pages/ContributeMemberPage.tsx` (khách đề xuất): khi chọn "là con của X" cũng hiện ô Loại con +
   mẹ/cha theo H1; gửi kèm trong payload đề xuất.

Khi lỗi bắt chọn: viền đỏ ô chọn + câu dưới ô, focus vào ô đó, không xoá các ô đã nhập.

### H3. Chặn ở server (không tin client)

Trong `Services/MemberService.php`:

- `quickAdd` (`kind === 'child'`) và `createBatch` (quan hệ con mới):
  - Nhận thêm `relation.child_kind` (`ruot`|`nuoi`|`roi`, mặc định `ruot`) và
    `relation.other_parent_unknown` (bool).
  - Con ruột, không gửi `other_parent_id`, không gửi `other_parent_unknown`:
    - người neo có đúng 1 vợ/chồng và `status = active` → tự thêm quan hệ với người đó (cùng transaction);
    - có ≥2, hoặc người duy nhất đã ly hôn/goá → trả 422 `relation.other_parent_id` "Vui lòng chọn mẹ/cha của người con.";
  - `other_parent_id` phải là vợ/chồng của người neo với con ruột/con nuôi; với con rơi thì
    KHÔNG được là vợ/chồng chính thức của người neo (422 kèm câu rõ ràng).
  - Con nuôi → `adopted_child`; con rơi → note `ngoai_gia_thu`.
- `createRelationship` (nối người có sẵn làm con): giữ nguyên hành vi một quan hệ, nhưng nhận
  thêm `other_parent_id` / `other_parent_unknown` như trên để frontend H2-3 tạo đủ trong 1
  transaction. Cũng áp luật 1 vợ tự nối / ≥2 bắt chọn khi `type` là con và người con chưa có
  cha/mẹ thứ hai.
- `Services/SubmissionService.php`: khi duyệt đề xuất kiểu "con của X", áp cùng luật; đề xuất cũ
  không có các trường mới thì coi là con ruột, ≥2 vợ thì để admin chọn ở màn duyệt (không chặn
  duyệt, hiện ô chọn mẹ trong màn duyệt).
- `Validator`: whitelist `child_kind`; note `ngoai_gia_thu` chỉ được đặt cho quan hệ con.

### H4. Hiển thị

- Ô Gia đình (trang chi tiết + popup): nếu người này có đúng 1 cha/mẹ trong dữ liệu, hiện ô mờ
  nét đứt "Mẹ: chưa rõ" (hoặc "Cha: chưa rõ"); người có quyền sửa thấy thêm nút "Bổ sung" mở
  Sửa quan hệ ở đúng hướng cha/mẹ; khách thì nút "Đề xuất bổ sung" như các chỗ khác.
- Con nuôi / con rơi: nhãn nhỏ cạnh tên trong danh sách con và trong ô Gia đình
  ("Con nuôi", "Con rơi"). Bản in (`printBook.ts`, `lineageBook.ts`): ghi "(con nuôi)" /
  "(con ngoài giá thú)" sau tên; con rơi xếp nhóm riêng "Con với bà/ông …" hoặc
  "Con ngoài giá thú, chưa rõ mẹ".
- `utils/completeness.ts` kiểm 1: con rơi / con nuôi đã chọn "Chưa rõ" vẫn được liệt kê nhưng
  câu đổi thành "Chưa rõ mẹ/cha" (không ghi "con bà nào").
- Xưng hô (`utils/kinship`): con rơi coi như con ruột; con nuôi giữ cách xử lý hiện có.

### H5. Nối bù dữ liệu cũ (admin bấm, không tự chạy)

- Trang Kiểm tra dữ liệu / Thông tin còn thiếu: nhóm mới "Con chưa nối mẹ/cha, mà cha/mẹ chỉ có 1
  vợ/chồng": mỗi dòng có nút "Nối với bà X"; đầu nhóm có "Nối tất cả (N)" mở hộp xác nhận liệt kê
  từng cặp con → mẹ trước khi ghi.
- Ghi qua endpoint có sẵn (`createBatch` / `bulkLinkParent`), có AuditLog, có hoàn tác.
- Sau khi làm xong, chạy trên local cho Hà Duy An và Hà Duy Bình (nối với Ngô Thị Hường), chụp
  màn hình ô Gia đình của Hà Duy An có mẹ.

### H6. Kiểm thử

- Jest cho H0: nhãn Vợ trước/Vợ sau, sắp xếp, xưng hô Dì/Dượng, lọc `divorced` → `former` cho khách.
- PHP-CLI cho H0: migration thêm cột không mất dữ liệu (đếm số dòng trước/sau), snapshot khách không
  có `ended_year` và không có `divorced`.
- Jest `coParent.test.ts`: đủ 9 ô của bảng H1 + trường hợp 1 vợ đã ly hôn (phải `required`) + đổi giới người neo + "Không phải con bà X".
- Jest cho từng form ở H2: 1 vợ tự nối; ≥2 vợ bấm Lưu khi chưa chọn thì báo lỗi và không gọi API.
- PHP-CLI: `quickAdd` con ruột 1 vợ → 2 quan hệ; ≥2 vợ không chọn → 422; con rơi chọn vợ chính
  thức → 422; con nuôi → `adopted_child`; dọn dữ liệu test.
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint`, `yarn build`, `php -l` file PHP đã sửa.
- Puppeteer: thêm con cho người 1 vợ, người 2 vợ, con nuôi, con rơi; chụp ô Gia đình.

### COMMIT_PLAN

0. `feat(giapha): add marriage status with divorced and widowed`
1. `feat(giapha): require co-parent choice when adding a child`
2. `feat(giapha): show unknown parent placeholder and child kind labels`
3. `feat(giapha): add backfill for children missing a co-parent`

## EXECUTION_LOG

## REVIEW_FEEDBACK

## FINAL_REPORT
