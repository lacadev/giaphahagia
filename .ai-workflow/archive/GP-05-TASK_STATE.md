# STATUS: DONE

ITERATION: 1
TASK: GP-05 — Gỡ dạng Bong bóng · Chọn quan hệ khi thêm thành viên · Tự tính "Đời thứ"
CHILD: app/public/wp-content/themes/lacadev-client-child (SPA ở resources/scripts/giapha/src — gọi tắt `src/`)
Lịch sử: archive/GP-01..GP-04-TASK_STATE.md

## YÊU CẦU (từ người dùng, 2026-12-26)
1. Bỏ dạng xem "Bong bóng", xoá toàn bộ code liên quan cho gọn.
2. Khi thêm thành viên mới phải chọn được mối quan hệ (vd thêm Hà Duy An là **cha của** Hà Văn Tổ). Hiện form "Thêm thành viên" không có phần quan hệ — quan hệ chỉ thêm được sau, ở trang chi tiết (RelationshipManager), người dùng không tìm ra.
3. "Đời thứ" tự sinh từ quan hệ, không nhập tay. Ví dụ trên: Duy An thành đời 1, Văn Tổ và mọi con cháu tự lùi xuống 1 đời.

## HIỆN TRẠNG (Claude đã đọc code)
- Bong bóng: `components/BubbleMapTree.tsx`, `components/tree/BubbleTreeToolbar.tsx`, `hooks/useBubbleTreeRender.ts`, `utils/bubbleGraph.ts`, `utils/bubbleLayout.ts`, `utils/bubbleExport.ts`, `utils/bubbleTreeRenderer.ts` + 3 test `bubble*.test.ts`; tham chiếu ở `utils/viewMode.ts` (+test), `components/ViewToggle.tsx`, `components/MembersViews.tsx` (~dòng 166), `components/ExportButton.tsx` (comment dòng 75), `context/MemberListContext.tsx` (comment dòng 92), `lib/i18n/messages.ts` (`viewBubble`, `bubbleTreeLabel`, `bubbleNodeBorn`… — grep hết khoá `bubble*`). `types/d3-transition.d.ts` chỉ phục vụ bong bóng. Các package `d3-*` chỉ được bong bóng import.
- Form: `components/MemberForm.tsx` + `components/member/MemberGeneralFields.tsx` (ô `member-generation` nhập tay, ~dòng 147–165), `utils/memberFormInit.ts`, `utils/memberForm/*` (`hasGenerationChanged`, `updateDescendantGenerations`, tham số `generation` trong `submitMemberForm`).
- Quan hệ: `utils/relationships/add.ts::addRelationshipWithTargetSync()` (direction parent/child/spouse, validate + cảnh báo, `autoUpdateTargetProperties` chỉ điền generation khi đích đang null), `components/relationship/*` (AddRelationshipForm, QuickAddSpouse, BulkAddChildren, RelationshipList), `components/RelationshipManager.tsx`.
- Tính đời: `utils/lineageCompute.ts::computeGenerations(persons, relationships)` đã có (dùng ở công cụ quản trị `components/LineageManager.tsx`). Ghi hàng loạt: `utils/generationUpdates.ts::applyGenerationUpdates()` → `POST /persons/generations` (cap `giapha_edit`).
- `SnapshotProvider.refresh()` trả `Promise<void>` (không trả dữ liệu mới).

## CURRENT_PLAN

### Phần A — Gỡ dạng Bong bóng
1. Xoá 7 file nguồn + 3 test bong bóng và `types/d3-transition.d.ts` (Antigravity được phép xoá các file này — người dùng yêu cầu rõ "xóa toàn bộ code liên quan"). Không xoá file nào khác.
2. `viewMode.ts`: `VIEW_MODES = ['list','tree','mindmap']`. URL cũ `?view=bubble` hoặc giá trị lưu trong localStorage/sessionStorage là `bubble` → rơi về `list` (sửa/thêm test ở `viewMode.test.ts`).
3. Gỡ nút "Bong bóng" ở `ViewToggle.tsx`, nhánh render ở `MembersViews.tsx`, phần riêng cho bong bóng trong `ExportButton.tsx` (nếu chỉ là comment thì sửa comment), comment ở `MemberListContext.tsx`.
4. `messages.ts`: xoá mọi khoá `bubble*` và `viewBubble`; chạy `yarn i18n:giapha` để .pot/.po/.mo không còn câu bong bóng.
5. `DEPS_REMOVE_APPROVED: CÓ` (người dùng duyệt 2026-12-26) — gỡ package `d3-*`/`@types/d3-*`, xem REVIEW_FEEDBACK D1. Sau khi xoá code, chạy `grep -rn "from 'd3" src` ghi vào log (kỳ vọng rỗng) để làm căn cứ.
6. Kỳ vọng bundle `dist/giapha/app.js` nhỏ đi; ghi kích thước trước/sau.

