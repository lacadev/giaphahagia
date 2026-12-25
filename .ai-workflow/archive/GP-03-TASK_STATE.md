# STATUS: DONE

ITERATION: 1

TASK: GP-03 — Xem nhanh thông tin khi hover + chế độ "Xưng hô" ngay trên cây gia phả (child theme `lacadev-client-child`)

> Task trước: GP-01 → `archive/GP-01-TASK_STATE.md`, GP-02 → `archive/GP-02-TASK_STATE.md` (cả hai DONE).

## YÊU CẦU (từ người dùng, 2026-12-25)
> khi hover vào người nào thì có thể hiển thị popup xem nhanh thông tin cá nhân của người đó được
> và cách xưng hô cũng cho thể hiển bên cây gia phả được.
> ví dụ: khi tôi hover vào Lê Thị Gấm thì hiển thị popup thông tin kèm button cách xưng hô, khi chọn button đó thì sẽ cho phép click vào người khác để hiển thị cách xưng hô giữa Gấm với người khác và ngược lại (có thể xem nhiều người, khi click vào A thì hiển thị xưng hô với A, khi click vào B thì ở A tắt rồi hiển thị xưng hô với B) rồi click tắt xưng hô thì sẽ click vào chi tiết thông tin cá nhân được

## CURRENT_PLAN

### 0. Hiện trạng (Claude đã kiểm tra)
- Thẻ người trên **Sơ đồ cây**: `components/FamilyNodeCard.tsx`. Không truyền `onClickCard`/`onClickName` thì cả thẻ là `<button>` gọi `setMemberModalId(person.id)` → mở `components/modal/MemberDetailModal.tsx`. Thẻ vợ/chồng (ghép ngang hoặc ở nhánh riêng U2) dùng cùng component.
- Thẻ trên **Mindmap**: `components/MindmapNode.tsx` (`NodeCard`, `SpouseChips`), cũng gọi `ctx.setMemberModalId`.
- State dùng chung giữa các chế độ xem: `context/MemberListContext.tsx` + `context/memberListViewContext.ts` (`memberModalId`, `view`, `rootId`…).
- Tính xưng hô: `computeKinship(personA, personB, persons, relationships)` (`utils/kinshipHelpers.ts` → `utils/kinship/resolve.ts`) trả `KinshipResult` (`aCallsB`, `bCallsA`, `description`, `hasAmbiguousTerm`…); trang tra cứu còn áp `withCustomTerms(computed, settings.kinship_terms)` — **phải dùng đúng cùng cách** để kết quả trên cây khớp trang `/dashboard/kinship`.
- Dữ liệu `Person` trong snapshot: thành viên thường không có `phone_number`/`occupation`/`current_residence` (chỉ admin gia phả có). Popup chỉ hiện những gì snapshot đang có — **không gọi thêm API**, không làm lộ trường riêng tư.
- Canvas cây có pan/zoom (`usePanZoom`, CSS `transform: scale`), có xuất PNG/PDF (`EXPORT_IGNORE_PROPS` để loại phần tử khỏi ảnh xuất).

### 1. Nguyên tắc
- Chỉ sửa trong `lacadev-client-child` (chủ yếu `resources/scripts/giapha/src/`). Không sửa parent, không xoá file, **không cài package mới** (popup tự làm bằng React + `createPortal`, không thêm floating-ui/radix…), không commit, không để dev server chạy nền.
- Mọi câu chữ mới: thêm khoá vào `localExtraVi` trong `tools/generate-messages.mjs` → `yarn i18n:giapha` (msgid tiếng Việt, domain `laca`). Câu có biến dùng tham số của `t()` kèm translators comment.
- Ghi file đã sửa vào `UPSTREAM.md`.
- Dùng class/token sẵn có của vui (`vui-card`, `vui-btn`, `text-ink-muted`, `border-line`, `bg-raised`, `text-primary`…), không hardcode màu.
- Phạm vi: **Sơ đồ cây + Mindmap**. Danh sách và Bong bóng không đổi.

### 2. Phần A — Popup xem nhanh (hover card)

**Component mới** `components/tree/PersonQuickCard.tsx` + hook `hooks/useHoverCard.ts`.

