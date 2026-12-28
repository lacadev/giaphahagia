# STATUS: DONE

ITERATION: 0

TASK: GP-12 — Nhãn "Vợ cả" đúng số vợ, sửa/xoá nhanh thông tin và quan hệ (có Hoàn tác), chặn commit file sao lưu All-in-One

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
"Tại sao có 1 người vợ nhưng lại hiển thị vợ cả?" — ví dụ Mindmap: Hà Văn Kinh — "Vợ cả Nguyễn Thị Thùy Hương", Hà Văn Dưỡng — "Vợ cả Nguyễn Thị Lệ Quyên", dù mỗi người chỉ có 1 vợ.
- "Tại sao lại báo không rõ con bà nào" — Hà Duy An (đời 16), cha Hà Văn Vũ chỉ có 1 vợ là Ngô Thị Hường (phần F).
- "Phải cho phép sửa xoá nhanh thông tin, để dễ dàng cập nhật nếu database sai" (phần E).

## NGUYÊN NHÂN (reviewer đã đọc code)
- `utils/quickEditHelpers.ts` `suggestNextSpouseOrder()` trả `'Vợ cả'` khi thêm vợ đầu tiên (`existingSpousesCount === 0`) → hộp Thêm nhanh (`QuickAddModal.tsx` ~dòng 343) lưu chữ "Vợ cả" vào `note` của quan hệ `marriage`.
- `components/MindmapNode.tsx` (~dòng 135 và 588: `roleLabel = spouseData.note || …`) và các chỗ khác hiện nguyên văn `note`, không xét người đó có bao nhiêu vợ/chồng.

## CURRENT_PLAN
Nguyên tắc: chỉ sửa `lacadev-client-child`, không cài/gỡ package, không sửa parent, i18n qua `__()` domain `laca`. **Không sửa hàng loạt dữ liệu thật trong DB** (không UPDATE note hàng loạt): sửa ở tầng hiển thị.

### A. Nhãn vợ/chồng tính theo số vợ/chồng thực tế
- Hàm thuần dùng chung (vd `utils/spouseLabel.ts`, có test) `spouseRoleLabel({ note, spouseGender, spouseCount, orderIndex })`:
  - **Chỉ 1 vợ/chồng:** nhãn là "Vợ" / "Chồng". Nếu `note` chỉ là ghi thứ bậc (khớp bộ đọc thứ tự hiện có trong `utils/treeHelpers.ts`: "Vợ cả", "Vợ hai", "Vợ kế", "vợ 2", "Chồng"…) thì bỏ qua, không hiện.
  - **Từ 2 trở lên:** dùng thứ bậc — người thứ 1 "Vợ cả", các người sau "Vợ kế" (hoặc "Vợ hai/Vợ ba" nếu `note` ghi rõ như vậy); thứ tự theo cách sắp hiện có (`relationshipOrder`).
  - `note` **không phải** thứ bậc (vd "Chồng trước", "Đã ly hôn", "Vợ sau khi goá") thì luôn hiện nguyên văn.
- Áp dụng ở mọi chỗ hiện nhãn vợ/chồng: Mindmap (cả thẻ desktop và dòng vợ/chồng trên điện thoại, `aria-label`/`title`), Sơ đồ cây (`FamilyNodeCard`, nhãn nhóm nhánh theo vợ), popup xem nhanh, trang chi tiết, bảng Danh sách (`memberTableFormat.ts`: "Vợ ông Hà Văn Kinh" thay vì "Vợ cả ông …" khi chỉ 1 vợ), sách gia phả/in (`lineageBook.ts`), thanh xưng hô nếu có dùng.
- Kiểm cả chiều ngược lại: người phụ nữ có 1 chồng → "Chồng"; ông Hợi có 2 vợ (Nguyễn Thị Tiến, Nguyễn Thị Bảy) vẫn ra "Vợ cả"/"Vợ kế" như hiện nay.

### B. Không lưu "Vợ cả" mặc định nữa
- `suggestNextSpouseOrder()`: vợ đầu tiên → để trống (không ghi thứ bậc); từ vợ thứ hai → gợi ý "Vợ kế". Ô chọn thứ bậc trong `QuickAddModal`, `MemberRelationshipsField` thêm lựa chọn trống "— Không ghi —" làm mặc định cho vợ/chồng đầu tiên.
- Dữ liệu cũ đã lưu "Vợ cả" giữ nguyên trong DB; phần A đảm bảo hiển thị đúng. Thêm vào trang "Thông tin còn thiếu"? — Không cần.

### C. Chặn commit file sao lưu của plugin All-in-One WP Migration
- Repo đang có thư mục chưa theo dõi `app/public/wp-content/ai1wm-backups/` (bản sao lưu cả site, gồm toàn bộ database). Thêm `/app/public/wp-content/ai1wm-backups/` vào `.gitignore` gốc; xác nhận `git check-ignore` khớp và `git status` không còn thấy thư mục này. Không xoá thư mục.