### Phần B — Chọn quan hệ khi thêm thành viên
1. `MemberForm` (chỉ khi **thêm mới**, `!isEditing`) có thêm khối **"Quan hệ trong gia phả"** đặt ngay sau "Thông tin chung":
   - Mỗi dòng: `Người này là [Cha/Mẹ | Con | Vợ/Chồng] của [ô chọn người]`, cùng 1 dòng có `[Con đẻ | Con nuôi]` khi chọn "Con". Nhãn Cha/Mẹ, Vợ/Chồng đổi theo giới tính đang chọn ở form.
   - Ô chọn người: tái dùng component tìm thành viên có sẵn trong `AddRelationshipForm` (tìm theo tên, hiện năm sinh + đời để phân biệt người trùng tên). Không viết picker mới nếu tái dùng được.
   - Nút "+ Thêm quan hệ" để thêm dòng (vd con của cả cha lẫn mẹ); nút xoá dòng.
   - Tiện ích: chọn "Con của X" mà X có vợ/chồng → hiện gợi ý "Cũng là con của: ☐ [vợ/chồng 1] ☐ [vợ/chồng 2]" (mặc định chưa tích, để admin chủ động).
   - Ngăn: chọn trùng cùng một người 2 lần; nếu gia phả đã có người mà form không có dòng quan hệ nào → hiện cảnh báo mềm "Thành viên này chưa nối với ai trong gia phả" (vẫn cho lưu — để thêm người đầu tiên hoặc nối sau).
   - Ví dụ chuẩn: thêm "Hà Duy An", giới tính Nam, dòng "Người này là **Cha** của **Hà Văn Tổ**".
2. Lưu: tạo person như hiện tại → lần lượt gọi `addRelationshipWithTargetSync()` cho từng dòng (personId = người mới; map "Cha/Mẹ của X" = direction `child` với target X, "Con của X" = `parent`, "Vợ/Chồng" = `spouse`, giữ `relType` con đẻ/nuôi). Validate từng dòng trước khi tạo person bằng `validateRelationship` (vòng lặp, tự nối mình, quá 2 cha mẹ ruột…) để báo lỗi trước, không tạo person mồ côi khi quan hệ chắc chắn hỏng. Cảnh báo (`relationshipWarning`) hiện trong form, có nút "Vẫn lưu" (dùng `acceptWarnings`). Nếu tạo quan hệ lỗi giữa chừng sau khi person đã tạo: giữ person, báo rõ dòng nào lỗi và dẫn sang trang chi tiết để nối lại (dùng đúng luồng `warning`/`createdPerson` sẵn có của form).
3. Form **sửa** giữ nguyên cách quản lý quan hệ ở trang chi tiết (RelationshipManager), nhưng thêm dòng hướng dẫn kèm link "Quản lý quan hệ" trỏ tới đúng khối đó.
4. Câu chữ mới qua `messages.ts` (msgid tiếng Việt), rồi `yarn i18n:giapha`.

