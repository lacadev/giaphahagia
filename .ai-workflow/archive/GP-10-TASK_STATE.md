# STATUS: DONE

ITERATION: 1

TASK: GP-10 — Chỉnh sửa nhanh ngay trên sơ đồ gia phả, hiện đủ họ tên, dễ dùng cho người lớn tuổi (máy tính + điện thoại)

## YÊU CẦU NGƯỜI DÙNG (27/12/2026)
1. Ở mọi kiểu hiển thị gia phả (Danh sách, Sơ đồ cây, Mindmap) phải có chức năng nhanh: tick đã mất, thêm thành viên… để chỉnh sửa/thêm người tiện lợi.
2. Hiện **đầy đủ họ tên**, không cắt còn tên. Ví dụ Mindmap: "Hà Văn Cẩm – **Trần Thị Bế**", không phải chỉ "Bế".
3. Bổ sung cho người lớn tuổi dễ xem, dễ dùng trên máy tính và điện thoại (reviewer đề xuất, phần E — người dùng đồng ý làm hết).
4. Xưng hô và thứ tự con theo cách gọi miền Trung (phần G).

## HIỆN TRẠNG (reviewer đã đọc code)
- `MindmapNode.tsx:316` in vợ/chồng bằng `person.full_name.split(' ').pop()` → chỉ còn tên. `memberTableFormat.ts` (R7 GP-09) và `TreeKinshipBar`/`PersonQuickCard` dùng `shortDisplayName` (từ cuối).
- `FamilyTree`, `MindmapTree`, `MembersViews` đã nhận prop `canEdit` nhưng chỉ dùng cho toolbar; trên thẻ người chưa có thao tác sửa. `PersonQuickCard` (popup hover GP-03) chỉ có 2 nút "Xưng hô" và "Chi tiết".
- Thêm người hiện chỉ qua `/dashboard/members/new` (không điền sẵn quan hệ). Khách/thành viên đóng góp qua `/dashboard/dong-gop` (`ContributeMemberPage`, đã đọc `?edit=` và `?related=`).
- API: `createPerson`, `updatePerson` (PATCH), `createRelationship`, `deletePerson` trong `lib/api/endpoints.ts`; đời tự tính bằng `GenerationService::syncAll` (đời bắt đầu 11).
- Mindmap: nút mở/thu nhánh `size-5` (20px). Dòng ngày ghi "Chưa rõ → Chưa rõ" khi không có ngày (gây rối).
- Theme sáng/tối theo hệ thống (`components/ui/vui.ts` THEME_INIT_SCRIPT) → máy để chế độ tối thì app tối (như ảnh người dùng).

## CURRENT_PLAN

Nguyên tắc chung: chỉ sửa `lacadev-client-child` (+ DB local khi test). Không cài/gỡ package, không sửa parent, không commit. Mọi chữ qua `__()`/`t()` domain `laca`, tiếng Việt. Escape/sanitize/nonce như các REST hiện có. Không làm hỏng dữ liệu thật (54 người, 89 quan hệ): test trên người tạo thêm rồi dọn sạch, cuối cùng phải về đúng 54/89.

### A. Hiện đủ họ tên ở mọi chỗ gọi tên một người
- Mindmap: thẻ vợ/chồng hiện **họ tên đầy đủ** (xuống tối đa 2 dòng, không cắt chữ giữa từ), kèm nhãn nhỏ "Vợ cả"/"Vợ kế"/"Chồng" nếu có. Thẻ đủ rộng (≈ 150–180px), không tràn đè nhánh bên cạnh; nhiều vợ thì xếp cạnh nhau, màn hẹp xuống hàng.
- Sơ đồ cây, popup xem nhanh (`PersonQuickCard`: cha mẹ, vợ chồng), thanh xưng hô (`TreeKinshipBar`), nhãn nhóm nhánh theo vợ, bảng danh sách (cột cha mẹ/vợ chồng: "Con ông Hà Văn Hanh & bà Đoàn Thị Khái", "Vợ ông Hà Văn Hợi"), trang chi tiết: dùng `full_name`.
- Chỗ thật sự thiếu chỗ thì cắt bằng dấu "…" + `title`/tooltip có họ tên đầy đủ — **không** cắt về tên. Bỏ dùng `split(' ').pop()`/`shortDisplayName` để hiển thị tên người (giữ hàm nếu còn dùng cho việc khác, cập nhật test cho đúng hành vi mới).

### B. Chế độ "Chỉnh sửa nhanh" trên Danh sách / Sơ đồ cây / Mindmap (người có quyền `giapha_edit`)
- Toolbar mỗi view có công tắc **"Chỉnh sửa nhanh"** (chỉ hiện khi `canEdit`), mặc định tắt để người chỉ xem không bị rối; nhớ trạng thái trong `localStorage`. Khi bật:
  - Mỗi thẻ người (cả thẻ vợ/chồng) có nút **"⋯ Sửa"** luôn hiện (không phụ thuộc hover, để dùng được trên điện thoại), vùng bấm ≥ 44×44px, `aria-label="Sửa nhanh <họ tên>"`. Dưới thẻ có nút **"+ Thêm con"**.
  - Ở Danh sách: mỗi dòng có nút "⋯ Sửa" cuối dòng.
- Menu "⋯ Sửa" (dropdown trên máy tính, bảng trượt từ dưới lên trên điện thoại), mục có chữ + icon:
  1. **Thêm con** — nếu người này có ≥ 2 vợ/chồng thì phải chọn mẹ/cha của đứa con (mặc định vợ/chồng của nhánh đang bấm khi ở nhánh tách theo vợ).
  2. **Thêm vợ/chồng** — chọn "Vợ cả/Vợ kế" (theo thứ tự hiện có), đánh dấu là dâu/rể (`is_in_law`).
  3. **Thêm cha/mẹ** — chỉ hiện khi còn thiếu.
  4. **Thêm anh/chị/em** — cùng cha mẹ với người này.
  5. **Đánh dấu đã mất / còn sống** — đổi ngay; khi đánh dấu đã mất mở hộp nhỏ (không bắt buộc) nhập ngày mất dương lịch + giờ mất; âm lịch tự tính như form đầy đủ.
  6. **Sửa đầy đủ** → trang sửa hiện có.
  7. **Xoá** — dùng lại luật và hộp xác nhận của `DeleteMemberButton` (ghi rõ họ tên và số quan hệ bị gỡ).