Hành vi:
- **Thiết bị có chuột** (`matchMedia('(hover: hover) and (pointer: fine)')`):
  - Rê chuột vào thẻ người **350 ms** → mở popup; rời thẻ **200 ms** mà không vào popup → đóng. Rê từ thẻ sang popup không bị đóng (popup giữ mở khi chuột ở trên nó).
  - Bấm vào thẻ vẫn mở modal chi tiết như cũ (không đổi).
  - **Bàn phím**: Tab tới thẻ (focus-visible) → mở popup sau 350 ms; `Esc` đóng; Tab đi tiếp thì đóng. Nút trong popup với tới được bằng Tab ngay sau thẻ (popup render qua portal nên dùng `aria-describedby`/`aria-controls` + quản lý focus: phím `ArrowDown` hoặc `Tab` từ thẻ chuyển focus vào popup khi đang mở).
- **Màn hình cảm ứng** (không có hover): **không** mở popup khi chạm; chạm thẻ mở modal như cũ. Nút "Xưng hô" trên cảm ứng nằm trong modal chi tiết (xem C3).
- Chỉ một popup mở tại một thời điểm. Đóng khi: pan/kéo canvas, zoom, cuộn, đổi chế độ xem, mở modal, vào chế độ Xưng hô.
- Định vị: `createPortal` vào `document.body`, `position: fixed`, tính từ `getBoundingClientRect()` của thẻ; ưu tiên hiện **bên phải** thẻ, thiếu chỗ thì bên trái, rồi phía dưới; luôn giữ trong viewport (lề 8 px). Rộng ~280 px. `z-index` trên canvas nhưng dưới modal. Có `role="dialog"` không modal (hoặc `role="tooltip"` nếu không có nút — ở đây có nút nên dùng non-modal dialog, `aria-label` = tên người).
- Không render popup khi đang xuất file (portal nằm ngoài vùng xuất nên mặc nhiên không bị chụp — xác nhận trong log).

Nội dung popup (chỉ hiện dòng có dữ liệu):
1. Avatar (dùng lại `PersonAvatar`/`DefaultAvatar`), **họ tên**, tên khác (`other_names`), nhãn "Đã mất" nếu `is_deceased`.
2. Năm sinh – năm mất (định dạng ngày như `MemberDetailModal` đang dùng; ngày giỗ âm lịch nếu có).
3. Đời thứ (`generation`), con thứ (`birth_order`), "Dâu/Rể" nếu `is_in_law`.
4. Cha – Mẹ, Vợ/Chồng (tên, kèm nhãn "Vợ cả"… nếu có note), số con. Lấy từ adjacency đã có (`buildAdjacencyLists`) — truyền qua context, **không duyệt lại toàn bộ `relationships` mỗi lần hover**.
5. Ghi chú (`note`) cắt 2 dòng (`line-clamp-2`).
6. Trường riêng tư (SĐT, nghề nghiệp, nơi ở) **chỉ khi snapshot có** (tức admin) — không thêm request.
7. Hàng nút: **"Xưng hô"** (icon `GitMerge`, `vui-btn` primary) → vào chế độ Xưng hô với người này làm gốc (Phần B); **"Chi tiết"** → mở modal như bấm thẻ.

### 3. Phần B — Chế độ "Xưng hô" trên cây

**State** thêm vào `MemberListContext`: `kinshipAnchorId: string | null`, `kinshipTargetId: string | null`, cùng `startKinship(id)`, `pickKinshipTarget(id)`, `stopKinship()`. Tính kết quả bằng `useMemo` (`computeKinship` + `withCustomTerms`) chỉ khi cặp đổi.

Luồng:
1. Bấm "Xưng hô" trong popup (hoặc trong modal, C3) → `kinshipAnchorId = A`, `kinshipTargetId = null`, đóng popup/modal.
2. **Thanh trạng thái** cố định ở đầu vùng cây (dưới toolbar, `sticky`, `role="status"` `aria-live="polite"`):
   - Chưa chọn B: "Đang xem cách xưng hô với **{A}**. Bấm vào một người trên cây." + nút **"Tắt xưng hô"** (icon `X`).
   - Đã chọn B: hai dòng kết quả **"{A} gọi {B} là: {aCallsB}"** và **"{B} gọi {A} là: {bCallsA}"** + mô tả quan hệ ngắn (`description`, như trang tra cứu) + link **"Xem giải thích"** → `/dashboard/kinship?p1={A}&p2={B}` + nút "Tắt xưng hô". Nếu `hasAmbiguousTerm` thì thêm chú thích nhỏ như trang tra cứu. `computeKinship` trả `null` → "Chưa xác định được quan hệ giữa hai người trong dữ liệu hiện có."
