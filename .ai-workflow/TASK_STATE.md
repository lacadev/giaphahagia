# STATUS: DONE

ITERATION: 1
TASK: GP-20 — Thẻ album thống nhất (icon lượt xem góc trái trên) + Thư viện ảnh giống trang chủ, cuộn tự tải thêm

## CURRENT_PLAN

### Yêu cầu người dùng (kèm ảnh chụp trang chủ + /thu-vien-anh/)
1. **Không ghi chữ "lượt xem".** Thay bằng **icon con mắt + số**, đặt ở **góc trái trên ảnh**.
2. **Trang Thư viện ảnh hiển thị giống khối album trang chủ:**
   - 1 ảnh bìa vuông, "+N" góc phải dưới, icon lượt xem góc trái trên;
   - bỏ kiểu ghép 4 ảnh và nút "Lưới" trên thẻ;
   - **không phân trang**: cuộn xuống thì tự tải dần album, bỏ thao tác bấm "Xem thêm album".

### 1. Một mẫu thẻ album dùng chung (PHP + JS + CSS)
Hiện có 3 nơi tự vẽ thẻ: `gp-gallery-teaser/render.php`, `gp-gallery/render.php`, `buildAlbumCardHtml()` trong `resources/scripts/theme/components/gp-public-blocks.js`. Gom về **một markup, một bộ class**.

**PHP helper** trong `app/helpers/gp-blocks.php`:
```php
laca_gp_render_album_card(array $album, array $opts = []): string
// $opts: 'href' => string|null (có → thẻ là <a href>; null → <button type="button" data-gp-open-album="{id}" data-gp-open-mode="grid">)
//        'showMeta' => bool (mặc định true), 'extraClass' => string
```
Markup (class mới `gp-album-tile`, BEM):
```html
<{a|button} class="gp-album-tile ..." ...>
  <span class="gp-album-tile__media">
    <img src alt loading="lazy" decoding="async">                  <!-- hoặc khung --empty "Chưa có ảnh" như GP-18 -->
    <span class="gp-album-tile__views">                            <!-- góc TRÁI TRÊN, luôn hiện kể cả 0 -->
      <svg eye 14px aria-hidden="true"/><span aria-hidden="true">{number_format_i18n(view)}</span>
      <span class="screen-reader-text">{sprintf(_n('%s lượt xem','%s lượt xem',n,'laca'), số)}</span>
    </span>
    <span class="gp-album-tile__count">+N …</span>                 <!-- góc PHẢI DƯỚI, chỉ khi N>0, giữ như GP-18 -->
  </span>
  <span class="gp-album-tile__body">
    <span class="gp-album-tile__title">{title}</span>               <!-- dùng <span>, không dùng h3 trong button -->
    <span class="gp-album-tile__meta">{danh mục · ngày · N ảnh}</span> <!-- BỎ phần "lượt xem" -->
  </span>
</{a|button}>
```
- `<button>` cần reset style (width 100%, text-align left, font kế thừa, không viền/nền mặc định).
- Escape đầy đủ. Ảnh bìa = `images[0]` (đã là cover).
- Chuỗi screen-reader giữ chuỗi `%s lượt xem` đã có trong pot.

**CSS dùng chung:** chuyển toàn bộ style thẻ (media vuông 1:1, badge +N, badge lượt xem, body/title/meta, hover/focus-visible, cỡ chữ thu nhỏ ở `maxWidth($sm)`) từ `gp-gallery-teaser/style.scss` sang **`resources/styles/theme/components/_gp-common.scss`** (đã nạp mọi trang frontend), đổi tên thành `.gp-album-tile*`.
- Badge `__views`: `top/left: rem(10)` (mobile `rem(8)`), cùng kiểu nền tối 0.72, chữ trắng như `__count`.
- Style của block chỉ còn lo **lưới**. Xoá CSS thẻ cũ không còn dùng: `.gp-gallery-teaser__card/__media/__count/__body/__title/__meta`, `.gp-album-collage*`, `.gp-gallery__card*`, `.gp-gallery__caption`, `.gp-gallery__grid-btn`, `.gp-gallery__card-title-btn`. Grep trước khi xoá để chắc không còn nơi dùng.