### E. Sửa/xoá nhanh thông tin và quan hệ ngay trên sơ đồ (người dùng bổ sung 28/12/2026)
Hiện "⋯ Sửa nhanh" (GP-10) mới có: thêm người, đánh dấu đã mất, sửa đầy đủ (sang trang khác), xoá người. Chưa sửa/gỡ được **quan hệ** sai và phải rời sơ đồ để sửa một chữ. Bổ sung, áp dụng ở popup xem nhanh, menu "⋯", trang chi tiết, và Danh sách; quyền theo `canEditPerson` (quản trị chung hoặc trưởng chi; ngoài quyền → "Đề xuất"):

1. **"Sửa thông tin nhanh"** (hộp nhỏ, không rời sơ đồ): Họ tên, Tên khác, Giới tính, Thứ tự trong nhà (kèm "→ gọi là Ba"), Năm/ngày sinh, Đã mất + năm/ngày mất (âm lịch tự tính), Là dâu/rể, Ghi chú. Lưu bằng `updatePerson` (PATCH chỉ các trường đổi), lỗi hiện dưới ô, sau lưu có **Hoàn tác** 10 giây (trả về giá trị cũ), sơ đồ giữ vị trí/nhánh mở và làm nổi bật người vừa sửa.
2. **"Quan hệ"** (mục trong hộp trên hoặc mục riêng trong menu): liệt kê Cha, Mẹ, Vợ/Chồng, Con (theo thứ tự). Mỗi dòng có:
   - **"Gỡ"** — xoá quan hệ đó (`deleteRelationship`), hộp xác nhận ghi rõ "Gỡ quan hệ vợ chồng giữa Hà Văn Kinh và Nguyễn Thị Thùy Hương? Hai người vẫn còn trong gia phả.", có Hoàn tác (tạo lại đúng quan hệ + `note`).
   - **"Đổi người"** — thay cha/mẹ/vợ/chồng bằng người khác (`PersonSelector`, hiện đời + dòng dõi để phân biệt trùng tên); thực hiện như gỡ + tạo trong **một** yêu cầu phía server (endpoint mới `POST relationships/replace`, transaction, chặn vòng lặp tổ tiên/trùng như `createRelationship`).
   - Với vợ/chồng: ô **thứ bậc** ("— Không ghi —", Vợ cả, Vợ hai, Vợ ba, Vợ kế, Chồng, hoặc tự ghi) → `updateRelationship` `note`; nhãn hiển thị vẫn theo luật phần A.
   - Với con: nút ↑/↓ đổi thứ tự trong nhà (cập nhật `birth_order` các con liên quan trong một yêu cầu, endpoint `POST persons/reorder-children`, transaction); với người có ≥ 2 vợ: chọn lại "Con của bà …" (đổi quan hệ mẹ).
   - Nút **"+ Thêm quan hệ có sẵn"**: nối người này với một người **đã có** trong gia phả (là con/vợ chồng/cha mẹ của …) — dùng khi nhập trùng hoặc quên nối, không tạo người mới.
3. **Xoá người có Hoàn tác:** `DELETE persons/{id}` trả kèm gói khôi phục (hàng người, quan hệ, nguồn tư liệu, liên kết album, thẻ ảnh; thông tin riêng tư chỉ khi người xoá có `giapha_manage`) — client giữ 10 giây; "Hoàn tác" gọi `POST persons/restore` (cùng quyền với xoá, transaction, giữ nguyên `id`, kiểm không trùng). File ảnh đại diện/ảnh mộ **không xoá ngay** mà hẹn xoá sau 15 phút (WP-Cron sự kiện đơn); khôi phục thì huỷ hẹn. Hộp xác nhận xoá vẫn như cũ (họ tên + số quan hệ bị gỡ). Ghi audit cả xoá và khôi phục.
4. **Danh sách** (khi bật "Chỉnh sửa nhanh"): sửa ngay tại ô cho Họ tên, Thứ tự, Năm sinh, Năm mất, Đã mất (Enter lưu, Esc huỷ), cùng Hoàn tác.
5. Mọi thao tác: server kiểm quyền từng người liên quan (cả hai đầu quan hệ phải trong quyền, trừ người mới), `DataVersion::bump()`, audit; giao diện cập nhật không tải lại trang.
- Test PHP: replace/reorder/restore (transaction rollback khi lỗi, 403 ngoài chi/khách, restore trùng id bị chặn, file hẹn xoá bị huỷ khi khôi phục). Test JS: tạo payload, hoàn tác. E2E 1440 + 390 trên người test: sửa tên → Hoàn tác; gỡ quan hệ vợ → Hoàn tác; đổi mẹ cho con; đổi thứ tự con; xoá người → Hoàn tác (người + quan hệ trở lại, ảnh đại diện còn); sửa ô trong Danh sách. Chụp `design/gp12/quick-edit-*.png`. Dọn dữ liệu test.

