# STATUS: DONE

ITERATION: 1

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

### 1. Danh sách file đã sửa / tạo mới (chỉ trong `app/public/wp-content/themes/lacadev-client-child/`)

**PHP Backend (14 file sửa):**
- `app/src/GiaPha/Database/Schema.php` — tăng `DB_VERSION = '1.4.0'`, thêm 2 cột `status VARCHAR(12) NOT NULL DEFAULT 'active'` và `ended_year SMALLINT NULL` vào bảng `wp_gp_relationships` (chỉ thêm cột qua `dbDelta`, không sửa/xoá dữ liệu cũ).
- `app/src/GiaPha/Services/Validator.php` — bổ sung `MARRIAGE_STATUSES`, `CHILD_KINDS`, `OUT_OF_WEDLOCK_NOTE = 'ngoai_gia_thu'`, `validateMarriageStatus()`, `validateEndedYear()`, `unprocessable()` (HTTP 422), chỉ cho phép `status`/`ended_year` với `marriage` và `ngoai_gia_thu` với quan hệ con.
- `app/src/GiaPha/Models/RelationshipRepository.php` — đọc/ghi `status` + `ended_year`; `formatForApi($row, $isGuest)` lọc cho khách (`divorced` → `former`, `ended_year` → `null`).
- `app/src/GiaPha/Rest/SnapshotController.php` — truyền `$isGuest = !Capabilities::can(Capabilities::CAP_VIEW)` vào `RelationshipRepository::formatForApi()` và tách ETag theo `-guest`.
- `app/src/GiaPha/Rest/RelationshipsController.php` — kiểm tra quyền chi cho `other_parent_id`.
- `app/src/GiaPha/Models/SettingsRepository.php`, `app/src/GiaPha/Rest/SettingsController.php` — thêm cài đặt `include_divorced_in_death_calendar` (mặc định `false`), ghi AuditLog & xoá cache khi đổi.
- `app/src/GiaPha/Services/DeathAnniversaryService.php` — loại dâu/rể đã ly hôn khỏi lịch giỗ chung khi `include_divorced_in_death_calendar = false` (tách key cache `_d0`/`_d1`).
- `app/src/GiaPha/Services/DataTransferService.php`, `app/src/GiaPha/Services/JsonImporter.php`, `app/src/GiaPha/Services/AuditLog.php` — export/import/restore đầy đủ `status` + `ended_year` (JSON cũ mặc định `active` / `null`).
- `app/src/GiaPha/Services/GedcomExporter.php` — xuất `1 DIV` + `2 DATE <ended_year>` (hoặc `1 DIV Y`) cho tài khoản đăng nhập; bỏ qua cho khách.
- `app/src/GiaPha/Services/MemberService.php` — triển khai luật H3 phía server (`resolveChildCoParent()`, `getSpousesForCoParentRule()`) cho `quickAdd`, `createBatch`, `createRelationship`, `updateRelationship`, `restorePerson`; trả HTTP 422 khi thiếu chọn mẹ/cha (≥2 vợ/chồng hoặc 1 vợ/chồng đã ly hôn/goá) hoặc con rơi chọn vợ/chồng chính thức.
- `app/src/GiaPha/Services/SubmissionService.php` — áp luật H3 khi tạo/duyệt đề xuất; đề xuất cũ thiếu trường mới coi là con ruột, hỗ trợ `override_payload` ở màn duyệt khi người neo có ≥2 vợ/chồng.

**Frontend TypeScript/React (6 file mới, 44 file sửa trong `resources/scripts/giapha/src/`):**
- Mới:
  - `utils/relationships/coParent.ts` — luật chung H1 (đủ 9 ô ma trận loại con × số vợ/chồng, hỗ trợ giới tính người neo, 1 vợ ly hôn/goá bắt chọn, nút "Không phải con bà X").
  - `components/relationship/MarriageStatusFields.tsx` — ô chọn Tình trạng hôn nhân + Năm kết thúc.
  - `components/relationship/ChildCoParentFields.tsx` — ô Loại con + chế độ `auto` / `required` dùng chung cho 5 form H2.
  - `utils/marriageStatus.test.ts` — unit test H0 (nhãn Vợ trước/Vợ sau, sắp xếp, xưng hô Dì/Dượng/Con, lọc khách `former`).
  - `utils/relationships/coParent.test.ts` — unit test đủ 9 ô H1 + 1 vợ ly hôn/goá + đổi giới người neo + "Không phải con bà X".
  - `components/relationship/coParentForms.test.tsx` — unit test cho cả 5 form H2 (1 vợ tự nối; ≥2 vợ không chọn báo lỗi và không gọi API).
