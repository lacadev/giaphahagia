# STATUS: DONE

ITERATION: 0

# TASK: GP-17b — Bấm ảnh đại diện để xem phóng to

## CURRENT_PLAN

Người dùng muốn: ở trang chi tiết thành viên, bấm vào ảnh đại diện tròn ở đầu trang thì mở to ra xem như ảnh mộ phần.

### Việc cần làm
1. `resources/scripts/giapha/src/context/memberDetail/MemberDetailCover.tsx`:
   - Khi có ảnh (`avatarUrl(person.avatar_url)` khác rỗng): bọc avatar trong `<button type="button">` (giữ nguyên khung tròn, viền, bông sen và kích thước hiện tại — không đổi bố cục), `aria-label` = `sprintf(__('Xem ảnh lớn của %s', 'laca'), person.full_name)` (kèm comment translators), `cursor: zoom-in`, có focus ring rõ (dùng kiểu focus đang dùng cho nút trong app).
   - Bấm → mở `components/media/PhotoLightbox.tsx` sẵn có với 1 ảnh: `photos=[{id: person.id, url, alt: person.full_name}]`, `title=person.full_name`. Một ảnh thì lightbox KHÔNG hiện nút trái/phải và bộ đếm "1/1" (nếu PhotoLightbox chưa xử lý trường hợp 1 ảnh thì sửa trong PhotoLightbox, có test).
   - Không có ảnh (chỉ chữ cái) → giữ nguyên như cũ, không bấm được.
2. Ảnh trong lightbox hiển thị trọn ảnh (`object-fit: contain`), không cắt tròn.
3. Không đụng PHP, không thêm package.

### Kiểm tra
- Jest: nếu sửa PhotoLightbox thì thêm test 1 ảnh không hiện điều hướng/bộ đếm.
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint`, `yarn build`, `yarn i18n:giapha` (xác nhận `messages.ts` không đổi bằng `git diff --exit-code`).
- Puppeteer 1440 + 390 trên trang chi tiết một người có ảnh đại diện (tạm gắn ảnh test rồi dọn về như cũ, không động vào dữ liệu thật): bấm avatar → lightbox mở; Esc đóng và focus quay về nút avatar; người không có ảnh thì không có nút. Lưu ảnh chụp `.ai-workflow/design/gp17b/avatar-lightbox-1440.png`, `avatar-lightbox-390.png`.

Xong: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### GP-17b — Bấm ảnh đại diện để xem phóng to
- **Đã sửa**:
  - `resources/scripts/giapha/src/context/MemberDetailContent.tsx` (avatar lớn thực tế trên trang chi tiết / modal chi tiết, cạnh vòng đồng vàng `PersonAvatarCircle size="lg"`): khi `avatarUrl(person.avatar_url)` có giá trị, bọc trong `<button type="button">` (`gp-focus`, `cursor-zoom-in`, `data-testid="member-avatar-zoom-btn"`, `aria-label={sprintf(__('Xem ảnh lớn của %s', 'laca'), fullPerson.full_name)}`). Bấm mở `PhotoLightbox` với 1 ảnh (`photos=[{ id: person.id, url, alt: fullPerson.full_name }]`, `title={fullPerson.full_name}`); đóng (Esc hoặc nút Đóng) trả focus về nút avatar. Người không có ảnh giữ nguyên không bấm được.
  - `resources/scripts/giapha/src/context/memberDetail/MemberDetailCover.tsx`: áp dụng đồng bộ cùng hành vi (bọc khung tròn trong `<button type="button">` có `gp-focus`, `cursor-zoom-in`, `aria-label` khi có ảnh, mở `PhotoLightbox` 1 ảnh và trả focus khi đóng; giữ nguyên `<div>` khi không có ảnh).
  - `resources/scripts/giapha/styles/app.css`: thêm quy tắc ngoài layer `button.cursor-zoom-in { cursor: zoom-in; }` ngay sau `button, a, select { cursor: pointer; }` vì quy tắc ngoài layer trước đó đè utility `.cursor-zoom-in` của Tailwind.
  - `resources/scripts/giapha/src/components/media/PhotoLightbox.tsx`: đã xử lý sẵn `total > 1` (1 ảnh không hiện bộ đếm `"1/1"` và không hiện nút trái/phải, ảnh dùng `object-contain` không cắt tròn).
  - Tạo mới unit test `resources/scripts/giapha/src/components/media/PhotoLightbox.test.tsx`: kiểm chứng 1 ảnh ẩn bộ đếm và nút trái/phải + `object-contain` không `rounded-full`; 2+ ảnh hiện `1/2` và nút trái/phải.
  - Không đụng PHP, không thêm package, không ghi thay đổi vào DB thật.

- **Kết quả kiểm tra (verbatim)**:
  - **`yarn i18n:giapha` + `messages.ts` check**:
```text
{"keys":1341,"pluralPairs":15,"upstreamPoEntries":1323,"giaphaPotEntries":2374,...}
[2/2] Updating theme/languages/laca.pot
git diff --exit-code -- resources/scripts/giapha/src/lib/i18n/messages.ts -> exit 0 (MESSAGES_TS_UNCHANGED=OK)
```
  - **`yarn typecheck:giapha` + `yarn test:giapha` + `yarn lint` + `yarn build`** (toàn chuỗi exit 0):
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit -> Done in 8.04s
$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
  Test Suites: 76 passed, 76 total (gồm PhotoLightbox.test.tsx mới)
  Tests:       1050 passed, 1050 total
$ run-s -cl lint:scripts lint:styles
  [lint:scripts] 0 errors (306 pre-existing warnings)
  [lint:styles ] 0 errors
$ yarn build (build:theme + build:blocks + build:giapha + critical.js) -> Done in 47.92s (exit 0)
```
  - **Puppeteer E2E 1440 + 390** (`scratch/gp17b-e2e.mjs`, chỉ đọc trên thành viên có ảnh sẵn `Hà Quang Hồng` và thành viên chưa có ảnh `Nguyễn Thị Thùy Hương`, không sửa DB):