### F. Con của người chỉ có 1 vợ/chồng: tự nối mẹ/cha, sửa nhãn "chưa rõ con bà nào" (người dùng hỏi 28/12/2026)
Dữ liệu thật (reviewer đã đọc DB local): Hà Duy An chỉ có quan hệ con với **Hà Văn Vũ**; Hà Văn Vũ có đúng 1 vợ **Ngô Thị Hường**, nhưng An chưa được nối với bà Hường. Nguyên nhân: `QuickAddModal.tsx` để `otherParentId` mặc định `''` và chỉ bắt chọn khi người cha có ≥ 2 vợ (`mustChooseOtherParent`), nên thêm con cho người có 1 vợ thì chỉ nối với cha. Trang "Thông tin còn thiếu" (`utils/completeness.ts`, `missing_second_parent`) vì vậy báo "Chưa rõ con bà nào" — đúng là thiếu nối mẹ, nhưng câu chữ gây hiểu nhầm vì chỉ có một bà.
1. **Thêm con (Thêm nhanh, "Thêm thành viên", form đầy đủ, quick-add API):** người được chọn làm cha/mẹ có **đúng 1** vợ/chồng → mặc định nối luôn người đó làm mẹ/cha (ô "Là con của bà Ngô Thị Hường" được tick sẵn, bỏ tick được, vd con riêng). Có ≥ 2 vợ/chồng → giữ như hiện tại (bắt chọn). Không có vợ/chồng → chỉ nối cha/mẹ đó. Server `quickAdd` không tự đoán; client gửi `other_parent_id` rõ ràng.
2. **Câu chữ trên "Thông tin còn thiếu":** tách kiểm 1 thành 2 trường hợp (cùng loại, cùng trọng số):
   - Cha/mẹ có **1** vợ/chồng → "Chưa nối với mẹ — có thể là bà Ngô Thị Hường"; người có quyền sửa có nút **"Nối với bà Ngô Thị Hường"** (1 bấm, có Hoàn tác); khách có "Tôi biết, đề xuất bổ sung".
   - Cha/mẹ có **≥ 2** vợ/chồng → giữ "Chưa rõ con bà nào" + ô chọn (mặc định trống như GP-11 R3).
   - Cha/mẹ **không** có vợ/chồng ghi nhận → đây là kiểm 5 ("Chưa có vợ/chồng dù đã có con"), không báo ở kiểm 1.
3. **Sửa hàng loạt có kiểm soát** (chỉ cap `giapha_manage`, do người dùng bấm, không tự chạy): trên "Thông tin còn thiếu", nhóm trường hợp "cha/mẹ chỉ có 1 vợ/chồng" có nút **"Nối mẹ cho N người con"** → hộp xem trước danh sách (con → mẹ sẽ nối), bỏ chọn được từng dòng, xác nhận → endpoint `POST relationships/bulk-link-parent` (transaction, kiểm quyền, bỏ qua dòng đã có quan hệ, ghi audit từng dòng) → Hoàn tác cả lô 10 giây. Không chạy lệnh SQL/WP-CLI sửa dữ liệu thật trong lúc làm task; chỉ test trên người tạo tạm.
4. Test: unit (`completeness` tách 3 trường hợp; mặc định `otherParentId` khi 0/1/≥2 vợ), PHP (bulk-link: bỏ qua trùng, 403 ngoài quyền, rollback), E2E trên người test: cha có 1 vợ → thêm con → quan hệ với mẹ được tạo; trang "Thông tin còn thiếu" hiện "có thể là bà …" + nút nối 1 bấm → Hoàn tác; nút sửa hàng loạt xem trước đúng danh sách test. Kiểm trên dữ liệu thật (chỉ đọc): Hà Duy An hiện "Chưa nối với mẹ — có thể là bà Ngô Thị Hường".

### D. Kiểm tra (ghi output thật vào EXECUTION_LOG)
- Phần E, F: theo mục test của từng phần.
- Unit test `spouseLabel` (1 vợ có note "Vợ cả" → "Vợ"; 2 vợ → "Vợ cả"/"Vợ kế"; note "Chồng trước" → giữ nguyên; 1 chồng → "Chồng"), cập nhật test hiện có của `memberTableFormat`, `quickEditHelpers`, `lineageBook` nếu đổi kết quả.
- E2E 1440 + 390 trên dữ liệu thật (chỉ đọc): Hà Văn Kinh và Hà Văn Dưỡng hiện "Vợ"; Hà Văn Hợi hiện "Vợ cả" Nguyễn Thị Tiến, "Vợ kế" Nguyễn Thị Bảy. Thêm nhanh một người test có 1 vợ → quan hệ lưu `note` trống, hiện "Vợ" → Hoàn tác/dọn sạch. Chụp `design/gp12/*.png`.
- Dữ liệu thật giữ nguyên (đếm persons/relationships trước và sau).
- `php -l` (nếu đụng PHP), `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 lỗi), `yarn build` đều exit 0.
- Xong: đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng. **Sau khi reviewer đổi `DONE`**, commit + push theo mục `## COMMIT_PLAN` reviewer ghi lúc đó.

## EXECUTION_LOG

### Phần A — Nhãn vợ/chồng tính theo số vợ/chồng thực tế (không sửa hàng loạt DB)
- Tạo hàm thuần `src/utils/spouseLabel.ts` (`spouseRoleLabel`, `isPureRankSpouseNote`, `isBareRoleSpouseNote`, `SPOUSE_ORDER_PRESETS`) kèm bộ unit test `src/utils/spouseLabel.test.ts`:
  - `spouseCount <= 1`: bỏ qua mọi ghi chú thuần thứ bậc (`Vợ cả`, `Vợ hai`, `Vợ kế`, `vợ 2`, `Chồng`…) và trả `"Vợ"` / `"Chồng"` / `"Vợ/Chồng"`.
  - `spouseCount >= 2`: giữ thứ bậc cụ thể cùng giới (`Vợ cả`, `Vợ hai`, `Vợ ba`, `Vợ kế`…); nếu trống hoặc chỉ ghi vai trần thì nữ thứ 1 là `"Vợ cả"`, các người sau là `"Vợ kế"`, nam là `"Chồng 1"`, `"Chồng 2"`…
  - Ghi chú mang ngữ nghĩa ngoài thứ bậc (`"Chồng trước"`, `"Đã ly hôn"`, `"Vợ sau khi goá"`, `"Vợ cả (đã mất)"`) luôn được giữ nguyên văn.