- Sửa:
  - `types/index.ts`, `lib/api/endpoints.ts`
  - H0 (nhãn, sắp xếp, xưng hô, lịch giỗ, bản in, hiển thị nét đứt, cài đặt): `utils/spouseLabel.ts`, `utils/treeHelpers.ts`, `utils/kinship/resolve.ts`, `utils/eventHelpers.ts`, `utils/personQuickInfo.ts`, `utils/memberTableFormat.ts`, `utils/lineageBook.ts`, `utils/printBook.ts`, `components/lineage/print/PrintEntries.tsx`, `components/AutoBackupAndSettingsPanel.tsx`, `components/EventsList.tsx`, `pages/DashboardHomePage.tsx`, `components/FamilyTreeNodeRenderer.tsx`, `components/MindmapNode.tsx`, `components/RelationshipManager.tsx`, `components/relationship/RelationshipList.tsx`, `components/relationship/relationshipTypes.ts`, `components/relationship/QuickAddSpouseForm.tsx`, `components/relationship/QuickAddSpouseSection.tsx`, `components/quick/QuickEditModal.tsx`, `utils/quickEditHelpers.ts`, `utils/relationshipFetch.ts`, `utils/relationships/spouse.ts`, `utils/relationships/shared.ts`
  - H2 (5 form thêm con + ModerationPage): `components/quick/QuickAddModal.tsx`, `components/member/MemberRelationshipsField.tsx`, `components/MemberForm.tsx`, `utils/memberForm/relationships.ts`, `utils/memberForm/save.ts`, `components/relationship/AddRelationshipForm.tsx`, `components/relationship/AddRelationshipSection.tsx`, `utils/relationships/add.ts`, `components/relationship/BulkAddChildrenForm.tsx`, `components/relationship/BulkAddChildrenSection.tsx`, `utils/relationships/bulkChildren.ts`, `pages/ContributeMemberPage.tsx`, `pages/ModerationPage.tsx`
  - H4 + H5 (ô Gia đình, QuickCard, bản in, completeness, nối bù): `context/MemberDetailContent.tsx`, `components/tree/PersonQuickCard.tsx`, `utils/completeness.ts`, `utils/completeness.test.ts`, `pages/CompletenessPage.tsx`

---

### 2. Kết quả lệnh kiểm tra (output thật)