```text
[1440] avatar button: {"tagName":"BUTTON","ariaLabel":"Xem ảnh lớn của Hà Quang Hồng","cursor":"zoom-in","rect":"88.0x88.0"}
[1440] lightbox: {"open":true,"title":"Hà Quang Hồng","hasCounter":false,"hasPrev":false,"hasNext":false,"natural":"512x512","objectFit":"contain","borderRadius":"12px"}
[1440] after Esc focused: member-avatar-zoom-btn
[1440] without-avatar (Nguyễn Thị Thùy Hương) zoomBtnCount: 0
[390] avatar button: {"tagName":"BUTTON","ariaLabel":"Xem ảnh lớn của Hà Quang Hồng","cursor":"zoom-in","rect":"88.0x88.0"}
[390] lightbox: {"open":true,"title":"Hà Quang Hồng","hasCounter":false,"hasPrev":false,"hasNext":false,"natural":"512x512","objectFit":"contain","borderRadius":"12px"}
[390] after Esc focused: member-avatar-zoom-btn
[390] without-avatar (Nguyễn Thị Thùy Hương) zoomBtnCount: 0
CONSOLE_ERRORS: 0 []
```
  - **Ảnh chụp đã lưu & kiểm tra trực quan**:
    - `.ai-workflow/design/gp17b/avatar-lightbox-1440.png`
    - `.ai-workflow/design/gp17b/avatar-lightbox-390.png`

## REVIEW_FEEDBACK

## FINAL_REPORT

Review (Claude): GP-17b ĐẠT 100%.
- Trang chi tiết (MemberDetailContent) và khung cover (MemberDetailCover): có ảnh thì avatar là nút zoom-in có aria-label, bấm mở PhotoLightbox 1 ảnh (không bộ đếm, không nút trái/phải, object-contain), Esc đóng và focus trả về nút; không ảnh thì giữ nguyên.
- Thêm PhotoLightbox.test.tsx. Claude tự chạy lại: typecheck OK, 76 suites / 1050 tests; đã xem ảnh chụp 390.