- Hộp **"Thêm nhanh"** (dùng chung cho mục 1–4): Họ tên (bắt buộc; thêm con của người họ Hà thì điền sẵn họ "Hà "), Giới tính, Thứ tự trong nhà (mặc định số kế tiếp), Năm sinh (tuỳ chọn), "Đã mất". Hai nút: **"Lưu"** và **"Lưu & thêm người nữa"** (giữ nguyên quan hệ để thêm liền anh em). Có lỗi thì báo ngay dưới ô.
- Backend: thêm `POST giapha/v1/persons/quick-add` (cap `giapha_edit`, nonce `wp_rest`) nhận `{ person: {...}, relation: { kind: child|spouse|parent|sibling, anchor_id, other_parent_id?, spouse_order? } }`, tạo người + các quan hệ trong **một transaction** (lỗi thì rollback, không để lại người mồ côi), dùng lại Validator, chặn vòng lặp tổ tiên/trùng quan hệ như `createRelationship`, rồi `syncAll`, ghi audit, `DataVersion::bump()`. Trả về người mới + id quan hệ.
- Sau mỗi thao tác: tải lại dữ liệu nhưng **giữ nguyên** vị trí/zoom và các nhánh đang mở; cuộn tới và làm nổi bật người vừa thêm/sửa ~2 giây; hiện thông báo kèm nút **"Hoàn tác"** trong 10 giây (thêm → xoá người vừa tạo cùng quan hệ; đổi đã mất → trả về như cũ).

### C. Người không có quyền sửa (khách, thành viên)
- Cùng nút "⋯" trên thẻ nhưng nhãn là **"Đề xuất"**: "Đề xuất thêm con / vợ chồng / cha mẹ", "Báo người này đã mất", "Đề xuất sửa thông tin" → mở `/dashboard/dong-gop` điền sẵn (`?related=<id>&kind=child|spouse|parent|sibling`, `?edit=<id>`, `?edit=<id>&deceased=1`). `ContributeMemberPage` đọc thêm `kind`/`deceased` để chọn sẵn loại quan hệ/tick đã mất. Vẫn qua duyệt + reCAPTCHA như hiện tại.
- Công tắc này hiện cho mọi người nhưng gọi là **"Đóng góp nhanh"** khi không có quyền sửa (mặc định tắt).

### D. Sửa nhỏ còn tồn từ GP-09
- Ảnh `design/gp09/admin-gallery-edit-1440.png` chụp lúc modal đang mờ dần (chữ chồng chéo). Chụp lại sau khi modal mở xong; nếu modal thật sự trong suốt/đè lên trang thì sửa CSS.

### E. Dễ xem, dễ dùng cho người lớn tuổi (reviewer đề xuất)
1. **Mặc định nền sáng.** Không tự theo chế độ tối của máy nữa; chỉ tối khi người dùng tự chọn trong nút sáng/tối (vẫn nhớ lựa chọn). Lý do: nền tối chữ xám khó đọc với người lớn tuổi.
2. **Bớt chữ thừa trên thẻ:** không có ngày thì không ghi "Chưa rõ → Chưa rõ"; người đã mất mà không rõ ngày thì ghi "Đã mất". Thêm nhãn nhỏ **"Đời 12"** trên thẻ.
3. **Nút to hơn:** nút mở/thu nhánh Mindmap và cây ≥ 32px (vùng bấm ≥ 44px), chữ trên thẻ ≥ 15px; nút toolbar có chữ đi kèm icon (không chỉ icon).
4. **Điều khiển zoom rõ ràng** trên Sơ đồ cây và Mindmap: nút lớn "+", "−", "Vừa màn hình" cố định ở góc; điện thoại vẫn dùng 2 ngón tay.
5. **"Tìm trên sơ đồ":** ô tìm tên ngay trên toolbar của Sơ đồ cây/Mindmap; chọn kết quả thì mở các nhánh cần thiết, cuộn tới và làm nổi bật người đó.
6. **Đường dẫn dòng dõi** trong popup xem nhanh và trang chi tiết: "Hà Văn Tăng → Hà Văn Hanh → Hà Văn Hợi" (bấm từng tên để nhảy tới).
7. **Thanh điều hướng dưới cùng trên điện thoại** (≤ $md): 4 nút có chữ — "Danh sách", "Sơ đồ", "Tìm người", "Lịch giỗ"; tránh che nội dung (thêm khoảng đệm dưới, tôn trọng safe-area).
8. **Chia sẻ qua Zalo/Facebook:** nút "Chia sẻ" trên trang chi tiết dùng `navigator.share` (điện thoại), máy tính thì "Sao chép liên kết".
Mọi mục E chỉ đổi giao diện SPA, không đổi dữ liệu.

### G. Xưng hô và thứ tự con theo cách gọi miền Trung (người dùng bổ sung 27/12/2026)
Người dùng chốt: con đầu gọi là **Hai**, con thứ 2 là **Ba**, con thứ 3 là **Bốn**…; xưng hô kèm số thứ tự đó.
Ví dụ cha mẹ có 3 con: A (thứ 1), B (thứ 2), C (thứ 3):
- Con của A gọi B là "Chú Ba"/"Cô Ba", gọi C là "Chú Bốn"/"Cô Bốn".
- Con của B gọi A là "Bác Hai", gọi C là "Chú Bốn"/"Cô Bốn".
- Con của C gọi A là "Bác Hai", gọi B là "Bác Ba".