**JS:** viết lại `buildAlbumCardHtml(album)` sinh **đúng markup trên**: dạng `<button data-gp-open-album>`, escape bằng `escapeHtml`, số định dạng `toLocaleString('vi-VN')`. Chuỗi i18n lấy từ config (`viewsSingular` / `viewsPlural` cho screen-reader, `photosUnit`, `noPhoto`...). Bỏ nhánh render collage và nút "Lưới".

### 2. Khối trang chủ `gp-gallery-teaser/render.php`
Dùng `laca_gp_render_album_card($album, ['href' => $albumUrl, 'showMeta' => $showMeta, 'extraClass' => <class --hide-* hiện có>])`. Giữ nguyên lưới, số cột, số album theo thiết bị của GP-18b.

### 3. Thư viện ảnh `gp-gallery` (render.php + style.scss + gp-public-blocks.js)
- **Lưới** `.gp-gallery__grid`: PC **4 cột**, `maxWidth($md)` **3 cột**, `maxWidth($sm)` **2 cột**; gap theo khối trang chủ (`rem(20)` / `rem(16)` / `rem(12)`). Giữ tiêu đề nhóm theo năm ("Năm 2026") như hiện tại.
- Thẻ: render server-side lần đầu bằng helper, dạng `<button>` mở trình xem ở chế độ lưới. Thẻ do JS thêm sau dùng `buildAlbumCardHtml`, markup giống hệt.
- **Cuộn tự tải** (thay pager):
  - Thay khối `.gp-gallery__pager` bằng `<div class="gp-gallery__sentinel" data-gp-gallery-sentinel aria-hidden="true"></div>` + vùng trạng thái `<div class="gp-gallery__loadstate" data-gp-gallery-loadstate role="status" aria-live="polite"></div>`.
  - JS: `IntersectionObserver` trên sentinel với `rootMargin: '600px 0px'`.
    - Khi giao cắt và `!loading && page < pageCount` → `loadPage(page + 1, true)`.
    - Hết trang → `unobserve`.
  - Khi đang tải: vùng trạng thái hiện "Đang tải…" (dùng `i18n.loading`). Dùng đúng 1 dòng chữ nhỏ, không spinner to.
  - Lỗi tải: hiện `i18n.loadError` + nút **"Thử lại"** (chuỗi mới `__('Thử lại','laca')`). Bấm thì tải lại đúng trang đó. Không tự lặp vô hạn khi lỗi.
  - Đổi bộ lọc (người / năm / tháng / danh mục): reset `page = 1`, render lại, rồi `observe` lại sentinel.
  - **Fallback**: trình duyệt không có `IntersectionObserver` → hiện nút "Xem thêm album" cũ (giữ chuỗi `loadMore`).
  - Hiện "Đã xem hết album" (chuỗi mới) khi đã tải hết **và** có hơn 1 trang. Ít album thì không hiện gì.
- Giữ `perPage` hiện có (mặc định 24, lấy từ attribute).
- Mở album qua `?album=<id>` trên URL vẫn phải chạy, kể cả album **chưa** nằm trong các trang đã tải (trình xem lấy theo id qua `apiAlbumBase`; kiểm chứng lại).

### 4. Lượt xem trong trình xem album (công khai + SPA)
- Trình xem công khai (`[data-gp-av-meta]` trong gp-public-blocks.js): thay "· N lượt xem" bằng icon mắt + số (kèm screen-reader text), cập nhật khi POST/GET trả số mới như GP-19.
- SPA `components/GalleryAlbumGridAndViewer.tsx`:
  - thẻ album (dòng ~332) và đầu trình xem (dòng ~483): bỏ chữ, dùng icon `Eye` (lucide, đã dùng) + số `toLocaleString('vi-VN')` + `<span className='sr-only'>{formatViewCount(n)}</span>`;
  - thẻ album SPA đặt badge lượt xem góc trái trên ảnh, nếu thẻ SPA có ảnh. **Không** cần đổi layout thẻ SPA sang 1 ảnh bìa trong task này.
- `MemberDetailPage` và `DashboardHomePage`: giữ nguyên (người dùng chỉ nói về album).

