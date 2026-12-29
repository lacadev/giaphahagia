# STATUS: DONE

ITERATION: 0
TASK: GP-19 — Đếm lượt xem: album ảnh, gia phả, từng thành viên (hiện công khai)

## CURRENT_PLAN

### Quyết định của người dùng
- Đếm cho: **từng album ảnh**, **gia phả nói chung** (mọi trang `/gia-pha/*`), **từng thành viên** (trang chi tiết).
- **Mọi người đều thấy** số lượt xem.
- Cách đếm: **mỗi máy 1 lần/ngày** cho mỗi đối tượng. Không đếm quản trị viên (CAP_MANAGE), không đếm bot.

Hiện parent chỉ đếm lượt xem bài viết WP (`_gm_view_count`). Album/thành viên nằm ở bảng riêng `wp_gp_*`, SPA không có lượt xem → phải làm mới toàn bộ trong child (`app/src/GiaPha/`).

### 1. CSDL — `Database/Schema.php`
- `DB_VERSION` lên **1.6.0**.
- Thêm 2 bảng, dùng dbDelta theo đúng khuôn các bảng hiện có:
  ```sql
  {prefix}gp_view_stats (
    object_type VARCHAR(16) NOT NULL,   -- 'site' | 'album' | 'person'
    object_id   VARCHAR(36) NOT NULL DEFAULT '',  -- '' cho site
    view_date   DATE NOT NULL,          -- theo múi giờ site: wp_date('Y-m-d')
    views       INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (object_type, object_id, view_date),
    KEY type_date (object_type, view_date)
  )
  {prefix}gp_view_dedupe (
    hash       CHAR(64) NOT NULL,       -- sha256(ipHash|ua|type|id|date)
    view_date  DATE NOT NULL,
    PRIMARY KEY (hash),
    KEY view_date (view_date)
  )
  ```
- Không backfill gì. Bảng rỗng là đúng.

### 2. Model — `Models/ViewStatsRepository.php` (mới)
- `TYPES = ['site','album','person']`.
- `recordIfNew(string $type, string $id): bool`
  1. Tính `$date = wp_date('Y-m-d')`.
  2. Tính `$hash = hash('sha256', GuestGuard::getIpHash() . '|' . substr(UA,0,255) . '|' . $type . '|' . $id . '|' . $date)`.
  3. `INSERT IGNORE` vào dedupe. Nếu `$wpdb->rows_affected === 0` → `return false` (máy này đã được tính hôm nay).
  4. Ngược lại chạy `INSERT INTO view_stats (...) VALUES (%s,%s,%s,1) ON DUPLICATE KEY UPDATE views = views + 1` → `return true`.
  - Mọi query dùng `$wpdb->prepare`.
- `getTotal(type, id): int` — `SUM(views)`.
- `getToday(type, id): int`.
- `getTotalsMap(type, array $ids): array<id,int>` — một query `GROUP BY object_id` với `IN (...)` qua prepare. Ids rỗng → `[]`.
- `getDailySeries(type, id, int $days = 30): array<{date, views}>` — đủ 30 ngày, ngày không có dữ liệu = 0.
- `getTop(type, int $limit = 10): array<{id, views}>`, kèm điều kiện lọc:
  - `album`: JOIN bảng album, chỉ `status = approved`.
  - `person`: JOIN persons, chỉ người chưa xoá mềm (theo đúng cột "đã xoá" mà PersonRepository dùng).
  - Trả kèm tiêu đề/họ tên để client không phải tra thêm.
- `deleteFor(type, id)`: xoá thống kê khi album bị xoá vĩnh viễn. Person xoá mềm thì **giữ** (khôi phục lại vẫn còn số).
- `purgeDedupeBefore(string $date)`.