### Phần C — "Đời thứ" tự tính
1. Helper mới `utils/syncGenerations.ts`: `computeGenerationUpdates(persons, relationships)` → dùng `computeGenerations()` có sẵn, trả danh sách `{id, generation}` chỉ gồm người thay đổi; `syncGenerations(persons, relationships)` gọi `applyGenerationUpdates()` khi danh sách khác rỗng. **Chỉ đồng bộ `generation`** — không đụng `birth_order` ("Con thứ" vẫn nhập tay) và `is_in_law`.
2. Gọi `syncGenerations` sau **mọi** thao tác đổi quan hệ, với dữ liệu đã cộng/trừ thay đổi vừa làm (không chờ refresh vì `refresh()` không trả dữ liệu): thêm thành viên kèm quan hệ (B2), thêm/xoá quan hệ ở RelationshipManager, Quick add spouse, Bulk add children, xoá thành viên, gộp thành viên (`mergePersons`), nhập GEDCOM/CSV/khôi phục backup (nếu các luồng này chưa tự tính). Grep `createRelationship\|deleteRelationship\|createRelationshipsBatch` để không sót chỗ. Sau cùng mới `refresh()` một lần.
3. Form: bỏ ô nhập "Đời thứ" và checkbox "cập nhật đời con cháu" cùng logic `hasGenerationChanged`/`updateDescendantGenerations`/`buildDescendantGenerationUpdates` nếu không còn ai dùng (grep trước khi xoá; test liên quan sửa theo). Thay bằng dòng chỉ đọc "Đời thứ N · tự tính từ quan hệ" (thêm mới: hiện giá trị dự kiến tính từ các dòng quan hệ đang chọn; chưa có quan hệ thì "Đời 1"). Server `POST /persons` không còn nhận generation từ form — gửi giá trị tính sẵn hoặc để sync đặt.
4. `autoUpdateTargetProperties` trong `add.ts`: bỏ phần tự điền `generation` (sync làm thay, tránh tính 2 lần lệch nhau); giữ phần `is_in_law`.
5. Công cụ quản trị LineageManager giữ nguyên (vẫn dùng để tính lại cả đời + thứ tự + dâu/rể khi cần).
6. Test (bun): `syncGenerations.test.ts` tối thiểu các ca:
   - Thêm cha cho tổ hiện tại (Duy An → Văn Tổ): Duy An = 1, Văn Tổ = 2, con Văn Tổ = 3, cháu = 4; vợ Văn Tổ = 2.
   - Thêm con cho người đời 3 → con đời 4, không ai khác đổi (danh sách update chỉ 1 người).
   - Xoá quan hệ cha–con của tổ vừa thêm → quay về như cũ.
   - Hai gia đình rời nhau → mỗi gốc bắt đầu từ 1.
   - Con nuôi tính đời như con đẻ.

### Phần D — Kiểm tra & bàn giao
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 lỗi), `yarn build` (exit 0), `php -l` nếu có sửa PHP.
- Trên site local, đăng nhập tài khoản admin gia phả (demo-quantri), thực hiện đúng ví dụ: Hà Duy An đang tồn tại riêng lẻ ở "Đời thứ 1" → vào chi tiết Duy An thêm quan hệ "Cha của Hà Văn Tổ" → ghi lại đời của Duy An, Văn Tổ, Nguyễn Thị Hiền, Trần Thị Lành, Hà Văn Trưởng, 1 người đời cuối (trước/sau). Sau đó thử thêm mới 1 người "Hà Văn Test" là Con của Hà Văn Trưởng + tích gợi ý mẹ Lê Thị Gấm → ghi đời tự tính. **Xoá Hà Văn Test sau khi kiểm**; quan hệ Duy An → Văn Tổ **giữ lại** (đúng ý người dùng) và ghi rõ vào log.
- Ảnh chụp: form thêm mới có khối quan hệ (1440 + 390), danh sách sau khi thêm cha cho tổ (Đời 1 chỉ còn Duy An), sơ đồ cây gốc là Duy An, thanh chuyển dạng xem chỉ còn 3 nút.
- `curl` hoặc mở `/gia-pha/members?view=bubble` → hiện Danh sách, không lỗi console.
- Không sửa parent, không cài/gỡ package, không xoá file ngoài danh sách A1, không commit, không để dev server chạy nền.
- Ghi output thật vào EXECUTION_LOG từng phần; xong đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng.

## EXECUTION_LOG

### Phần A — Gỡ dạng Bong bóng
- **11 file đã xoá (đúng danh sách A1, không xoá thêm file nào khác):**
  1. `resources/scripts/giapha/src/components/BubbleMapTree.tsx`
  2. `resources/scripts/giapha/src/components/tree/BubbleTreeToolbar.tsx`
  3. `resources/scripts/giapha/src/hooks/useBubbleTreeRender.ts`
  4. `resources/scripts/giapha/src/utils/bubbleGraph.ts`
  5. `resources/scripts/giapha/src/utils/bubbleLayout.ts`
  6. `resources/scripts/giapha/src/utils/bubbleExport.ts`
  7. `resources/scripts/giapha/src/utils/bubbleTreeRenderer.ts`
  8. `resources/scripts/giapha/src/utils/bubbleGraph.test.ts`
  9. `resources/scripts/giapha/src/utils/bubbleLayout.test.ts`
  10. `resources/scripts/giapha/src/utils/bubbleExport.test.ts`
  11. `resources/scripts/giapha/src/types/d3-transition.d.ts`
