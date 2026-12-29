# STATUS: DONE

ITERATION: 0
TASK: GP-18b — Album trang chủ: ảnh vuông, PC 3–4 cột, mobile 2 cột + số album theo PC/tablet/mobile + sửa lỗi CSS block không làm mới cache

## CURRENT_PLAN

### Bối cảnh
GP-18 (DONE, chưa commit) đổi khối `lacadev/gp-gallery-teaser` thành 1 ảnh bìa + badge "+N". Trên production, người dùng chụp màn hình thấy **markup mới nhưng CSS cũ**: ảnh cao thấp theo tỉ lệ gốc, badge "+12" nằm dưới ảnh thay vì đè lên góc ảnh, thẻ cao bằng nhau nên để trống nhiều.

**Nguyên nhân (reviewer đã xác minh):** parent `lacadev-client/theme/setup/gutenberg-blocks.php` dòng ~866–874 đăng ký `build/style-index.css` của block child với `?ver=$asset['version']`, mà version này lấy từ `build/index.asset.php`, tức là **hash của JS**. Lần này chỉ đổi SCSS, JS không đổi, nên `?ver=b834e488a53dc60a4360` giữ nguyên. LiteSpeed và trình duyệt tiếp tục phát CSS cũ dù đã upload file mới.

Người dùng muốn thêm:
- ảnh **vuông** (hoặc chữ nhật đều nhau, chọn vuông 1:1);
- **PC 3–4 cột**;
- **mobile 2 cột** (bỏ cuộn ngang của GP-18).
- **Bổ sung:** chỉnh **số album hiển thị riêng cho PC | Tablet | Mobile** trong block (xem mục 3b).

### 1. Làm mới cache CSS của block child (sửa ở CHILD, KHÔNG sửa parent)
Thêm filter vào `app/helpers/gp-blocks.php` (đã được `app/hooks.php` require):
```php
// Parent lấy ?ver của style block từ hash JS (index.asset.php) → sửa chỉ SCSS thì ver không đổi, cache phát CSS cũ.
add_filter('style_loader_src', 'laca_gp_child_block_style_ver', 10, 2);
function laca_gp_child_block_style_ver(string $src, string $handle): string { ... }
```
- Chỉ xử lý khi `$src` bắt đầu bằng `get_stylesheet_directory_uri() . '/block-gutenberg/'` và đường dẫn (bỏ query) kết thúc bằng `/build/style-index.css` hoặc `/build/index.css`.
- Đổi URL thành đường dẫn file: thay prefix `get_stylesheet_directory_uri()` bằng `get_stylesheet_directory()`. Dùng `wp_normalize_path()`. Sau đó kiểm tra `realpath()` nằm trong `get_stylesheet_directory() . '/block-gutenberg/'` (chống path traversal) và `is_file()`.
- Đạt thì `remove_query_arg('ver', $src)` rồi `add_query_arg('ver', (string) filemtime($file), …)`. Không đạt thì trả nguyên `$src`.
- Có `function_exists` guard nếu file có thể bị nạp 2 lần (theo cách các hàm khác trong file đang làm).

### 2. Bố cục mới — `style.scss`
- `&__media`: đổi `aspect-ratio: 4 / 3` thành `aspect-ratio: 1 / 1`. Giữ `object-fit: cover`.
- Lưới `&__grid`, dùng biến CSS để số cột PC chỉnh được:
  - Gốc: `grid-template-columns: repeat(var(--gp-teaser-cols, 4), minmax(0, 1fr)); gap: rem(20);`.
  - `@include maxWidth($md)`: `repeat(3, minmax(0, 1fr))`, gap `rem(16)`.
  - `@include maxWidth($sm)`: `repeat(2, minmax(0, 1fr))`, gap `rem(12)`.
  - **Xoá toàn bộ phần cuộn ngang** của GP-18 (grid-auto-flow, grid-auto-columns, overflow-x, scroll-snap, ẩn scrollbar, `&--single`, `scroll-snap-align` trên card).