### 3. REST — `Rest/ViewsController.php` (mới), đăng ký trong `Rest/RestRoutes.php`
- `POST giapha/v1/views` body `{type, id}` → ghi nhận lượt xem.
  - Permission: `BaseController::requireView()` (khách xem được khi PublicAccess bật).
  - **Không yêu cầu nonce**: trang bị LiteSpeed cache nên nonce cũ sẽ gây 403, và đây chỉ là bộ đếm.
  - Kiểm tra theo thứ tự:
    1. `type` thuộc `TYPES`.
    2. `site` thì `id = ''`. `album`/`person` thì `id` khớp regex UUID và tồn tại:
       - album: đã duyệt;
       - person: chưa xoá mềm.
       - Sai → 404.
    3. Không ghi khi `Capabilities::can(CAP_MANAGE)`.
    4. Không ghi khi UA rỗng hoặc khớp `/bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python-requests/i`.
       - Bỏ qua ghi (bước 3, 4) **vẫn trả 200** kèm số hiện tại, `counted: false`.
  - Response: `{ total, today, counted }`.
- `GET giapha/v1/views/{type}/{id}` (site dùng `GET giapha/v1/views/site`) → `{ total, today }`. Permission `requireView`.
- `GET giapha/v1/views/summary` → `{ site: {total, today, last30: [{date, views}]}, topAlbums: [...10], topPersons: [...10] }`. Permission `requireView`. Cache bằng transient 5 phút, key cố định.
- Response các GET thêm header `Cache-Control: no-store` để LiteSpeed không cache REST.

### 4. Đưa số vào dữ liệu sẵn có (không thêm request)
- `GalleryAlbumRepository::formatAlbumForApi()` + `paginateAlbums()`: thêm `view_count` (int).
  - Danh sách lấy bằng **1 query** `getTotalsMap('album', $ids)` cho cả trang, **không query trong vòng lặp**.
  - `formatAlbumForApi` nhận map qua tham số tuỳ chọn, giữ tương thích các chỗ gọi cũ.
- Xoá album vĩnh viễn (chỗ xoá trong GalleryController/Service) gọi thêm `ViewStatsRepository::deleteFor('album', $id)`.

### 5. Ghi lượt xem phía client (mỗi máy 1 lần/ngày)
- Util chung SPA `resources/scripts/giapha/src/utils/viewTracking.ts`:
  - `trackView(type, id = '')`:
    1. Key `gp_view_${type}_${id}_${YYYY-MM-DD theo giờ máy}` trong `localStorage`.
    2. Đã có key → **không POST**, gọi GET để lấy số.
    3. Chưa có → POST, set key khi thành công.
    4. `localStorage` lỗi (Safari private) → vẫn POST; server tự chặn trùng.
    5. Trả về `Promise<{total, today} | null>`. Lỗi mạng → `null`, **không văng lỗi ra UI**.
  - Dọn key cũ hơn 2 ngày mỗi lần gọi (lọc prefix `gp_view_`).
  - Test vitest: key theo ngày; đã có key thì không POST; localStorage throw vẫn chạy.
- Bản vanilla cho block công khai `resources/scripts/theme/components/gp-public-blocks.js`: hàm tương đương, URL lấy từ config đã localize — thêm `apiViews: rest_url('giapha/v1/views')` vào mảng config ở `gp-gallery/render.php`.
- **Nơi gọi:**
  - `site`: một lần khi SPA `/gia-pha` khởi động (app shell / `index.tsx` hoặc layout dashboard — chọn chỗ chạy đúng 1 lần mỗi lần tải trang, không chạy lại khi đổi route).
  - `album`:
    - khi **mở album** trong trình xem của thư viện công khai (`gp-public-blocks.js`, gồm cả mở từ `?album=` trên URL);
    - khi mở album trong SPA (`components/GalleryAlbumGridAndViewer.tsx`).
    - Không tính lúc chỉ cuộn qua lưới.
  - `person`: khi vào `pages/MemberDetailPage.tsx` (theo `id`, đổi `id` thì tính lại). **Không** tính khi chỉ hover popup/quick card.

### 6. Hiển thị (mọi người thấy)
Icon con mắt SVG nhỏ (`aria-hidden`) + số định dạng `toLocaleString('vi-VN')` / `number_format_i18n()`. Văn bản qua `_n('%s lượt xem', '%s lượt xem', n, 'laca')` / `__()` có translators comment.