### 5. i18n
Chuỗi mới qua gettext `laca` ("Thử lại", "Đã xem hết album", "Chưa có ảnh" nếu JS cần). `yarn i18n:giapha`, thêm bản en_US ("Try again", "You've seen all albums"), make-mo. Không commit `*.po~`.

### 6. Kiểm tra bắt buộc
- `php -l` các file PHP sửa.
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (0 error), `yarn build`.
- Puppeteer, khách chưa đăng nhập, dùng album tạm cho đủ **> 2 trang** (vd tạm `perPage` nhỏ qua attribute block, hoặc tạo ~30 album tạm). **Dọn sạch** DB/file sau khi chạy.
  1. Trang chủ 1440 / 390: badge mắt ở góc trái trên, "+N" ở góc phải dưới, meta không còn chữ "lượt xem", ảnh vuông.
  2. `/thu-vien-anh/` ở 1440: thẻ giống hệt trang chủ, 4 cột. Ở 900: 3 cột. Ở 390: 2 cột. Không cuộn ngang.
  3. Cuộn xuống đáy → tự tải trang 2, 3 (đếm thẻ tăng). Không có nút "Xem thêm album". Tải hết → hiện "Đã xem hết album", không gọi thêm request.
  4. Giả lập lỗi mạng ở trang 2 → hiện "Thử lại"; bấm → tải được.
  5. Đổi bộ lọc năm → danh sách reset và cuộn tự tải vẫn chạy.
  6. Bấm thẻ → mở trình xem (chế độ lưới). Meta trình xem hiện icon mắt + số. Mở `/thu-vien-anh/?album=<id của album ở trang 3>` trực tiếp → mở đúng.
  7. 0 lỗi console.
  8. Lưu ảnh vào `.ai-workflow/design/gp20/`.
- Ghi `## EXECUTION_LOG`, đổi dòng 1 thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### 1. Danh sách file đã sửa (chỉ trong `lacadev-client-child`)
- `app/helpers/gp-blocks.php`: thêm helper `laca_gp_render_album_card(array $album, array $opts = []): string` xuất markup `.gp-album-tile` dùng chung (hỗ trợ `<a href>` cho trang chủ và `<button data-gp-open-album data-gp-open-mode="grid">` cho thư viện ảnh; badge mắt + số ở góc trái trên kèm `.screen-reader-text`, badge `+N` ở góc phải dưới, `<span>` tiêu đề, meta bỏ chữ "lượt xem").
- `resources/styles/theme/components/_gp-common.scss`: gom toàn bộ style `.gp-album-tile*` (reset button, media vuông 1:1, badge `__views` góc trái trên nền tối 0.72, badge `__count` góc phải dưới, `__body/__title/__meta`, hover/focus-visible, mobile `maxWidth($sm)`).
- `resources/styles/theme/layout/_general.scss`: cập nhật selector chế độ tương phản cao từ `.gp-gallery__card` sang `.gp-album-tile`.
- `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php` & `style.scss`: chuyển sang gọi `laca_gp_render_album_card()`, xoá CSS thẻ cũ không còn dùng, giữ nguyên lưới GP-18b và các class `--hide-pc/--hide-tablet/--hide-mobile` (scoped dưới `.gp-gallery-teaser__grid`).
- `block-gutenberg/giaphahagia-blocks-site/gp-gallery/render.php` & `style.scss`: dùng `laca_gp_render_album_card()` cho SSR, đổi lưới `.gp-gallery__grid` thành 4/3/2 cột giống trang chủ (`rem(20)`/`rem(16)`/`rem(12)`), xoá CSS thẻ/collage/pager cũ, thay `.gp-gallery__pager` bằng `[data-gp-gallery-sentinel]` + `[data-gp-gallery-loadstate]`, bổ sung chuỗi i18n (`morePhotosSingular`, `morePhotosPlural`, `noPhoto`, `retry`, `endOfAlbums`).
- `resources/scripts/theme/components/gp-public-blocks.js`: viết lại `buildAlbumCardHtml()` sinh đúng markup `.gp-album-tile`, thay phân trang bằng `IntersectionObserver` (`rootMargin: '600px 0px'`) kèm trạng thái "Đang tải…", lỗi + nút "Thử lại" (không lặp vô hạn), "Đã xem hết album" khi >1 trang đã hết, fallback nút "Xem thêm album" khi không có `IntersectionObserver`, reset & re-observe khi đổi bộ lọc; trình xem công khai `[data-gp-av-meta]` đổi sang icon mắt + số + `.screen-reader-text` và cập nhật `[data-gp-tile-views-num]`/`[data-gp-tile-views-sr]` trên thẻ khi có số mới.
- `resources/scripts/giapha/src/components/GalleryAlbumGridAndViewer.tsx`: thẻ album SPA thêm badge mắt + số ở góc trái trên ảnh (bỏ chữ "lượt xem" khỏi meta, giữ nguyên layout collage SPA); đầu trình xem SPA `[data-testid="spa-album-viewer-views"]` dùng icon `Eye` + số `toLocaleString('vi-VN')` + `<span className="sr-only">`.
- `theme/languages/en_US.po`, `theme/languages/en_US.mo`, `theme/languages/laca.pot` (cùng output đồng bộ i18n): bổ sung `"Đã xem hết album"` → `"You've seen all albums"` (`"Thử lại"`, `"Chưa có ảnh"`, `"%s lượt xem"`, `"Còn %d ảnh nữa"` đã có sẵn trong `en_US.po`), biên dịch lại `.mo`.

