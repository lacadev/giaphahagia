# STATUS: DONE

ITERATION: 0

TASK: GP-15 — Trang "In gia phả" với 6 mẫu sách (A–F), xuất PDF bằng chức năng in của trình duyệt

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
"Bản in gia phả. Xuất PDF theo dạng sách … để in đóng quyển, đặt ở nhà thờ họ và gửi mỗi chi một cuốn. hãy tạo 1 mẫu xuất PDF đẹp, nhìn trang nghiêm và đầy đủ thông tin" → reviewer vẽ wireframe 5 phương án; người dùng bổ sung "thêm mẫu theo kiểu danh sách để đọc dễ hiểu … cho nhiều mẫu chọn khi in pdf, như vậy ai ưng in thì lên web in theo mẫu sẵn" → mẫu F; người dùng chốt: **làm tất cả 6 mẫu**.
Đã chốt ở cổng 1: khổ A4 dọc; bìa màu, ruột hai màu đỏ son + đen, in đen trắng vẫn rõ; người còn sống in đủ ngày sinh nhưng KHÔNG in SĐT / nghề nghiệp / nơi ở / email; in được cả họ hoặc từng chi; số mục dạng "XII.3"; đủ các phần bìa, lời nói đầu, phả đồ, phả ký, lịch giỗ, mộ phần, chỉ mục.

## NGUỒN THIẾT KẾ
- Wireframe: `.ai-workflow/design/gp15/pha-ky-in.html` (`?v=a|b|c|d|e|f`, `&mau=mau|xam`, `&trang=tat-ca|...`) + ảnh trong `.ai-workflow/design/gp15/screens/`.

## NGUYÊN TẮC
- Chỉ sửa child theme (`resources/scripts/giapha/src` + `resources/scripts/giapha/styles`). Không sửa parent, không cài package, không xoá file.
- Mọi câu chữ qua `__()` / `sprintf()` / `_n()` domain `laca`, msgid tiếng Việt, có `/* translators: */` khi có biến. Chuỗi trong CSS `content:` sinh từ `__()` trong React.
- Dùng biến màu/font sẵn có trong `giapha/styles/app.css`, chỉ thêm 3 biến màu riêng cho bìa (`--gp-print-cover-gold: #c9a25a`, `--gp-print-cover-title: #e9c77f`, `--gp-print-cover-ink: #f4e6c4`).
- Không in dữ liệu riêng tư (`phone_number`, `occupation`, `current_residence`, `email`, `address`).

## CURRENT_PLAN
- **P1**: Route `/dashboard/lineage/print`, tách hook `useBookScope()` dùng chung với `LineageBookPage`, thay `PrintButton` trên `LineageBookView` bằng link "In gia phả / Lưu PDF", thêm mục trên `dashboardLinks.ts` và thẻ trên `DashboardHomePage`; giới hạn `@media print` cũ trong `app.css` về `.lineage-book`.
- **P2**: Mở rộng `utils/lineageBook.ts` (`LineageBookPerson`, `toRoman`, `bookRef`, `orderLabel`, `childrenBySpouse`, lọc chỉ giữ trường được phép qua `pickBookPerson`, tuỳ chọn `excludeInLawsAsEntries`) và tạo `utils/printBook.ts` (`buildChartForest`, `buildFamilyGroups`, `buildDeathCalendar`, `buildGraveList`, `buildNameIndex`, `buildCoverMeta`, `escapeCssString`, các formatter ngày/giờ/giỗ/an táng).
- **P3**: Trang `pages/LineagePrintPage.tsx` với thanh chọn 6 mẫu A–F (radio cards, 2 cột < 768px), chọn chi (`PersonSelector`), switch "In màu" ↔ "Đen trắng", checkbox 6 phần in kèm (tự ẩn Lời nói đầu/Mộ phần khi rỗng), ô quê gốc (max 80 ký tự, lưu `localStorage`), nút "In / Lưu PDF" đặt `document.title` và gọi `window.print()`, đồng bộ URL query (`?mau=&in=&chi=&an=`) bằng `history.replaceState`, xem trước 210mm tự thu nhỏ bằng CSS `zoom` + `ResizeObserver`.
- **P4**: Bộ component `components/lineage/print/` (`PrintBook`, `PrintCover`, `PrintPreface`, `PrintChart`, `PrintOpener`, `PrintEntries` A/B/C/D/E/F, `PrintDeathCalendar`, `PrintGraves`, `PrintNameIndex`, `LotusIcon`).
- **P5**: `styles/print-book.css` scoped dưới `.gp-print` (named pages `gp-cover`, `gp-opener`, `gp-intro`, `gp-chart`, `gp-pk`, `gp-gio`, `gp-mo`, `gp-idx`, lề gáy `:left`/`:right`, `@top-left`/`@top-right`/`@bottom-center` qua `<style>` động sinh từ i18n, chế độ đen trắng `[data-in='den']`, không cắt mục ngang trang).
- **P6**: Unit tests (`utils/printBook.test.tsx`, gồm test riêng tư cho cả 6 mẫu), `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint`, `yarn build`, xuất PDF thật cho cả 6 mẫu × (màu, đen trắng) × (cả họ, 1 chi) vào `.ai-workflow/data/gp15/`, kiểm tra xem trước 1280px & 375px.