Luật cài đặt (sửa `utils/kinship/blood.ts`, `terms.ts`, `resolve.ts` và chỗ hiển thị thứ tự con; giữ tương thích `kinshipCustomTerms`):
1. **Tên thứ trong nhà** = `birth_order + 1` đọc bằng chữ: 1→Hai, 2→Ba, 3→Bốn, 4→Năm, 5→Sáu, 6→Bảy, 7→Tám, 8→Chín, 9→Mười, 10→Mười Một, 11→Mười Hai … 14→Mười Lăm … 19→Hai Mươi. Lớn hơn hoặc không có `birth_order` thì không gắn số. Hàm thuần `householdRankName(birthOrder)` có test; chuỗi qua `__()`.
2. **Bên nội** (anh chị em của cha): lớn hơn cha → **"Bác + thứ"** (cả nam lẫn nữ, vd "Bác Hai"); nhỏ hơn cha → **"Chú + thứ"** (nam) / **"Cô + thứ"** (nữ).
3. **Bên ngoại** (anh chị em của mẹ): **"Cậu + thứ"** (nam) / **"Dì + thứ"** (nữ), không phân lớn nhỏ (cách gọi miền Trung). Hiện code đang trả "Bác" cho anh chị của mẹ → đổi.
4. **Vợ/chồng của người đó** lấy số của người ruột: vợ Chú Ba → "Thím Ba", chồng Cô Bốn → "Dượng Bốn", vợ Cậu Ba → "Mợ Ba", chồng Dì Ba → "Dượng Ba", vợ Bác Hai → "Bác Hai (gái)" / chồng của Bác gái → "Bác Hai (trai)".
5. **Anh chị ruột**: "Anh Hai", "Chị Ba"… (người nhỏ hơn vẫn là "Em"). Anh chị họ giữ như hiện tại, không gắn số.
6. So lớn/nhỏ theo `birth_order` như hiện có; thiếu `birth_order` thì giữ cách báo "chưa rõ ai lớn hơn" hiện tại và không gắn số.
7. Chiều ngược lại giữ nguyên ("Cháu").
8. **Hiển thị thứ tự con** ở thẻ, popup xem nhanh, danh sách, trang chi tiết, form: thay "Con trưởng/Con thứ n" bằng **"Thứ Hai (con đầu)"**, "Thứ Ba", "Thứ Bốn"… (`memberTableFormat.ts` nhãn `firstChild`/`nthChild`). Trong form vẫn nhập số thứ tự 1, 2, 3 nhưng hiện kèm "→ gọi là Hai/Ba/Bốn". Thanh xưng hô và kết quả "Xem xưng hô" hiện đúng danh xưng có số, vd "Hà Văn Hợi gọi Hà Văn Thăng là **Bác Hai**".
9. Test: bộ ví dụ A/B/C ở trên (cả con trai/con gái, cả bên nội/ngoại, cả vợ/chồng), thiếu `birth_order`, > 19; và kiểm trên dữ liệu thật: con của Hà Văn Cẩm gọi Hà Văn Thăng là "Bác Hai"; con của Hà Văn Thăng gọi Hà Văn Siêu là "Chú Ba". Ghi kết quả vào EXECUTION_LOG.

### F. Kiểm tra (ghi output thật vào EXECUTION_LOG)
- Test đơn vị: định dạng tên đầy đủ; logic chọn cha/mẹ khi người có 2 vợ; payload quick-add; hoàn tác.
- PHP: test quick-add (con có/không chọn mẹ, vợ kế, cha mẹ, anh em, rollback khi quan hệ sai, 403 với người không có `giapha_edit`, 401/403 với khách).
- E2E (Puppeteer) 1440 và 390, cả nền sáng: bật "Chỉnh sửa nhanh" ở 3 view → thêm con cho Hà Văn Hợi (chọn mẹ Nguyễn Thị Bảy) → hiện đúng nhánh vợ kế, đời 14; "Lưu & thêm người nữa"; đánh dấu đã mất rồi Hoàn tác; khách thấy "Đề xuất" và mở đúng form điền sẵn. Chụp `design/gp10/*.png` (gồm Mindmap có "Trần Thị Bế" đủ họ tên, thanh dưới điện thoại, zoom, tìm trên sơ đồ).
- Dọn dữ liệu test: persons = 54, relationships = 89, submissions test = 0.
- `php -l`, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 lỗi), `yarn build` đều exit 0.
- Xong: đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng.

## EXECUTION_LOG

### Phần A — Hiện đủ họ tên ở mọi nơi
- `resources/scripts/giapha/src/components/MindmapNode.tsx`: thay `person.full_name.split(' ').pop()` trên `SpouseChipButton` bằng `person.full_name` đầy đủ (`min-w-[148px] max-w-[184px]`, `line-clamp-2 break-words`, `title={person.full_name}`), kèm nhãn nhỏ `"Vợ cả"` / `"Vợ kế"` / `"Chồng"` / `"Vợ"`, nhiều vợ xếp `flex-wrap`. `NodeCard` dùng `text-[15px]` (`line-clamp-2 break-words`, `title={person.full_name}`).
- `resources/scripts/giapha/src/components/FamilyNodeCard.tsx`: mở rộng thẻ (`w-36 sm:w-40`), chữ tên `text-[15px] font-semibold break-words`, `title={person.full_name}`.
- `resources/scripts/giapha/src/utils/memberTableFormat.ts` (+ `memberTableFormat.test.ts`): `namedWithHonorific` hiển thị `person.full_name.trim()` đầy đủ (vd `"Con ông Hà Văn Hanh & bà Đoàn Thị Khái"`, `"Vợ cả ông Hà Văn Hợi"`).
- `resources/scripts/giapha/src/components/tree/TreeKinshipBar.tsx`: hiển thị `pA.full_name` đầy đủ thay vì `shortDisplayName`.
- Kiểm grep toàn `resources/scripts/giapha/src`: không còn chỗ UI nào gọi `.split(' ').pop()` hoặc `shortDisplayName` (chỉ còn định nghĩa hàm `shortDisplayName` + unit test cũ trong `kinshipModeStore.ts(test.ts)`).

### Phần B — Chỉnh sửa nhanh trên Danh sách / Sơ đồ cây / Mindmap (`giapha_edit`)
- Backend:
  - `app/src/GiaPha/Services/MemberService.php`: thêm `quickAdd(array $input, bool $canManagePrivate)` tạo người + quan hệ (`child|spouse|parent|sibling`, hỗ trợ `other_parent_id`, `spouse_order`) trong **1 transaction** (`Transaction::run`, lỗi là rollback sạch không để người mồ côi), dùng lại `Validator` + kiểm tra vòng lặp/trùng quan hệ + giới hạn 2 cha/mẹ (`409`), gọi `GenerationService::syncAll()`, `AuditLog::record()`, `DataVersion::bump()`, `PublicShortcodes::flushCache()`. Bổ sung `GenerationService::syncAll()` + `PublicShortcodes::flushCache()` cho `deletePerson()`.
  - `app/src/GiaPha/Rest/PersonsController.php`: đăng ký `POST /giapha/v1/persons/quick-add` (`permission_callback: requireEdit`, yêu cầu nonce `wp_rest` và cap `giapha_edit`).