### 2. Kiểm tra ref CSS cũ & PHP lint
```text
NO_LEGACY_REFS
--- PHP LINT ---
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/helpers/gp-blocks.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/block-gutenberg/giaphahagia-blocks-site/gp-gallery/render.php
```

### 3. i18n, typecheck, unit test, lint, build
- `wp i18n make-mo theme/languages/en_US.po theme/languages/en_US.mo`: `Success: Created 1 file.`
- `yarn i18n:giapha`: pass (`keys: 1341`, `giaphaPotEntries: 2386`, `git diff --exit-code -- resources/scripts/giapha/src/lib/i18n/messages.ts` exit 0).
- `yarn typecheck:giapha`: `Done in 7.80s.` (0 errors).
- `yarn test:giapha`: `Test Suites: 77 passed, 77 total | Tests: 1055 passed, 1055 total | Time: 7.077 s`.
- `yarn lint`: exit 0 (0 errors sau khi chạy `wp-scripts lint-js --fix` trên `gp-public-blocks.js` và đổi thứ tự `@include resFont(...)` xuống dưới declaration trong `_gp-common.scss`).
- `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `build:critical` — `critical-home.css` 37.0 KB, `critical-page.css` 29.0 KB, `critical-single.css` 27.4 KB).

### 4. Kiểm thử Puppeteer (khách chưa đăng nhập, 55 album tạm = 56 album / 3 trang; dọn DB sau chạy)
```json
{
  "home": {
    "1440": {
      "found": true,
      "visibleCount": 4,
      "overflowX": false,
      "allSquare": true,
      "anyMetaHasLuotXem": false,
      "allViewsTopLeft": true,
      "allCountsBottomRight": true,
      "sample0": { "mediaW": 261, "mediaH": 261, "viewsTopLeft": { "dx": 10, "dy": 10, "visibleText": "0", "srText": "0 lượt xem" }, "countBottomRight": { "dx": 10, "dy": 10 }, "metaText": "Giỗ tổ & lễ trọng · 2026-11-06 · 16 ảnh" }
    },
    "390": {
      "found": true,
      "visibleCount": 4,
      "overflowX": false,
      "allSquare": true,
      "anyMetaHasLuotXem": false,
      "allViewsTopLeft": true,
      "allCountsBottomRight": true,
      "sample0": { "mediaW": 171, "mediaH": 171, "viewsTopLeft": { "dx": 8, "dy": 8, "visibleText": "0", "srText": "0 lượt xem" }, "countBottomRight": { "dx": 8, "dy": 8 } }
    }
  },
  "galleryResponsive": {
    "1440": { "colCount": 4, "tileCount": 24, "tileTagName": "BUTTON", "hasLegacyCollage": false, "hasLegacyGridBtn": false, "hasLoadMoreBtn": false, "anyMetaLuotXem": false, "squareDiff": 0, "viewsDx": 10, "viewsDy": 10, "countDx": 10, "countDy": 10, "overflowX": false },
    "900":  { "colCount": 3, "tileCount": 24, "tileTagName": "BUTTON", "hasLegacyCollage": false, "hasLegacyGridBtn": false, "hasLoadMoreBtn": false, "anyMetaLuotXem": false, "squareDiff": 0, "viewsDx": 10, "viewsDy": 10, "countDx": 10, "countDy": 10, "overflowX": false },
    "390":  { "colCount": 2, "tileCount": 24, "tileTagName": "BUTTON", "hasLegacyCollage": false, "hasLegacyGridBtn": false, "hasLoadMoreBtn": false, "anyMetaLuotXem": false, "squareDiff": 0, "viewsDx": 8, "viewsDy": 8, "countDx": 8, "countDy": 8, "overflowX": false }
  },
  "infiniteScroll": {
    "initialTiles": 24,
    "countHistory": [24, 48, 56],
    "finalTiles": 56,
    "endStateText": "Đã xem hết album",
    "hasLoadMoreAfter": false,
    "requests": [
      "http://giaphahagia.local/wp-json/giapha/v1/gallery?page=2&per_page=24",
      "http://giaphahagia.local/wp-json/giapha/v1/gallery?page=3&per_page=24"
    ],
    "extraRequestsAfterEnd": 0
  },
  "networkRetry": {
    "errorStateText": "Không thể tải danh sách ảnh. Vui lòng thử lại.Thử lại",
    "retryBtnText": "Thử lại",
    "attemptsBeforeWait": 1,
    "attemptsAfterWait": 1,
    "noInfiniteRetryLoop": true,
    "attemptsAfterClick": 2,
    "tilesAfterRetry": 48
  },
  "yearFilter": {
    "year2025Page1Count": 24,
    "year2025AfterScrollCount": 25,
    "year2025EndText": "Đã xem hết album"
  },
  "viewerClick": {
    "isOpen": true,
    "gridModeActive": true,
    "title": "Giáp năm chú 9 (Sử)",
    "hasSvg": true,
    "visibleNum": "1",
    "srText": "1 lượt xem",
    "visibleMeta": "Giỗ tổ & lễ trọng · 2026-11-06 · 16 ảnh · 1",
    "visibleMetaHasLuotXem": false,
    "urlHasAlbumParam": true
  },
  "deepLinkPage3": {
    "targetId": "e2e20000-0000-4000-8000-00000000001f",
    "inPage1Dom": false,
    "isOpen": true,
    "title": "Album tạm GP-20 #31 (2025)"
  },
  "consoleErrors": [],
  "pageErrors": []
}
```
- DB sau khi dọn sạch (khớp tuyệt đối baseline):
```text
CLEANED_BASELINE
persons=84
rels=133
albums=1
gallery=16
view_stats=0
view_dedupe=0
```
- Ảnh chụp lưu tại `.ai-workflow/design/gp20/`:
  - `home-1440.png`, `home-390.png`
  - `gallery-1440.png`, `gallery-900.png`, `gallery-390.png`
  - `gallery-viewer-1440.png`

### Lượt 2 — F1
- **File đã sửa:** `app/public/wp-content/themes/lacadev-client-child/resources/scripts/theme/components/gp-public-blocks.js`
  - Thêm `state.requestSeq` và `activeAbortController` trong `initPublicGalleryBlocks()`.
  - Trong `loadPage(nextPage, append)`:
    - Chỉ chặn `if (append && state.loading) return;` — bộ lọc reset (`append === false`) không còn bị chặn bởi `state.loading`, chủ động `activeAbortController.abort()` và gỡ observe sentinel trước khi tải.
    - Tạo `const seq = ++state.requestSeq` và `AbortController` mới truyền `signal` vào `fetch()`.
    - Sau cả `await fetch()` lẫn `await res.json()`, nếu `seq !== state.requestSeq` thì bỏ kết quả, không sửa `state.albums`/`page`/`pageCount` và không render.
    - Trong `catch`: bỏ qua `AbortError` và request quá hạn (`seq !== state.requestSeq`), không bật `state.loadFailed` / nút "Thử lại".
    - Trong `finally`: chỉ dọn `activeAbortController`, tắt `state.loading = false`, gọi `renderLoadState()` và `syncObserver()` khi `seq === state.requestSeq`.
    - Nút "Thử lại" và fallback "Xem thêm album" đi chung `loadPage()`, giữ nguyên hành vi.
- **Kiểm tra lint & build:**
  - `yarn lint`: exit 0 (0 errors).
  - `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `build:critical` — `critical-home.css` 37.0 KB, `critical-page.css` 29.0 KB, `critical-single.css` 27.4 KB).