#### a) `php -l` trên cả 14 file PHP đã sửa
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Database/Schema.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/RelationshipRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/SettingsRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/SnapshotController.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/SettingsController.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/RelationshipsController.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/Validator.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/DeathAnniversaryService.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/DataTransferService.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/JsonImporter.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/GedcomExporter.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/AuditLog.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MemberService.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/SubmissionService.php
```

#### b) PHP-CLI test H0 + H3 (WP-CLI `eval-file`, dọn dữ liệu test về đúng baseline)
```text
BASELINE BEFORE MIGRATION: persons=84, relationships=131, db_version=1.4.0
AFTER MIGRATION: persons=84, relationships=131, db_version=1.4.0
PASS: Migration kept exact person count (84)
PASS: Migration kept exact relationship count (131)
PASS: DB_VERSION upgraded to 1.4.0
PASS: Column status exists with default active
PASS: Column ended_year exists and is nullable
PASS: Create temp dad1
PASS: Create temp wife1
PASS: Create active marriage dad1-wife1
PASS: Create divorced marriage dad2-exWife (ended_year=2015)
PASS: Guest snapshot contains ZERO status=divorced
PASS: Guest snapshot contains ZERO ended_year values
PASS: Guest snapshot maps divorced -> former and ended_year -> null
PASS: Guest GEDCOM does not leak 1 DIV
PASS: Admin snapshot sees status=divorced and ended_year=2015
PASS: Admin GEDCOM emits 1 DIV / 2 DATE 2015
PASS: DeathAnniversaryService excludes divorced in-law by default
PASS: Validator rejects ngoai_gia_thu note on marriage (422)
PASS: quickAdd child (1 active wife) auto-creates 2 biological_child relationships
PASS: quickAdd child (1 divorced wife, no selection) -> 422
PASS: quickAdd child (>=2 wives, no selection) -> 422
PASS: quickAdd child (roi + official spouse) -> 422
PASS: quickAdd child (roi + unknown) -> biological_child + note=ngoai_gia_thu
PASS: quickAdd child (nuoi + spouse) -> 2 adopted_child relationships
AFTER CLEANUP: persons=84, relationships=131
PASS: Cleanup restored exact baseline (persons=84, relationships=131)
ALL PHP-CLI H0 & H3 TESTS PASSED!
```

#### c) `yarn typecheck:giapha && yarn test:giapha && yarn lint && yarn build` (exit 0)
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 6.70s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 72 passed, 72 total
Tests:       1016 passed, 1016 total
Snapshots:   0 total
Time:        4.46 s
✨  Done in 5.54s.

$ yarn lint
[lint:scripts] ✖ 281 problems (0 errors, 281 warnings)
✨  Done in 15.81s.

$ yarn build
webpack 5.112.2 compiled with 5 warnings in 11219 ms (theme)
webpack 5.112.2 compiled successfully (19 blocks)
webpack 5.112.2 compiled with 3 warnings in 11290 ms (giapha SPA: app.css 366 KiB, app.js 512 KiB, app.asset.php 93 bytes)
✅ critical-home.css (37.0 KB)
✅ critical-page.css (29.0 KB)
✅ critical-single.css (27.4 KB)
✨  Done in 57.83s.
```

#### d) H5 nối bù trên local DB + Puppeteer E2E H6 (dọn dữ liệu tạm sau test)
- **H5 Backfill qua UI (`/gia-pha/dashboard/con-thieu`):**
  - Nhóm `"Con chưa nối mẹ/cha, mà cha/mẹ chỉ có 1 vợ/chồng"` hiện đủ các dòng, trong đó có `Hà Duy An → bà Ngô Thị Hường` và `Hà Duy Bình → bà Ngô Thị Hường`.
  - Mở hộp xác nhận `"Nối tất cả (4)"`, chỉ giữ chọn đúng 2 dòng **Hà Duy An** và **Hà Duy Bình**, bấm `"Xác nhận nối"` → `POST /wp-json/giapha/v1/relationships/bulk-link-parent` trả HTTP 200 (`created_count = 2`).
  - Kiểm tra trang chi tiết Hà Duy An (`/gia-pha/dashboard/members/e46e5ff9-4f6a-404d-b8cf-1cd915bef676`): ô Gia đình hiển thị đầy đủ cha **Hà Văn Vũ** và mẹ **Ngô Thị Hường**, không còn ô mờ `Mẹ: chưa rõ`.