- Frontend:
  - `resources/scripts/giapha/src/lib/api/endpoints.ts`: thêm `quickAddPerson`, `QuickAddPayload`, `QuickAddRelationKind`, `QuickAddResponse`.
  - `resources/scripts/giapha/src/utils/quickEditHelpers.ts` + `quickEditHelpers.test.ts`: gợi ý họ `"Hà "`, `birth_order` kế tiếp, `spouse_order` kế tiếp, chọn mặc định `otherParentId`, xây payload, `executeQuickUndo`, `buildContributeHref`, `buildLineageBreadcrumbs`.
  - `resources/scripts/giapha/src/context/memberListViewContext.ts`, `MemberListContext.tsx`, `useMemberListView.ts`: trạng thái `quickEditMode` (lưu `localStorage`, mặc định tắt), `quickActionMenu`, `quickAddModal`, `quickDeceasedPerson`, `highlightedPersonId`, `focusRequest`, `undoToast` (tự đóng sau 10s).
  - `resources/scripts/giapha/src/components/quick/`: `QuickEditToggle.tsx`, `QuickActionMenu.tsx` (dropdown desktop / bottom sheet mobile, 7 mục: Thêm con, Thêm vợ/chồng, Thêm cha/mẹ, Thêm anh/chị/em, Đánh dấu đã mất/còn sống, Sửa đầy đủ, Xoá có xác nhận số quan hệ), `QuickAddModal.tsx` (2 nút `"Lưu"` và `"Lưu & thêm người nữa"`, chọn mẹ/cha bắt buộc khi người có ≥ 2 vợ/chồng), `QuickDeceasedModal.tsx` (ngày mất DL + giờ mất + tự tính âm lịch), `UndoToast.tsx` (`"Hoàn tác"`).
  - Gắn vào 3 view: `MemberListToolbar.tsx` + `MemberTableView.tsx`, `BaseToolbar.tsx` + `FamilyTree.tsx` + `FamilyTreeNodeRenderer.tsx` + `FamilyNodeCard.tsx`, `MindmapTree.tsx` + `MindmapNode.tsx`, `MembersViews.tsx`.
  - `resources/scripts/giapha/src/utils/treeCollapseStore.ts` + `FamilyTree.tsx`: giữ nguyên trạng thái nhánh đang mở và vị trí/zoom khi tải lại snapshot sau thêm/sửa nhanh (chỉ reset khi đổi `rootId` hoặc `autoCollapseLevel`).

### Phần C — Khách / thành viên không có quyền `giapha_edit`
- `QuickEditToggle.tsx`: hiển thị nhãn **"Đóng góp nhanh"** (mặc định tắt).
- Khi bật: mỗi thẻ/dòng hiện nút **"⋯ Đề xuất"** (≥ 44×44px); menu hiển thị `"Đề xuất thêm con / vợ chồng / cha mẹ / anh chị em"`, `"Báo người này đã mất"`, `"Đề xuất sửa thông tin"` (không hiện nút Xoá) → chuyển tới `/gia-pha/dong-gop?related=<id>&kind=<kind>` hoặc `?edit=<id>&deceased=1`.
- `resources/scripts/giapha/src/pages/ContributeMemberPage.tsx`: đọc thêm query `?kind=child|spouse|parent|sibling` và `?deceased=1` để điền sẵn quan hệ (kể cả anh/chị/em cùng cha mẹ) và tick sẵn `"Đã mất"`.

### Phần D — Sửa modal nền mờ trong `admin-gallery-edit-1440.png` (tồn từ GP-09)
- Kiểm tra ảnh cũ thấy `.components-modal__frame` bị mờ/nhìn xuyên xuống trang bên dưới do thiếu nền trắng đục và hiệu ứng animation WP 7.2.
- Sửa `resources/styles/admin/gallery.scss`: ép nền `#fff`, `opacity: 1`, `animation: none`, `transform: translateZ(0)` (giữ `.components-modal__header` cố định gọn trong khung modal), overlay `rgba(15, 23, 42, 0.52)` cho `body.toplevel_page_giapha-gallery` và `body[class*="_page_giapha-gallery-pending"]`.
- Build lại `webpack.blocks.js`, mở modal `"Sửa album"` bằng Puppeteer trên album tạm rồi dọn sạch album:
  - Computed style: `{"backgroundColor":"rgb(255, 255, 255)","opacity":"1","width":860,"height":555.171875}`
  - 0 lỗi console/page; đã chụp lại `.ai-workflow/design/gp09/admin-gallery-edit-1440.png` và kiểm tra trực quan: nền trắng đục rõ nét, header nằm gọn trong modal, không chồng chữ.