- **File đã cập nhật:**
  - `src/utils/viewMode.ts` (`VIEW_MODES = ['list', 'tree', 'mindmap']`), `src/utils/viewMode.test.ts` (khẳng định `parseViewMode('bubble') === 'list'`).
  - `src/components/ViewToggle.tsx` (gỡ nút `bubble` & icon `Circle`, còn 3 nút `Danh sách` / `Sơ đồ cây` / `Mindmap`).
  - `src/components/MembersViews.tsx` (gỡ `dynamic(() => import('./BubbleMapTree'))` và nhánh render `bubble`).
  - `src/components/ExportButton.tsx`, `src/context/MemberListContext.tsx` (cập nhật comment).
  - `resources/scripts/giapha/tools/generate-messages.mjs` (thêm `excludedUpstreamKeys = new Set(['viewBubble', 'bubbleTreeLabel', 'bubbleNodeBorn'])`), đồng bộ lại `messages.ts`, `theme/languages/laca.pot`, `en_US.po`, `en_US.mo`, `laca-en_US-giapha.json`.
  - `resources/scripts/giapha/UPSTREAM.md` (ghi chú phần gỡ bong bóng + tự tính đời).
  - **Không** gỡ `d3-*` / `@types/d3-*` khỏi `package.json` (`DEPS_REMOVE_APPROVED: CHƯA`).
- **Kết quả grep (nguyên văn):**
  ```text
  $ grep -rn "from 'd3" resources/scripts/giapha/src || echo "(empty)"
  (empty)

  $ grep -rni "bubble" resources/scripts/giapha/src || echo "(empty)"
  resources/scripts/giapha/src/utils/viewMode.test.ts:12:  it('falls back to the list for bubble, missing or unknown values', () => {
  resources/scripts/giapha/src/utils/viewMode.test.ts:13:    expect(parseViewMode('bubble')).toBe('list')

  $ grep -inE "bong bóng|bubble" theme/languages/laca.pot || echo "(empty)"
  (empty)
  $ grep -inE "bong bóng|bubble" theme/languages/en_US.po || echo "(empty)"
  (empty)
  $ strings theme/languages/en_US.mo | grep -inE "bong bóng|bubble" || echo "(mo clean)"
  (mo clean)
  $ grep -inE "bong bóng|bubble" theme/languages/laca-en_US-giapha.json || echo "(json clean)"
  (json clean)
  $ grep -rn "d3-force\|d3-selection\|d3-transition\|d3-zoom\|d3-drag" dist/giapha/ || echo "(empty)"
  (empty)
  ```
- **Kích thước bundle trước / sau:**
  - Trước GP-05: `dist/giapha/app.js` = **478K**, `du -sh dist/giapha/` = **3.6M** (gồm chunk lazy `BubbleMapTree` + `d3-*`).
  - Sau GP-05: `dist/giapha/app.js` = **480K**, `du -sh dist/giapha/` = **3.7M**, 0 module `d3-*` trong `dist/giapha/`.
  - Lý do `app.js` tăng nhẹ 2K dù đã gỡ toàn bộ `BubbleMapTree` + `d3-*`: `BubbleMapTree` vốn đã được code-split thành async chunk riêng (nay đã mất hoàn toàn khỏi `dist/giapha/chunks/`), trong khi phần B & C thêm `MemberRelationshipsField` + `PersonSelector` vào `MemberForm` (được đóng gói trong 2 lazy chunks `187.*.js` / `198.*.js`) và thêm các key i18n + `syncGenerations` vào bundle chính.

### Phần B — Chọn quan hệ khi thêm thành viên
- Tạo `src/utils/memberForm/relationships.ts` (`DraftRelationshipRole`, `DraftRelationshipRow`, `expandDraftRelationships`, `findDuplicateTargetIds`, `toRelationshipCandidate`, `validateDraftRelationships`) ánh xạ:
  - `parent_of` ("Người này là Cha/Mẹ của X") → `direction = 'child'` (`personA = người mới`, `personB = X`).
  - `child_of` ("Người này là Con của X") → `direction = 'parent'` (`personA = X`, `personB = người mới`, giữ `biological_child`/`adopted_child`).
  - `spouse_of` ("Người này là Vợ/Chồng của X") → `direction = 'spouse'`.