3. **Trong chế độ này, bấm thẻ bất kỳ = chọn B** (không mở modal): `kinshipTargetId = id`. Bấm người khác → thay B mới, B cũ tự bỏ (chỉ một B tại một thời điểm). Bấm lại chính A → không đổi gì (giữ thông báo). Bấm lại chính B → bỏ chọn B.
4. **Đánh dấu trên cây:**
   - Thẻ A: viền `ring-2 ring-primary` + nhãn nhỏ "Gốc" phía trên tên.
   - Thẻ B: viền `ring-2 ring-accent`/token tương đương + **chip danh xưng** ngay dưới tên: "{A ngắn} gọi: {aCallsB}" (tên ngắn = phần tên cuối, như `SpouseChips` đang làm). Chip nằm trong DOM của thẻ (đi theo pan/zoom), có `EXPORT_IGNORE_PROPS`.
   - Các thẻ khác giữ nguyên; con trỏ là `cursor-crosshair` hoặc `cursor-pointer` kèm `title` "Bấm để xem xưng hô với {A}".
   - `aria-pressed` trên thẻ B; `aria-label` thẻ trong chế độ: "{tên} — xem xưng hô với {A}".
5. **Thoát chế độ:** nút "Tắt xưng hô", phím `Esc` (khi không có modal mở), đổi chế độ xem sang Danh sách/Bong bóng, đổi người gốc hiển thị (`rootId`) thì **giữ** chế độ (A/B vẫn hợp lệ nếu còn trong snapshot; nếu A bị xoá khỏi snapshot → tự tắt). Thoát xong, bấm thẻ lại mở modal chi tiết như cũ.
6. Khi đang ở chế độ Xưng hô: **tắt popup hover** (tránh rối); nhánh bị thu gọn vẫn thu/mở bình thường bằng nút +/-, nút +/- không bị hiểu là chọn B (`stopPropagation` đã có — xác nhận).
7. Mindmap: cùng hành vi (thanh trạng thái, chọn B bằng bấm `NodeCard`/`SpouseChips`, đánh dấu A/B, chip danh xưng). Chuyển qua lại Sơ đồ cây ↔ Mindmap giữ nguyên A/B.

### 4. Phần C — Nối với chỗ đã có
1. `FamilyNodeCard.tsx`: thêm prop/handler thống nhất — một hàm `onActivate(person.id)` lấy từ context quyết định mở modal hay chọn B; gắn handler hover/focus cho popup. Giữ nguyên `onClickCard`/`onClickName` cho chỗ khác đang dùng (không phá API cũ).
2. `MindmapNode.tsx`: dùng cùng hàm `onActivate` + hook hover card.
3. `MemberDetailModal.tsx`: nút "Xem cách xưng hô" hiện có (U3) — **khi modal được mở từ Sơ đồ cây/Mindmap** thì đổi hành vi thành vào chế độ Xưng hô trên cây (đóng modal, A = người đó); mở từ nơi khác (trang danh sách, trang chi tiết) thì giữ link tới `/dashboard/kinship?p1=`. Đây là lối vào cho màn hình cảm ứng.
4. Toolbar: nút "Xưng hô" (U3) giữ nguyên dẫn tới trang tra cứu.
5. Bộ lọc "Hiển thị" (ẩn dâu/rể…) làm A hoặc B biến khỏi cây → giữ chế độ và kết quả trên thanh trạng thái, chỉ mất đánh dấu trên thẻ.

### 5. Hiệu năng
- Popup: một instance duy nhất cấp canvas (không mỗi thẻ một popup); thẻ chỉ gắn handler nhẹ, gửi `personId` + element lên hook. Không làm `FamilyNodeCard` (đang `memo`) render lại toàn cây khi hover: trạng thái hover/kinship để ở store nhỏ có `useSyncExternalStore` theo `personId` (giống `treeCollapseStore`), hoặc context tách riêng — **mở/đóng popup hay chọn B không được re-render mọi thẻ**. Ghi trong log cách đã làm và đo bằng React Profiler (hoặc đếm render) cho cây 45 người: số thẻ render lại khi chọn B ≤ 4 (A, B cũ, B mới, thanh trạng thái).
- Thông tin cha/mẹ/vợ/con cho popup: map tra cứu dựng một lần theo `relationships` (useMemo), O(1) khi hover.

### 6. Test bắt buộc
- `utils/` hàm thuần mới (vd `utils/personQuickInfo.ts`: dựng dữ liệu popup từ person + adjacency; `utils/hoverCardPosition.ts`: tính vị trí trong viewport) + test vitest:
  - Quick info: người có 2 vợ (nhãn Vợ cả/Vợ hai), người thiếu năm sinh, dâu (`is_in_law`), người đã mất có giỗ âm, member thường không có trường riêng tư.
  - Vị trí: đủ chỗ bên phải → phải; sát mép phải → trái; hẹp cả hai bên (màn 390) → dưới; luôn trong viewport.