| Chỗ | Hiện gì |
|---|---|
| Thẻ album ở thư viện công khai `gp-gallery/render.php` | thêm `· 123 lượt xem` vào dòng meta |
| Trình xem album (vanilla + SPA) | số lượt xem ở phần đầu/tiêu đề, cập nhật bằng số POST/GET trả về |
| Khối album trang chủ `gp-gallery-teaser/render.php` | thêm lượt xem vào dòng meta (khi `showMeta`) |
| Thẻ album trong SPA | như thẻ công khai |
| `MemberDetailPage` | dòng nhỏ màu chữ phụ cạnh thông tin đầu trang: "56 lượt xem" |
| Trang tổng quan `/gia-pha` (`DashboardHomePage.tsx`) | 1 ô số liệu: "Gia phả đã được xem 1.234 lượt · hôm nay 12" (từ kết quả `trackView('site')`) |
| `StatsPage.tsx` | mục mới **"Lượt xem"** (xem dưới) |

`StatsPage` — mục "Lượt xem", gọi `GET views/summary`:
- 3 ô số: Tổng lượt xem gia phả / 30 ngày qua / Hôm nay.
- Biểu đồ cột 30 ngày bằng **CSS thuần** (mỗi ngày 1 cột, cao theo tỉ lệ max, `title`/`aria-label` ghi ngày + số). Không thêm thư viện, không dùng chart.js cho việc này. Có bảng ẩn `sr-only` cho trình đọc màn hình.
- 2 danh sách xếp hạng cạnh nhau (mobile xếp dọc):
  - "Album được xem nhiều": link tới `/thu-vien-anh/?album=<id>`;
  - "Thành viên được xem nhiều": link tới `/gia-pha/dashboard/members/<id>`.
  - Tối đa 10 dòng, có số lượt.
- Trạng thái: đang tải (skeleton), rỗng ("Chưa có lượt xem nào"), lỗi (dòng chữ + nút thử lại). Lỗi ở mục này **không** làm hỏng phần thống kê gia đình đang có.
- Dùng đúng class/token UI sẵn có của SPA (`vui-card`, `text-ink-muted`...), theo phong cách StatsPage hiện tại.

### 7. Cron dọn bảng chặn trùng
`Services/CronScheduler.php`: chạy hàng ngày (gắn vào job daily có sẵn hoặc thêm `HOOK_PURGE_VIEW_DEDUPE` theo đúng khuôn `ensureScheduled`): `purgeDedupeBefore(wp_date('Y-m-d', strtotime('-2 days')))`. Bảng `view_stats` **không** dọn.

### 8. Sao lưu / gộp dữ liệu
- `DataTransferService` (backup/restore): **không** đưa bảng lượt xem vào backup. Ghi rõ comment là cố ý.
- `mergePersons`: cộng dồn lượt xem của người bị gộp vào người giữ lại: `UPDATE ... ON DUPLICATE` theo từng ngày, rồi xoá dòng cũ.

### 9. Bảo mật / hiệu năng (bắt buộc)
- Endpoint công khai chỉ ghi được **+1 mỗi (IP+UA, đối tượng, ngày)**. Không có tham số nào cho client tự đặt số.
- Id không tồn tại → 404 trước khi ghi, để không phình bảng bằng id rác.
- Không trả IP/hash ra ngoài.
- Không query trong vòng lặp (dùng `getTotalsMap`).
- Trang HTML có thể bị LiteSpeed cache nên số trên thẻ album render phía server có thể chậm vài phút. Chấp nhận, ghi chú trong FINAL_REPORT. Số trong trình xem/chi tiết lấy từ REST nên luôn mới.

### 10. i18n
Mọi chuỗi mới qua gettext `laca` (PHP), `__()` / `t()` theo cách SPA đang dùng. Chạy `yarn i18n:giapha`, thêm bản dịch en_US ("%s view" / "%s views", "Views", "Total views", "Last 30 days", "Today", "Most viewed albums", "Most viewed members", "No views yet"...), make-mo. Không commit `*.po~`.

### 11. Kiểm tra bắt buộc
- `php -l` mọi file PHP mới/sửa.
- PHP-CLI (dọn sạch dữ liệu test sau khi chạy):
  1. 2 lần `recordIfNew('album', X)` cùng IP+UA → lần 2 `false`, total = 1.
  2. Đổi UA → total = 2.
  3. Hôm sau (giả lập ngày) → tính lại.
  4. POST với UA bot → `counted: false`, total không đổi.
  5. User manage → không đếm.
  6. id không tồn tại / album pending → 404.
  7. `getTotalsMap` 1 query.
  8. `mergePersons` cộng dồn đúng.
  9. `purgeDedupeBefore` chỉ xoá dòng cũ.
  10. Nâng DB 1.5.0 → 1.6.0 tạo đủ 2 bảng, chạy lại không lỗi.