### Phần E — Dễ xem, dễ dùng cho người lớn tuổi (máy tính + điện thoại)
1. **Mặc định nền sáng:** cập nhật `theme/giapha/app-shell.php` và `src/components/ui/vui.ts` (`THEME_INIT_SCRIPT`, `followSystemTheme`) → luôn mặc định `data-theme="light"` khi chưa có lựa chọn `localStorage`, kể cả khi OS để `prefers-color-scheme: dark`.
2. **Bớt chữ thừa + nhãn đời:** thêm `compactCardLifeLabel` trong `src/utils/memberSearch.ts` và cập nhật `src/utils/personQuickInfo.ts`, `MindmapNode.tsx`, `FamilyNodeCard.tsx` → bỏ hẳn `"Chưa rõ → Chưa rõ"`, người đã mất không rõ ngày chỉ hiện `"Đã mất"`, thêm badge nhỏ `"Đời 11/12/13/14"`.
3. **Nút & chữ to rõ:** nút mở/thu nhánh `ExpandToggle` (Mindmap) và `TreeExpandToggle` (Cây) nâng lên `32px` (vùng bấm ≥ `44px` qua `::after`), chữ tên trên thẻ `15px`, nút toolbar có chữ đi kèm icon (`Thu nhỏ`, `Phóng to`, `Về giữa`, `Hiển thị`, `Xưng hô`, `Thu gọn`, `Mở rộng`).
4. **Zoom rõ ràng:** thêm `src/components/tree/FloatingZoomControls.tsx` (nút lớn `44px` `−`, `%`, `+`, `"Vừa màn hình"`, cố định góc dưới phải) và export `zoomTo` từ `usePanZoom.ts`; gắn vào cả `FamilyTree.tsx` và `MindmapTree.tsx`.
5. **"Tìm trên sơ đồ":** thêm `src/components/tree/TreeSearchBox.tsx` trên toolbar Sơ đồ cây & Mindmap; chọn kết quả tự mở nhánh tổ tiên (`expandMany` / `forceExpandIds`), cuộn vào giữa và làm nổi bật thẻ.
6. **Đường dẫn dòng dõi:** dùng `buildLineageBreadcrumbs` hiển thị `"Hà Văn Tăng › Hà Văn Hanh › Hà Văn Hợi"` (bấm từng tên để nhảy tới) trong `PersonQuickCard.tsx` và `MemberDetailContent.tsx`.
7. **Thanh điều hướng dưới điện thoại (≤ md):** thêm `src/components/MobileBottomNav.tsx` (4 nút có chữ: `Danh sách`, `Sơ đồ`, `Tìm người`, `Lịch giỗ`), gắn trong `DashboardLayout.tsx` với đệm dưới `pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0`, nối sự kiện `gp:open-global-search` vào `GlobalMemberSearch.tsx`.
8. **Chia sẻ:** thêm nút `"Chia sẻ"` trong `MemberDetailContent.tsx` dùng `navigator.share` (mobile) và `navigator.clipboard.writeText` + `"Đã sao chép liên kết"` (desktop).

### Phần G — Xưng hô và thứ tự con theo cách gọi miền Trung
- Tạo `src/utils/kinship/householdRank.ts` + `householdRank.test.ts`: `householdRankName(1..19)` → `"Hai".."Hai Mươi"`, `>19` hoặc thiếu `birth_order` trả `null`; `formatHouseholdRankLabel` → `"Thứ Hai (con đầu)"`, `"Thứ Ba"`…; `formatBirthOrderHint` → `"→ gọi là Hai (con đầu)"`, `"→ gọi là Chín"`. Mọi chuỗi đi qua `__()` domain `'laca'`.
- Cập nhật `src/utils/kinship/blood.ts`, `terms.ts`, `kinshipCustomTerms.ts`, `blood.test.ts`, `kinshipHelpers.test.ts`:
  - Bên nội: lớn hơn cha → `"Bác Hai"`, `"Bác Ba"`…; nhỏ hơn cha → `"Chú Ba"`, `"Cô Bốn"`…
  - Bên ngoại: `"Cậu + thứ"` / `"Dì + thứ"` không phân lớn nhỏ theo cách gọi miền Trung.
  - Vợ/chồng lấy thứ của người ruột: `"Thím Ba"`, `"Dượng Bốn"`, `"Mợ Ba"`, `"Dượng Ba"`, `"Bác Hai (gái)"`, `"Bác Hai (trai)"`.
  - Anh chị ruột: `"Anh Hai"`, `"Chị Ba"`, `"Em"`; anh chị họ không gắn số; thiếu `birth_order` giữ thông báo chưa rõ lớn/nhỏ và không gắn số.
- Cập nhật hiển thị thứ tự con trong `memberTableFormat.ts`, `personQuickInfo.ts`, `MemberNameHeader.tsx`, `PersonCard.tsx`, `MemberGeneralFields.tsx` (hiện live gợi ý `"→ gọi là ..."` khi nhập số).
- Kiểm tra dữ liệu thật (cả unit test và E2E trên `/gia-pha/kinship`):
  - Unit test `householdRank.test.ts`: ví dụ A/B/C (nam/nữ, nội/ngoại, dâu/rể, thiếu `birth_order`, `>19`), con Hà Văn Cầm → Hà Văn Thăng = `"Bác Hai"`, con Hà Văn Thăng → Hà Văn Siêu = `"Chú Ba"` → **PASS**.
  - Thực tế DB local (`/gia-pha/kinship`): `Hà Thị Nhạn` (con `Hà Văn Cầm`, thứ 3) gọi `Hà Văn Thăng` (thứ 1) là **`Bác Hai`** → **PASS** (ghi chú: trong 54 người dữ liệu thật hiện tại `Hà Văn Thăng` chưa có con ghi nhận trong DB, nên cặp con `Hà Văn Thăng` → `Hà Văn Siêu` = `"Chú Ba"` được kiểm chứng trong `householdRank.test.ts`).

### Phần F — Kết quả kiểm tra (output thật)

#### 1. PHP syntax, Typecheck, Jest, ESLint, Stylelint, Build & i18n
- `php -l` toàn bộ file PHP trong `app/` và `theme/`:
  ```
  ALL_PHP_CLEAN (exit 0)
  ```
- `tsc -p resources/scripts/giapha/tsconfig.json --noEmit`:
  ```
  exit 0 (0 errors)
  ```
- `wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js`:
  ```
  Test Suites: 61 passed, 61 total
  Tests:       939 passed, 939 total
  Snapshots:   0 total
  Time:        3.77 s
  ```
  (Gồm 2 suite mới `householdRank.test.ts`, `quickEditHelpers.test.ts` và các suite cập nhật `blood.test.ts`, `kinshipHelpers.test.ts`, `memberTableFormat.test.ts`, `personQuickInfo.test.ts`.)
- `wp-scripts lint-js 'resources/scripts' 'block-gutenberg'`:
  ```
  ✖ 200 problems (0 errors, 200 warnings) — exit 0
  ```
- `stylelint 'resources/styles/**/*.{css,scss}'`:
  ```
  exit 0 (0 errors)
  ```
- Builds (`webpack.production.js` + `write-build-meta.js`, `webpack.blocks.js`, `webpack.giapha.js`, `sync-i18n.mjs`, `critical.js`):
  ```
  build:theme  -> compiled cleanly (exit 0)
  build:blocks -> compiled cleanly (exit 0, dist/admin-gallery/index.css 9.08 KiB)
  build:giapha -> webpack 5.112.2 compiled with 3 warnings (size hints) in 10581 ms (exit 0)
  i18n:giapha  -> {"keys":1324,"pluralPairs":15,"upstreamPoEntries":1306,"giaphaPotEntries":1646} + updated theme/languages/laca.pot
  critical     -> critical-home.css (37.0 KB), critical-page.css (29.0 KB), critical-single.css (27.4 KB)
  ```