- Test reducer/store chế độ Xưng hô: start → pick B → pick C (B bỏ) → pick A (không đổi) → pick C lần nữa (bỏ chọn) → stop; A biến khỏi snapshot → tự tắt.
- Kiểm thử tay bằng Chrome headless, chụp vào log (1440 và 390):
  1. Hover Lê Thị Gấm → popup đủ thông tin + 2 nút.
  2. Bấm "Xưng hô" → thanh trạng thái "Đang xem cách xưng hô với Lê Thị Gấm…", thẻ Gấm có viền + "Gốc".
  3. Bấm Hà Văn Bình → hai dòng xưng hô + chip trên thẻ Bình. Ghi lại chữ thật.
  4. Bấm Hà Thị Mai → chip chuyển từ Bình sang Mai, kết quả đổi. Ghi lại chữ thật.
  5. "Tắt xưng hô" → bấm Mai mở modal chi tiết.
  6. Esc thoát chế độ; bàn phím: Tab tới thẻ mở popup, Tab vào nút "Xưng hô", Enter.
  7. Mindmap: lặp bước 2–4.
  8. 390px (cảm ứng giả lập): chạm thẻ mở modal (không popup); nút "Xem cách xưng hô" trong modal vào chế độ trên cây.
  9. Xuất PNG khi đang ở chế độ: ảnh không có chip/thanh trạng thái/popup.
- So khớp: kết quả xưng hô trên cây cho cặp (Gấm, Bình) và (Gấm, Mai) **giống hệt** trang `/dashboard/kinship?p1=&p2=`.

### 7. Lệnh kiểm tra (ghi output thật vào EXECUTION_LOG)
`yarn i18n:giapha` · `yarn typecheck:giapha` · `yarn test:giapha` · `yarn lint` (0 lỗi) · `yarn build` (exit 0) · `php -l` nếu có sửa PHP · `git -C ../lacadev-client status --short` (parent không đổi) · grep không có câu chữ ghi cứng mới trong TSX đã sửa.

### 8. Ngoài phạm vi
- Xem xưng hô với nhiều người cùng lúc (nhiều chip một lúc) — người dùng chọn kiểu một B tại một thời điểm.
- Danh sách, Bong bóng, trang công khai.
- Lưu chế độ Xưng hô lên URL (có thể làm sau).

### 9. Rủi ro
- Re-render cả cây khi hover/chọn → giật với cây lớn: bắt buộc mục 5.
- Popup portal lệch vị trí khi canvas đang scale: tính theo `getBoundingClientRect()` (đã gồm transform) và đóng popup khi pan/zoom.
- Xung đột click: trong chế độ Xưng hô, nút +/- và nút trong popup không được kích hoạt chọn B.

### 10. Quy trình
Làm A → B → C trong một lượt. Ghi EXECUTION_LOG theo từng phần (file đã sửa, output lệnh, ảnh chụp, chữ xưng hô thật). Xong (hoặc bị chặn) thì đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng lại.

## EXECUTION_LOG

### Phần A — Popup xem nhanh (Hover Card)
- **File tạo mới / cập nhật:**
  - `resources/scripts/giapha/tools/generate-messages.mjs`: thêm 18 khóa i18n tiếng Việt vào `localExtraVi` (`quickCard*`, `kinshipMode*`), chạy `yarn i18n:giapha` sinh `src/lib/i18n/messages.ts` và cập nhật `theme/languages/laca.pot`.
  - `resources/scripts/giapha/src/utils/treeHelpers.ts`: mở rộng `AdjacencyLists` thêm `parentsByPersonId` (dựng một lần trong `buildAdjacencyLists`, sắp Cha trước Mẹ, tra cứu O(1)).
  - `resources/scripts/giapha/src/utils/personQuickInfo.ts` (+ `personQuickInfo.test.ts`): hàm thuần `buildPersonQuickInfo(person, adj, t)` tổng hợp đầy đủ thông tin từ snapshot + adjacency O(1), không gọi API; chỉ đưa `privateInfo` khi snapshot có sẵn (admin).
  - `resources/scripts/giapha/src/utils/hoverCardPosition.ts` (+ `hoverCardPosition.test.ts`): hàm thuần `computeHoverCardPosition(anchorRect, cardSize, viewport)` ưu tiên phải → trái → dưới/trên, luôn kẹp trong viewport lề 8 px.
  - `resources/scripts/giapha/src/hooks/useHoverCard.ts`: external store `createHoverCardController()` với độ trễ mở 350 ms, đóng 200 ms; chỉ mở trên chuột `(hover: hover) and (pointer: fine)` (không mở khi chạm cảm ứng); hỗ trợ bàn phím (`:focus-visible` mở sau 350 ms, `Tab`/`ArrowDown` đi vào nút trong popup, `Esc` đóng trả focus).
  - `resources/scripts/giapha/src/components/tree/PersonQuickCard.tsx`: duy nhất 1 portal `createPortal(..., document.body)`, `position: fixed`, `w-[280px]`, `z-40`, `role="dialog"`, `aria-modal="false"`, `aria-label` = tên người, gắn `EXPORT_IGNORE_PROPS`, tự đóng khi cuộn/resize/pan/zoom/mở modal/vào chế độ Xưng hô.