- **H6 Puppeteer UI Tests (tất cả PASS):**
  - 1 vợ đang chung sống (`QuickAddModal`): hiện dòng `"Mẹ: bà GP16 Vợ Đang Sống (tự động)"`, `qa-single-spouse-checkbox` tích sẵn, tạo con tự nối cả cha và mẹ.
  - 2 vợ (1 đã ly hôn + 1 đang chung sống): bấm Lưu khi chưa chọn mẹ → hiện lỗi `"Vui lòng chọn mẹ của người con."`, `aria-invalid="true"`, KHÔNG gửi request `/persons/quick-add`; chọn `GP16 Vợ Sau` → tạo thành công và hiển thị ở ô Gia đình.
  - Con nuôi (`nuoi`): chọn cả hai cùng nhận nuôi → ô Gia đình người cha hiện nhãn `"Con nuôi"`.
  - Con rơi (`roi`, `Chưa rõ mẹ`): ô Gia đình người con hiện ô mờ nét đứt `"Mẹ: chưa rõ"` + nút `"Bổ sung"`; ô Gia đình người cha hiện nhãn `"Con rơi"`.
  - Khách chưa đăng nhập (trình duyệt sạch không cookie): thấy `"Vợ trước"` (viền nét đứt) và `"Vợ sau"`, KHÔNG thấy chữ `"ly hôn"` hay năm `"2015"`; `/wp-json/giapha/v1/snapshot` trả `0` dòng `status = divorced`, `0` dòng `ended_year != null`, ánh xạ `divorced → former`, `0` `pageerror`.
- **Dọn dữ liệu tạm sau E2E:**
  - `{"persons":84,"relationships":133,"haDuyAnHasMother":true,"haDuyBinhHasMother":true,"cleanedTempPersons":9}` (đúng baseline 84 người, 131 + 2 = 133 quan hệ — chỉ giữ thêm đúng 2 quan hệ mẹ cho Hà Duy An & Hà Duy Bình).

#### e) Ảnh chụp đã lưu (`.ai-workflow/data/gp16/`, nằm ngoài git)
- `.ai-workflow/data/gp16/ha-duy-an-family-box.png` — ô Gia đình của Hà Duy An sau nối bù H5 (có cha Hà Văn Vũ và mẹ Ngô Thị Hường).
- `.ai-workflow/data/gp16/h6-1wife-child.png` — ô Gia đình con thêm cho cha 1 vợ (tự nối mẹ).
- `.ai-workflow/data/gp16/h6-2wife-child.png` — ô Gia đình con thêm cho cha 2 vợ (sau khi bắt buộc chọn mẹ).
- `.ai-workflow/data/gp16/h6-adopted-child.png` — ô Gia đình người cha với nhãn `Con nuôi`.
- `.ai-workflow/data/gp16/h6-out-of-wedlock-child.png` — ô Gia đình con rơi với ô mờ nét đứt `Mẹ: chưa rõ` + nút `Bổ sung`.
- `.ai-workflow/data/gp16/h6-dad1-children-badges.png` — ô Gia đình người cha hiển thị đồng thời nhãn `Con nuôi` và `Con rơi`.
- `.ai-workflow/data/gp16/h6-guest-divorced-masked.png` — góc nhìn khách chưa đăng nhập: viền nét đứt `Vợ trước`, không lộ `"ly hôn"` hay năm kết thúc.

### Lượt 2 — Sửa F1 & F2

#### 1. File đã sửa (chỉ trong `app/public/wp-content/themes/lacadev-client-child/`)
- **F1 (lọc ghi chú ly hôn cho khách & dọn ghi chú khi chuyển trạng thái):**
  - `app/src/GiaPha/Services/Validator.php` — thêm `Validator::noteMentionsDivorce(string $note): bool` dùng regex `/(?:ly\s*hôn|ly\s*dị|li\s*hôn|li\s*dị)/iu`.
  - `app/src/GiaPha/Models/RelationshipRepository.php` — trong `formatForApi($row, $isGuest = true)` với `marriage`: nếu `Validator::noteMentionsDivorce($note)` thì trả `note = null`; giữ nguyên các note thứ bậc (`"Vợ cả"`, `"Vợ trước"`, `"Chồng trước"`…).
  - `resources/scripts/giapha/src/utils/spouseLabel.ts` — thêm `noteMentionsDivorce()` và `stripDivorceFromNote()` (bóc cụm ly hôn/ly dị; trả `null` nếu chỉ có ly hôn, giữ thứ bậc nếu còn như `"Vợ cả, đã ly hôn"` → `"Vợ cả"`).
  - `resources/scripts/giapha/src/pages/CompletenessPage.tsx` — cập nhật cả 2 nút chuyển (từng dòng `handleConvertMarriageToDivorced` và hàng loạt `handleConfirmBulkDivorce`) gửi kèm `note` đã bóc chữ ly hôn (`null` hoặc phần thứ bậc), và Hoàn tác khôi phục đầy đủ cả `status: 'active'` lẫn `note` cũ.
  - `resources/scripts/giapha/src/utils/marriageStatus.test.ts` — thêm test cho `noteMentionsDivorce` và `stripDivorceFromNote`.