- `&__card` thêm `height: 100%` để các thẻ trong một hàng cao bằng nhau mà không bị kéo giãn.
- Ở mobile (`maxWidth($sm)`), thẻ còn khoảng 170px nên thu gọn:
  - `&__body` padding `rem(10) rem(12) rem(12)`;
  - `&__title` dùng `@include resFont(rem(14.5), rem(17))` thay cho font-size cố định;
  - `&__meta` `font-size: rem(12)`;
  - `&__count` `right/bottom: rem(8)`, `padding: rem(3) rem(8)`, `font-size: rem(12.5)`, svg 14px.

### 3. Số cột PC chỉnh được trong editor
- `block.json`:
  - thêm `"columns": { "type": "number", "default": 4 }`;
  - đổi default `count` (PC) từ 3 thành **4** để mặc định lấp đủ 1 hàng 4 cột. Thêm `countTablet` (default **3**) và `countMobile` (default **4**) — xem mục 3b.
  - Block dynamic (save trả null) nên đổi default không gây lỗi validation.
- `render.php`:
  - `$columns = in_array((int) ($attributes['columns'] ?? 4), [3, 4], true) ? (int) $attributes['columns'] : 4;`
  - In `--gp-teaser-cols:<n>` vào `style` của `.gp-gallery-teaser__grid`, escape bằng `esc_attr`.
  - Bỏ class `--single` và biến `$gridClass`.
  - Nới giới hạn mỗi `count*` thành `max(1, min(8, …))` (xem mục 3b).
- `edit.js`:
  - Thay `RangeControl` "Số album hiển thị" bằng `ResponsiveRangeControl` 3 tab (xem mục 3b).
  - Thêm `SelectControl` "Số cột trên máy tính" (3 cột / 4 cột) với help "Máy tính bảng luôn 3 cột, điện thoại luôn 2 cột."
  - Đặt control này trong panel **"Bố cục"** đúng chuẩn lacadev, bằng cách mở rộng `GpLayoutPanels` (`block-gutenberg/giaphahagia-blocks-site/gp-block-layout.js`): thêm prop tuỳ chọn `layoutExtra`, render ngay sau `ResponsiveRangeControl` trong panel "Bố cục". Không có prop thì giữ nguyên hành vi, các block khác không đổi.
  - Hook để đầu component như hiện tại; không thêm hook sau early-return `isPreview`.
- i18n: chuỗi mới qua `__('…', 'laca')`. Chạy `yarn i18n:giapha`, thêm bản dịch en_US ("Desktop columns", "3 columns", "4 columns", "Tablets always show 3 columns, phones 2."), rồi make-mo.

### 3b. Số album hiển thị theo thiết bị (PC | Tablet | Mobile) — người dùng bổ sung
- **Attribute** (`block.json`): `count` (PC, default 4), `countTablet` (default 3), `countMobile` (default 4). Số, không `translatable`. Giữ tên `count` cho PC để block đã lưu `count` vẫn đọc đúng.
- **Editor** (`edit.js`): bỏ `RangeControl` cũ, thay bằng `ResponsiveRangeControl` (từ `block-gutenberg/utils/inspector-panels.js`, đang được `gp-block-layout.js` dùng — import theo đúng đường dẫn ở đó):
  - label "Số album hiển thị", min 1, max 8, step 1;
  - `valuesByDevice={{ pc: count ?? 4, tablet: countTablet ?? 3, mobile: countMobile ?? 4 }}`;
  - map `{ pc: 'count', tablet: 'countTablet', mobile: 'countMobile' }`;
  - help "Mỗi thiết bị hiện số album riêng. Điện thoại 2 cột nên chọn số chẵn cho đều hàng.";
  - đặt trong panel **"Bố cục"** qua prop `layoutExtra`, cùng chỗ với "Số cột trên máy tính".