### Phần B — Chế độ "Xưng hô" ngay trên Sơ đồ cây & Mindmap
- **File tạo mới / cập nhật:**
  - `resources/scripts/giapha/src/utils/kinshipModeStore.ts` (+ `kinshipModeStore.test.ts`): external store `createKinshipModeStore()` với `start`, `pickTarget` (chọn B mới thay B cũ, bấm lại A giữ nguyên, bấm lại B bỏ chọn), `stop`, `reconcile(validIds)` (tự tắt khi A biến khỏi snapshot) và selector nguyên thuỷ theo `personId` (`getCardRole`, `getAnchorName`, `getTargetChip`).
  - `resources/scripts/giapha/src/components/tree/TreeKinshipBar.tsx`: thanh trạng thái `sticky top-16 z-25`, `role="status"`, `aria-live="polite"`, gắn `EXPORT_IGNORE_PROPS`; dùng chung `computeKinship` + `withCustomTerms(computed, settings.kinship_terms)` (có cache 1 cặp trong resolver) khớp 100% trang `/dashboard/kinship`, kèm link `"Xem giải thích"` → `/dashboard/kinship?p1={A}&p2={B}` và nút `"Tắt xưng hô"`.

### Phần C — Tích hợp vào Sơ đồ cây, Mindmap, Modal & Context
- **File cập nhật:**
  - `resources/scripts/giapha/src/context/memberListViewContext.ts`, `MemberListContext.tsx`, `useMemberListView.ts`: bổ sung `kinshipStore`, `hoverCard`, `startKinship`, `pickKinshipTarget`, `stopKinship`, `activatePerson` (toàn bộ callback ổn định); phím `Esc` đóng popup hover hoặc thoát chế độ Xưng hô (khi không có `<dialog open>`); giữ chế độ Xưng hô khi chuyển Cây ↔ Mindmap hoặc đổi `rootId`, tự tắt khi chuyển sang Danh sách / Bong bóng.
  - `resources/scripts/giapha/src/components/FamilyNodeCard.tsx`: dùng `useSyncExternalStore` theo `person.id` (chỉ hiển thị `ring-2 ring-primary` + nhãn `"Gốc"` trên A, `ring-2 ring-accent` + chip `"{A ngắn} gọi: {aCallsB}"` xuống dòng gọn trên B, đều gắn `EXPORT_IGNORE_PROPS`; `cursor-crosshair`, `aria-pressed`, `aria-label`, `title` trong chế độ Xưng hô; giữ nguyên `onClickCard`/`onClickName`).
  - `resources/scripts/giapha/src/components/FamilyTree.tsx` & `MindmapTree.tsx`: đóng popup hover khi pan/kéo, zoom hoặc cuộn canvas.
  - `resources/scripts/giapha/src/components/MindmapNode.tsx`: gắn cùng hành vi hover + chế độ Xưng hô cho cả `NodeCard` và `SpouseChipButton`.
  - `resources/scripts/giapha/src/components/modal/MemberDetailModal.tsx`: nút `"Xem cách xưng hô"` khi mở từ Cây/Mindmap gọi `startKinship(person.id)` (đóng modal, vào chế độ Xưng hô trên cây — lối vào chính cho cảm ứng); khi mở từ Danh sách/Bong bóng giữ nguyên link `/dashboard/kinship?p1={id}`.
  - `resources/scripts/giapha/src/components/MembersViews.tsx`: dựng `sharedAdj` một lần bằng `useMemo`, gọi `kinshipStore.reconcile`, gắn `<TreeKinshipBar />` ngay trên `<main>` (không bị `overflow-auto` chặn `sticky`) và 1 instance `<PersonQuickCard />`.
  - `resources/scripts/giapha/UPSTREAM.md`: cập nhật đầy đủ các file sửa/thêm mới của GP-03.