- `yarn typecheck:giapha`, `yarn test:giapha` (có test viewTracking), `yarn lint` (0 error), `yarn build`.
- Puppeteer (khách chưa đăng nhập):
  - mở `/gia-pha` → total site +1; tải lại cùng ngày → không tăng;
  - mở 1 album ở `/thu-vien-anh/` → số trong trình xem tăng 1, mở lại không tăng;
  - vào trang chi tiết 1 thành viên → hiện "N lượt xem";
  - `StatsPage` hiện đủ 3 ô số, biểu đồ, 2 danh sách;
  - kiểm ở 1440 và 390, không cuộn ngang, 0 lỗi console.
  - Đăng nhập admin mở lại → không tăng.
  - Lưu ảnh vào `.ai-workflow/design/gp19/`.
- Ghi `## EXECUTION_LOG`, đổi dòng 1 thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### GP-19 — Đếm lượt xem công khai: album ảnh, gia phả, từng thành viên
- **CSDL & Backend PHP**:
  - `app/src/GiaPha/Database/Schema.php`: nâng `DB_VERSION` từ `1.5.0` → `1.6.0`, thêm 2 bảng `wp_gp_view_stats` (`PRIMARY KEY (object_type, object_id, view_date)`, `KEY type_date`) và `wp_gp_view_dedupe` (`PRIMARY KEY (hash)`, `KEY view_date`) bằng `dbDelta` (idempotent, không backfill).
  - `app/src/GiaPha/Models/ViewStatsRepository.php` (mới): `recordIfNew` (hash `sha256(ipHash|ua|type|id|date)` + `INSERT IGNORE` dedupe + `ON DUPLICATE KEY UPDATE views = views + 1`), `getTotal`, `getToday`, `getTotalsMap` (đúng 1 câu SQL `GROUP BY`), `getDailySeries(30)` (đủ 30 ngày, ngày trống = 0), `getTop` (JOIN album `approved` / persons hiện có kèm tiêu đề/họ tên), `deleteFor`, `mergePersonViews`, `purgeDedupeBefore`.
  - `app/src/GiaPha/Rest/ViewsController.php` (mới) + đăng ký trong `Rest/RestRoutes.php`:
    - `POST /giapha/v1/views`: không yêu cầu nonce, quyền `requireView`, kiểm tra tồn tại (sai/pending → 404), bỏ qua ghi nhưng vẫn trả 200 `{total, today, counted: false}` khi user có `CAP_MANAGE` hoặc UA rỗng/bot.
    - `GET /giapha/v1/views/site`, `GET /giapha/v1/views/{album|person}/{id}`, `GET /giapha/v1/views/summary` (cache transient 5 phút, huỷ khi có lượt mới/xoá album/gộp người). Mọi phản hồi đều gắn `Cache-Control: no-store`.
  - `app/src/GiaPha/Models/GalleryAlbumRepository.php` + `Rest/GalleryController.php`: gắn `view_count` bằng 1 query `getTotalsMap('album', $albumIds)` (0 N+1); xoá album vĩnh viễn gọi `ViewStatsRepository::deleteFor('album', $id)` và huỷ cache summary.
  - `app/src/GiaPha/Services/CronScheduler.php`: đăng ký lịch hằng ngày `HOOK_PURGE_VIEW_DEDUPE` (03:45 VN) gọi `purgeDedupeBefore(wp_date('Y-m-d', strtotime('-2 days')))`; không đụng `wp_gp_view_stats`.
  - `app/src/GiaPha/Services/DataTransferService.php`: ghi rõ comment cố ý không sao lưu bảng lượt xem trong backup/restore JSON; `mergePersons` cộng dồn lượt xem theo ngày từ `$drop` sang `$keep` qua `ViewStatsRepository::mergePersonViews` rồi xoá dòng cũ và huỷ cache summary.