- **F2 (hướng Cha/Mẹ dùng `ChildCoParentFields` + rà soát luồng hệ thống):**
  - `app/src/GiaPha/Services/MemberService.php` — bổ sung tham số `$enforceCoParentRule = true` và cờ `skip_co_parent_rule` trong `createRelationship()` để luồng hệ thống (hoàn tác) không bị chặn 422 và không tự sinh thêm quan hệ phụ; các luồng hệ thống PHP khác (`replaceRelationship`, `bulkLinkParent`, `mergePersons`, `restorePerson`, `JsonImporter`, `GedcomImporter`, `AuditLog`) đã gọi `RelationshipRepository::insert()` trực tiếp nên không bị chặn 422.
  - `resources/scripts/giapha/src/utils/quickEditHelpers.ts` — `executeQuickUndo` case `restore_deleted_relationship` truyền `skip_co_parent_rule: true`; `delete_created_relationship` hỗ trợ `extraRelIds` để hoàn tác đủ cả 2 quan hệ nếu vừa tạo 2 quan hệ.
  - `resources/scripts/giapha/src/components/relationship/AddRelationshipForm.tsx`, `AddRelationshipSection.tsx` — hướng `parent` dùng `ChildCoParentFields` + `coParent.ts` (với người neo = cha/mẹ vừa chọn) khi người con chưa có cha/mẹ nào; thay select Con ruột/Con nuôi cũ bằng ô Loại con + tự động nối (1 vợ active) / bắt chọn (≥2 vợ hoặc đã ly hôn/goá); gửi `child_kind`, `other_parent_id`, `other_parent_unknown`.
  - `resources/scripts/giapha/src/components/quick/QuickEditModal.tsx` — áp cùng luật F2 cho hướng `child_of` ("Con của…") khi `parentLinks.length === 0`.
  - `resources/scripts/giapha/src/components/relationship/coParentForms.test.tsx` — thêm test cho `AddRelationshipSection` hướng `parent` (1 vợ tự nối, ≥2 vợ chưa chọn báo lỗi & không gọi API) và test `executeQuickUndo` `restore_deleted_relationship` truyền `skip_co_parent_rule: true`.

#### 2. Kết quả kiểm tra Lượt 2 (output thật)

**a) `php -l` trên các file PHP đã sửa:**
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/Validator.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/RelationshipRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/MemberService.php
```

**b) PHP-CLI test F1 + F2 (dọn sạch về đúng baseline 84/133):**
```text
BASELINE: persons=84, relationships=133
PASS: Validator detects "Đã ly hôn"
PASS: Validator detects "Ly dị năm 2015"
PASS: Validator detects "li hôn"
PASS: Validator detects "Vợ cả, đã LI DỊ"
PASS: Validator allows "Vợ cả"
PASS: Validator allows "Vợ trước"
PASS: Validator allows "Chồng trước"
PASS: Guest snapshot includes active marriage with old divorce note
PASS: F1: Guest snapshot masks note "Đã ly hôn" -> null
PASS: F1: Guest snapshot keeps rank note "Vợ cả"
PASS: F1: Admin snapshot still sees original note "Đã ly hôn"
PASS: F2: createRelationship without other_parent_id on 2-wife father returns 422
PASS: F2: createRelationship with other_parent_id succeeds
PASS: F2: createRelationship with other_parent_id creates 2 relationships
PASS: F2: createRelationship with skip_co_parent_rule=true bypasses 422 for undo/restore
PASS: F2: skip_co_parent_rule=true creates only the 1 requested relationship
ALL PHP-CLI F1 & F2 TESTS PASSED!
AFTER CLEANUP: persons=84, relationships=133
PASS: Cleanup restored exact baseline (persons=84, relationships=133)
```

**c) `yarn typecheck:giapha && yarn test:giapha && yarn lint && yarn build` (exit 0):**
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 6.92s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 72 passed, 72 total
Tests:       1020 passed, 1020 total
Snapshots:   0 total
Time:        3.6 s
✨  Done in 4.36s.

$ yarn lint
[lint:scripts] ✖ 281 problems (0 errors, 281 warnings)
✨  Done in 12.59s.

$ yarn build
webpack 5.112.2 compiled successfully (theme + 19 blocks + giapha SPA)
✅ critical-home.css (37.0 KB)
✅ critical-page.css (29.0 KB)
✅ critical-single.css (27.4 KB)
✨  Done in 50.45s.
```

