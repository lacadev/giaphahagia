# STATUS: DONE

ITERATION: 0
TASK: GP-18 — Khối "Hình ảnh dòng họ" trên trang chủ: 1 ảnh bìa + số ảnh còn lại ở góc

## CURRENT_PLAN

### Bối cảnh
Block `lacadev/gp-gallery-teaser` (child theme, `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/`) đang ghép 4 ảnh/album + ô "+N". Người dùng thấy rối, nhất là ở điện thoại (mỗi album chiếm gần cả màn hình). Yêu cầu: mỗi album chỉ hiện **1 ảnh đại diện**, **ở góc ảnh hiện số ảnh còn lại** trong album.

Dữ liệu đã sẵn: `GalleryAlbumRepository::formatAlbumForApi()` đã đưa ảnh bìa (`cover_id`) lên đầu `images[]`, nên `images[0]` chính là ảnh bìa. KHÔNG sửa repository/REST.

Chỉ sửa 2 file: `render.php`, `style.scss` của block này (+ file ngôn ngữ ở bước i18n). Không đổi `block.json` (giữ nguyên attribute để không làm hỏng block đã lưu trong post_content).

### 1. `render.php`
- Thay toàn bộ khối `.gp-teaser-collage` bằng 1 khung ảnh:
  ```php
  $cover    = $imgs[0] ?? null;
  $restCnt  = max(0, $imgCount - 1);
  ```
  ```html
  <div class="gp-gallery-teaser__media">
    <img src="{thumb_url ?: image_url của $cover}" alt="{title ảnh ?: title album}" loading="lazy" decoding="async">
    <!-- chỉ khi $restCnt > 0 -->
    <span class="gp-gallery-teaser__count">
      <svg aria-hidden="true" ...icon ảnh chồng nhau 16px, stroke currentColor...></svg>
      <span aria-hidden="true">+{$restCnt}</span>
      <span class="screen-reader-text">{sprintf(_n('Còn %d ảnh nữa', 'Còn %d ảnh nữa', $restCnt, 'laca'), $restCnt)}</span>
    </span>
  </div>
  ```
  - Có comment `/* translators: %d: số ảnh còn lại trong album */` ngay trước `_n()`.
  - Album không có ảnh nào (`$cover === null`) → khung `__media` vẫn giữ tỉ lệ, nền `$bgDeep`, ở giữa icon ảnh + chữ `esc_html__('Chưa có ảnh', 'laca')` màu `$mutedColor`. Không có badge.
  - Escape: `esc_url()` cho src, `esc_attr()` cho alt, `esc_html()` cho số.
- Dòng meta dưới tiêu đề giữ nguyên (danh mục · ngày · "N ảnh" tổng) — badge là "còn lại", meta là "tổng", không trùng nghĩa.
- Xoá các biến không còn dùng (`$shown`, `$shownCnt`, `$extraCnt`, `$layoutCls`). Cập nhật docblock đầu file (bỏ câu "lưới ghép 4 ảnh + +N", ghi "1 ảnh bìa + số ảnh còn lại ở góc").