- Tạo `src/components/member/MemberRelationshipsField.tsx`: tái dùng `PersonSelector` có sẵn (tìm theo tên, hiện năm sinh + đời), nhãn Cha/Mẹ & Vợ/Chồng theo giới tính đang chọn, dropdown `[Con ruột | Con nuôi]` trên cùng dòng khi chọn "Con", gợi ý `"Cũng là con của: ☐ [vợ/chồng]"` (mặc định chưa tích), nút `+ Thêm quan hệ` / xoá dòng, báo trùng người, cảnh báo mềm `"Thành viên này chưa nối với ai trong gia phả."` khi để trống.
- Cập nhật `src/components/MemberForm.tsx`, `src/utils/memberForm/types.ts`, `src/utils/memberForm/submit.ts`, `src/utils/memberForm/save.ts`:
  - Chỉ hiển thị khối quan hệ khi `!isEditing && persons.length > 0`.
  - Pre-validate toàn bộ dòng quan hệ bằng `validateDraftRelationships` + kiểm tra trùng trước khi gọi `POST /persons` (không tạo person mồ côi khi quan hệ sai); hiện cảnh báo `relationshipWarning` qua luồng `confirmation` + nút tiếp tục (`acceptWarnings`).
  - Nếu lỗi tạo quan hệ giữa chừng sau khi đã tạo person: giữ person, báo rõ lỗi từng dòng qua luồng `warning`/`createdPerson` để mở trang chi tiết nối tiếp.
  - Ở chế độ sửa (`isEditing`): hiển thị gợi ý + link `"Quản lý quan hệ"` trỏ tới `/dashboard/members/${id}#relationships` (thêm `id='relationships'` ở `src/context/MemberDetailContent.tsx`).
- Toàn bộ câu chữ mới đi qua `tools/generate-messages.mjs` (`localExtraVi`, domain `laca`) và đã chạy `sync-i18n.mjs` + `msgmerge`/`msgfmt`/`build-i18n-json.mjs`.

### Phần C — "Đời thứ" tự tính
- Tạo `src/utils/syncGenerations.ts`:
  - `computeGenerationUpdates(persons, relationships)` dùng `computeGenerations()` có sẵn, chỉ trả danh sách `{ id, generation }` cho người đổi đời (không đụng `birth_order` hay `is_in_law`).
  - `syncGenerations(persons, relationships)` gọi `applyGenerationUpdates()` khi danh sách diff khác rỗng.
  - `predictNewMemberGeneration(draftPersonId, draftGender, draftInLaw, draftCandidates, persons, relationships)` tính đời dự kiến trực tiếp trên form thêm mới.
- Đã gắn `syncGenerations()` vào mọi luồng đổi quan hệ / thành viên (kiểm grep `createRelationship|deleteRelationship|createRelationshipsBatch` không sót):
  1. `src/utils/memberForm/save.ts` (thêm thành viên kèm quan hệ)
  2. `src/components/relationship/AddRelationshipSection.tsx` (thêm quan hệ)
  3. `src/components/RelationshipManager.tsx` (xoá quan hệ)
  4. `src/components/relationship/QuickAddSpouseSection.tsx` (thêm nhanh vợ/chồng)
  5. `src/components/relationship/BulkAddChildrenSection.tsx` (thêm nhanh nhiều con)
  6. `src/app/actions/member.ts` (`deleteMemberProfile`)
  7. `src/app/actions/mergePersons.ts` (`mergePersons`)
  8. `src/app/actions/data.ts` (`importData`, `appendImportData`)
- Gỡ ô nhập tay `member-generation`, checkbox cập nhật đời con cháu, `hasGenerationChanged`, `updateDescendantGenerations`, `updateDescendantGenerationsAction`, `collectDescendants`, `buildDescendantGenerationUpdates` (`MemberGeneralFields.tsx`, `memberFormInit.ts`, `memberForm/dirty.ts`, `generationUpdates.ts`, `app/actions/member.ts`, cập nhật `memberFormInit.test.ts` & `dirty.test.ts`); thay bằng dòng chỉ đọc `"Đời thứ {n} · tự tính từ quan hệ"`.
- `src/utils/relationships/add.ts` (`autoUpdateTargetProperties`): bỏ tự điền `generation`, giữ nguyên `is_in_law`; trả `createdRelationship` để caller tính diff mới nhất không cần chờ `refresh()`.
- Giữ nguyên `LineageManager.tsx`.
- Tạo `src/utils/syncGenerations.test.ts` phủ đủ 5 ca yêu cầu + `predictNewMemberGeneration`.