## EXECUTION_LOG

### Danh sách file đã tạo mới / chỉnh sửa (chỉ trong `lacadev-client-child`)
**Chỉnh sửa:**
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/utils/lineageBook.ts`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/pages/LineageBookPage.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/LineageBookView.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/dashboardLinks.ts`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/pages/DashboardHomePage.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/router/Router.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/lib/i18n/messages.ts`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/index.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/styles/app.css`

**Tạo mới:**
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/hooks/useBookScope.ts`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/utils/printBook.ts`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/utils/printBook.test.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/pages/LineagePrintPage.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/LotusIcon.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintCover.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintPreface.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintChart.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintOpener.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintEntries.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintDeathCalendar.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintGraves.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintNameIndex.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/lineage/print/PrintBook.tsx`
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/styles/print-book.css`

### Output kiểm tra tự động (`yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint`, `yarn build`)
```text
$ yarn typecheck:giapha
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 6.86s.

$ yarn test:giapha
$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
PASS resources/scripts/giapha/src/utils/printBook.test.tsx
PASS resources/scripts/giapha/src/utils/lineageBook.test.ts
...
Test Suites: 69 passed, 69 total
Tests:       987 passed, 987 total
Snapshots:   0 total

$ yarn lint
(0 errors — exit 0)

$ yarn build
- build:theme: OK
- build:blocks: OK
- build:giapha: OK (app.css 365 KiB gồm print-book.css 22.1 KiB, app.js 512 KiB, app.asset.php 93 B)
- critical.js: ✅ critical-home.css (37.0 KB), critical-page.css (29.0 KB), critical-single.css (27.4 KB)
✨  Done in 47.50s.

FINAL_EXIT_CODES: typecheck=0 test=0 lint=0 build=0
```

### Kiểm tra xem trước (1280px & 375px) và xuất 24 PDF thật (`.ai-workflow/data/gp15/`)
- Trình duyệt: `Chrome/159.0.8154.113` (Puppeteer sẵn có trong `node_modules`, `page.pdf({ preferCSSPageSize: true, printBackground: true })`), `consoleErrors: []`.
- Dữ liệu local: 84 người, 131 quan hệ; chi thử nghiệm: `Hà Văn Hanh` (đời XII, 66 con cháu).
- Xem trước **1280×900** (`.ai-workflow/data/gp15/preview-1280.png`): `clientWidth=1280, scrollWidth=1280, overflow=false, stageWidth=794`, thanh chọn mẫu 6 thẻ + hàng tuỳ chọn không chồng lấn.
- Xem trước **375×812** (`.ai-workflow/data/gp15/preview-375.png`): `clientWidth=375, scrollWidth=375, overflow=false, stageZoom=0.442, stageRenderedWidth=351`, lưới 2 cột chọn mẫu gọn gàng.
- Lỗi phát hiện và đã sửa trong quá trình soi PDF thật:
  1. Chromium dùng chiều rộng 210mm của trang bìa (`@page gp-cover { margin: 0 }`) làm chiều rộng layout cho các trang ruột (`168mm`) khiến mép phải bị cắt → cố định `.gp-print .gp-sheet { width: 168mm !important }` và `.gp-print .gp-sheet--cover { width: 210mm !important }` trong `@media print`. Đã xuất lại toàn bộ 24 PDF và xác nhận trang ruột vừa khít 168mm, không còn cắt mép.
  2. `PersonSelector` có mặc định `sm:w-72` tràn nhẹ sang ô Quê gốc trên thanh 1280px → truyền `className='w-full'`, đã hết chồng lấn.
  3. Trang mở chương đầu tiên (`chapterNumber === 1`) không còn ghi "con cháu của các ông bà đời X" khi không có đời X trong sách.