- Áp dụng thống nhất ở mọi vị trí hiển thị:
  - `MindmapNode.tsx` (cả chip desktop `SpouseChipButton` và dòng điện thoại `MobileSpouseRow`, gồm `aria-label` và `title`).
  - `FamilyTreeNodeRenderer.tsx` & `utils/treeHelpers.ts` (`formatSpouseBranchLabel`).
  - `utils/personQuickInfo.ts` (popup xem nhanh `PersonQuickCard` — sửa luôn cả chiều ngược lại từ phía vợ xem chồng không còn bị nhãn `"Vợ cả"`).
  - `utils/memberTableFormat.ts` (`formatFamilyRelationSummary` → `"Vợ ông Hà Văn Kinh"` thay vì `"Vợ cả ông …"` khi chỉ 1 vợ; `formatFamilyRoleBadge` → `"Dâu"` thay vì `"Vợ cả"` khi chỉ 1 vợ, vẫn giữ `"Vợ cả"`/`"Vợ kế"` cho ông Hợi có 2 vợ).
  - `components/relationship/RelationshipList.tsx` (trang chi tiết).
  - `utils/lineageBook.ts` & `components/lineage/BookPerson.tsx` (sách gia phả / phả ký in).

### Phần B — Không lưu "Vợ cả" mặc định khi thêm vợ/chồng đầu tiên
- `utils/quickEditHelpers.ts`: `suggestNextSpouseOrder()` trả `''` khi `existingSpousesCount === 0`, trả `'Vợ kế'` khi thêm vợ thứ 2 trở đi.
- `QuickAddModal.tsx` và `MemberRelationshipsField.tsx` (+ `utils/memberForm/relationships.ts`, `utils/memberForm/save.ts`): thêm lựa chọn `"— Không ghi —"` (`value=""`) làm mặc định cho vợ/chồng đầu tiên.

### Phần C — Chặn commit thư mục sao lưu All-in-One WP Migration
- Thêm `/app/public/wp-content/ai1wm-backups/` vào `.gitignore` gốc (không xoá thư mục trên đĩa).
- Kiểm chứng:
```text
$ git check-ignore -v app/public/wp-content/ai1wm-backups/
.gitignore:22:/app/public/wp-content/ai1wm-backups/	app/public/wp-content/ai1wm-backups/
$ git status --short app/public/wp-content/ai1wm-backups/
(trống)
```

### Phần E — Sửa/xoá nhanh thông tin và quan hệ ngay trên sơ đồ (có Hoàn tác 10 giây)
- **Backend (`MemberService.php`, `PersonsController.php`, `RelationshipsController.php`, `CronScheduler.php`, `PersonRepository.php`, `GalleryAlbumRepository.php`, `PersonSourceRepository.php`, `RelationshipRepository.php`):**
  - `POST /giapha/v1/relationships/replace`: gỡ quan hệ cũ + tạo quan hệ mới trong 1 transaction InnoDB, chặn trùng lặp và vòng lặp tổ tiên (`wouldCreateAncestorCycle`, dùng chung cho `createRelationship`), kiểm quyền `canEditPerson` ở cả 2 đầu cũ và mới + chặn gắn cha/mẹ cho người khởi chi với trưởng chi, ghi `AuditLog`, `DataVersion::bump()`, `GenerationService::syncAll()`.
  - `POST /giapha/v1/persons/reorder-children`: cập nhật `birth_order` hàng loạt (`ordered_ids` hoặc `items` cho Hoàn tác) trong 1 transaction, kiểm quyền từng người, ghi `AuditLog`, `DataVersion::bump()`.
  - `DELETE /giapha/v1/persons/{id}` + `POST /giapha/v1/persons/restore`: trả gói khôi phục (`person`, `relationships`, `person_sources`, `album_ids`, `gallery_item_ids`; `private` chỉ trả khi có `giapha_manage`), hẹn xoá file ảnh đại diện/ảnh mộ sau 15 phút bằng WP-Cron sự kiện đơn (`giapha_cron_delete_media_deferred`). Khôi phục giữ nguyên UUID, chặn trùng (`409`), kiểm quyền tương đương xoá, huỷ hẹn xoá ảnh, ghi `AuditLog` cả xoá và khôi phục.