### Phần D — Kiểm tra & bàn giao
- **Kiểm tra tĩnh, unit test, lint, build (nguyên văn):**
  - `tsc -p resources/scripts/giapha/tsconfig.json --noEmit` → exit 0 (0 errors).
  - `wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js`:
    ```text
    PASS resources/scripts/giapha/src/utils/syncGenerations.test.ts
    PASS resources/scripts/giapha/src/utils/viewMode.test.ts
    PASS resources/scripts/giapha/src/utils/memberFormInit.test.ts
    PASS resources/scripts/giapha/src/utils/memberForm/dirty.test.ts
    ...
    Test Suites: 56 passed, 56 total
    Tests:       912 passed, 912 total
    ```
  - `wp-scripts lint-js 'resources/scripts' 'block-gutenberg'` + `stylelint 'resources/styles/**/*.{css,scss}'` → `✖ 151 problems (0 errors, 151 warnings)` (exit 0).
  - Production build (`build:theme` + `build:blocks` + `build:giapha` + `critical`) → exit 0 (`webpack 5.112.2 compiled successfully`).
  - Không có thay đổi PHP trong GP-05; parent theme `lacadev-client` sạch (`git status --short` rỗng); `package.json` không đổi.
- **Kiểm tra trực tiếp trên site local (`http://giaphahagia.local`, đăng nhập `demo-quantri`):**
  1. **URL cũ `?view=bubble`:** mở `/gia-pha/members?view=bubble` → hiển thị Danh sách (`hasListContent: true`), không còn chữ `Bong bóng` (`hasBubbleWord: false`), thanh chuyển dạng xem chỉ còn 3 nút (`Danh sách`, `Sơ đồ cây`, `Mindmap`), **0 console error, 0 page error**.
  2. **Form thêm thành viên (`/gia-pha/members/new`):** không còn input `#member-generation`, hiện `"Đời thứ 1 · tự tính từ quan hệ"`, có khối `"Quan hệ trong gia phả"` và cảnh báo mềm `"Thành viên này chưa nối với ai trong gia phả."`; 0 tràn ngang trên cả 1440px (`scrollWidth: 1440`) và 390px (`scrollWidth: 390`).
  3. **Liên kết `Hà Duy An` là Cha của `Hà Văn Tổ` (GIỮ LẠI trong DB theo yêu cầu):**
     - Từ chi tiết `Hà Duy An` (`476f7261-341c-4019-991f-319c7c9bc450`), thêm quan hệ `Con` → `Hà Văn Tổ` → API gọi `POST 201 /wp-json/giapha/v1/relationships` tiếp theo tự động `POST 200 /wp-json/giapha/v1/persons/generations`.
     - **Bảng Đời trước / sau (truy vấn trực tiếp từ `wp_gp_persons`):**

       | Thành viên | `is_in_law` | Đời TRƯỚC | Đời SAU |
       | --- | --- | --- | --- |
       | Hà Duy An | 0 | 1 | **1** |
       | Hà Văn Tổ | 0 | 1 | **2** |
       | Nguyễn Thị Hiền | 1 | 1 | **2** |
       | Trần Thị Lành | 1 | 1 | **2** |
       | Hà Văn Trưởng | 0 | 2 | **3** |
       | Lê Thị Gấm | 1 | 2 | **3** |
       | Hà Bảo Châu (đời cuối) | 0 | 6 | **7** |
       | Hà Quang Phát (đời cuối) | 0 | 6 | **7** |

     - *Ghi chú dữ liệu seed:* bản ghi `Hà Quang Minh` (`de000000-0000-4000-8000-000000000045`) trong DB local không có cha mẹ hay vợ/chồng nào (thành phần rời), nên sau khi đồng bộ BFS toàn cục đã tự về Đời 1 đúng quy tắc "hai gia đình rời nhau → mỗi gốc bắt đầu từ 1". Trên sơ đồ cây, gốc hiển thị là **`Hà Duy An (1860)`** dẫn xuống `Hà Văn Tổ` → toàn bộ con cháu.
  4. **Thêm mới `"Hà Văn Test"` (Con của `Hà Văn Trưởng` + tích gợi ý đồng cha/mẹ `Lê Thị Gấm`) rồi xoá sạch:**
     - Gợi ý `"Cũng là con của: ☐ Lê Thị Gấm (1907)"` mặc định chưa tích (`wasCheckedBeforeClick: false`), tích chọn (`checkedAfterClick: true`).
     - Xem trước đời trên form tự cập nhật sang **`Đời thứ 4 · tự tính từ quan hệ`**.
     - Lưu thành công: `POST 201 /persons`, `POST 201 /relationships` × 2 (`Hà Văn Trưởng → Hà Văn Test` & `Lê Thị Gấm → Hà Văn Test`), DB ghi `Hà Văn Test | gen=4 | in_law=0`.
     - Xoá qua UI (xoá 2 quan hệ — sau khi xoá quan hệ thứ 2 `syncGenerations` tự chạy `POST 200 /persons/generations` — rồi bấm `Xoá hồ sơ`, 0 console error).
     - Kiểm tra DB sau cùng: `total_persons=46 | ha_van_test_remaining=0 | duy_an_rels=1` (**đã xoá sạch `Hà Văn Test`, giữ nguyên quan hệ `Hà Duy An → Hà Văn Tổ`**).