- **Render** (`render.php`):
  - Mỗi giá trị kẹp `max(1, min(8, (int) …))`, fallback theo default.
  - Query **một lần** với `$limit = max($countPc, $countTablet, $countMobile)`, thay cho `$count` cũ trong `paginateAlbums`.
  - Trên từng thẻ (vòng lặp có `$idx` từ 0), thêm class ẩn theo thiết bị:
    - `gp-gallery-teaser__card--hide-pc` khi `$idx >= $countPc`;
    - `--hide-tablet` khi `$idx >= $countTablet`;
    - `--hide-mobile` khi `$idx >= $countMobile`.
  - Ghép class bằng mảng rồi `esc_attr(implode(' ', …))`.
- **CSS** (`style.scss`), thứ tự khai báo **bắt buộc đúng như sau**, vì một thẻ có thể mang nhiều class ẩn cùng lúc:
  ```scss
  &__card--hide-pc { display: none; }
  @include maxWidth($md) {
    &__card--hide-pc { display: flex; }
    &__card--hide-tablet { display: none; }   // phải sau hide-pc
  }
  @include maxWidth($sm) {
    &__card--hide-pc,
    &__card--hide-tablet { display: flex; }
    &__card--hide-mobile { display: none; }   // phải sau cùng
  }
  ```
  - Đặt các khối này **sau** rule gốc `&__card { display: flex; … }`, để `display: none` thắng mà không cần `!important`.
  - Breakpoint dùng đúng `$md`/`$sm` như lưới (tablet 3 cột = `maxWidth($md)`, mobile 2 cột = `maxWidth($sm)`) để số album và số cột đổi cùng một mốc.
- i18n: chuỗi label/help mới qua `__()`, thêm bản dịch en_US ("Albums shown", "Each device shows its own number of albums. Phones use 2 columns, so even numbers fill rows evenly.").

### 4. Kiểm tra bắt buộc (trong child theme)
- `php -l` cho `render.php` và `app/helpers/gp-blocks.php`.
- `yarn build` + `yarn lint` (0 error).
- Xem HTML trang chủ: link `gp-gallery-teaser/build/style-index.css?ver=` phải là **số filemtime**, không còn là `b834e488…`. `touch` file CSS rồi tải lại: ver phải đổi. Style của parent/core không bị đổi ver.
- Puppeteer trang chủ ở 1440, 1024 (tablet) và 390, với 4 album tạm (13/2/1/70 ảnh, dọn sạch sau khi xong như lần GP-18):
  - 1440: 4 cột (và thử `columns=3` → 3 cột);
  - 1024: 3 cột;
  - 390: 2 cột;
  - đặt count PC=4 / Tablet=3 / Mobile=2 (sửa attribute block tạm hoặc gọi `render_block` với attribute) → đếm thẻ **đang hiển thị** (`offsetParent !== null`): 1440 = 4, 1024 = 3, 390 = 2; thử thêm PC=2 / Tablet=6 / Mobile=4 để chắc thẻ ẩn ở PC hiện lại đúng ở tablet và mobile;
  - HTML chỉ query `max(...)` album (đếm số `.gp-gallery-teaser__card` trong DOM = max);
  - ảnh vuông (`clientWidth === clientHeight` ±1px);
  - badge nằm trong khung ảnh, góc dưới-phải;
  - các thẻ cùng hàng cao bằng nhau;
  - `scrollWidth <= innerWidth`.
  - Lưu ảnh vào `.ai-workflow/design/gp18b/`.