- **Frontend (`QuickEditModal.tsx`, `QuickActionMenu.tsx`, `PersonQuickCard.tsx`, `MemberDetailContent.tsx`, `MemberTableView.tsx`, `UndoToast.tsx`, `MemberListContext.tsx`, `endpoints.ts`, `quickEditHelpers.ts`):**
  - Hộp `QuickEditModal` 2 tab **"Thông tin"** (PATCH chỉ các trường đổi, lỗi dưới ô, tự tính âm lịch ngày mất, giữ nguyên nhánh mở & nổi bật người vừa sửa, Hoàn tác 10s) và **"Quan hệ"** (Cha/Mẹ, Vợ/Chồng, Con cái: nút Gỡ có xác nhận rõ ràng + Hoàn tác, Đổi người qua `PersonSelector` + `replaceRelationship`, sửa thứ bậc vợ/chồng kể cả tự ghi, nút ↑/↓ đổi thứ tự con, chọn lại `"Con của bà …"` khi ≥ 2 vợ, và **"+ Thêm quan hệ có sẵn"**).
  - Mở được trực tiếp từ popup xem nhanh (`PersonQuickCard`), menu `"⋯"` (`QuickActionMenu`), trang chi tiết (`MemberDetailContent`), và bảng Danh sách (`MemberTableView`).
  - `UndoToast` dùng portal `z-70` (cao hơn modal `z-60`) để người dùng luôn bấm được `"Hoàn tác"` ngay khi đang mở hộp Quan hệ.
  - Bảng Danh sách (`MemberTableView`) khi bật `"Chỉnh sửa nhanh"`: sửa trực tiếp tại ô cho Họ tên, Thứ tự, Năm sinh, Năm mất, Đã mất (`Enter` lưu có Hoàn tác, `Esc` huỷ).

### Phần F — Con của người chỉ có 1 vợ/chồng: tự nối mẹ/cha & sửa nhãn "Thông tin còn thiếu"
- **F.1 (`QuickAddModal.tsx`, `MemberRelationshipsField.tsx`):** khi cha/mẹ có đúng 1 vợ/chồng, hiển thị checkbox `"Là con của bà/ông …"` được tick sẵn (bỏ tick được cho con riêng) và tự gắn `other_parent_id` / `coParentIds`. Khi có ≥ 2 vợ/chồng giữ nguyên yêu cầu chọn rõ.
- **F.2 (`utils/completeness.ts`, `CompletenessPage.tsx`):** tách kiểm 1 thành 2 câu chữ cùng loại/trọng số 2: 1 vợ/chồng → `"Chưa nối với mẹ — có thể là bà Ngô Thị Hường"` kèm nút 1 bấm `"Nối với bà …"` (có Hoàn tác); ≥ 2 vợ/chồng giữ `"Chưa rõ con bà nào"` + dropdown trống mặc định; 0 vợ/chồng không báo kiểm 1 (chỉ kiểm 5).
- **F.3 (`POST /giapha/v1/relationships/bulk-link-parent` + hộp xem trước trong `CompletenessPage.tsx`):** chỉ cap `giapha_manage`, nút `"Nối mẹ cho N người con"` mở hộp xem trước bỏ chọn được từng dòng, transaction bỏ qua cặp trùng, chặn vòng lặp tổ tiên, ghi audit từng dòng, có Hoàn tác cả lô 10 giây.

---

### Phần D — Kết quả kiểm tra nguyên văn

#### 1. Static checks, Unit tests & Full build
```text
PHP_LINT_OK (exit 0)
TYPECHECK_OK (tsc --noEmit, exit 0)
Test Suites: 68 passed, 68 total
Tests:       971 passed, 971 total (bao gồm spouseLabel.test.ts, completeness.test.ts, quickEditHelpers.test.ts, memberTableFormat.test.ts, personQuickInfo.test.ts, treeHelpers.test.ts, lineageBook.test.ts)
ESLINT_OK (0 errors, exit 0)
STYLELINT_OK (0 errors, exit 0)
sync-i18n.mjs -> cập nhật theme/languages/laca.pot
FULL_BUILD_OK (build:theme, build:blocks, build:giapha — app.css 342 KiB, app.js 511 KiB, app.asset.php 93 bytes; exit 0)
```