#### Bảng số trang PDF (24 file trong `.ai-workflow/data/gp15/`, gitignored)
| Phạm vi | Màu | Mẫu A | Mẫu B | Mẫu C | Mẫu D | Mẫu E | Mẫu F |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cả họ (84 người) | Màu (`mau`) | 33 | 37 | 12 | 25 | 33 | 14 |
| Cả họ (84 người) | Đen trắng (`den`) | 33 | 37 | 12 | 25 | 33 | 14 |
| Chi Hà Văn Hanh | Màu (`mau`) | 31 | 35 | 12 | 23 | 31 | 14 |
| Chi Hà Văn Hanh | Đen trắng (`den`) | 31 | 35 | 12 | 23 | 31 | 14 |

#### Xác nhận trực quan trên các trang PDF đã mở kiểm tra
- **Bìa (trang 1, cả màu và đen trắng)**: phủ trọn A4 210×297mm, không có lề trắng, không có đầu trang hay số trang; bản đen trắng nền trắng, chữ đen, viền và trống đồng xám.
- **Nội dung (trang 2 trở đi)**: có đủ đầu trang (`HÀ TỘC GIA PHẢ` bên trái, tên phần bên phải) và số trang căn giữa ở chân trang; trang mở chương (A, B, D, E) sạch, không đầu trang/số trang.
- **Phả đồ**: chia thành 2 bảng (Đời XI–XV và Đời XV–XVII, nhắc lại tên đời XV), tự lặp hàng tiêu đề đời khi sang trang.
- **Mộ phần**: dữ liệu local hiện chưa có mộ nào nên tự ẩn cả checkbox lẫn phần Mộ phần, không sinh trang trống.
- **Chỉ mục tên**: 2 cột, tách rõ `D` và `Đ`, chỉ in số mục (`XII.3`), không in số trang.
- **Không có trang trống**, không có mục nào bị cắt ngang giữa hai trang.
- Toàn bộ PDF/ảnh chứa dữ liệu thật chỉ lưu trong `.ai-workflow/data/gp15/` (đã gitignore), không đặt trong `design/`, chưa commit.

## REVIEW_FEEDBACK

## FINAL_REPORT
GP-15 DONE (reviewer 28/12/2026). Đã commit + push: `bad24af` feat(giapha): add printable family book page with six templates.
- Kiểm lại: typecheck 0, test 69 suites / 987 tests pass, lint 0 lỗi (269 cảnh báo cũ). Code in chỉ đọc `LineageBookPerson` qua `pickBookPerson`, không đọc SĐT/nghề/nơi ở/email. Không còn console.log.
- Soi trang thật trên local: thanh chọn 6 mẫu + phạm vi + quê gốc + phần in kèm + công tắc màu đúng plan; bìa, mẫu F (nhóm "Con của … và vợ cả/vợ kế …") đúng wireframe. 24 PDF thật của Antigravity: 12–37 trang tuỳ mẫu.
- Việc nhỏ dời sang GP-14 (mục G trong `archive/GP-14-PLAN-chua-lam.md`): nhãn nhóm của người đời đầu / trưởng chi; dung lượng PDF mẫu A/D/E (~8,5 MB).