### 2. `style.scss`
- Xoá toàn bộ khối `.gp-teaser-collage` (chỉ block này dùng — đã grep).
- `&__media`: `position: relative; aspect-ratio: 4 / 3; overflow: hidden; background: $bgDeep;` img `width/height 100%; object-fit: cover; display: block`. Trạng thái rỗng: flex column căn giữa, gap `rem(6)`, `font-size: rem(13)`, `color: $mutedColor`.
- `&__count` (badge góc **dưới-phải**): `position: absolute; right: rem(10); bottom: rem(10); display: inline-flex; align-items: center; gap: rem(4); padding: rem(4) rem(10); border-radius: 999px; background: rgba(15, 11, 8, 0.72); color: #fff; font-family: $subFont; font-weight: $bold; font-size: rem(14); line-height: 1.2;` (rgba + #fff là màu lớp phủ trên ảnh, giữ như rule `__more` cũ). Tương phản chữ trắng trên nền 0.72 ≥ 4.5:1.
- Lưới:
  - PC: giữ 3 cột, gap `rem(20)`.
  - Tablet (`maxWidth($md)`): 2 cột như cũ.
  - Mobile (`maxWidth($sm)`): **cuộn ngang, chạm-vuốt**: `display: grid; grid-auto-flow: column; grid-auto-columns: 78%; grid-template-columns: none; overflow-x: auto; scroll-snap-type: x mandatory; gap: rem(12); padding-bottom: rem(4); overscroll-behavior-x: contain;` mỗi `__card` `scroll-snap-align: start`. Thẻ thứ 2 ló ra ~20% để người xem biết vuốt được. Ẩn thanh cuộn (`scrollbar-width: none` + `::-webkit-scrollbar { display: none; }`).
  - Riêng khi chỉ có **1 album** ở mobile: thẻ full width (dùng `:only-child` → `grid-auto-columns: 100%` qua `&__grid:has(> :only-child)` hoặc thêm class `gp-gallery-teaser__grid--single` từ PHP khi `count($albums) === 1` — chọn class PHP, không dùng `:has`).
- Hover giữ như cũ (đổi viền + màu tiêu đề), không thêm bóng/scale (flat).
- Focus: thẻ là `<a>` → thêm `&:focus-visible { outline: 2px solid $primaryColor; outline-offset: 2px; }`.

### 3. Editor
`edit.js` dùng `ServerSideRender` nên tự ăn theo render.php — không cần sửa. Kiểm tra trong editor trang chủ khối vẫn hiện đúng.

### 4. i18n
Chuỗi mới: "Còn %d ảnh nữa" (`_n`), "Chưa có ảnh" (nếu chưa có trong pot). Chạy `yarn i18n:giapha` trong child theme để cập nhật `theme/languages/laca.pot`; thêm bản dịch vào `en_US.po` ("%d more photo" / "%d more photos", "No photos yet"), build `.mo`. Không commit `*.po~`.

### 5. Kiểm tra bắt buộc (chạy trong child theme)
- `php -l` render.php.
- `yarn build` + `yarn lint` (0 error).
- Puppeteer/ảnh chụp trang chủ http://giaphahagia.local ở **1440** và **390**: ảnh bìa đúng là ảnh bìa album, badge "+N" ở góc dưới-phải đúng số (album 13 ảnh → +12, 2 ảnh → +1, 70 ảnh → +69), album 1 ảnh không có badge, mobile vuốt ngang được và không làm trang cuộn ngang (`document.documentElement.scrollWidth <= innerWidth`). Lưu ảnh vào `.ai-workflow/design/gp18/`.
- Ghi kết quả vào `## EXECUTION_LOG`, đổi dòng 1 thành `# STATUS: READY_FOR_REVIEW`, dừng lại. Không commit (reviewer commit + push sau khi DONE).

## EXECUTION_LOG

### GP-18 — Khối "Hình ảnh dòng họ" trên trang chủ: 1 ảnh bìa + số ảnh còn lại ở góc
- **Đã sửa**:
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php`:
    - Bỏ hoàn toàn khối `.gp-teaser-collage` và các biến cũ (`$shown`, `$shownCnt`, `$extraCnt`, `$layoutCls`); cập nhật docblock đầu file.
    - Thêm class `gp-gallery-teaser__grid--single` trên `.gp-gallery-teaser__grid` khi `count($albums) === 1`.
    - Hiển thị 1 ảnh bìa (`$cover = $imgs[0] ?? null`, `thumb_url ?: image_url`, `alt = title ảnh ?: title album`) trong `.gp-gallery-teaser__media`; khi `$restCnt = max(0, $imgCount - 1) > 0` hiện badge `.gp-gallery-teaser__count` với icon SVG ảnh chồng nhau 16px + `+$restCnt` + `.screen-reader-text` dùng `_n('Còn %d ảnh nữa', 'Còn %d ảnh nữa', $restCnt, 'laca')` (kèm comment translators).
    - Khi album không có ảnh (`$cover === null`), hiện khung `.gp-gallery-teaser__media--empty` giữ tỉ lệ 4/3 với icon ảnh + `esc_html__('Chưa có ảnh', 'laca')`, không hiện badge.
    - Giữ nguyên dòng meta dưới tiêu đề và `block.json` không thay đổi.
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/style.scss`:
    - Xoá toàn bộ `.gp-teaser-collage`.
    - Thêm `&__media` (`aspect-ratio: 4 / 3`, `object-fit: cover`, `&--empty`) và `&__count` (góc dưới-phải `right: rem(10); bottom: rem(10)`, nền `rgba(15, 11, 8, 0.72)`, chữ `#fff`).
    - Lưới mobile (`maxWidth($sm)`): cuộn ngang chạm-vuốt (`grid-auto-flow: column`, `grid-auto-columns: 78%`, `scroll-snap-type: x mandatory`, `overscroll-behavior-x: contain`, ẩn scrollbar, `scroll-snap-align: start` trên `&__card`); riêng `&--single` dùng `grid-auto-columns: 100%`.
    - Giữ hover phẳng như cũ; thêm `&:focus-visible { outline: 2px solid $primaryColor; outline-offset: 2px; }` trên `&__card`.
  - **i18n**:
    - Chạy `yarn i18n:giapha` cập nhật `theme/languages/laca.pot` (có `Còn %d ảnh nữa` dạng số ít/nhiều và `Chưa có ảnh`; `git diff --exit-code -- resources/scripts/giapha/src/lib/i18n/messages.ts` exit 0).
    - Bổ sung bản dịch vào `theme/languages/en_US.po` (`"%d more photo"` / `"%d more photos"`, `"No photos yet"`) và biên dịch `theme/languages/en_US.mo` qua `wp i18n make-mo`.

- **Kết quả kiểm tra (verbatim)**:
  - **`php -l`**:
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php
```
  - **`yarn i18n:giapha` + `yarn lint` + `yarn build`** (trong `lacadev-client-child`, cài lại `node_modules` theo `yarn.lock` có sẵn bằng `yarn install --frozen-lockfile`, toàn chuỗi exit 0):
```text
yarn i18n:giapha -> Done in 3.93s (laca.pot có "Còn %d ảnh nữa" & "Chưa có ảnh"; messages.ts không đổi)
wp i18n make-mo en_US.po en_US.mo -> Success: Created 1 file.
[lint:scripts] ✖ 306 problems (0 errors, 306 warnings)
[lint:styles ] 0 errors
yarn build (build:theme + build:blocks + build:giapha + critical.js) -> Done in 89.51s (exit 0)
```
  - **Puppeteer trang chủ `http://giaphahagia.local` tại 1440 & 390 + kiểm tra Editor ServerSideRender**:
    - Dữ liệu thật hiện tại (1 album `Giáp năm chú 9 (Sử)`, 16 ảnh → `+15`):
```text
[single-1440] hasSingleClass=true, hasOldCollage=0, docScrollW=1440<=1440, imgLoaded=true, badgeVisible="+15", badgeSr="Còn 15 ảnh nữa"
[single-390]  hasSingleClass=true, hasOldCollage=0, docScrollW=390<=390, cardW=358 === gridWidth=358 (full width), badgeVisible="+15"
SINGLE_CONSOLE_ERRORS: 0 []
```
    - Kiểm tra nhiều album (tạm chèn 4 album test 13/2/1/70 ảnh với `cover_id` chỉ định rồi dọn sạch về baseline):
```text
SERVER_CHECKS: {"hasPlus69":true,"noOldCollage":true,"editorStatus":200,"editorHasMedia":true,"editorHasPlus12":true,"editorNoOldCollage":true}
[multi-1440] 3 cột (cardW=357.3, top=330.8), đúng cover_id cho cả 3 album, badge góc dưới-phải (10px): 13 ảnh -> "+12" ("Còn 12 ảnh nữa"), 2 ảnh -> "+1" ("Còn 1 ảnh nữa"), 1 ảnh -> null (không badge); docScrollW=1440<=1440
[multi-390]  cuộn ngang hoạt động (overflowX="auto", gridClientW=358, gridScrollW=862, afterScrollLeft=291), cardW=279.2 (~78% grid, thẻ 2 ló ra ~20%), trang không cuộn ngang (docScrollW=390<=390); đúng cover_id và badge "+12", "+1", null
MULTI_CONSOLE_ERRORS: 0 []
CLEANUP DB: albums=1, gallery_items=16, persons=84, rels=133
```
  - **Ảnh chụp đã lưu & kiểm tra trực quan trong `.ai-workflow/design/gp18/`**:
    - `home-single-1440.png`, `home-single-390.png`
    - `home-multi-1440.png`, `home-multi-390.png`

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-18 DONE (lượt 0, không cần sửa).
- render.php: mỗi album 1 ảnh bìa (images[0] = cover_id), badge "+N" (N = tổng − 1) góc dưới-phải, có screen-reader-text `_n('Còn %d ảnh nữa')`; album không ảnh → khung "Chưa có ảnh"; class `--single` khi chỉ 1 album. Escape đầy đủ.
- style.scss: bỏ `.gp-teaser-collage`; PC 3 cột, tablet 2 cột, mobile cuộn ngang scroll-snap 78% (1 album → 100%), không làm trang cuộn ngang; focus-visible cho thẻ.
- i18n: pot cập nhật, en_US.po/.mo thêm 2 câu; .mo so sánh với HEAD: 1341 → 1343 câu, không mất câu nào.
- Reviewer kiểm: diff render.php/style.scss, ảnh gp18/home-multi-1440 & home-multi-390 đúng (+12, +1, album 1 ảnh không badge, thẻ 2 ló ra ở mobile). Kết quả php -l / lint / build lấy theo EXECUTION_LOG.