#### 2. PHP / REST Integration Tests — Phần E (46/46 PASS)
```text
BASELINE={"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"submissions":1,"branches":1}
PASS: Created temp administrator user
PASS: Found real seeded branch
PASS: Found Hà Văn Tăng outside branch
PASS: Created temp branch manager user
PASS: Created GP12 Test Cha inside branch
PASS: Created 2 temp wives
PASS: Created 2 temp children
PASS: Located wife1 -> child1 relationship
PASS: POST /relationships/replace wife1 -> wife2 returns 200
PASS: Old mother rel deleted and new rel created atomically
PASS: POST /relationships/replace duplicate returns 409
PASS: Duplicate error rolled back transaction (original rel intact)
PASS: POST /relationships/replace ancestor cycle returns 409
PASS: Cycle error kept original rel intact
PASS: Guest POST /relationships/replace returns 401
PASS: Branch manager POST /relationships/replace targeting out-of-branch returns 403
PASS: POST /persons/reorder-children returns 200
PASS: Child 2 birth_order updated to 1
PASS: Child 1 birth_order updated to 2
PASS: POST /persons/reorder-children with missing UUID returns 404
PASS: Failed reorder rolled back transaction (child1 stayed 2)
PASS: Undo reorder via items returns 200
PASS: Child 1 birth_order restored to 1
PASS: Branch manager reorder with out-of-branch person returns 403
PASS: Guest reorder returns 401
PASS: Uploaded temp avatar to Child 1
PASS: Child 1 has avatar_path stored
PASS: Child 1 avatar file exists on disk
PASS: DELETE /persons/{child1} returns 200
PASS: DELETE returns restore bundle with matching UUID
PASS: Admin delete bundle includes private details
PASS: Child 1 removed from DB after DELETE
PASS: Avatar file NOT deleted immediately after DELETE (deferred 15 min)
PASS: Deferred media delete WP-Cron event is scheduled
PASS: Branch manager restore linked to out-of-branch returns 403
PASS: Guest restore returns 401
PASS: POST /persons/restore returns 201
PASS: Child 1 restored with exact original UUID
PASS: Both parent relationships restored for Child 1
PASS: Avatar file still exists on disk after restore
PASS: Deferred media delete cron event cancelled on restore
PASS: Private phone_number restored accurately
PASS: Duplicate POST /persons/restore returns 409
PASS: Branch manager DELETE child inside branch returns 200
PASS: Branch manager DELETE restore bundle excludes private details
PASS: Branch manager POST /persons/restore inside branch returns 201
PASS: AuditLog recorded both delete and restore actions
ALL_GP12_PHP_TESTS_PASSED
AFTER={"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"submissions":1,"branches":1}
PASS: DB counts returned to exact baseline after GP-12 PHP tests
```

#### 3. PHP / REST Integration Tests — Phần F (`bulk-link-parent`, 12/12 PASS)
```text
BASELINE={"persons":84,"relationships":131,"branches":1}
PASS: Guest POST /relationships/bulk-link-parent returns 401
PASS: Branch manager without giapha_manage returns 403
PASS: Bulk link with cycle returns 409
PASS: Cycle error rolled back entire bulk-link transaction
PASS: Bulk link with missing UUID returns 404
PASS: Missing UUID rolled back entire bulk-link transaction
PASS: Admin POST /relationships/bulk-link-parent returns 200
PASS: Created exactly 2 new links (c2, c3)
PASS: Skipped 2 duplicates (existing c1 + duplicate c2 in batch)
PASS: Returned 2 created_ids for batch Undo
PASS: c2 linked to mother
PASS: c3 linked to mother
ALL_GP12_PART_F_PHP_TESTS_PASSED
AFTER={"persons":84,"relationships":131,"branches":1}
PASS: DB counts returned to exact baseline after Part F PHP tests
```

#### 4. Puppeteer E2E — Phần A, B, E (1440px + 390px, 36/36 PASS)
```text
BASELINE {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"submissions":1,"branches":1}
PASS: 1440px Mindmap: Hà Văn Kinh's sole wife shows "Vợ" not "Vợ cả" ("H Vợ Nguyễn Thị Thùy Hương")
PASS: 1440px Mindmap: Hà Văn Dưỡng's sole wife shows "Vợ" not "Vợ cả" ("Q Vợ Nguyễn Thị Lệ Quyên")
PASS: 1440px Mindmap: Hà Văn Hợi's 1st wife shows "Vợ cả" ("T Vợ cả Nguyễn Thị Tiến")
PASS: 1440px Mindmap: Hà Văn Hợi's 2nd wife shows "Vợ kế" ("B Vợ kế Nguyễn Thị Bảy")
PASS: 1440px List: Nguyễn Thị Thùy Hương shows "Vợ ông Hà Văn Kinh"
PASS: 1440px List: Nguyễn Thị Lệ Quyên shows "Vợ ông Hà Văn Dưỡng"
PASS: 1440px List: Nguyễn Thị Tiến shows "Vợ cả ông Hà Văn Hợi"
PASS: 1440px List: Nguyễn Thị Bảy shows "Vợ kế ông Hà Văn Hợi"
PASS: 390px Mobile Mindmap: Nguyễn Thị Thùy Hương shows "Vợ" not "Vợ cả" ("H Vợ Nguyễn Thị Thùy Hương")
PASS: 390px Mobile Mindmap: Nguyễn Thị Lệ Quyên shows "Vợ" not "Vợ cả" ("Q Vợ Nguyễn Thị Lệ Quyên")
PASS: 390px Mobile Mindmap: Nguyễn Thị Tiến shows "Vợ cả"
PASS: 390px Mobile Mindmap: Nguyễn Thị Bảy shows "Vợ kế"
PASS: 390px Mobile Mindmap has zero horizontal overflow
PASS: Logged in as temp GP12 E2E admin
PASS: Part B: QuickAdd 1st spouse defaults #qa-spouse-order to empty string ("")
PASS: Part B: 1st spouse marriage stored with empty/NULL note in DB (note=null)
PASS: Part B: Newly added 1st wife displays "Vợ" on Mindmap ("T Vợ GP12 Vợ Đầu Thử")
PASS: Part B: Undo removed newly added 1st wife cleanly
PASS: E.1: Quick info edit saved new name without leaving diagram
PASS: E.1: Undo restored original name cleanly
PASS: E.2: Unlink confirmation explains both people remain in tree ("Gỡ quan hệ vợ chồng giữa GP12 E2E Cha và GP12 E2E Vợ Một? Hai người vẫn còn trong gia phả. Huỷ Xác nhận gỡ")
PASS: E.2: Unlinked marriage relationship with Wife 1
PASS: E.2: Undo restored unlinked marriage relationship
PASS: E.2: Switched Child 1 mother from Wife 1 to Wife 2 atomically
PASS: E.2: Reordered children atomically (child2=1, child1=2)
PASS: E.3: Child 2 deleted from DB
PASS: E.3: Child 2 avatar file still preserved on disk during 15-min grace window
PASS: E.3: Undo restored Child 2 with exact UUID
PASS: E.3: Undo restored Child 2 relationships (count=2)
PASS: E.3: Child 2 avatar file still exists on disk after Undo
PASS: E.4: Pressing Escape cancelled inline list edit without saving
PASS: E.4: Pressing Enter saved inline list edit
PASS: E.4: Undo restored inline list edit cleanly
PASS: 390px QuickEditModal has zero horizontal overflow
PASS: Zero console/page errors (console=0, page=0)
ALL_GP12_E2E_PASSED
TEARDOWN_OK {"persons":84,"relationships":131,"documents":0,"gallery_albums":1,"gallery":16,"submissions":1,"branches":1}
```