#### 2. PHP REST & Transaction Rollback (`POST /giapha/v1/persons/quick-add`)
```
Baseline counts: {"persons":54,"rels":89,"albums":0,"subs":0}
PASS: Guest quick-add returns 401 (got 401)
PASS: Subscriber without giapha_edit returns 403 (got 403)
PASS: Admin quick-add child+other_parent returns 201 (got 201)
PASS: Child1 auto-synced generation === 14 (got 14)
PASS: Child1 created 2 parent-child relationships
PASS: Admin quick-add child without other_parent returns 201
PASS: Child2 created 1 parent-child relationship
PASS: Admin quick-add spouse returns 201 (marriage, note === Vợ kế)
PASS: Admin quick-add sibling returns 201 (inherited 2 parents, generation === 14)
PASS: Admin quick-add parent returns 201
PASS: Adding 3rd parent returns 409 (got 409)
PASS: Rollback verified: persons count unchanged
PASS: Rollback verified: relationships count unchanged
PASS: Invalid anchor_id returns 404 (got 404)
PASS: Invalid anchor_id leaves no orphan person
Final counts after cleanup: {"persons":54,"rels":89,"albums":0,"subs":0}
ALL PHP REST & TRANSACTION TESTS PASSED!
```

#### 3. E2E Puppeteer (1440px & 390px, nền sáng, khách & admin)
```
PASS: Part D: clicked "Sửa album" in wp-admin
Part D modal computed style: {"backgroundColor":"rgb(255, 255, 255)","opacity":"1","width":860,"height":555.171875}
PASS: Part D: 0 console/page errors -> Saved gp09/admin-gallery-edit-1440.png
Guest E.1 theme check (OS=dark, no localStorage): {"dataTheme":"light","stored":null,"bg":"rgb(251, 247, 239)"}
PASS: E.1: default data-theme is light even when OS is dark
PASS: Part A: List shows full parent names "Con ông Hà Văn Hanh & bà Đoàn Thị Khái"
PASS: Part G: List shows Central VN rank "Thứ Hai (con đầu)" & "Thứ Ba"
PASS: Part A: Mindmap shows full spouse names "Trần Thị Bế", "Nguyễn Thị Bảy"
PASS: E.2: Mindmap shows "Đời 13" badge & NO "Chưa rõ → Chưa rõ" clutter
PASS: E.4: FloatingZoomControls visible on Mindmap
PASS: E.5: TreeSearchBox visible on Mindmap -> Saved gp10/mindmap-1440.png
PASS: E.6 & E.8: Breadcrumbs "Hà Văn Tăng › Hà Văn Hanh › Hà Văn Hợi" + "Chia sẻ" -> Saved gp10/detail-breadcrumbs-share-1440.png
PASS: Part C: Guest opened "⋯ Đề xuất", menu has no delete, navigated to /gia-pha/dong-gop?related=...&kind=child
PASS: E.7 Mobile 390 List: 4-tab bottom nav ("Danh sách", "Sơ đồ", "Tìm người", "Lịch giỗ"), scrollWidth 390 <= 390 -> Saved gp10/mobile-390-bottom-nav.png
PASS: Mobile 390 Tree: zero horizontal overflow -> Saved gp10/mobile-390-tree.png
PASS: Guest session: 0 console/page errors
PASS: Admin Quick Edit List & Tree -> Saved gp10/members-list-quick-edit-1440.png, tree-1440.png, tree-quick-edit-1440.png
PASS: Admin QuickAddModal on Hà Văn Hợi: prefilled "Hà ", selected "Nguyễn Thị Bảy (Vợ kế)" -> Saved gp10/quick-add-modal-1440.png
PASS: QuickAdd save -> appears on tree immediately without reload -> Undo removed cleanly
PASS: "Lưu & thêm người nữa": modal stayed open, counter "Đã thêm 1 người", birth_order 8 -> 9, both children visible on tree at Đời 14
PASS: QuickDeceasedModal: auto lunar preview, updated to deceased on tree, "Hoàn tác" restored back to alive
PASS: Real DB Kinship: Hà Thị Nhạn (con Hà Văn Cầm) calls Hà Văn Thăng "Bác Hai"
PASS: Admin session: 0 console/page errors
FINAL DB COUNTS: {"persons":54,"rels":89,"albums":0,"photos":0,"subs":0}
```

#### 4. Ảnh chụp đã tạo & kiểm tra trực quan
- `.ai-workflow/design/gp09/admin-gallery-edit-1440.png` (chụp lại sau khi sửa CSS nền trắng đục)
- `.ai-workflow/design/gp10/mindmap-1440.png`
- `.ai-workflow/design/gp10/tree-1440.png`
- `.ai-workflow/design/gp10/tree-quick-edit-1440.png`
- `.ai-workflow/design/gp10/quick-add-modal-1440.png`
- `.ai-workflow/design/gp10/members-list-quick-edit-1440.png`
- `.ai-workflow/design/gp10/detail-breadcrumbs-share-1440.png`
- `.ai-workflow/design/gp10/mobile-390-bottom-nav.png`
- `.ai-workflow/design/gp10/mobile-390-tree.png`

#### 5. Phạm vi & an toàn
- `git diff --stat -- app/public/wp-content/themes/lacadev-client/ app/public/wp-content/themes/lacadev-client-child/package.json app/public/wp-content/themes/lacadev-client-child/yarn.lock`: rỗng (không đụng parent theme, không cài/gỡ package).
- Không chạy dev server/watcher nền; không commit/push; DB giữ nguyên 54 người, 89 quan hệ, 0 album, 0 ảnh, 0 đóng góp thử nghiệm.

### Lượt 1 — R1…R3