### Hiệu năng (mục 5)
- **Kiến trúc tránh re-render toàn cây:**
  - `hoverCard` là external store độc lập; các thẻ không subscribe store này nên mở/đóng popup hover tạo **0 re-render** trên toàn bộ 45 thẻ.
  - `kinshipStore` trả selector nguyên thuỷ (`getCardRole(id)` → `'idle' | 'anchor' | 'target' | 'selectable'`, `getAnchorName()`, `getTargetChip(id)` → chuỗi chỉ cho đúng B, `null` cho 44 thẻ còn lại).
- **Đo thực tế trên cây 45 người (Chrome Headless `MutationObserver` trên `#export-container` khi chuyển B từ Hà Văn Bình → Hà Thị Mai):**
  - `mutatedCardCount = 2` (`["de000000-0000-4000-8000-000000000011", "de000000-0000-4000-8000-000000000005"]` — chỉ đúng thẻ Bình cũ và thẻ Mai mới) + 1 thanh trạng thái `TreeKinshipBar` = **3 phần tử** (đạt tiêu chí ≤ 4).

### Kết quả kiểm tra lệnh bắt buộc (mục 7)
- `yarn i18n:giapha`: `[1/2] generate-messages.mjs` (`keys: 1255`, `giaphaPotEntries: 1239`) + `[2/2] Updating theme/languages/laca.pot` — exit 0.
- `yarn typecheck:giapha`: exit 0 (0 lỗi).
- `yarn test:giapha`: `Test Suites: 56 passed, 56 total | Tests: 921 passed, 921 total` (3.783 s; gồm 3 bộ test mới `hoverCardPosition.test.ts`, `personQuickInfo.test.ts`, `kinshipModeStore.test.ts`).
- `yarn lint`: exit 0 (`lint:scripts` 0 error / 160 warnings có sẵn từ upstream; `lint:styles` 0 error).
- `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `critical` — `critical-home.css 30.5 KB`, `critical-page.css 26.2 KB`, `critical-single.css 27.2 KB`).
- `git -C ../lacadev-client status --short -- .`: `0` (parent theme không thay đổi).
- Grep chuỗi tiếng Việt ghi cứng trong các file TSX mới/sửa GP-03: 0 chuỗi UI (chỉ 1 comment JSX ở `PersonQuickCard.tsx`). (Không sửa file PHP nào.)

### Kiểm định Chrome Headless (9 kịch bản mục 6 + đối chiếu `/dashboard/kinship`)
Kịch bản `scratch/gp03-e2e-verify.mjs` chạy **0 thất bại, 0 lỗi console, 0 pageerror, 0 HTTP ≥ 400**:
1. **Hover Lê Thị Gấm (1440px):** popup mở sau 350 ms, giữ mở khi rê chuột sang popup, nằm gọn trong viewport (`inViewport=true`), đủ thông tin (`Lê Thị Gấm | Đời thứ 2 | Dâu | Đã mất | 16/05/1907 – 28/10/1980 | Giỗ âm: 20 tháng 9 năm Canh Thân (1980) | Vợ / Chồng: Hà Văn Trưởng | 3 con | Vợ cụ Hà Văn Trưởng. [Dữ liệu mẫu]`) + 2 nút `"Xưng hô"`, `"Chi tiết"`.
2. **Bấm `"Xưng hô"`:** popup đóng; thanh trạng thái ghim dưới header hiện `"Đang xem cách xưng hô với Lê Thị Gấm. Bấm vào một người trên cây."`; thẻ Gấm có viền `ring-primary` + nhãn `"Gốc"`.
3. **Bấm Hà Văn Bình:**
   - Thanh trạng thái: `"Quan hệ Trực hệ (Tổ tiên chung: Lê Thị Gấm) | Lê Thị Gấm gọi Hà Văn Bình là: Con | Hà Văn Bình gọi Lê Thị Gấm là: Mẹ | Xem giải thích | Tắt xưng hô"`
   - Chip trên thẻ Bình: `"Gấm gọi: Con"` (`aria-pressed="true"`).
4. **Bấm Hà Thị Mai:**
   - Thanh trạng thái: `"Thông qua hôn nhân của Hà Văn Trưởng | Lê Thị Gấm gọi Hà Thị Mai là: Em chồng | Hà Thị Mai gọi Lê Thị Gấm là: Chị dâu | Xem giải thích | Tắt xưng hô"`
   - Chip chuyển từ Bình sang Mai: `"Gấm gọi: Em chồng"` (Bình sạch chip, `mutatedCardCount = 2`).
5. **Bấm `"Tắt xưng hô"`:** thanh trạng thái biến mất; bấm Hà Thị Mai mở `MemberDetailModal` chi tiết.
6. **Bàn phím:** `Tab` tới thẻ Gấm → popup mở → `Tab` vào nút `"Xưng hô"` → `Enter` vào chế độ Xưng hô → `Esc` thoát chế độ.
7. **Mindmap:** chuyển Cây → Mindmap giữ nguyên A = Lê Thị Gấm (`Gốc`), B = Hà Thị Mai (`Gấm gọi: Em chồng`) và thanh trạng thái.
8. **390px (cảm ứng giả lập `hasTouch: true`, `hover: none`):** chạm thẻ Gấm không mở hover popup, mở `MemberDetailModal` có nút `"Xem cách xưng hô"` → bấm đóng modal và vào chế độ Xưng hô trên cây (`overflow=false`).
9. **Xuất PNG khi đang ở chế độ Xưng hô:** `gp03-09-export-in-kinship-mode.png` (631.584 bytes) — đã xác nhận bằng mắt và `data-export-ignore`: ảnh xuất không dính chip, nhãn `"Gốc"`, thanh trạng thái hay popup.
- **Đối chiếu `/dashboard/kinship?p1=&p2=`:**
  - `(Lê Thị Gấm, Hà Văn Bình)`: `Quan hệ Trực hệ (Tổ tiên chung: Lê Thị Gấm)` / `Con` / `Mẹ` → **khớp 100%** (`exactMatch: true`).
  - `(Lê Thị Gấm, Hà Thị Mai)`: `Thông qua hôn nhân của Hà Văn Trưởng` / `Em chồng` / `Chị dâu` → **khớp 100%** (`exactMatch: true`).
- **7 ảnh chụp lưu tại `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/gp03-screenshots/`:**
  - `gp03-01-hover-gam-1440.png`
  - `gp03-02-kinship-anchor-gam-1440.png`
  - `gp03-03-kinship-gam-binh-1440.png`
  - `gp03-04-kinship-gam-mai-1440.png`
  - `gp03-07-mindmap-kinship-1440.png`
  - `gp03-08-touch-390-kinship.png`
  - `gp03-09-export-in-kinship-mode.png`

### Lượt 2 — Hotfix X1 (tắt thanh quản trị WordPress trên `/gia-pha/*`)
- **File đã sửa (chỉ trong `lacadev-client-child`, không sửa parent):**
  - `app/src/GiaPha/Bootstrap.php`: đăng ký sớm trong `boot()` `add_filter('show_admin_bar', [AppRoute::class, 'filterShowAdminBar'], PHP_INT_MAX);`.
  - `app/src/GiaPha/Frontend/AppRoute.php`: thêm `filterShowAdminBar($show): bool` trả `false` khi `self::isAppRequest()`, giữ nguyên `(bool) $show` ở mọi trang khác (công khai / wp-admin); giữ `show_admin_bar(false)` cũ kèm chú thích phòng hờ. (`UPSTREAM.md` chỉ theo dõi mã JS/TS của SPA nên không cần cập nhật.)
- **Kết quả kiểm tra bắt buộc:**
  - `php -l app/src/GiaPha/Bootstrap.php`: `No syntax errors detected in app/src/GiaPha/Bootstrap.php`
  - `php -l app/src/GiaPha/Frontend/AppRoute.php`: `No syntax errors detected in app/src/GiaPha/Frontend/AppRoute.php`
  - `git -C ../lacadev-client status --short -- .`: `PARENT_CHANGES=0`
  - Kiểm định bằng tài khoản **administrator WordPress** tạm (`x1-test-wpadmin`, đã xoá sạch sau khi chạy `ID=183`) và `demo-thanhvien` qua `scratch/x1-admin-bar-verify.mjs` (`Failures (0): []`):
    ```text
    Admin trên /gia-pha/, /gia-pha/members?view=tree, /gia-pha/members/de000000-0000-4000-8000-000000000001 (cả 3 URL HTTP 200):
      grep id="wpadminbar"           : false
      grep class="...admin-bar..."   : false
      grep admin-bar-inline-css/css  : false
      DOM #wpadminbar                : false
      DOM html.marginTop             : "0px"
      DOM html/body has admin-bar    : false / false
      DOM admin-bar <style>/<link>   : false

    Admin trên trang công khai / và /gioi-thieu/ (cả 2 URL HTTP 200):
      grep id="wpadminbar"           : true
      DOM #wpadminbar                : true
      DOM body has admin-bar         : true
      DOM html.marginTop             : "32px"

    demo-thanhvien trên /gia-pha/ (HTTP 200):
      grep id="wpadminbar"           : false
      DOM #wpadminbar                : false
      DOM html.marginTop             : "0px"
    ```
  - Ảnh chụp cuối trang `/gia-pha/members/de000000-0000-4000-8000-000000000001` ở 1440px khi đăng nhập administrator WordPress (đã xác nhận bằng mắt: footer app là phần tử cuối cùng, không còn HTML thanh quản trị bên dưới):
    `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/x1-admin-member-bottom-1440.png`

## REVIEW_FEEDBACK

## FINAL_REPORT

**GP-03 — ĐẠT (review lượt 1, 2026-12-25; hotfix X1 đạt ở lượt 2).**

### Hotfix X1 — thanh quản trị WordPress hiện vỡ dưới app
- Nguyên nhân: `show_admin_bar(false)` gọi ở `template_redirect` 10, sau `_wp_admin_bar_init` (priority 0), và bị filter `__return_true` của parent (`ThemeSettings::hideAdminBar`) ghi đè.
- Sửa (child): `Bootstrap` thêm `add_filter('show_admin_bar', [AppRoute::class, 'filterShowAdminBar'], PHP_INT_MAX)`; `AppRoute::filterShowAdminBar()` trả `false` chỉ khi là request app.
- Reviewer tự kiểm bằng cookie đăng nhập của admin `lacadev` (curl): 3 trang `/gia-pha/...` không có `id="wpadminbar"` và CSS admin-bar; `/` và `/gioi-thieu/` vẫn có thanh quản trị. User test tạm `ID=183` đã được xoá. `php -l` 2 file sạch.

### Kết quả
- **Popup xem nhanh** (Sơ đồ cây + Mindmap, thiết bị có chuột): rê 350 ms mở, rời 200 ms đóng, giữ mở khi rê sang popup; một portal duy nhất, tự canh trong viewport; mở/đóng bằng bàn phím, Esc. Nội dung lấy từ snapshot + adjacency dựng một lần (không gọi API); SĐT/nghề nghiệp/nơi ở chỉ hiện khi snapshot có (admin gia phả). Nút "Xưng hô" và "Chi tiết".
- **Chế độ Xưng hô trên cây:** A có viền + nhãn "Gốc"; bấm người khác = chọn B (thay B cũ, bấm lại B bỏ chọn, bấm A không đổi); thanh trạng thái ghim đầu vùng cây hiện hai chiều xưng hô + mô tả quan hệ + "Xem giải thích" + "Tắt xưng hô"; chip "{A} gọi: …" trên thẻ B. Esc/nút Tắt thoát; sau đó bấm thẻ lại mở chi tiết. Giữ A/B khi chuyển Cây ↔ Mindmap; tự tắt khi sang Danh sách/Bong bóng hoặc A biến khỏi dữ liệu.
- **Cảm ứng:** không popup; nút "Xem cách xưng hô" trong modal (mở từ cây/mindmap) bật chế độ trên cây.
- Kết quả trên cây khớp trang `/dashboard/kinship` (cùng `computeKinship` + `withCustomTerms`): Gấm↔Bình "Con/Mẹ", Gấm↔Mai "Em chồng/Chị dâu".
- Đổi B chỉ vẽ lại 2 thẻ + thanh trạng thái; ảnh xuất PNG không dính popup/chip/thanh.

### Reviewer tự kiểm
`yarn typecheck:giapha` exit 0 · `yarn test:giapha` 56 suite / 921 test · `yarn lint` 0 lỗi (160 cảnh báo có sẵn từ upstream) · `yarn build` exit 0 · parent theme không đổi · đã xem ảnh hover Gấm và chế độ Gấm→Mai, đọc `kinshipModeStore.ts`, `useHoverCard.ts`, `PersonQuickCard.tsx`, `TreeKinshipBar.tsx`, `MembersViews.tsx`.

### Ghi nhận, không chặn (làm khi tiện)
- `TreeKinshipBar.tsx` gọi `kinshipStore.setResolver(...)` bên trong `useMemo` (tác dụng phụ trong render) và không phát thông báo sau khi đổi resolver: nếu dữ liệu/danh xưng tuỳ chỉnh đổi trong lúc đang ở chế độ Xưng hô, chip trên thẻ B có thể giữ chữ cũ tới lần chọn sau. Nên chuyển sang `useLayoutEffect` và cho store `emit()` khi đổi resolver.
- Thanh trạng thái ghim đè lên phần trên của cây khi cuộn (thiết kế sticky, chấp nhận được).
- Các mục còn lại từ GP-02 (file người dùng tự xoá, rule nginx, gỡ dữ liệu mẫu trước khi lên site thật, chưa commit) vẫn còn — xem `archive/GP-02-TASK_STATE.md`.