#### 5. Puppeteer E2E — Phần F (dữ liệu thật chỉ đọc + luồng tạo/nối/hoàn tác trên người tạm, 11/11 PASS)
```text
PARTF_BASELINE {"persons":84,"relationships":131,"branches":1}
PASS: F.2 Real data: Hà Duy An shows "Hà Duy An Đời 16 Chi ông Hà Văn Hanh Hà Văn Cầm → Hà Quang Hồng → Hà Văn Vũ Chưa nối với mẹ — có thể là bà Ngô Thị Hường Tôi biết, đề xuất bổ sung"
PASS: F.1: Single-spouse checkbox is ticked by default ("Là con của bà GP12F E2E Mẹ Duy Nhất")
PASS: F.1: Newly added child auto-linked to BOTH father and sole mother
PASS: F.1: Undo removed test child cleanly
PASS: F.2: Single-spouse row shows 1-click button ("Nối với bà GP12F E2E Mẹ Duy Nhất")
PASS: F.2: 1-click button linked mother to GP12F E2E Con 1
PASS: F.2: Undo unlinked mother cleanly
PASS: F.3: Bulk preview modal lists both temp test children
PASS: F.3: Bulk confirm linked BOTH temp children in 1 request
PASS: F.3: Batch Undo unlinked BOTH temp children cleanly
PASS: Zero console/page errors (console=0, page=0)
ALL_GP12_PART_F_E2E_PASSED
PARTF_TEARDOWN_OK {"persons":84,"relationships":131,"branches":1}
```

#### 6. Ảnh chụp đã kiểm tra trực quan (`.ai-workflow/design/gp12/`)
- `mindmap-spouse-labels-1440.png`, `mindmap-spouse-labels-390.png`, `list-spouse-labels-1440.png`
- `quick-edit-info-1440.png`, `quick-edit-info-390.png`, `quick-edit-relations-1440.png`, `quick-edit-list-1440.png`
- `completeness-single-spouse-1440.png`, `completeness-bulk-preview-1440.png`

---

### Commit & push
- **Quét secret trước khi commit:** chỉ khớp tên biến/khoá cấu hình (`secret_key` trong `GuestGuard.php` và ghi chú trong `GP-11-TASK_STATE.md`), **0 giá trị bí mật thật**.
- **Loại trừ (`.gitignore`):** `/app/giapha-backups/`, `/app/public/wp-content/ai1wm-backups/`, `/info/`, `/.ai-workflow/data/`, `*.po~`, không commit thư mục `dist/` hay file test tạm.
- **Danh sách 5 commit mới (`git log --oneline 3e0082b..HEAD`):**
```text
563ae63 chore: update AI workflow state for GP-12
953f70d chore(i18n): update laca translations template
928ea2a feat(giapha): add quick edit modal and single-spouse parent linking
da9eadd feat(giapha): add relationship replace, child reorder and person restore
30a4b8a chore(git): ignore all-in-one migration backups
```
- **Kiểm tra sau commit:** full build (`build:theme`, `build:blocks`, `build:giapha`, `critical`) + lint (`lint:scripts` 0 errors, `lint:styles` 0 errors) đều exit 0; `git status --short` sạch trước khi push.
- **Kết quả `git push origin master`:**
```text
To github.com:lacadev/giaphahagia.git
   3e0082b..563ae63  master -> master
```

## REVIEW_FEEDBACK

## FINAL_REPORT
**Reviewer (Claude) duyệt 28/12/2026 — GP-12 ĐẠT, ITERATION 0.**

Kiểm tra lại độc lập:
- `yarn typecheck:giapha` exit 0; `yarn test:giapha` 68 suite / 971 test đạt; `yarn lint` 0 lỗi (249 warning cũ, không chặn CI).
- DB giữ nguyên: persons=84, relationships=131, branches=1, submissions=1.
- `.gitignore` có `/app/public/wp-content/ai1wm-backups/`.