- Kiểm tra editor: control "Số cột trên máy tính" nằm trong panel "Bố cục"; ServerSideRender đổi theo.
- Ghi `## EXECUTION_LOG`, đổi dòng 1 thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### GP-18b — Album trang chủ: ảnh vuông, PC 3–4 cột, mobile 2 cột + số album theo PC/Tablet/Mobile + sửa lỗi cache CSS block child
- **Đã sửa**:
  - `app/helpers/gp-blocks.php`: thêm filter `style_loader_src` (`laca_gp_child_block_style_ver`, có `function_exists` guard) đổi `?ver=` của các file `block-gutenberg/.../build/style-index.css` và `/build/index.css` thuộc child theme sang `filemtime($realFile)` kèm kiểm tra `realpath()` nằm trong thư mục `block-gutenberg/` của child theme. Lưu ý cấu trúc WP Emerge: `get_stylesheet_directory()` / `get_stylesheet_directory_uri()` có hậu tố `/theme`, đã chuẩn hoá bằng `preg_replace('#/theme/?$#', '', ...)` khớp đúng cách parent đăng ký block child. Không chạm parent theme hay style core.
  - `block-gutenberg/giaphahagia-blocks-site/gp-block-layout.js`: mở rộng `GpLayoutPanels` thêm prop tuỳ chọn `layoutExtra` hiển thị ngay sau `ResponsiveRangeControl` trong panel "Bố cục" (các block khác không truyền prop không bị ảnh hưởng).
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/block.json`: cập nhật default `count: 4`, thêm `countTablet: 3`, `countMobile: 4`, `columns: 4`.
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/edit.js`: bỏ `RangeControl` cũ trong panel "Nội dung"; chuyển vào panel "Bố cục" (qua `layoutExtra`) gồm `ResponsiveRangeControl` "Số album hiển thị" (`PC | Tablet | Mobile`, 1–8) và `SelectControl` "Số cột trên máy tính" (`3 cột` / `4 cột`).
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php`: kẹp `count`/`countTablet`/`countMobile` trong `1..8`, query 1 lần với `$limit = max($countPc, $countTablet, $countMobile)`, in `--gp-teaser-cols:<3|4>` trên `.gp-gallery-teaser__grid`, bỏ `--single`, gắn class `--hide-pc` / `--hide-tablet` / `--hide-mobile` theo `$idx`.
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/style.scss`: đổi `&__media` sang `aspect-ratio: 1 / 1`; lưới PC `repeat(var(--gp-teaser-cols, 4), minmax(0, 1fr))`, tablet (`maxWidth($md)` = `992px`) 3 cột, mobile (`maxWidth($sm)` = `768px`) 2 cột; bỏ toàn bộ CSS cuộn ngang của GP-18; thêm `height: 100%` trên `&__card`; thêm đúng thứ tự rule `--hide-pc` → `@include maxWidth($md)` (`--hide-pc: flex`, `--hide-tablet: none`) → `@include maxWidth($sm)` (`--hide-pc/--hide-tablet: flex`, `--hide-mobile: none`) sau rule `&__card`; thu gọn chữ/padding/badge cho mobile 2 cột (`@include resFont(rem(14.5), rem(17))`, badge `12.5px` / SVG `14px`).
  - **i18n**: cập nhật `theme/languages/laca.pot` qua `yarn i18n:giapha` (`messages.ts` không đổi), thêm 6 bản dịch tiếng Anh vào `theme/languages/en_US.po` và biên dịch `theme/languages/en_US.mo`.