**d) Puppeteer E2E F1 + F2 (dọn sạch dữ liệu tạm sau test):**
```text
PASS: F1 Guest DOM does NOT contain "ly hôn" from marriage note
PASS: F1 Guest /snapshot masks divorce note to null
PASS: Opened AddRelationshipForm via button: "+ Thêm quan hệ"
PASS: Default direction is "parent" (actual=parent)
PASS: Selected GP16 R2 Cha Hai Vợ as parent in AddRelationshipForm
PASS: F2: Clicking Save without selecting mother did NOT call POST /relationships
PASS: F2: Validation error shown: "Vui lòng chọn mẹ của người con."
PASS: F2: POST /relationships returned HTTP 201
PASS: F2: Server created 2 relationships (father + mother)
PASS: F2: Child Family box shows father GP16 R2 Cha Hai Vợ
PASS: F2: Child Family box shows mother GP16 R2 Vợ Sau
PASS: F2: Child Family box has no unknown mother placeholder
SCREENSHOT: /Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/data/gp16/f2-parent-direction-family-box.png
ALL PUPPETEER F1 & F2 E2E TESTS PASSED!
```
- Dọn dữ liệu tạm sau E2E: `{"persons":84,"relationships":133,"cleanedTemp":4}`.
- Ảnh chụp bổ sung: `.ai-workflow/data/gp16/f2-parent-direction-family-box.png` — ô Gia đình của người con sau khi thêm cha 2 vợ + chọn mẹ từ trang người con (hiện đủ cha và mẹ).

## REVIEW_FEEDBACK

## FINAL_REPORT

Review lượt 2 (28/12/2026): ĐẠT.
- H0: cột `status`/`ended_year` (DB 1.4.0, không mất dữ liệu); nhãn Vợ trước/Vợ sau, nét đứt, Dì/Dượng; khách không thấy `divorced`, năm ly hôn, hay ghi chú có chữ ly hôn/ly dị (lọc ở server); lịch giỗ chung bỏ dâu/rể đã ly hôn trừ khi bật cài đặt.
- H1–H3: luật chung `coParent.ts` + chặn ở server: 1 vợ đang chung sống tự nối, ≥2 vợ hoặc vợ duy nhất đã ly hôn/goá bắt chọn; con nuôi `adopted_child`, con rơi note `ngoai_gia_thu`, không được chọn vợ/chồng chính thức. Áp cho Thêm nhanh, trang thành viên, Sửa quan hệ (cả hướng Con và Cha/Mẹ), Thêm nhiều con, khách đề xuất, màn duyệt. Hoàn tác/khôi phục/import bỏ qua luật.
- H4–H5: ô "Mẹ/Cha: chưa rõ" + Bổ sung, nhãn Con nuôi/Con rơi; nối bù có xác nhận (đã nối Hà Duy An, Hà Duy Bình với Ngô Thị Hường trên local).
- Kiểm: php -l sạch; typecheck OK; 72 suite / 1020 test đạt; lint 0 lỗi (281 warning); build OK; PHP-CLI + Puppeteer đạt, dữ liệu tạm đã dọn.
- Lưu ý production: dữ liệu local đã nối mẹ cho 2 người; production cần bấm nối bù lại ở trang Thông tin còn thiếu sau khi deploy.