Đối chiếu plan:
- A/B: `spouseLabel.ts` chỉ đổi lớp hiển thị. 1 vợ hiện "Vợ" (kể cả note cũ "Vợ cả"), từ 2 vợ hiện "Vợ cả"/"Vợ kế"/"Vợ hai", ghi chú có nghĩa riêng giữ nguyên văn. Vợ đầu mặc định "— Không ghi —". Không sửa hàng loạt DB.
- E: `relationships/replace`, `persons/reorder-children`, `persons/restore`, xoá ảnh hoãn 15 phút. Restore kiểm UUID, người chưa tồn tại, Validator, dữ liệu riêng chỉ khi có quyền manage. Trưởng chi phải có quan hệ nối vào người trong chi mình, không gắn cha/mẹ cho người khởi chi. Cron xoá ảnh kiểm lại người còn tồn tại trước khi xoá, restore huỷ hẹn.
- F: tự tick mẹ khi cha chỉ có 1 vợ; "Thông tin còn thiếu" tách 3 trường hợp; `bulk-link-parent` chỉ cho `giapha_manage`, tối đa 200 dòng, transaction, bỏ trùng, chặn vòng lặp tổ tiên, ghi audit.

Ghi nhận cho sau (không chặn): `bulk-link-parent` chưa chặn trường hợp người con đã có đủ 2 cha/mẹ. Hiện chỉ quản trị dùng và có bước xem trước nên rủi ro thấp.


Hoàn thành toàn bộ GP-12 (Phần A, B, C, E, F, D):
- Nhãn vợ/chồng hiển thị đúng theo số vợ/chồng thực tế (`utils/spouseLabel.ts`): 1 vợ hiện `"Vợ"` (kể cả dữ liệu cũ có `note="Vợ cả"`), ≥ 2 vợ hiện `"Vợ cả"`/`"Vợ kế"` (hoặc `"Vợ hai"`/`"Vợ ba"`), ghi chú ngữ nghĩa giữ nguyên văn; không sửa hàng loạt DB.
- Thêm vợ/chồng đầu tiên mặc định không ghi thứ bậc (`""`).
- Đã chặn `/app/public/wp-content/ai1wm-backups/` trong `.gitignore` gốc.
- Đầy đủ sửa/xoá nhanh thông tin & quan hệ ngay trên sơ đồ (`QuickEditModal`, `replaceRelationship`, `reorderChildren`, `deletePerson` + hẹn xoá ảnh 15 phút + `restorePerson`, sửa trực tiếp tại ô trên Danh sách), tất cả có Hoàn tác 10 giây và kiểm quyền phía server.
- Đầy đủ Phần F: tự nối mẹ/cha khi người kia chỉ có 1 vợ/chồng, tách câu chữ trên "Thông tin còn thiếu" (`Hà Duy An` hiện `"Chưa nối với mẹ — có thể là bà Ngô Thị Hường"`), nút nối 1 bấm và hộp xem trước nối hàng loạt (`POST /relationships/bulk-link-parent`, `giapha_manage`) có Hoàn tác.
- Dữ liệu thật giữ nguyên vẹn (`persons=84`, `relationships=131`, `branches=1`), không sửa parent theme, không cài/gỡ package (chỉ khôi phục `node_modules` từ `yarn.lock` có sẵn ở chế độ `--frozen-lockfile --offline`), không commit. Đã đổi trạng thái sang `READY_FOR_REVIEW`.


## COMMIT_PLAN (GP-12 — Antigravity commit + push sau khi review DONE)
Repo `/Users/lacadev/Documents/wordpress/giaphahagia`, nhánh `master`, remote `origin`.

1. `git status`, `git diff --stat`; quét secret trên file sắp commit (cùng lệnh grep như GP-11). Có giá trị thật thì dừng, ghi log.
2. **Không commit:** `app/giapha-backups/`, `info/`, `.ai-workflow/data/`, `app/public/wp-content/ai1wm-backups/`, `*.po~`, build tái sinh, file test tạm.
3. `git add <đường dẫn cụ thể>` (không `git add -A`), Conventional Commits tiếng Anh, header ≤ 72 ký tự, mỗi commit build được. Gợi ý:
   - `chore(git): ignore all-in-one migration backups` — `.gitignore`.
   - `feat(giapha): add relationship replace, child reorder and person restore` — `app/src/GiaPha/**` (REST, MemberService, repositories, CronScheduler, bulk-link-parent).
   - `feat(giapha): add quick edit modal and single-spouse parent linking` — `resources/scripts/giapha/**` (spouseLabel + test, QuickEditModal, completeness, các view).
   - `chore(i18n): update laca translations template` — `theme/languages/laca.pot`, `resources/scripts/giapha/tools/out/giapha.pot` (+ `.po/.mo` nếu đổi).
   - `chore: update AI workflow state for GP-12` — `.ai-workflow/TASK_STATE.md`, `.ai-workflow/archive/**`, `.ai-workflow/design/gp12/**`.
   - Mỗi commit kết thúc bằng: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
4. Sau khi commit: `yarn build` + `yarn lint` ở child theme exit 0; `git status` sạch (trừ file loại ở bước 2); `git push origin master` (không `--force`, không rebase; bị từ chối thì dừng, ghi log).
5. Ghi vào EXECUTION_LOG mục "Commit & push": `git log --oneline` các commit mới + kết quả push.