- **Kiểm tra Puppeteer (khách chưa đăng nhập, 55 album tạm: lẻ = "Giỗ tổ & lễ trọng", chẵn = "Tảo mộ", tổng 56 album / 3 trang):**
  - Kịch bản F1 (delay `page=2` ~2s, cuộn đáy kích hoạt `page=2`, sau 150ms bấm danh mục `"Tảo mộ"`, đợi 2.4s vượt quá thời gian delay):
```json
  "filterDuringLoad": {
    "delayedPage2Started": true,
    "abortedPage2": true,
    "tileCount": 24,
    "activeCat": "Tảo mộ",
    "allMatchTaoMo": true,
    "anyOldCategory": false,
    "hasRetryBtn": false,
    "sampleMetas": [
      "Tảo mộ · 2026-10-28 · 2 ảnh",
      "Tảo mộ · 2026-10-28 · 2 ảnh",
      "Tảo mộ · 2026-09-26 · 2 ảnh"
    ]
  }
```
  - Chạy lại đủ hồi quy lượt 0 trong cùng phiên: `infiniteScroll` (`[24, 48, 56]`, `"Đã xem hết album"`, `extraRequestsAfterEnd: 0`), `networkRetry` (`noInfiniteRetryLoop: true`, click `"Thử lại"` → 48 thẻ), `yearFilter` (2025: 24 → 25 thẻ, `"Đã xem hết album"`), `viewerClick` (`isOpen: true`, `gridModeActive: true`, icon mắt + `1`), `deepLinkPage3` (`inPage1Dom: false`, `isOpen: true`), `consoleErrors: []`, `pageErrors: []`.
  - Dọn DB về đúng baseline:
```text
CLEANED_BASELINE
persons=84
rels=133
albums=1
gallery=16
view_stats=0
view_dedupe=0
```

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-20 DONE (sửa 1 lượt: F1).
- Thẻ album dùng chung `.gp-album-tile`, sinh từ `laca_gp_render_album_card()` (PHP) và `buildAlbumCardHtml()` (JS), CSS ở `_gp-common.scss`:
  - ảnh bìa vuông, icon mắt + số ở góc trái trên (có text cho screen-reader), "+N" ở góc phải dưới;
  - meta: danh mục · ngày · N ảnh;
  - escape đầy đủ ở PHP và JS.
- Trang chủ (gp-gallery-teaser) giữ lưới và số album theo thiết bị của GP-18b. Thư viện ảnh (gp-gallery): 4/3/2 cột, nhóm theo năm, bỏ collage và nút "Lưới".
- Cuộn tự tải: IntersectionObserver (rootMargin 600px), "Đang tải…", lỗi thì hiện "Thử lại" (không lặp), "Đã xem hết album", fallback nút "Xem thêm album" khi không có IntersectionObserver. Link `?album=` mở được cả album chưa tải tới.
- F1: đổi bộ lọc khi đang tải → `requestSeq` + AbortController; reset không bị chặn bởi `loading`, bỏ kết quả của request cũ, AbortError không tính là lỗi. Reviewer đọc lại `loadPage`: đúng.
- SPA: thẻ và đầu trình xem đổi chữ lượt xem thành icon Eye + số + sr-only.
- Reviewer tự kiểm DB local sau test (bước E2E cuối bị huỷ giữa chừng): persons=84, rels=133, albums=1, gallery=16, view_stats=0, dedupe=0, không còn album tạm. lint, build, typecheck, 1055 test, Puppeteer: theo EXECUTION_LOG.