#### R1 — Bỏ chữ "Đã mất" trên thẻ Sơ đồ cây / Mindmap / vợ chồng & a11y huy hiệu bông sen
- `resources/scripts/giapha/src/utils/memberSearch.ts`: sửa `compactCardLifeLabel(person)` trả `null` khi không có năm sinh/năm mất (kể cả người đã mất — vì đã có huy hiệu bông sen); giữ nguyên `"1934 – 2014"`, `"1934 – ?"`, `"1934"`, `"? – 2014"`.
- `resources/scripts/giapha/src/components/PersonAvatarCircle.tsx`: chuyển `aria-hidden="true"` vào riêng ảnh/chữ đại diện, gắn `role="img" aria-label="Đã mất" title="Đã mất" data-lotus-deceased="true"` (qua `__('Đã mất', 'laca')`) cho `.gp-av-lotus` và nâng lớp avatar (`pointer-events-none relative z-25`, bông sen `pointer-events-auto`) để cả trình đọc màn hình lẫn rê chuột đều nhận biết `"Đã mất"`.
- `resources/scripts/giapha/src/components/FamilyNodeCard.tsx`, `MindmapNode.tsx`: gọi `compactCardLifeLabel(person)` — dòng ngày tự ẩn không chừa khoảng trống khi thiếu năm. Cột `"Tình trạng"` ở bảng Danh sách giữ nguyên.
- Unit test mới trong `resources/scripts/giapha/src/utils/quickEditHelpers.test.ts` cho mọi trường hợp `compactCardLifeLabel`.

#### R2 — Tick nhanh "Đã mất" ngay trong popup xem nhanh (`PersonQuickCard`)
- `resources/scripts/giapha/src/utils/quickEditHelpers.ts` (+ `quickEditHelpers.test.ts`): thêm `captureDeceasedSnapshot`, `buildDeceasedTogglePayload`, `buildOptionalDeathDetailsPayload` (tự quy đổi âm lịch qua `solarToLunar`) kèm unit test cho quy trình bật/tắt + hoàn tác.
- `resources/scripts/giapha/src/hooks/useHoverCard.ts`: thêm `setLocked(bool)` / `isLocked()` giữ popup không tự đóng khi đang focus/nhập liệu/đang lưu, mở rộng `FOCUSABLE_SELECTOR` cho input/select/textarea, và thêm `openForTouch(personId, anchorEl)` + export `supportsFineHover()` cho điện thoại cảm ứng.
- `resources/scripts/giapha/src/components/FamilyNodeCard.tsx`, `MindmapNode.tsx`, `FamilyTree.tsx`, `MindmapTree.tsx`, `MembersViews.tsx`: truyền `canEdit` vào `PersonQuickCard`, bảo vệ `onScroll`/`onPointerDown` khi `hoverCard.isLocked()`, chạm trên thiết bị touch mở `PersonQuickCard` ngay.
- `resources/scripts/giapha/src/components/tree/PersonQuickCard.tsx`:
  - Có `giapha_edit` (không cần bật công tắc `"Chỉnh sửa nhanh"`): thêm ô tick **"Đã mất"** (`min-h-11`, ≥ 44px) lưu ngay qua `updatePerson`, tự mở 2 ô không bắt buộc **"Ngày mất (dương lịch)"** + **"Giờ mất (tuỳ chọn)"** (có xem trước âm lịch & giờ Can Chi) với nút `"Lưu"` / `"Bỏ qua"`, phát toast **"Hoàn tác"** 10 giây, cập nhật bông sen ngay mà giữ nguyên zoom/nhánh mở; thêm nút **"⋯ Sửa nhanh"** mở đúng menu phần B.
  - Khách (`!canEdit`): hiện nút **"Báo đã mất"** → `/gia-pha/dong-gop?edit=<id>&deceased=1` và nút **"⋯ Đề xuất"**.

#### R3 — Tối ưu điện thoại 390px (toolbar, zoom nổi, khoảng đệm canvas, header)
- `resources/scripts/giapha/src/components/DashboardHeader.tsx`: ẩn chữ `config.siteName` ở màn `< sm` (`hidden sm:inline`), giữ `aria-label`/`title` trên logo ấn triện → hết cắt `"Gia phả…"`.
- `resources/scripts/giapha/src/components/BaseToolbar.tsx`, `TreeSearchBox.tsx`, `MembersViews.tsx`: giữ 1 instance duy nhất của `"Tìm trên sơ đồ"` + `"Chỉnh sửa/Đóng góp nhanh"`, gom các công cụ phụ (`Về giữa`, `Thu gọn/Mở rộng`, `Hiển thị`, `Lọc dữ liệu`, `Xuất file`, `Xưng hô`) trên `< md` vào nút **"Công cụ"** mở bảng trượt đáy (`mobile-tools-sheet`).
- `resources/scripts/giapha/src/components/tree/FloatingZoomControls.tsx`: trên `< md` thu gọn còn 3 nút icon `−`, `+`, `Vừa màn hình` (138px, đều có `aria-label`/`title`), đặt sát góc trên thanh điều hướng dưới; thêm đệm đáy `pb-36` cho `FamilyTree.tsx` và `MindmapTree.tsx` để không che thẻ.

#### Output kiểm tra thật (Lượt 1 — R1…R3)
- `php -l` toàn bộ `app/` và `theme/`: `ALL_PHP_CLEAN (exit 0)`
- `tsc -p resources/scripts/giapha/tsconfig.json --noEmit`: `exit 0 (0 errors)`
- `wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js`:
  ```
  Test Suites: 61 passed, 61 total
  Tests:       941 passed, 941 total
  Snapshots:   0 total
  Time:        3.486 s
  ```