- **Ảnh chụp đã kiểm tra trực quan (trong thư mục scratch của hội thoại):**
  - `gp05-view-toggle-3btns-1440.png` — `/gia-pha/members?view=bubble` rơi về Danh sách, thanh chuyển dạng xem chỉ còn 3 nút.
  - `gp05-member-new-1440.png` — Form thêm mới 1440px (có khối Quan hệ trong gia phả, Đời thứ 1 chỉ đọc, cảnh báo chưa nối).
  - `gp05-member-new-390.png` — Form thêm mới 390px (responsive gọn, 0 tràn ngang).
  - `gp05-member-new-filled-1440.png` — Form thêm `"Hà Văn Test"` đã chọn `Con ruột của Hà Văn Trưởng` + tích `Cũng là con của: Lê Thị Gấm`, tự tính `Đời thứ 4 · tự tính từ quan hệ`.
  - `gp05-list-after-duyan-1440.png` — Danh sách sau khi nối `Hà Duy An → Hà Văn Tổ` (Đời 1 chỉ còn Duy An + thành phần rời, Văn Tổ & 2 vợ xuống Đời 2).
  - `gp05-tree-root-duyan-1440.png` — Sơ đồ cây với `Gốc hiển thị: Hà Duy An (1860)`.

### Lượt 1 — D1
- Đã chạy `yarn remove d3-drag d3-force d3-selection d3-transition d3-zoom @types/d3-drag @types/d3-force @types/d3-selection @types/d3-transition @types/d3-zoom` trong `lacadev-client-child` → `success Uninstalled packages. Done in 10.29s.` (không sửa code nào khác).
- **Diff `package.json` (đúng 10 dòng bị gỡ, không thay đổi gói khác):**
  ```diff
  @@ -55,11 +55,6 @@
       "concurrently": "^8.0.0",
       "cross-env": "^7.0.3",
       "css-loader": "^6.10.0",
  -    "d3-drag": "3.0.1",
  -    "d3-force": "3.0.1",
  -    "d3-selection": "3.0.1",
  -    "d3-transition": "3.0.2",
  -    "d3-zoom": "3.0.1",
       "dayjs": "1.11.23",
       "framer-motion": "14.14.0",
       "gsap": "^3.12.5",
  @@ -96,11 +91,6 @@
     },
     "devDependencies": {
       "@tailwindcss/postcss": "4.3.5",
  -    "@types/d3-drag": "3.0.7",
  -    "@types/d3-force": "3.0.10",
  -    "@types/d3-selection": "3.0.12",
  -    "@types/d3-transition": "3.0.9",
  -    "@types/d3-zoom": "3.0.9",
       "@types/papaparse": "5.5.2",
       "@types/react": "19.3.0",
       "@types/react-dom": "19.3.0",
  ```