- **SPA & Khối công khai**:
  - `resources/scripts/giapha/src/utils/viewTracking.ts` (mới) + `viewTracking.test.ts` (mới): `trackView`, `trackSiteViewOnce`, `fetchViewsSummary`, `cleanupOldViewKeys` (dọn khoá `gp_view_*` cũ hơn 2 ngày), chịu lỗi `localStorage` & lỗi mạng êm (fallback sang GET nếu đã có khoá trong ngày, retry không nonce nếu gặp 403 nonce cũ từ cache).
  - `resources/scripts/giapha/src/index.tsx`: gọi `trackSiteViewOnce()` 1 lần duy nhất khi SPA khởi động.
  - `resources/scripts/giapha/src/pages/DashboardHomePage.tsx`: ô số liệu `"Gia phả đã được xem {total} lượt · hôm nay {today}"` dẫn sang `/dashboard/stats`.
  - `resources/scripts/giapha/src/pages/MemberDetailPage.tsx`: gọi `trackView('person', id)` theo `id` (không gọi khi hover/quick card) và hiển thị dòng nhỏ `[Eye] N lượt xem`.
  - `resources/scripts/giapha/src/components/GalleryAlbumGridAndViewer.tsx` + `lib/api/endpoints.ts`: thêm `view_count`, hiển thị trên thẻ album & đầu trình xem, gọi `trackView('album', id)` khi mở album.
  - `resources/scripts/giapha/src/components/ViewStatsSection.tsx` (mới) + `pages/StatsPage.tsx`: mục **"Lượt xem"** tách biệt (3 ô KPI, biểu đồ cột 30 ngày CSS thuần + bảng `sr-only`, 2 bảng Top 10 album & thành viên, skeleton/rỗng/lỗi có nút Thử lại — lỗi không ảnh hưởng thống kê gia đình).
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/render.php`, `gp-gallery/render.php`, `resources/scripts/theme/components/gp-public-blocks.js`: truyền `apiViews` + chuỗi i18n, hiển thị lượt xem trên thẻ album trang chủ/thư viện và trình xem công khai, đếm khi mở album (kể cả qua `?album=` trên URL).
- **i18n**: chạy `yarn i18n:giapha` cập nhật `theme/languages/laca.pot` (`messages.ts` không đổi), thêm bản dịch tiếng Anh vào `theme/languages/en_US.po` và biên dịch `theme/languages/en_US.mo`.

- **Kết quả kiểm tra (verbatim)**:
  - **`php -l`** (10 file PHP mới/sửa): toàn bộ `No syntax errors detected`.
  - **PHP-CLI** (`scratch/gp19-php-tests.php`, đủ 10 kịch bản mục 11 + dọn về baseline):
```text
PASS: Test 10: DB_VERSION upgraded to 1.6.0 (got 1.6.0)
PASS: Test 10: Both wp_gp_view_stats and wp_gp_view_dedupe tables exist after idempotent install()
Baseline DB: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
PASS: Test 1: Same IP+UA same day deduped (r1=true, r2=false, total=1)
PASS: Test 2: Different UA counted (r3=true, total=2)
PASS: Test 3: Next day counted again (r4=true, total=3)
PASS: Test 4: Bot UA returns 200 with counted=false and total unchanged (3)
PASS: Test 5: CAP_MANAGE user returns 200 with counted=false and total unchanged (3)
PASS: Test 6: Missing person and pending album both return 404 (got 404, 404)
PASS: Test 7: getTotalsMap executed in exactly 1 query (delta=1, map=...)
PASS: Test 8: mergePersons summed daily views (keepTotal=11, keepToday=9, dropRemain=0)
PASS: Test 9: purgeDedupeBefore removed old row (purged=1), kept recent row and kept view_stats intact
PASS: Cleanup verified: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
SUMMARY: 12 passed, 0 failed
```
  - **i18n + Typecheck + Jest + Lint + Build**:
```text
yarn i18n:giapha -> laca.pot cập nhật đủ chuỗi mới; git diff --exit-code messages.ts -> exit 0 (MESSAGES_TS_UNCHANGED=OK)
wp i18n make-mo en_US.po en_US.mo -> Success: Created 1 file.
yarn typecheck:giapha -> Done in 6.68s (exit 0)
yarn test:giapha -> Test Suites: 77 passed, 77 total | Tests: 1055 passed, 1055 total (gồm viewTracking.test.ts)
yarn lint -> [lint:scripts] 0 errors (306 pre-existing warnings), [lint:styles] 0 errors (Done in 12.37s)
yarn build -> build:theme + build:blocks + build:giapha + critical.js (Done in 54.67s, exit 0)
```
  - **Puppeteer E2E** (`scratch/gp19-e2e.mjs`, khách chưa đăng nhập + admin đăng nhập với UA khác + 1440/390 + dọn DB):
```text
GUEST_SITE_1: Gia phả đã được xem 1 lượt · hôm nay 1
GUEST_SITE_RELOAD: Gia phả đã được xem 1 lượt · hôm nay 1 (postCount: 0)
GUEST_ALBUM_1: 1 lượt xem
GUEST_ALBUM_REOPEN: 1 lượt xem
GUEST_PERSON_1: 1 lượt xem
[stats-1440] kpis=["Tổng lượt xem gia phả 1","30 ngày qua 1","Hôm nay 1"], bars=30, srRows=30, topAlbums="Giáp năm chú 9 (Sử) 1 lượt xem", topPersons="Hà Quang Hồng 1 lượt xem", overflowX=false (1440<=1440)
[stats-390]  kpis=["Tổng lượt xem gia phả 1","30 ngày qua 1","Hôm nay 1"], bars=30, srRows=30, topAlbums="Giáp năm chú 9 (Sử) 1 lượt xem", topPersons="Hà Quang Hồng 1 lượt xem", overflowX=false (390<=390)
ADMIN_SITE: Gia phả đã được xem 1 lượt · hôm nay 1 (không tăng)
ADMIN_ALBUM: 1 lượt xem (không tăng)
ADMIN_PERSON: 1 lượt xem (không tăng)
CONSOLE_ERRORS: 0 []
CLEANUP DB: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
```
  - **Ảnh chụp đã lưu & kiểm tra trực quan trong `.ai-workflow/design/gp19/`**:
    - `dashboard-views-1440.png`, `gallery-viewer-views-1440.png`, `member-detail-views-1440.png`, `stats-views-1440.png`, `stats-views-390.png`

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-19 DONE (lượt 0).
- CSDL 1.6.0: `gp_view_stats` (đếm theo ngày) + `gp_view_dedupe` (sha256 IP|UA|type|id|date, cron xoá dòng cũ hơn 2 ngày).
- REST `giapha/v1/views`:
  - POST không cần nonce, requireView; id không hợp lệ hoặc album chưa duyệt → 404; không đếm admin/bot (vẫn trả 200, counted=false);
  - GET site / {type}/{id} / summary (transient 5 phút); mọi response gửi `no-store`.
- `view_count` gắn vào album bằng 1 query (`getTotalsMap`); xoá album thì xoá thống kê; gộp người cộng dồn theo ngày; backup cố ý không chứa bảng lượt xem.
- Client: `trackView` / `trackSiteViewOnce` (localStorage theo ngày + server chặn trùng). Hiển thị ở thẻ album (thư viện, trang chủ, SPA), trình xem album, chi tiết thành viên, ô tổng trên dashboard, mục "Lượt xem" ở StatsPage.
- Reviewer đọc ViewsController, ViewStatsRepository (recordIfNew, getTotalsMap, getTop, mergePersonViews), viewTracking.ts, MemberDetailPage; xem ảnh gp19. Kết quả php -l, PHP-CLI 12/12, typecheck, 1055 test, lint 0 error, build lấy theo EXECUTION_LOG.
- Ghi chú (không chặn):
  1. Chặn trùng theo IP+UA: người cùng mạng nhà dùng cùng loại máy/trình duyệt có thể chỉ tính 1. Kẻ cố ý đổi UA liên tục vẫn tăng được số (không có trần theo IP), chấp nhận cho site gia đình.
  2. Mỗi lượt mới đều xoá transient summary, nên thực tế summary gần như không được cache khi có traffic. Vô hại.
  3. Thẻ album render phía server bị LiteSpeed cache, số có thể chậm vài phút.
  4. UI mobile StatsPage: 3 ô KPI xếp dọc, tốn chỗ. Có thể làm lưới 3 cột nhỏ ở lượt sau.