- **Kết quả kiểm tra (verbatim)**:
  - **`php -l`**:
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/helpers/gp-blocks.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php
```
  - **`yarn i18n:giapha` + `wp i18n make-mo` + `yarn lint` + `yarn build`**:
```text
laca.pot: đủ 6 chuỗi mới ("Số cột trên máy tính", "3 cột", "4 cột", "Máy tính bảng luôn 3 cột, điện thoại luôn 2 cột.", "Số album hiển thị", "Mỗi thiết bị hiện số album riêng. Điện thoại 2 cột nên chọn số chẵn cho đều hàng."); messages.ts không đổi (exit 0)
wp i18n make-mo en_US.po en_US.mo -> Success: Created 1 file.
[lint:scripts] ✖ 306 problems (0 errors, 306 warnings)
[lint:styles ] 0 errors (Done in 15.91s)
yarn build (build:theme + build:blocks + build:giapha + critical.js) -> Done in 58.83s (exit 0)
```
  - **Kiểm tra cache CSS (`style_loader_src` `?ver=filemtime`) trên HTML trang chủ**:
```text
CACHE_BEFORE:      {"expectedVer1":"1798554483","teaserVer":"1798554483","parentVer":"1797994237","coreVer":null}
CACHE_AFTER_TOUCH: {"expectedVer2":"1798554486","teaserVer":"1798554486","parentVer":"1797994237","coreVer":null}
```
  - **Puppeteer trang chủ & biến thể số album + Block Editor** (`scratch/gp18b-e2e.mjs`, ghi chú: `$md = 992px` và `$sm = 768px` trong parent theme nên tablet breakpoint `maxWidth($md)` kích hoạt tại `<= 992px`, kiểm đủ cả `1440`, `1024`, `900` và `390`):
```text
[home-1440] domCount=4, visibleCount=4, computedCols=4, sameRowEqualHeight=true, mediaBox=261.0x261.0 (isSquare=true), badges=+12/+1/null/+69 bottom-right, docScrollW=1440<=1440
[home-1024] domCount=4, visibleCount=4, computedCols=4 (1024 > $md=992px), sameRowEqualHeight=true, mediaBox=223.0x223.0 (isSquare=true), docScrollW=1024<=1024
[home-900]  domCount=4, visibleCount=3, computedCols=3 (trong maxWidth($md)=992px), sameRowEqualHeight=true, mediaBox=274.0x274.0 (isSquare=true), docScrollW=900<=900
[home-390]  domCount=4, visibleCount=4, computedCols=2 (trong maxWidth($sm)=768px), sameRowEqualHeight=true, mediaBox=171.0x171.0 (isSquare=true), badges=+12/+1/null/+69 bottom-right, docScrollW=390<=390
[variants-1440] {"cols3":{"dom":3,"visible":3,"cols":3},"c432":{"dom":4,"visible":4,"cols":4},"c264":{"dom":6,"visible":2,"cols":4}}
[variants-900]  {"cols3":{"dom":3,"visible":3,"cols":3},"c432":{"dom":4,"visible":3,"cols":3},"c264":{"dom":6,"visible":6,"cols":3}}
[variants-390]  {"cols3":{"dom":3,"visible":2,"cols":2},"c432":{"dom":4,"visible":2,"cols":2},"c264":{"dom":6,"visible":4,"cols":2}}
EDITOR_LAYOUT_PANEL: {"hasAlbumsShown":true,"hasDesktopCols":true,"hasDeviceTabs":true,"selectOptions":["3:3 cột","4:4 cột"]}
EDITOR_SSR_COLS3: OK (--gp-teaser-cols:3 rendered)
CONSOLE_ERRORS: 0 []
CLEANUP DB: albums=1, gallery_items=16, persons=84, rels=133
```
  - **Ảnh chụp đã lưu & kiểm tra trực quan trong `.ai-workflow/design/gp18b/`**:
    - `home-1440-4cols.png`, `home-1440-3cols.png`, `home-tablet-900-3cols.png`, `home-390-2cols.png`, `editor-layout-panel.png`

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-18b DONE (lượt 0, không cần sửa).
- Cache CSS: `laca_gp_child_block_style_ver` (gp-blocks.php) đổi ?ver của build/style-index.css, index.css của block child sang filemtime. Có realpath guard trong block-gutenberg/ và xử lý hậu tố /theme của WP Emerge. Style của parent và core không bị đổi. Đã thử touch: ver đổi theo.
- Bố cục: ảnh 1:1; PC 3/4 cột chỉnh được (`columns`), ≤$md (992px) 3 cột, ≤$sm (768px) 2 cột; thẻ cùng hàng cao bằng nhau; bỏ hẳn cuộn ngang.
- Số album PC/Tablet/Mobile (`count`/`countTablet`/`countMobile`, 1–8): query 1 lần theo số lớn nhất, ẩn thẻ thừa bằng class --hide-*, thứ tự CSS đúng plan. Biến thể 2/6/4 hiện đúng 2/6/4.
- Editor: "Số album hiển thị" (3 tab) + "Số cột trên máy tính" nằm trong panel "Bố cục" qua `layoutExtra`; các block khác không đổi.
- Block trên trang chủ local lưu không có attribute (`<!-- wp:lacadev/gp-gallery-teaser /-->`) nên tự nhận default mới 4/3/4, 4 cột.
- Reviewer kiểm diff + ảnh gp18b (1440 4 cột, 390 2 cột, panel editor). php -l, lint 0 error, build: theo EXECUTION_LOG.