- `wp-scripts lint-js 'resources/scripts' 'block-gutenberg'`: `✖ 200 problems (0 errors, 200 warnings) — exit 0`
- `stylelint 'resources/styles/**/*.{css,scss}'`: `exit 0 (0 errors)`
- Full builds (`webpack.production.js` + `write-build-meta.js`, `webpack.blocks.js`, `webpack.giapha.js`, `sync-i18n.mjs`, `critical.js`): tất cả `exit 0` (`critical-home.css 37.0 KB`, `critical-page.css 29.0 KB`, `critical-single.css 27.4 KB`, `giaphaPotEntries: 1655`).
- Puppeteer E2E 1440px & 390px (khách + admin + touch):
  ```
  R1 Tree check: {"hasDaMatText":false,"lotusCount":30,"allValidA11y":true}
  PASS: R1 Tree: NO "Đã mất" text on tree cards
  PASS: R1 Tree: 30 lotus badges all have aria-label="Đã mất" & title="Đã mất"
  R1 Mindmap check: {"hasDaMatText":false,"lotusCount":30,"allValidA11y":true}
  PASS: R1 Mindmap: NO "Đã mất" text on mindmap cards
  R2 Guest popup check: {"hasReportDeceased":true,"hasPropose":true,"hasAdminToggle":false}
  PASS: R2 Guest: popup shows "Báo đã mất" & "Đề xuất" (no admin checkbox)
  PASS: R2 Guest: "Báo đã mất" navigated to /gia-pha/dong-gop?edit=...&deceased=1
  R3 Mobile 390 header check: {"headerText":"何 家 Aa","hasTruncatedTitle":false,"overflow":false}
  R3 Mobile 390 Tree check: {"hasToolsBtn":true,"toolbarHeight":88,"zoomWidth":138,"zoomText":"","overlappingCards":[],"overflow":false}
  PASS: R3 Mobile Tools sheet contains Về giữa, HIỂN THỊ, Xưng hô
  PASS: Guest session: 0 console/page errors
  R2 Desktop after tick: {"hasLotus":true,"popupStillOpen":true,"hasEditMenuBtn":true,"hasOptionalDateFields":true}
  PASS: R2 Desktop: lotus badge appeared immediately on card
  PASS: R2 Desktop: popup stayed open when mouse moved away while optional date inputs shown
  PASS: R2 Desktop: Undo removed lotus badge cleanly
  PASS: R2 Mobile 390: tapping card + ticking "Đã mất" shows lotus immediately
  PASS: R2 Mobile 390: Undo removed lotus badge cleanly
  PASS: Admin session: 0 console/page errors
  Cleaned 1 test person(s). FINAL DB COUNTS: {"persons":54,"rels":89,"albums":0,"photos":0,"subs":0}
  ```
- Ảnh đã chụp mới / cập nhật trong `.ai-workflow/design/gp10/`: `tree-1440.png`, `mindmap-1440.png`, `quick-card-deceased-1440.png`, `mobile-390-tree.png`, `mobile-390-tools-sheet.png`, `mobile-390-bottom-nav.png`.
- Kiểm phạm vi (`lacadev-client/`, `package.json`, `yarn.lock`): `SCOPE_CHECK_CLEAN`.

## REVIEW_FEEDBACK

## FINAL_REPORT
Hoàn thành toàn bộ GP-10 (phần A → G và kiểm tra phần F):
- **Đủ họ tên (A):** Mindmap, Sơ đồ cây, Danh sách, Popup xem nhanh, Thanh xưng hô và Trang chi tiết đều hiện họ tên đầy đủ (không cắt còn tên).
- **Chỉnh sửa nhanh & Đóng góp nhanh (B, C):** Công tắc bật/tắt trên cả 3 chế độ xem; API `POST /giapha/v1/persons/quick-add` chạy 1 transaction có rollback; hỗ trợ Thêm con (chọn mẹ/cha khi nhiều vợ), Thêm vợ/chồng, Thêm cha/mẹ, Thêm anh/chị/em, `"Lưu & thêm người nữa"`, Đánh dấu đã mất (tự tính âm lịch), Xoá có xác nhận, giữ nguyên vị trí/nhánh mở và thông báo **"Hoàn tác"** 10 giây. Khách mở menu **"Đề xuất"** điền sẵn form `/gia-pha/dong-gop`.
- **Sửa tồn GP-09 (D):** Nền modal quản trị Thư viện ảnh trắng đục sắc nét, chụp lại `design/gp09/admin-gallery-edit-1440.png`.
- **Tối ưu người lớn tuổi (E):** Mặc định nền sáng, bỏ `"Chưa rõ → Chưa rõ"`, gắn nhãn `"Đời X"`, nút mở/thu ≥ 32px (vùng bấm ≥ 44px), toolbar có chữ kèm icon, cụm zoom nổi cố định, ô `"Tìm trên sơ đồ"`, breadcrumb dòng dõi, thanh điều hướng 4 nút dưới cùng trên mobile, nút `"Chia sẻ"`.
- **Xưng hô & thứ tự con miền Trung (G):** Con đầu là `"Hai"` (`"Thứ Hai (con đầu)"`), con thứ 2 `"Ba"`, con thứ 3 `"Bốn"`…; nội `"Bác/Chú/Cô + thứ"`, ngoại `"Cậu/Dì + thứ"`, dâu/rể `"Thím/Dượng/Mợ/Bác (gái/trai) + thứ"`.
- **Kiểm tra (F) & Lượt 1 (R1–R3):** Bỏ chữ `"Đã mất"` trên thẻ (huy hiệu bông sen có `aria-label`/`title="Đã mất"`), bổ sung tick nhanh `"Đã mất"` + ngày/giờ mất tuỳ chọn + `"⋯ Sửa nhanh"` / `"Báo đã mất"` ngay trong `PersonQuickCard` (desktop & touch mobile, giữ popup khi thao tác, có Hoàn tác 10s), gom thanh công cụ mobile vào nút `"Công cụ"`, thu gọn cụm zoom 138px không che thẻ, bỏ cắt chữ header 390px. `php -l`, `tsc`, Jest 61/61 suites (941/941 tests), ESLint 0 lỗi, Stylelint 0 lỗi, full build + i18n + critical CSS, E2E 1440/390 đều pass; DB về đúng baseline `54 persons / 89 relationships / 0 albums / 0 submissions`.

GP-10 đạt (review 27/12/2026, sau lượt 1):
- A họ tên đầy đủ; B chỉnh sửa nhanh 3 view + `POST persons/quick-add` 1 transaction, cap `giapha_edit`; C đóng góp nhanh cho khách; D modal admin; E 8 mục cho người lớn tuổi; G xưng hô miền Trung (Bác Hai/Chú Ba/Cô Bốn, Cậu/Dì, Thím/Dượng/Mợ).
- Lượt 1: bỏ chữ "Đã mất" (bông sen có aria-label), tick "Đã mất" trong popup + Hoàn tác, gọn toolbar/zoom điện thoại.
- Reviewer chạy lại: typecheck exit 0, jest 941/941, `yarn lint` exit 0; DB persons=54, relationships=89.
- Chuyển sang GP-11 phần 0: toast "Hoàn tác" che nút "Sửa nhanh" của popup; popup tràn khỏi đáy màn hình (ảnh `design/gp10/quick-card-deceased-1440.png`).