- **Kiểm tra `yarn.lock` và grep (nguyên văn):**
  ```text
  $ grep -n "d3" package.json || echo "(empty)"
  (empty)

  $ grep -rn "d3-" resources/scripts/giapha/src || echo "(empty)"
  (empty)

  $ grep -n "d3-" yarn.lock || echo "(empty)"
  (empty)

  $ diff -u yarn.lock.before-d1 yarn.lock | grep -E '^\+[^+]' || echo "(none added)"
  (none added)
  ```
  - Không có gói `d3-*` nào còn lại trong `yarn.lock` (không có gói nào khác kéo theo `d3-*`), và `yarn.lock` không nâng cấp/thay đổi phiên bản bất kỳ gói nào khác (chỉ xoá 10 gói trực tiếp và các transitive dep `d3-*`/`@types/d3-*` của chúng: `@types/d3-color`, `@types/d3-interpolate`, `d3-color`, `d3-dispatch`, `d3-ease`, `d3-interpolate`, `d3-quadtree`, `d3-timer`).
- **Chạy lại kiểm tra sau D1:**
  - `typecheck:giapha` (`tsc -p resources/scripts/giapha/tsconfig.json --noEmit`): exit 0 (`TYPECHECK OK`).
  - `test:giapha` (`wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js`): `Test Suites: 56 passed, 56 total` · `Tests: 912 passed, 912 total` (3.34s).
  - `lint` (`lint:scripts` + `lint:styles`): 0 errors (`LINT OK`, exit 0).
  - `build` (`build:theme` + `build:blocks` + `build:giapha` + `critical`): exit 0 (`webpack 5.112.2 compiled successfully`, `app.js 480 KiB`).

## REVIEW_FEEDBACK

## FINAL_REPORT

**GP-05 — ĐẠT (review lượt 2, 2026-12-26).** Bản có feedback lượt 1: `/private/tmp/claude-501/s/086752764612/scratchpad/TASK_STATE.gp05-before-done.md` (thư mục tạm).

### Kết quả
- **A — Gỡ Bong bóng:** xoá 11 file (7 nguồn, 3 test, `types/d3-transition.d.ts`); thanh dạng xem còn Danh sách / Sơ đồ cây / Mindmap; `?view=bubble` rơi về Danh sách; câu chữ bong bóng đã ra khỏi .pot/.po/.mo/.json. D1: gỡ 10 gói `d3-*`/`@types/d3-*` khỏi `package.json` + 8 gói phụ thuộc kéo theo trong `yarn.lock`, không gói nào khác đổi phiên bản.
- **B — Quan hệ khi thêm mới:** khối "Quan hệ trong gia phả" trong form thêm mới (Cha/Mẹ · Con [ruột/nuôi] · Vợ/Chồng của …, nhiều dòng, gợi ý cha/mẹ còn lại, chặn trùng, kiểm tra trước khi tạo người, cảnh báo mềm khi chưa nối). Form sửa có link "Quản lý quan hệ".
- **C — Đời tự tính:** `utils/syncGenerations.ts` tính lại `generation` sau mọi thao tác đổi quan hệ/thành viên (thêm/xoá quan hệ, thêm nhanh vợ/chồng, thêm nhiều con, xoá, gộp, nhập dữ liệu), chỉ lưu người đổi; bỏ ô nhập tay; `birth_order` và `is_in_law` không đổi cách cũ.
- **Dữ liệu local:** đã nối Hà Duy An → cha của Hà Văn Tổ (giữ lại theo ý người dùng); đời tự dịch (Văn Tổ 1→2 … đời cuối 6→7); cây gốc Hà Duy An. Bản ghi trùng thử gộp Hà Quang Minh (…0045) về Đời 1 vì không có quan hệ — đúng.

### Reviewer tự kiểm
Lượt 1: typecheck exit 0 · 912/912 test · lint 0 lỗi · build exit 0 · đọc `syncGenerations.ts`, luồng xoá quan hệ và xoá thành viên. Lượt 2: `package.json`, `yarn.lock`, `src/` không còn `d3` · `node_modules` không còn `d3-*` · typecheck exit 0 · 912/912 test · lint 0 lỗi (151 cảnh báo) · build exit 0.

### Còn lại / cho người dùng
- `app.js` ~480–491K (tăng nhẹ do form quan hệ), chấp nhận.
- Các mục để ngỏ từ GP-02/GP-04 vẫn còn: xoá file thừa, rule nginx `uploads/giapha-private`, gỡ dữ liệu mẫu trước khi lên site thật, `noindex` cho `/lich-gio-chap/` nếu muốn, vá form đăng ký ở parent rồi bỏ bản vá child, commit.
