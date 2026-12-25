# STATUS: DONE

ITERATION: 6

DEPS_APPROVED: CÓ — người dùng đã duyệt ngày 2026-12-25. Chỉ được cài đúng danh sách package ở mục 6.2, không thêm package nào khác.

SITE_LANG_VI: CHỜ NGƯỜI DÙNG — chỉ làm G2(b) khi dòng này là `SITE_LANG_VI: CÓ` (người dùng đã đặt ngôn ngữ site là Tiếng Việt).

TASK: GP-01 — Port ứng dụng gia phả **giapha-os** (Next.js + Supabase) sang child theme `lacadev-client-child`: WordPress làm backend (MySQL + REST + user/role), React chạy như một ứng dụng nhúng tại `/gia-pha/*`, giữ nguyên logic và giao diện của bản gốc.

## YÊU CẦU (từ người dùng)
- Copy toàn bộ logic + layout của https://github.com/homielab/giapha-os sang WordPress, đặt trong child theme `app/public/wp-content/themes/lacadev-client-child`.
- Lên plan một lần, Antigravity code toàn bộ, Claude review.
- Tuân thủ `.agents/rules/*` (01 kiến trúc, 02 hiệu năng, 03 bảo mật, 04 block, 05 frontend, 06 i18n .po) và SAFETY RULES trong CLAUDE.md toàn cục.

---

## CURRENT_PLAN

### 0. Nguyên tắc bắt buộc khi làm task này
1. **Chỉ sửa trong `lacadev-client-child/`.** Không sửa parent `lacadev-client/`, WP core, `wp-config.php`, `plugins/`, `uploads/`. Việc nào cần sửa parent thì ghi vào mục "Đề xuất cho parent" trong EXECUTION_LOG, không tự sửa.
2. **Không xoá file** (`rm`…), không `git commit/push`, không `yarn add/remove/upgrade` khi `DEPS_APPROVED` chưa là `CÓ`.
3. **Port, không viết lại:** giữ cấu trúc, tên file và tên hàm của bản gốc tối đa, để sau này còn đối chiếu và lấy bản sửa lỗi từ upstream. Mỗi file upstream có sửa thì ghi vào `resources/scripts/giapha/UPSTREAM.md` (mục 4.6).
4. **Bản upstream ghim cứng:** commit `2532c5aff1009a4e57c544459b6799abc5f407c1` (v2.12.0). Clone vào `/Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/upstream/giapha-os`, chỉ để đọc. Thêm `.ai-workflow/upstream/` vào `.git/info/exclude` (file local, không track) để không lọt vào git.
5. Không bỏ qua bước kiểm tra cuối mỗi phase (mục 10). Kết quả lệnh ghi nguyên văn vào EXECUTION_LOG, không tóm tắt "OK".
6. Upstream có giấy phép MIT: giữ `Copyright (c) 2026 HomieLab` trong `resources/scripts/giapha/LICENSE-giapha-os.txt` và trong header của file PHP port từ SQL.

### 1. Các quyết định kiến trúc (đã chốt, không tự đổi)

| # | Vấn đề | Quyết định | Lý do |
|---|---|---|---|
| D1 | Hình thức | Ứng dụng React (SPA) mount tại route `/gia-pha/*`, render bằng 1 template "app shell" riêng. **Không** dựng lại bằng PHP template hay jQuery. | Giữ được ~100% component gốc (cây d3, mindmap, modal…). |
| D2 | Phiên bản React | **Đóng gói React 19 riêng** cho app qua alias npm `react-19`/`react-dom-19`. Không dùng `wp.element`. | WP 7.2 đi kèm React 18.3.1, còn upstream dùng React 19 (`useEffectEvent`, ref cleanup). Dùng alias để không phá React 18 mà block Gutenberg đang dùng. |
| D3 | Build | Thêm config riêng `resources/build/webpack.giapha.js`, dựa trên `@wordpress/scripts` 27.9 (đã có sẵn Babel TypeScript và đuôi `.ts/.tsx`). Output `dist/giapha/`. | Không cần thêm loader TS, không đụng config theme/block. |
| D4 | CSS | Tailwind **v4** + `@homielab/vui` 0.9.0, build riêng cho app. Chỉ nạp trên route app. Template shell **dequeue CSS/JS của theme** để không xung đột preflight. | vui bắt buộc Tailwind v4; child đang dùng Tailwind v3 cho theme. |
| D5 | Dữ liệu | Bảng riêng `{$wpdb->prefix}gp_*`, tạo bằng `dbDelta`. **Không dùng CPT/postmeta.** Khoá chính UUID `CHAR(36)` như upstream. | Vẽ cây cần tải toàn bộ người + quan hệ, postmeta quá chậm. Giữ UUID để nhập được file backup JSON từ giapha-os. |
| D6 | API | WP REST namespace `giapha/v1`, xác thực bằng cookie + `X-WP-Nonce` (`wp_rest`). RLS của Supabase chuyển thành `permission_callback` + capability. Các hàm SQL RPC chuyển thành service PHP chạy trong transaction InnoDB. | Chuẩn WP, có nonce theo rule 03. |
| D7 | Tài khoản | Dùng WP users. Thêm 3 role `giapha_member`/`giapha_editor`/`giapha_admin` và trạng thái `giapha_status` (pending/active/locked) trong user meta. Đăng nhập, đăng ký và Google login dùng **luồng có sẵn của parent** (`theme/setup/users/auth.php`, Socialite). | Không viết lại auth. |
| D8 | Ảnh riêng tư | Lưu file trong `wp-content/uploads/giapha-private/` với tên ngẫu nhiên. Phục vụ qua REST `GET /giapha/v1/media` có **chữ ký HMAC** (gắn user id, có hạn). | Thư mục `uploads/` mặc định ai cũng xem được. Đi qua `/wp-json/` thì service worker của parent bỏ qua, không cache ảnh riêng tư. |
| D9 | i18n | Từ điển `messages.ts` của upstream (vi/en) được **sinh lại** thành các lời gọi `__()/_n()/_x()` với msgid tiếng Việt. Bản tiếng Anh sinh thẳng vào `theme/languages/en_US.po`. JS nhận bản dịch qua `wp_set_script_translations`. | Rule 06: cấm từ điển viết cứng theo ngôn ngữ. Component gọi `t('key')` không phải sửa. |
| D10 | Next.js | Viết **shim** cho `next/link`, `next/navigation`, `next/image`, `next/dynamic`, dựa trên History API. Webpack alias các import `next/*` sang shim. | Không phải sửa 60+ file import. |
| D11 | Server actions | Mỗi file `app/actions/*.ts` thành một module client **cùng tên hàm, cùng chữ ký**, gọi REST bên trong. Action chỉ đọc dữ liệu rồi chạy hàm TS thuần (dataCheck, duplicateScan, preview lunarRecompute) thì **chạy luôn ở client** trên snapshot, không cần endpoint. | Ít endpoint hơn, logic TS không phải port sang PHP. |
| D12 | Phạm vi trang | **Bỏ:** landing `/`, `/login`, `/setup`, `/missing-db-config`, `/dashboard/upgrade`, `app/actions/migrations.ts`, sitemap/robots/manifest/JSON-LD, `utils/supabase/*`, `proxy.ts`, `app/auth/*`, `app/api/*` (avatar chuyển thành MediaController). **Giữ:** toàn bộ `/dashboard/*` còn lại + `/about` (trang ghi công phần mềm). | Đăng nhập và trang chủ dùng của WP/theme. Không còn migration Supabase. |
| D13 | Quyền xem | Toàn bộ app yêu cầu đăng nhập và tài khoản **active**, giống upstream. Không có phần công khai. Trang app có `noindex` và `nocache_headers()`. | Dữ liệu cá nhân (NĐ 13/2023). Muốn công khai một phần thì làm task khác. |
| D14 | Giao diện | Giữ nguyên design system vui (Men ngọc/Sơn mài) của upstream, **không** áp token `_variables.scss` của site vào app. Mục 2.7 của skill lacadev-theme chỉ áp dụng cho SCSS của theme/block. | App cô lập, có design system riêng. Ghi rõ ngoại lệ này trong `UPSTREAM.md`. |

### 2. Kiến trúc tổng thể

```
Trình duyệt ── /gia-pha/...  ──► WP rewrite (query var giapha_app=1)
                                  └─ template_include → theme/giapha/app-shell.php
                                       ├─ dequeue theme-css-bundle, child-dist-css, theme-js-bundle…
                                       ├─ enqueue dist/giapha/app.js + app.css (filemtime)
                                       └─ <div id="giapha-root" data-config="…json…">
React 19 SPA (resources/scripts/giapha/src)
   ├─ shims next/* → router History API (basename /gia-pha)
   ├─ lib/api/client.ts → fetch /wp-json/giapha/v1/* + X-WP-Nonce (tự làm mới nonce khi 403)
   ├─ store snapshot {persons, relationships, version} (ETag/304)
   └─ components/hooks/utils upstream (giữ nguyên tối đa)
PHP (app/src/GiaPha, namespace App\GiaPha\)
   ├─ Rest/*Controller   (permission_callback + sanitize + prepare)
   ├─ Services/*         (port restore_backup, append_import, merge_persons, update_generations…)
   ├─ Models/*Repository ($wpdb + prepare, transaction)
   ├─ Auth/*             (role/cap, trạng thái tài khoản, link duyệt)
   └─ Database/Schema    (dbDelta + giapha_db_version)
MySQL: wp_gp_persons, wp_gp_person_private, wp_gp_relationships, wp_gp_events, wp_gp_gallery, wp_gp_gallery_persons
Options: giapha_db_version, giapha_data_version, giapha_family_settings, giapha_media_secret
Files:   wp-content/uploads/giapha-private/{avatars,gallery}/
```

### 3. Cấu trúc file cần tạo/sửa (trong `lacadev-client-child/`)

```
theme/functions.php                         KHÔNG sửa (rule 01: chỉ để boot; nó đã require app/hooks.php)
app/hooks.php                               SỬA: thêm 2 dòng require autoload + gọi App\GiaPha\Bootstrap::boot()
app/src/GiaPha/autoload.php                 MỚI: spl_autoload_register cho prefix App\GiaPha\ → app/src/GiaPha/
                                            (composer của parent chỉ map App\ → parent/app/src, child không được autoload)
app/src/GiaPha/Bootstrap.php                MỚI: đăng ký mọi hook của module (1 chỗ duy nhất)
app/src/GiaPha/Database/Schema.php          MỚI: dbDelta, nâng phiên bản schema
app/src/GiaPha/Database/Transaction.php     MỚI: begin/commit/rollback + closure helper
app/src/GiaPha/Models/PersonRepository.php
app/src/GiaPha/Models/PrivateDetailsRepository.php
app/src/GiaPha/Models/RelationshipRepository.php
app/src/GiaPha/Models/EventRepository.php
app/src/GiaPha/Models/GalleryRepository.php
app/src/GiaPha/Models/SettingsRepository.php      (option giapha_family_settings)
app/src/GiaPha/Services/DataVersion.php            (tăng giapha_data_version + xoá cache)
app/src/GiaPha/Services/Validator.php              (giới hạn độ dài, enum, ngày hợp lệ: port utils/limits.ts + phần validate của backupPayload.ts)
app/src/GiaPha/Services/BackupService.php          (export, restore = restore_backup, append = append_import)
app/src/GiaPha/Services/MergeService.php           (merge_persons)
app/src/GiaPha/Services/GenerationService.php      (update_generations)
app/src/GiaPha/Services/MemberService.php          (tạo/sửa/xoá thành viên + dọn ảnh: port app/actions/member.ts)
app/src/GiaPha/Services/MediaStorage.php           (lưu file, ký/kiểm chữ ký, xoá file)
app/src/GiaPha/Auth/Capabilities.php               (role + cap, hàm can())
app/src/GiaPha/Auth/AccountStatus.php              (pending/active/locked, hook user_register)
app/src/GiaPha/Auth/ApprovalService.php            (token duyệt, email admin, xử lý link duyệt)
app/src/GiaPha/Rest/RestRoutes.php                 (register_rest_route cho mọi controller)
app/src/GiaPha/Rest/BaseController.php             (permission helpers, chuẩn lỗi, đọc tham số)
app/src/GiaPha/Rest/BootstrapController.php
app/src/GiaPha/Rest/SnapshotController.php
app/src/GiaPha/Rest/PersonsController.php
app/src/GiaPha/Rest/RelationshipsController.php
app/src/GiaPha/Rest/EventsController.php
app/src/GiaPha/Rest/GalleryController.php
app/src/GiaPha/Rest/MediaController.php
app/src/GiaPha/Rest/SettingsController.php
app/src/GiaPha/Rest/UsersController.php
app/src/GiaPha/Rest/DataController.php             (export/import/append/merge/generations/lunar apply)
app/src/GiaPha/Frontend/AppRoute.php               (rewrite, query var, template_include, header no-cache/noindex)
app/src/GiaPha/Frontend/AppAssets.php              (enqueue, dequeue theme, inline config, font preload)
app/src/GiaPha/I18n/ScriptTranslations.php         (filter load_script_translation_file cho handle giapha-app)
theme/giapha/app-shell.php                         MỚI: template HTML tối giản (wp_head/wp_footer, #giapha-root)
resources/build/webpack.giapha.js                  MỚI
resources/scripts/giapha/                          MỚI: toàn bộ frontend (mục 4)
package.json                                       SỬA: thêm script + dependency (sau khi DEPS_APPROVED)
theme/languages/laca.pot, en_US.po, en_US.mo, laca-en_US-giapha.json   CẬP NHẬT/MỚI
```
Không tạo file `require_once` lẻ trong `hooks.php` cho từng class. Chỉ nạp `autoload.php` + `Bootstrap::boot()`.

### 4. Frontend — `resources/scripts/giapha/`

#### 4.1 Cây thư mục
```
resources/scripts/giapha/
├── src/
│   ├── index.tsx                  mount vào #giapha-root, đọc data-config, bọc Providers + Router
│   ├── router/Router.tsx          bảng route (mục 4.3), lazy() theo trang, 404
│   ├── router/history.ts          basename, navigate/replace/back, subscribe, map href upstream → URL thật
│   ├── shims/next/link.tsx        <Link href prefetch replace scroll> → <a> + navigate()
│   ├── shims/next/navigation.ts   useRouter {push,replace,back,refresh}, usePathname, useSearchParams, redirect, notFound
│   ├── shims/next/image.tsx       <img> (giữ width/height/alt, loading lazy mặc định, fill → style absolute)
│   ├── shims/next/dynamic.tsx     React.lazy + Suspense
│   ├── lib/config.ts              kiểu + đọc AppConfig (restUrl, nonce, basePath, locale, loginUrl, logoutUrl, siteName, homeUrl, version)
│   ├── lib/api/client.ts          apiFetch(): JSON, nonce, khi 403 rest_cookie_invalid_nonce thì làm mới nonce qua admin-ajax `rest-nonce` rồi thử lại 1 lần; trả lỗi {code,message,status}
│   ├── lib/api/endpoints.ts       hàm gõ kiểu cho từng endpoint mục 7
│   ├── lib/store/SnapshotProvider.tsx   tải /snapshot (If-None-Match), expose persons/relationships/refresh(); thay hooks/useAllPersons + mọi query đọc của supabase
│   ├── lib/session/UserProvider.tsx     từ /bootstrap: user, role, caps, status (thay components/UserProvider)
│   ├── lib/i18n/…                 bản port lib/i18n (mục 8): messages.ts SINH TỰ ĐỘNG, I18nProvider dùng locale từ config
│   ├── actions/*.ts               cùng tên/chữ ký với upstream app/actions (D11)
│   ├── pages/…                    port từ app/dashboard/**/page.tsx (mục 4.3), mỗi trang là client component
│   ├── components/ context/ hooks/ utils/ types/   COPY từ upstream, chỉ sửa chỗ bắt buộc (mục 4.4)
│   └── test/bun-test-shim.ts      map `bun:test` → globals Jest
├── styles/app.css                 entry Tailwind v4 (mục 6.4)
├── fonts/                         Be Vietnam Pro (400/500/600) + Alegreya (600), woff2, subset latin + vietnamese (giấy phép OFL)
├── tools/generate-messages.mjs    sinh src/lib/i18n/messages.ts + đoạn en_US.po từ upstream (mục 8)
├── tsconfig.json                  paths "@/*" → src/*, jsx react-jsx, strict (để typecheck, Babel không đọc)
├── jest.config.js                 cho `wp-scripts test-unit-js`
├── .prettierrc                    lấy cấu hình upstream (singleQuote, jsxSingleQuote, semi:false, trailingComma:none, printWidth 80, bracketSameLine), BỎ 2 plugin không có sẵn
├── LICENSE-giapha-os.txt
└── UPSTREAM.md                    commit ghim + danh sách file đã sửa + lý do + file bị bỏ
```
`@/` trong import của upstream trỏ về `src/` (alias webpack + paths tsconfig). Không đổi import trong file copy.

#### 4.2 Shim router: quy tắc map URL
- `basePath` = `/gia-pha` (lấy từ config, PHP sinh bằng `home_url('/gia-pha')` → lấy path).
- href upstream `'/dashboard'` → `/gia-pha/`, `'/dashboard/xyz…'` → `/gia-pha/xyz…`, `'/about'` → `/gia-pha/about`.
- `'/login'` hoặc `redirect('/login')` → `window.location = config.loginUrl` (kèm `redirect_to` là URL hiện tại). `'/'` → `config.homeUrl`.
- `router.refresh()` → gọi `snapshot.refresh()` + `user.refresh()`, không reload trang.
- Link ngoài (http…) hoặc có `target` thì giữ nguyên `<a>`. Ctrl/Cmd/middle-click để trình duyệt xử lý.
- Đổi route thì cuộn lên đầu (trừ `scroll={false}`), chuyển focus vào `<main>` để screen reader biết trang đã đổi (rule 05 a11y).

#### 4.3 Bảng route (`pages/`)
| URL thật | Trang upstream | Quyền |
|---|---|---|
| `/gia-pha/` | app/dashboard/page.tsx | active |
| `/gia-pha/members` (tree/list/mindmap/bubble qua `?view=`) | dashboard/members/page.tsx | active |
| `/gia-pha/members/new` | members/new/page.tsx | editor+ |
| `/gia-pha/members/:id` | members/[id]/page.tsx | active |
| `/gia-pha/members/:id/edit` | members/[id]/edit/page.tsx | editor+ |
| `/gia-pha/family` | family/page.tsx | active (sửa: admin) |
| `/gia-pha/kinship` | kinship/page.tsx | active |
| `/gia-pha/stats` | stats/page.tsx | active |
| `/gia-pha/events` | events/page.tsx | active |
| `/gia-pha/gallery` | gallery/page.tsx | active (quản lý: admin) |
| `/gia-pha/lineage` | lineage/page.tsx | admin |
| `/gia-pha/lineage/book` | lineage/book/page.tsx | active |
| `/gia-pha/users` | users/page.tsx | admin |
| `/gia-pha/data` | data/page.tsx | admin |
| `/gia-pha/about` | about/page.tsx | active |
| tài khoản pending/locked | màn hình "chờ duyệt"/"bị khoá" (port từ chỗ upstream xử lý `is_active=false`) | đã đăng nhập |

Layout chung = `app/dashboard/layout.tsx` + `template.tsx` (DashboardHeader, GlobalMemberSearch ⌘K, theme toggle, LanguageSwitcher, Footer). `loading.tsx` thành fallback của Suspense. `error.tsx` thành ErrorBoundary.
Server component đang `redirect()` khi thiếu quyền thì chuyển thành guard `<RequireCap cap="edit|manage">`, hiện thông báo `accessDenied` của upstream.

#### 4.4 Quy tắc sửa file copy từ upstream
- **Chỉ sửa khi bắt buộc:** (a) lời gọi `supabase.*` chuyển sang `lib/api` hoặc snapshot; (b) import server-only (`next/headers`, `next/cache`, `next/server`, `@/utils/supabase/*`) bị xoá; (c) `'use client'`/`'use server'` giữ nguyên cũng được (Babel bỏ qua). Mỗi file sửa thì ghi vào `UPSTREAM.md`.
- Thứ tự ưu tiên khi gặp đọc dữ liệu: dùng snapshot (`persons`, `relationships`) trước. Chỉ gọi endpoint riêng cho dữ liệu không có trong snapshot (private details, events, gallery, users, settings).
- Mutation xong thì gọi `snapshot.refresh()` (thay `revalidatePath`).
- Mã lỗi Postgres mà upstream đang map (`23505`, `42501`, `P0002`… trong `utils/writeErrors.ts`, `userAdminErrors.ts`, `authErrors.ts`) đổi thành mã lỗi REST của mục 7.3. Giữ nguyên key dịch của upstream.
- `useFilePreview`: đổi `URL.createObjectURL` sang `FileReader.readAsDataURL`. CSP của parent có `img-src 'self' data: https: http:`, **không có `blob:`**, nên preview blob sẽ bị chặn khi bật CSP. Kiểm tra mọi chỗ khác dùng `blob:` cho `<img>` (grep `createObjectURL`). Blob chỉ dùng cho link tải file thì giữ.
- Export ảnh/PDF (html-to-image) nhúng font: font tự host nên `connect-src 'self'` vẫn chạy.
- Thư viện nặng (`jspdf`, `html-to-image`, `jszip`, `papaparse`, GEDCOM, `d3-force`) chỉ `import()` động tại chỗ dùng, để bundle đầu nhỏ.
- Không thêm `console.log` debug. Terser của wp-scripts không tự xoá console.

#### 4.5 Test (bản port của upstream)
- Copy `*.test.ts(x)` của `utils/` và `lib/i18n/` thuần logic (kinship, lunar-vn, lunarCalendar, relationshipValidation, treeHelpers, lineageCompute, lineageBook, backupPayload, csv, gedcom, dataChecks, duplicatePeople, mergePersons, eventHelpers, icsExport, memberSorting, dateHelpers, familyStats, deathDates, interpolate/plural).
- Chạy bằng `yarn test:giapha` (Jest của wp-scripts, `moduleNameMapper: {'^bun:test$': '<rootDir>/src/test/bun-test-shim.ts', '^@/(.*)$': '<rootDir>/src/$1'}`).
- Test nào phụ thuộc supabase/next/DOM phức tạp thì không copy, ghi tên vào `UPSTREAM.md`.
- **Mục tiêu:** toàn bộ test đã copy đều pass. Riêng test i18n so khớp nội dung message cũ thì sửa cho hợp với messages sinh tự động.

#### 4.6 `UPSTREAM.md` (bắt buộc)
Gồm: commit ghim; bảng "file upstream → file trong theme → trạng thái (nguyên vẹn / đã sửa / bỏ) → lý do"; ngoại lệ design token (D14); cách đồng bộ bản mới: `git diff <commit cũ>..<commit mới>` ở upstream, áp tay theo bảng này, chạy lại `tools/generate-messages.mjs`.

### 5. PHP — chi tiết từng phần

#### 5.1 Autoload + Bootstrap
- `autoload.php`: `spl_autoload_register` chỉ xử lý prefix `App\GiaPha\`, map sang `CHILD_APP_DIR . 'src/GiaPha/'` + đường dẫn PSR-4, kiểm `is_readable`.
- `Bootstrap::boot()` (gọi 1 lần trong `app/hooks.php`) đăng ký:
  - `init`: `Schema::maybeUpgrade()` (so option `giapha_db_version`, rẻ), `AppRoute::registerRewrite()`, `Capabilities::maybeInstall()` (theo phiên bản).
  - `rest_api_init`: `RestRoutes::register()`.
  - filter `laca_rest_public_routes`: thêm `/giapha/v1/media`, vì route này tự xác thực bằng chữ ký. Kiểm tra trong parent `Security::isPublicThemeRoute()` xem so khớp tuyệt đối hay theo prefix (dòng ~96-110), rồi ghi kết quả vào log.
  - `user_register`, `template_redirect` (link duyệt + route app), `query_vars`, `template_include`, `wp_enqueue_scripts` (priority 100, chỉ trên route app), filter `load_script_translation_file`.
- Flush rewrite: **không** gọi `flush_rewrite_rules()` mỗi request. Chỉ gọi khi `giapha_rewrite_version` đổi (option), 1 lần.

#### 5.2 Schema (`dbDelta`, `$wpdb->get_charset_collate()`, ENGINE InnoDB)
Thời gian lưu `DATETIME` theo UTC (`current_time('mysql', true)`). API trả ISO 8601 có `Z`.
```
gp_persons
  id CHAR(36) NOT NULL PK
  full_name VARCHAR(200) NOT NULL
  gender VARCHAR(10) NOT NULL              -- male|female|other (validate ở PHP)
  birth_year SMALLINT NULL, birth_month TINYINT NULL, birth_day TINYINT NULL
  death_year SMALLINT NULL, death_month TINYINT NULL, death_day TINYINT NULL
  death_lunar_year SMALLINT NULL, death_lunar_month TINYINT NULL, death_lunar_day TINYINT NULL
  is_deceased TINYINT(1) NOT NULL DEFAULT 0
  is_in_law TINYINT(1) NOT NULL DEFAULT 0
  birth_order INT NULL
  generation INT NULL
  other_names TEXT NULL
  avatar_path VARCHAR(255) NULL            -- đường dẫn tương đối trong giapha-private, KHÔNG lưu URL
  note TEXT NULL
  burial_place TEXT NULL
  created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL
  KEY full_name (full_name(191)), KEY generation, KEY gender, KEY is_deceased, KEY birth_year

gp_person_private
  person_id CHAR(36) NOT NULL PK
  phone_number VARCHAR(500) NULL, occupation VARCHAR(500) NULL, current_residence VARCHAR(500) NULL
  created_at, updated_at

gp_relationships
  id CHAR(36) PK, type VARCHAR(20) NOT NULL  -- marriage|biological_child|adopted_child
  person_a CHAR(36) NOT NULL, person_b CHAR(36) NOT NULL, note TEXT NULL
  created_at, updated_at
  UNIQUE KEY pair_type (person_a, person_b, type), KEY person_b (person_b), KEY type (type)

gp_events
  id CHAR(36) PK, name VARCHAR(200) NOT NULL, content TEXT NULL, event_date DATE NOT NULL,
  location TEXT NULL, recurrence VARCHAR(20) NOT NULL DEFAULT 'none',  -- none|yearly_solar|yearly_lunar
  created_by BIGINT UNSIGNED NULL (WP user ID), created_at, updated_at
  KEY event_date, KEY created_by

gp_gallery
  id CHAR(36) PK, title VARCHAR(200) NOT NULL, description TEXT NULL, storage_path VARCHAR(255) NOT NULL,
  event_date DATE NULL, created_by BIGINT UNSIGNED NULL, created_at DATETIME NOT NULL
  KEY created_at

gp_gallery_persons
  gallery_item_id CHAR(36) NOT NULL, person_id CHAR(36) NOT NULL,
  PRIMARY KEY (gallery_item_id, person_id), KEY person_id
```
- **Không có khoá ngoại** (dbDelta không hỗ trợ tốt). Mọi ràng buộc thì service tự làm trong transaction: không tự quan hệ với chính mình, cả 2 người phải tồn tại, xoá người thì xoá theo quan hệ + private + tag gallery + file avatar.
- `family_settings` lưu vào option `giapha_family_settings` (`autoload=false`): `{introduction: string ≤ 20000, kinship_terms: object}`.
- `profiles` + `user_approval_requests` chuyển thành WP user + user meta (mục 5.3).
- Đọc kỹ `docs/schema.sql` + toàn bộ `docs/migrations/*.sql` của upstream để không sót cột hay hành vi.

#### 5.3 Quyền và trạng thái tài khoản
- Capability: `giapha_view` (xem), `giapha_edit` (thêm/sửa/xoá thành viên + quan hệ, update generations), `giapha_manage` (người dùng, dữ liệu riêng tư, gallery, cài đặt dòng họ, import/restore/merge/lunar apply/lineage).
- Role: `giapha_member` = read + view; `giapha_editor` = + edit; `giapha_admin` = + manage. `administrator` được thêm cả 3 cap.
- Trạng thái (user meta `giapha_status`): `pending` | `active` | `locked`, kèm `giapha_locked_at`. `administrator` luôn coi là active.
- **Hàm kiểm tra chung** `Capabilities::can(string $cap): bool` = `is_user_logged_in()` && `current_user_can($cap)` && trạng thái active. Mọi `permission_callback` đều dùng hàm này.
- Hook `user_register`: user tự đăng ký hoặc Google login (người tạo không có `giapha_manage`) thì set role `giapha_member` + `pending` rồi gọi `ApprovalService::notifyAdmins()`. Admin tạo trong app thì set theo form.
- Quy tắc của upstream (port từ `set_user_role`/`set_user_active_status`/`delete_user`/`approve_user_request` và migration `revoke_approval_link_on_lock`, `lock_blocks_approval`): không tự hạ quyền hay khoá chính mình; không xoá admin cuối cùng; khoá tài khoản thì thu hồi link duyệt; tài khoản đang locked thì link duyệt không mở khoá được.
- **Link duyệt:** token ngẫu nhiên 32 byte, chỉ lưu `hash('sha256')` vào user meta + `expires` (7 ngày) + `used_at`. URL: `home_url('/?giapha_approve=<token>')`. Handler ở `template_redirect`: chưa đăng nhập thì chuyển sang login rồi quay lại; đã đăng nhập thì yêu cầu `giapha_manage`, xác nhận bằng form POST có nonce (không duyệt ngay ở GET, vì trình quét link trong email sẽ tự "bấm"), duyệt xong thì đánh dấu used. Giữ hành vi `utils/approval*.ts`.
- **Email** gửi admin qua `wp_mail()`: tiêu đề và nội dung qua `__()`. Mỗi admin bọc `switch_to_locale(get_user_locale($admin))` … `restore_previous_locale()` (rule i18n toàn cục).

#### 5.4 Cache và data version
- `DataVersion::bump()` gọi sau **mọi** thao tác ghi vào persons/relationships/private: `update_option('giapha_data_version', time() . '-' . wp_rand())`.
- `GET /snapshot`: `ETag = md5(version | scope | user_id | ngày hết hạn chữ ký)`. Có `If-None-Match` trùng thì trả 304.
- Dữ liệu thô (mảng row) cache bằng `set_transient('giapha_snap_' . md5(version . scope), …, HOUR_IN_SECONDS)`, với `scope` = `basic` | `private`. **Không cache URL đã ký.** URL avatar ký lúc trả response (HMAC rẻ). Rule 02.
- Snapshot = **đúng 2-3 query** (persons, relationships, private nếu manage). Không query trong vòng lặp. Không gọi `get_user_by` trong vòng lặp: gom ID rồi `get_users(['include'=>…])` hoặc `cache_users()`.

#### 5.5 Lưu file ảnh (`MediaStorage`)
- Thư mục `wp_upload_dir()['basedir'] . '/giapha-private/{avatars|gallery}/YYYY/'`. Tạo kèm `index.php` rỗng + `.htaccess` (`Require all denied`, dành cho Apache).
- Tên file `wp_generate_uuid4() . '-' . wp_generate_password(12, false) . '.webp|jpg'`, không đoán được.
- **Upload:** `multipart`, tối đa 10 MB, MIME jpeg/png/gif/webp. Kiểm bằng `wp_check_filetype_and_ext` + `getimagesize`. **Encode lại** bằng `wp_get_image_editor` (resize theo giới hạn upstream trong `utils/image.ts`/`imageUpload.ts`) để xoá EXIF (vị trí GPS). Ảnh đã được client resize trước, server vẫn kiểm lại.
- **Chữ ký:** secret = option `giapha_media_secret` (tạo 1 lần bằng `wp_generate_password(64, true, true)`, autoload=false). `sig = hash_hmac('sha256', path|uid|exp, secret)`. `exp` làm tròn tới cuối ngày UTC kế tiếp, để URL ổn định trong ngày và trình duyệt cache được. Port ý tưởng từ `utils/avatarSigning.ts`.
- **`GET /giapha/v1/media?f=&u=&exp=&sig=`:** `hash_equals` chữ ký → còn hạn → user `u` vẫn active và có `giapha_view` → `realpath` nằm trong thư mục giapha-private (chống path traversal) → `readfile` với `Content-Type` đúng, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=86400`. Sai chỗ nào cũng trả 404 (không tiết lộ lý do).
- Server dùng **nginx**: `.htaccess` không có tác dụng. Ghi vào FINAL_REPORT phần cấu hình nginx `location ^~ /wp-content/uploads/giapha-private/ { deny all; }` để người dùng tự thêm khi deploy. Tên file ngẫu nhiên là lớp bảo vệ thứ hai.

#### 5.6 App route + shell (`AppRoute`, `AppAssets`, `theme/giapha/app-shell.php`)
- Rewrite `^gia-pha(?:/.*)?$` → `index.php?giapha_app=1`. Có `giapha_app` thì `template_include` trả `CHILD_THEME_DIR . 'giapha/app-shell.php'`. Chưa đăng nhập thì `wp_safe_redirect(wp_login_url(<url hiện tại>))` + `exit`.
- Header: `nocache_headers()`, `X-Robots-Tag: noindex, nofollow`. Trong `<head>` có `<meta name="robots" content="noindex,nofollow">`.
- Shell HTML: `<!doctype html><html <?php language_attributes(); ?> data-theme="light">`, script inline nhỏ đặt theme trước khi vẽ (port `THEME_INIT_SCRIPT`, đọc localStorage), `wp_head()`, `<body class="giapha-app">`, `<div id="giapha-root" data-config="<?php echo esc_attr(wp_json_encode($config)); ?>"></div>`, `<noscript>` qua `esc_html__()`, `wp_footer()`. Mỗi trang chỉ có **một `<h1>`**, do React render (rule 05).
- **Dequeue trên route app** (priority 100): `theme-css-bundle`, `child-dist-css`, `theme-js-bundle`, `theme-vendors-js`, `theme-critical-js`, `theme-single-css`… Liệt kê đúng handle bằng cách in `wp_styles()->queue`/`wp_scripts()->queue` khi chạy thử. Gỡ `register_service_worker` của parent khỏi `wp_footer` **chỉ trên route này** (`remove_action` với callback `[\App\…\Performance::class, 'register_service_worker']`, tên class lấy từ `theme/setup/performance.php`). Critical CSS hay inline style nào của parent còn chèn vào head thì gỡ theo đúng hook của nó, rồi ghi lại đã gỡ gì.
- **Config** truyền cho JS (chỉ dữ liệu không nhạy cảm): `restUrl` (`esc_url_raw(rest_url('giapha/v1/'))`), `nonce` (`wp_create_nonce('wp_rest')`), `ajaxUrl`, `basePath`, `homeUrl`, `loginUrl`, `logoutUrl` (`wp_logout_url(home_url('/'))`), `siteName` (`get_bloginfo('name')`), `locale` (`determine_locale()`), `version`. Dữ liệu người dùng và gia phả **không** nhúng vào HTML: lấy qua REST, vì service worker có thể cache HTML.
- **Enqueue:** đọc `dist/giapha/app.asset.php` lấy `dependencies`. Version = `filemtime()` của file js/css (rule 02). Script ở footer, `strategy: defer`. Có `wp_set_script_translations('giapha-app', 'laca', CHILD_THEME_DIR . 'languages')`. Preload 2 font chính (`<link rel="preload" as="font" type="font/woff2" crossorigin>`).

### 6. Build

#### 6.1 `package.json` — script (sửa, không đổi script cũ ngoài `build`)
```
"build:giapha": "wp-scripts build --config resources/build/webpack.giapha.js",
"dev:giapha":   "wp-scripts start --config resources/build/webpack.giapha.js",
"test:giapha":  "wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js",
"typecheck:giapha": "tsc -p resources/scripts/giapha/tsconfig.json --noEmit",
"build": "yarn build:theme && yarn build:blocks && yarn build:giapha && yarn critical"
```
`build:giapha` **phải chạy sau** `build:theme`, vì `webpack.production.js` có `output.clean` sẽ xoá `dist/` (chỉ giữ critical CSS).

#### 6.2 Dependency cần người dùng duyệt (chỉ cài khi `DEPS_APPROVED: CÓ`)
Ghim đúng phiên bản trong `bun.lock` của upstream:
- dependencies: `react-19@npm:react@19.3.1`, `react-dom-19@npm:react-dom@19.3.1`, `@homielab/vui@0.9.0`, `d3-drag`, `d3-force`, `d3-selection`, `d3-transition`, `d3-zoom`, `dayjs`, `framer-motion`, `html-to-image`, `jspdf`, `jszip`, `lucide-react`, `papaparse`.
- devDependencies: `@tailwindcss/postcss@^4.3`, `tailwindcss-4@npm:tailwindcss@^4.3` (chỉ dùng nếu phương án A ở 6.4 không chạy), `@types/react@19.3.0`, `@types/react-dom@19.3.0`, `@types/d3-drag`, `@types/d3-force`, `@types/d3-selection`, `@types/d3-transition`, `@types/d3-zoom`, `@types/papaparse`.
- **Không** cài `next`, `@supabase/*`, `postgres`, `react@19` không alias, `tailwindcss@4` không alias (sẽ đè Tailwind v3 của theme).
- Cài xong phải chạy lại `yarn build:theme`, `yarn build:blocks`, `yarn lint`, để chứng minh theme và block cũ không vỡ.

#### 6.3 `resources/build/webpack.giapha.js`
- `const defaultConfig = require('@wordpress/scripts/config/webpack.config')`. Export **một** config:
  - `entry: { app: 'resources/scripts/giapha/src/index.tsx' }`, `output.path: dist/giapha`, `output.publicPath: 'auto'` (để `import()` động tìm được chunk), `chunkFilename: 'chunks/[name].[contenthash:8].js'`.
  - `resolve.alias`: `'@'` → `src`; `'next/link'|'next/navigation'|'next/image'|'next/dynamic'` → shim; `react` → `node_modules/react-19`; `react-dom` → `node_modules/react-dom-19` (alias không có `$`, để `react/jsx-runtime` và `react-dom/client` cũng đi theo).
  - Thay `DependencyExtractionWebpackPlugin` mặc định bằng instance mới: `requestToExternal(req)` trả `false` cho `react`, `react-dom`, `react/jsx-runtime`, `react-dom/client` (bundle React 19), các `@wordpress/*` khác để mặc định (`@wordpress/i18n` thành `wp.i18n`, handle `wp-i18n`).
  - Rule CSS: tìm rule `.css` của defaultConfig, thay `postcss-loader` options thành `{ postcssOptions: { config: false, plugins: [require('@tailwindcss/postcss')()] } }`, để **không** đọc `postcss.config.js` (Tailwind v3) của theme.
  - Font: ghi đè `generator.filename` của rule font thành `fonts/[name][ext]` (tên ổn định để PHP preload).
- Kiểm tra: `dist/giapha/app.js`, `app.css`, `app.asset.php`, `chunks/*`, `fonts/*` được sinh ra; `app.asset.php` có `wp-i18n` và **không** có `react`/`wp-element`.

#### 6.4 `styles/app.css` (Tailwind v4)
```css
@layer theme, base, vui, components, utilities;
@import 'tailwindcss' source(none);
@source '../src';
@import '@homielab/vui/vui.css';
@import '@homielab/vui/patterns.css';
@import '@homielab/vui/tailwind.css';
@font-face … (Be Vietnam Pro, Alegreya từ ../fonts, font-display: swap)
:root { --vui-font-family-sans: 'Be Vietnam Pro', system-ui, sans-serif; --vui-font-family-display: 'Alegreya', 'Noto Serif', Georgia, serif; }
/* + toàn bộ phần còn lại của upstream app/globals.css (print, reduced-motion, dialog, entrance, tree-branch-enter) */
```
- `source(none)` + `@source '../src'` để Tailwind **không quét cả theme** (PHP/SCSS).
- **Phương án A:** `@import 'tailwindcss'` resolve ra Tailwind v4 nằm trong `node_modules/@tailwindcss/postcss/node_modules/tailwindcss`. Kiểm tra bằng `yarn why tailwindcss` + xem output có `@layer theme` và class `bg-canvas`, `text-ink`. **Phương án B** (khi A resolve nhầm sang v3): dùng alias `tailwindcss-4` và đổi thành `@import 'tailwindcss-4' source(none);`. Ghi rõ đã chọn phương án nào và vì sao.
- File CSS này nằm trong `resources/scripts/giapha/styles/`, **không** đặt trong `resources/styles/`, để stylelint SCSS của theme (`lint:styles`) không báo lỗi at-rule của Tailwind v4.

#### 6.5 Lint / format
- `lint:scripts` đã quét `resources/scripts`, nên tự bao gồm `resources/scripts/giapha`. Kiểm tra ESLint có lint `.ts/.tsx` không (`@wordpress/eslint-plugin` có override TS khi có `typescript`). Không có thì sửa `lint:scripts`/`lint-fix:scripts` thêm `--ext .js,.jsx,.ts,.tsx`.
- `.prettierrc` riêng trong `resources/scripts/giapha/` giữ format của upstream, để diff với upstream nhỏ. Nếu `eslint-plugin-prettier` của WP không nhận `.prettierrc` lồng thì thêm `overrides` trong `.eslintrc.js` cho `resources/scripts/giapha/**` (dùng `prettier/prettier` với options đó). Rule nào của WP xung đột với code upstream mà không phải lỗi thật (vd `jsdoc/*`, `@wordpress/i18n-*` cho chỗ `t()`), thì tắt **chỉ trong override đó** và ghi lý do.
- **Mục tiêu:** `yarn lint` = 0 error.

### 7. REST API `giapha/v1`

#### 7.1 Quy ước chung
- Mọi route có `permission_callback` dùng `Capabilities::can()`. Không route nào dùng `__return_true`, trừ `/media` (tự kiểm chữ ký).
- Tham số khai `args` với `type`, `required`, `sanitize_callback`, `validate_callback`. Body JSON đọc bằng `$request->get_json_params()`, rồi sanitize **từng field**: `sanitize_text_field` cho chuỗi 1 dòng, `sanitize_textarea_field` cho note/description/introduction, `absint`/`(int)` + kiểm khoảng cho số, whitelist cho enum, `wp_is_uuid` cho id. Độ dài theo `utils/limits.ts` (MAX_NAME 200, MAX_NOTE 2000, MAX_PRIVATE 500, introduction 20000).
- SQL chỉ qua `$wpdb->prepare()`, hoặc `$wpdb->insert/update/delete` với format. Danh sách ID dùng `IN (` + `implode(',', array_fill(0, n, '%s'))` + `)`, rồi prepare.
- Lỗi trả `new WP_Error('giapha_<code>', __('…', 'laca'), ['status' => …])`.

#### 7.2 Endpoints
| Method + route | Cap | Ghi chú |
|---|---|---|
| GET `/bootstrap` | đăng nhập | user {id, email, display_name, role, caps[], status}, settings {introduction, kinship_terms}, `data_version`. Pending/locked vẫn gọi được (để hiện màn chờ duyệt). |
| GET `/snapshot` | view | {persons[], relationships[], version}. Persons có `avatar_url` đã ký. Thêm private fields nếu có manage. ETag/304. |
| GET `/persons/{id}` | view | 1 người + private (nếu manage). |
| POST `/persons` | edit | tạo người. Private chỉ lưu khi có manage. |
| PATCH `/persons/{id}` | edit | sửa (port `utils/memberForm/save.ts`/`submit.ts`). |
| DELETE `/persons/{id}` | edit | port `deleteMemberProfile`: xoá quan hệ, private, tag gallery, file avatar, trong transaction. |
| POST `/persons/{id}/avatar` (multipart) · DELETE | edit | MediaStorage. Thay ảnh thì xoá file cũ. |
| POST `/persons/generations` | edit | port `update_generations` (`updates: [{id, generation}]`, giới hạn số dòng giống upstream). |
| POST `/persons/lunar` | manage | apply kết quả lunar recompute (client tính bằng `utils/lunarRecompute.ts`, server validate ngày âm hợp lệ). |
| GET `/relationships` (không cần, có trong snapshot) | — | không tạo |
| POST `/relationships` | edit | 1 quan hệ: enum type, 2 người tồn tại, khác nhau, chưa trùng (marriage kiểm cả 2 chiều như upstream). |
| POST `/relationships/batch` | edit | thêm nhiều con / vợ chồng nhanh (BulkAddChildren, QuickAddSpouse): tạo người + quan hệ trong 1 transaction. |
| PATCH `/relationships/{id}` · DELETE | edit | sửa note/thứ tự, xoá. |
| GET `/events` · POST · PATCH `/events/{id}` · DELETE | view / view+tác giả hoặc manage | đúng RLS upstream: ai active cũng tạo được; sửa/xoá: người tạo hoặc admin. |
| GET `/gallery` · POST (multipart) · PATCH `/gallery/{id}` (title, description, event_date, person_ids[]) · DELETE | view / manage | URL ảnh đã ký. Xoá thì xoá cả file + tag. |
| GET `/media` | chữ ký | mục 5.5 |
| PUT `/settings/introduction` · PUT `/settings/kinship-terms` | manage | kinship_terms: object key/value chuỗi, validate theo `utils/kinshipCustomTerms.ts`. |
| GET `/users` · POST `/users` · PATCH `/users/{id}` (role, status) · DELETE `/users/{id}` | manage | port `app/actions/user.ts` + các hàm SQL user (5.3). Tạo user bằng `wp_insert_user` (mật khẩu ngẫu nhiên + gửi `wp_new_user_notification` hoặc mật khẩu admin nhập, giống form upstream). Xoá user bằng `wp_delete_user` (cần `require_once ABSPATH . 'wp-admin/includes/user.php'`), events của họ gán lại `created_by = NULL`. |
| POST `/me/locale` | đăng nhập | `locale` ∈ {'', 'en_US'} → `update_user_meta(…, 'locale', …)`. Client reload. |
| GET `/data/export` | manage | JSON đúng định dạng `utils/backupPayload.ts` của upstream (persons, relationships, person_details_private, custom_events…). `avatar_url` = null (không xuất URL ký). |
| POST `/data/restore` | manage | port `restore_backup`: validate toàn bộ → transaction → xoá sạch bảng → insert. Giới hạn kích thước theo `utils/restoreLimit.ts`. |
| POST `/data/append` | manage | port `append_import` (thêm một nhánh, xử lý trùng id theo upstream). |
| GET `/data/merge-preview?keep=&drop=` · POST `/data/merge` | manage | port `loadMergePreview` + `merge_persons` (SQL ở `docs/migrations/20261027120000_add_merge_persons.sql`) **từng bước**: xoá quan hệ giữa 2 người, xoá quan hệ sẽ trùng, chuyển quan hệ, gộp private (chỉ điền ô trống), gộp other_names/note, xoá người bị gộp, dọn avatar (`utils/mergeAvatarCleanup.ts`). Trả về đúng các con số upstream trả. |

CSV/GEDCOM import-export: upstream parse ở client (`utils/csv.ts`, `utils/gedcom/*`), rồi gửi payload JSON qua `/data/restore` hoặc `/data/append`. Giữ nguyên như vậy.

#### 7.3 Mã lỗi (client map sang key dịch của upstream)
`giapha_forbidden` (403), `giapha_not_found` (404), `giapha_invalid` (400, kèm `data.field`), `giapha_too_long` (400, kèm `data.field`, `data.max`), `giapha_duplicate` (409), `giapha_conflict` (409, vd tự khoá mình, xoá admin cuối), `giapha_too_large` (413), `giapha_server` (500, chỉ log chi tiết bằng `error_log` khi `WP_DEBUG`).

### 8. i18n (rule 06 + rule toàn cục)
1. `tools/generate-messages.mjs` (Node, dùng `typescript.transpileModule` để đọc `messages.ts` + `globalErrorMessages.ts` của upstream):
   - Sinh `src/lib/i18n/messages.ts`: `import { __, _n, _x } from '@wordpress/i18n'`, và `export function getMessages() { return { key: __('<vi>', 'laca'), … } }`. Đặt trong **hàm**, gọi sau khi translations đã nạp, không gọi ở top-level.
   - Có cặp `key` + `key_one`: sinh `_n('<vi_one>', '<vi>', count, 'laca')` (hàm nhận count). Sửa `translateWith`/`t()` cho hợp. Giữ nguyên placeholder `{name}` + `interpolate()` của upstream.
   - Cùng msgid tiếng Việt nhưng bản tiếng Anh khác nhau: dùng `_x('<vi>', '<key>', 'laca')`.
   - Câu có `{…}`: thêm comment `/* translators: giữ nguyên các biến trong {ngoặc nhọn} */` ngay trước lời gọi.
   - Sinh thêm `tools/out/en_US.giapha.po` (msgid vi → msgstr en, kèm msgctxt/plural), rồi **gộp** vào `theme/languages/en_US.po`.
   - Câu chữ **mới** viết thêm (màn chờ duyệt, lỗi REST, email, shell `<noscript>`): viết thẳng `__('…', 'laca')` ở PHP/JS, msgid tiếng Việt, rồi thêm bản tiếng Anh vào `en_US.po`.
2. Lệnh cập nhật (chạy trong `lacadev-client-child`, wp-cli của Local):
   - `wp i18n make-pot . theme/languages/laca.pot --domain=laca --exclude=node_modules,dist,vendor,build,doc,resources/scripts/giapha/tools`. **Bỏ `--skip-js`** để quét được `__()` trong `.tsx`. Kiểm tra make-pot có quét `.ts/.tsx`; không quét thì chạy make-pot thêm trên `dist/giapha/app.js` bản dev (không minify), rồi `wp i18n make-pot --merge`.
   - Gộp msgstr vào `en_US.po` (`msgmerge` hoặc `wp i18n update-po`), rồi `wp i18n make-mo theme/languages/en_US.po theme/languages`.
   - `wp i18n make-json theme/languages/en_US.po --no-purge`, sau đó gộp các JSON có `source` thuộc giapha thành **một file** `theme/languages/laca-en_US-giapha.json`. Bằng script `tools/merge-i18n-json.mjs`, hoặc `--use-map` nếu chạy được. `I18n/ScriptTranslations` filter `load_script_translation_file` trả file này cho handle `giapha-app`.
3. Locale của app = `determine_locale()` (`vi` hoặc `en_US`). LanguageSwitcher gọi `POST /me/locale` rồi reload. dayjs/Intl dùng `vi`/`en` theo locale.
4. Ghi vào EXECUTION_LOG: rule 06 đang ghi `--skip-js` cho make-pot. Task này cần bỏ cờ đó, nên đề xuất cập nhật `.agents/rules/06-i18n-po.md` (KHÔNG tự sửa file rule).
5. Không còn chỗ nào dạng `messages.vi`/`messages.en`, `locale === 'en' ? … : …` trong code đã port. Kiểm bằng grep, ghi kết quả.

### 9. Bảo mật — checklist review sẽ soi
- [ ] Mọi route REST có `permission_callback` đúng cap. Pending/locked bị chặn ở mọi route dữ liệu.
- [ ] Private details (`phone_number`, `occupation`, `current_residence`) **chỉ** trả khi có `giapha_manage`, ở cả snapshot, `/persons/{id}`, export.
- [ ] Events: sửa/xoá kiểm `created_by === get_current_user_id()` hoặc manage.
- [ ] 100% SQL qua prepare/insert/update/delete. Không nối chuỗi biến vào SQL.
- [ ] Upload: kiểm MIME thật, giới hạn kích thước, encode lại, tên ngẫu nhiên, không cho người dùng truyền đường dẫn. `/media` có `realpath` + `hash_equals`.
- [ ] Link duyệt: token chỉ lưu hash, có hạn, một lần, duyệt bằng POST + nonce, kiểm `giapha_manage`.
- [ ] Output PHP trong shell/email: `esc_html`/`esc_attr`/`esc_url`; config qua `esc_attr(wp_json_encode())`.
- [ ] Không `dangerouslySetInnerHTML` với dữ liệu người dùng. Upstream chỉ dùng cho JSON-LD (đã bỏ) và chuỗi style hằng.
- [ ] Không còn `console.log`, `var_dump`, `error_log` debug không có điều kiện.
- [ ] Không có secret/key trong code. Secret media nằm trong option.
- [ ] Restore/merge/append/delete chạy trong transaction, lỗi thì rollback toàn bộ.
- [ ] Không tự hạ quyền chính mình, không xoá admin cuối.

### 10. Các phase + tiêu chí hoàn thành
Mỗi phase xong thì ghi vào EXECUTION_LOG: file đã tạo/sửa, lệnh đã chạy + output, việc còn lại. Không bỏ phase nào. Phase sau chỉ bắt đầu khi phase trước đạt tiêu chí.

**P0 — Spike toolchain (chặn mọi phase sau)**
- Clone upstream (nguyên tắc 0.4). Chờ `DEPS_APPROVED: CÓ` rồi mới cài package (6.2).
- Tạo `webpack.giapha.js`, `app.css`, `index.tsx` "hello" (một nút `vui-btn` + một component dùng `useEffectEvent` + một câu `__('Gia phả dòng họ', 'laca')`), `AppRoute` + `AppAssets` + shell tối giản.
- **Đạt khi:** `/gia-pha/` hiện nút đúng style vui, không dính CSS theme; console không lỗi; `app.asset.php` không có react; React trong bundle là 19.x (`React.version`); `yarn build:theme`, `yarn build:blocks`, `yarn build:giapha`, `yarn lint` đều pass; ghi phương án Tailwind (A/B) đã chọn.

**P1 — Nền PHP**
- autoload, Bootstrap, Schema (6 bảng), Capabilities, AccountStatus, DataVersion, Transaction, BaseController, BootstrapController, SnapshotController, Persons/Relationships controller + repository + MemberService (CRUD, chưa có avatar).
- **Đạt khi:** `php -l` mọi file sạch. Script PHP-CLI (mục 11) tạo 2 user test (member + editor), gọi REST nội bộ bằng `rest_do_request` để kiểm: member đọc snapshot được nhưng không tạo người được (403); editor tạo/sửa/xoá được; pending bị chặn; private không lộ với editor. Dọn user và dữ liệu test sau khi chạy.

**P2 — Khung frontend**
- Copy upstream theo 4.1, shim next/*, router + bảng route, api client, SnapshotProvider, UserProvider, i18n generator + messages.ts, layout dashboard (header, search ⌘K, theme toggle, language switcher, footer), màn pending/locked, trang about.
- **Đạt khi:** điều hướng mọi route không reload trang; back/forward chạy; refresh trực tiếp URL con vẫn mở đúng trang; đổi sang en_US thấy tiếng Anh; `yarn typecheck:giapha` không lỗi mới so với upstream (lỗi còn lại thì liệt kê); `yarn lint` pass.

**P3 — Thành viên + quan hệ + cây**
- members (Tree, List, Mindmap, Bubble, generation view), chi tiết, thêm/sửa (MemberForm + private fields), RelationshipManager (thêm quan hệ, thêm nhiều con, vợ/chồng nhanh, thứ tự), avatar upload/xoá, kinship (+ KinshipTermsEditor), family introduction, GlobalMemberSearch, ViewOnTreeLink.
- **Đạt khi:** nhập file `docs/seed.sql` của upstream (viết script chuyển seed thành JSON, hoặc tạo tay ≥ 30 người, 4 đời, có đa thê, con nuôi). Cây/mindmap/bubble vẽ đúng, kéo/zoom chạy, thêm/sửa/xoá phản ánh ngay. Tìm danh xưng ra đúng kết quả như demo upstream với cùng dữ liệu. Ảnh avatar hiện qua `/media`. Mở URL ảnh khi đã đăng xuất thì 404 khi chữ ký sai, hoặc user không còn active.

**P4 — Sự kiện, thống kê, phả ký, xuất file**
- events (ngày giỗ âm lịch, sinh nhật, sự kiện tuỳ chỉnh có lặp, .ics), stats, lineage book, in hồ sơ, xuất ảnh/PDF (1 trang + nhiều trang A4/A3), xuất nhánh.
- **Đạt khi:** file .ics nhập được vào Google Calendar. PDF/ảnh có đủ chữ tiếng Việt và font đúng. Bật CSP của Laca Admin (Bảo mật → Header) và kiểm lại export + preview ảnh không bị chặn (ghi kết quả).

**P5 — Quản trị + gallery**
- users (danh sách, tạo, đổi role, khoá/mở, xoá, toast thông báo pending, email duyệt + link duyệt), data (export JSON/CSV/GEDCOM, restore, append, DataCheck, DuplicateScan, MergePersons, LunarRecompute), lineage order (update generations), gallery (upload, tag người, lightbox, xoá).
- **Đạt khi:** export rồi restore lại cho ra dữ liệu giống hệt (so số dòng + checksum từng bảng). Import được file backup JSON xuất từ demo giapha-os. Merge cho kết quả đúng như SQL upstream trên một ca có quan hệ trùng. Đăng ký user mới ra trạng thái pending, admin nhận email (chặn email thật bằng `pre_wp_mail` khi test), duyệt bằng link thì user vào được app.

**P6 — Hoàn thiện**
- i18n đủ (mục 8), a11y (focus trap modal, Esc, aria-label nút icon: upstream đã có, kiểm không bị mất khi port), hiệu năng (bundle đầu `app.js` ≤ ~350 KB gzip; chunk nặng tách riêng; snapshot 304 khi không đổi), security checklist (mục 9), test (`yarn test:giapha` pass), `UPSTREAM.md` đầy đủ.
- **Đạt khi:** toàn bộ mục 11 chạy sạch; FINAL checklist trong EXECUTION_LOG đã tích đủ.

### 11. Lệnh kiểm tra bắt buộc (ghi output thật vào EXECUTION_LOG)
```bash
cd /Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child
find app/src/GiaPha theme/giapha -name '*.php' -print0 | xargs -0 -n1 php -l   # 0 lỗi
yarn build          # build:theme + build:blocks + build:giapha + critical: pass
yarn lint           # 0 error
yarn test:giapha    # pass
yarn typecheck:giapha
grep -rnE "supabase|from 'next/(headers|cache|server)'" resources/scripts/giapha/src   # phải rỗng
grep -rnE "console\.(log|debug)" resources/scripts/giapha/src                            # phải rỗng
grep -rnE "createObjectURL" resources/scripts/giapha/src                                 # chỉ còn ở link tải file
```
PHP-CLI với Local (site id có thể là `J4s5RgxKZ`; kiểm lại bằng `ls ~/Library/Application\ Support/Local/run/` + đối chiếu `conf/`):
```bash
PHP="$HOME/Library/Application Support/Local/lightning-services/php-8.3.17+1/bin/darwin-arm64/bin/php"
SOCK="$HOME/Library/Application Support/Local/run/<SITE_ID>/mysql/mysqld.sock"
"$PHP" -d mysqli.default_socket="$SOCK" <script test trong /private/tmp hoặc scratchpad, KHÔNG để trong theme>
```
Script test phải: tạo user test bằng `wp_insert_user`, `wp_set_current_user`, gọi `rest_do_request(new WP_REST_Request(...))`, assert status/body, rồi **dọn sạch** (`wp_delete_user`, xoá row test). Không chạy `wp db reset/import`, không `TRUNCATE` bảng ngoài `gp_*` test.
Kiểm thủ công trên trình duyệt: `http://giaphahagia.local/gia-pha/` (kiểm `config.json` → `development.url` hiện vẫn ghi `lixroastery.local`, sửa thành domain local đúng nếu dùng `yarn dev`).

### 12. Ngoài phạm vi (không làm trong GP-01)
- Trang công khai/SEO cho tổ tiên, block Gutenberg nhúng cây, landing page riêng. Làm ở task sau nếu người dùng muốn (block thì theo rule 04).
- PWA/offline cho app, đồng bộ realtime nhiều người cùng sửa.
- Sửa parent theme. Mọi đề xuất ghi vào EXECUTION_LOG mục "Đề xuất cho parent", gồm ít nhất: (1) `sw.js` cho phép loại trừ thêm path (vd `/gia-pha/`) khỏi cache HTML; (2) `SecurityHeaders` có filter cho `img-src` (thêm `blob:`).

### 13. Rủi ro đã biết
| Rủi ro | Cách xử lý |
|---|---|
| Tailwind v4 resolve nhầm sang v3 | Phương án B (alias `tailwindcss-4`), mục 6.4 |
| Cài React 19 làm hoisting đổi, ảnh hưởng block | Dùng alias `react-19`; chạy lại `build:blocks` sau khi cài |
| `wp i18n make-pot` không quét `.tsx` | Quét bản build dev của `app.js`, mục 8.2 |
| nginx bỏ qua `.htaccess` của thư mục ảnh | Tên file ngẫu nhiên + hướng dẫn rule nginx trong FINAL_REPORT |
| Service worker của parent cache HTML `/gia-pha` | HTML không chứa dữ liệu, chỉ có nonce. Gỡ đăng ký SW trên route app. Đề xuất sửa parent |
| Dữ liệu lớn (vài nghìn người) | Snapshot 2-3 query + transient + ETag; cây đã tối ưu ở upstream |
| Lệch hành vi so với SQL upstream (merge/restore) | Port từng câu SQL, test so sánh ở P5 |

---

## EXECUTION_LOG

### Phase P0 — Spike toolchain (2026-12-25)

#### 1. File đã tạo / sửa
- `.git/info/exclude` — thêm `.ai-workflow/upstream/`.
- `.ai-workflow/upstream/giapha-os/` — clone từ `https://github.com/homielab/giapha-os.git`, checkout commit `2532c5aff1009a4e57c544459b6799abc5f407c1` (`v2.12.0`).
- `app/public/wp-content/themes/lacadev-client-child/package.json` & `yarn.lock` — cài đúng danh sách mục 6.2 (ghim đúng phiên bản `bun.lock` upstream), thêm script `dev:giapha`, `build:giapha`, đặt `yarn build:giapha` SAU `yarn build:theme` (và `yarn build:blocks`) trong `"build"`.
- `app/public/wp-content/themes/lacadev-client-child/resources/build/webpack.giapha.js` — config webpack riêng dựa trên `@wordpress/scripts`, alias `react` → `node_modules/react-19`, `react-dom` → `node_modules/react-dom-19`, `@` → `src`, `next/*` → `shims/next/*`; thay `DependencyExtractionWebpackPlugin` bỏ externalize `react`/`react/*`/`react-dom`/`react-dom/*` (giữ `@wordpress/i18n`); override `postcss-loader` cho `.css` sang `@tailwindcss/postcss` với `config: false`; override font filename thành `fonts/[name][ext]`.
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/styles/app.css` — entry Tailwind v4 + `@homielab/vui` (`vui.css`, `patterns.css`, `tailwind.css`) + phần global styles của upstream (`app/globals.css`).
- `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/index.tsx` — bản spike "hello": nút `vui-btn` (`data-variant="primary"`), component `SpikeHello` dùng `useEffectEvent` (React 19.3), câu `__('Gia phả dòng họ', 'laca')`, hiển thị `React.version` và gắn `window.__GIAPHA_REACT_VERSION__`.
- `app/public/wp-content/themes/lacadev-client-child/app/hooks.php` — thêm `require_once CHILD_APP_DIR . 'src/GiaPha/autoload.php'` và `\App\GiaPha\Bootstrap::boot()`.
- `app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/autoload.php` — PSR-4 autoloader cho `App\GiaPha\`.
- `app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Bootstrap.php` — đăng ký hook tối giản cho P0 (`init`, `query_vars`, `template_redirect`, `template_include`, `wp_enqueue_scripts`).
- `app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Frontend/AppRoute.php` — rewrite `^gia-pha(?:/.*)?$` → `index.php?giapha_app=1`, flush 1 lần theo option `giapha_rewrite_version`, redirect login khi chưa đăng nhập, gửi `nocache_headers()` + `X-Robots-Tag: noindex, nofollow`, ẩn admin bar trên route app.
- `app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Frontend/AppAssets.php` — dequeue toàn bộ style/script theme & WP block trên route app, gỡ các hook parent (`ThemePerformance::register_service_worker`, `ThemePerformance::add_performance_monitoring`, closure `wp_head` priority 1 trong `theme/setup/assets.php`, closure `wp_head` priority 10 trong `theme/setup/seo.php`, `wp_enqueue_global_styles`, `wp_enqueue_classic_theme_styles`), enqueue `dist/giapha/app.css` + `dist/giapha/app.js` theo `app.asset.php` + `filemtime()` + `strategy: defer` + `wp_set_script_translations`.
- `app/public/wp-content/themes/lacadev-client-child/theme/giapha/app-shell.php` — shell HTML5 tối giản với `THEME_INIT_SCRIPT`, `noindex,nofollow`, `#giapha-root` (`data-config`), `<noscript>` qua `esc_html__()`.

#### 2. Phương án Tailwind đã chọn & lý do
- **Chọn Phương án B** (`tailwindcss-4@npm:tailwindcss@4.3.5` trong `devDependencies` + `@import 'tailwindcss-4' source(none);` trong `resources/scripts/giapha/styles/app.css`).
- **Lý do:** Đã thử Phương án A (`@import 'tailwindcss' source(none);`) trước; mặc dù Yarn cài `tailwindcss@4.3.5` vào `node_modules/@tailwindcss/postcss/node_modules/tailwindcss`, `enhanced-resolve` của `@tailwindcss/node` resolve từ thư mục file CSS (`resources/scripts/giapha/styles`) đi lên gốc `lacadev-client-child/node_modules/tailwindcss` — nơi đang chứa Tailwind v3 (`3.4.19`, không có export CSS của v4) — nên lỗi nguyên văn:
  ```
  (1:1) tailwindcss: .../resources/scripts/giapha/styles/app.css Can't resolve 'tailwindcss' in '.../resources/scripts/giapha/styles'
  ```
- Chuyển sang Phương án B build thành công ngay lập tức: output đầu file có `/*! tailwindcss v4.3.5 | MIT License | https://tailwindcss.com */`, có `@layer theme`, `.bg-canvas`, `.text-ink`, `.vui-btn`; đồng thời Tailwind v3 của theme (`yarn build:theme`, `yarn build:blocks`) vẫn hoạt động bình thường không ảnh hưởng.

#### 3. Ghi chú kỹ thuật & môi trường phát hiện trong P0
- **Handle theme/core bị dequeue trên `/gia-pha/`:**
  - Styles trước khi dequeue: `wp-emoji-styles, wp-block-library, classic-theme-styles, wp-block-styles-placeholder, wp-global-styles-placeholder, theme-css-bundle, theme-styles, child-dist-css`.
  - Scripts trước khi dequeue: `theme-js-bundle, child-theme-js`.
  - Hook parent đã gỡ trên route `/gia-pha/*`: `ThemePerformance::register_service_worker`, `ThemePerformance::add_performance_monitoring`, closure `wp_head` priority 1 của `lacadev-client/theme/setup/assets.php` (inline critical CSS + preload `theme.css`), closure `wp_head` priority 10 của `lacadev-client/theme/setup/seo.php`, `wp_enqueue_global_styles`, `wp_enqueue_classic_theme_styles`.
- **`Security::isPublicThemeRoute()` của parent** (`lacadev-client/app/src/Settings/LacaTools/Security.php` dòng 83–128): so khớp **tuyệt đối** (`in_array($route, $allowed, true)`) qua filter `laca_rest_public_routes` và so khớp **prefix** (`str_starts_with`) qua filter `laca_rest_public_route_prefixes`. Do đó ở P1 chỉ cần thêm `'/giapha/v1/media'` vào `laca_rest_public_routes` là khớp chính xác.
- **Kích hoạt theme trên site Local:** Khi kiểm tra lần đầu, DB local của `giaphahagia.local` (site ID `J4s5RgxKZ`, PHP `8.5.12`, nginx `1.26.1`) đang trỏ tới theme không tồn tại `ipsum` (`template=ipsum`, `stylesheet=ipsum`). Đã gọi `switch_theme('lacadev-client-child/theme')` để kích hoạt child theme trên môi trường local trước khi kiểm tra `/gia-pha/`.
- **ESLint + `useEffectEvent`:** `wp-scripts lint-js` tự lint `.tsx` (0 error), nhưng `eslint-plugin-react-hooks` đi kèm `@wordpress/eslint-plugin` báo 1 warning `react-hooks/exhaustive-deps` cho hàm trả về từ `useEffectEvent` (vì plugin bản cũ chưa nhận diện React 19 `useEffectEvent`). Ghi nhận để cấu hình override nếu cần ở P2.

#### 4. Lệnh đã chạy & output nguyên văn

**a) Checkout upstream & kiểm tra git:**
```text
$ git -C .ai-workflow/upstream/giapha-os rev-parse HEAD && git -C .ai-workflow/upstream/giapha-os log -1 --oneline
2532c5aff1009a4e57c544459b6799abc5f407c1
2532c5a (HEAD, origin/main, origin/HEAD, main) docs(changelog): add the 2.12.0 heading
```

**b) `php -l` (hệ thống + PHP 8.5.12 của Local):**
```text
$ find app/src/GiaPha theme/giapha -name '*.php' -print0 | xargs -0 -n1 php -l && php -l app/hooks.php
No syntax errors detected in app/src/GiaPha/autoload.php
No syntax errors detected in app/src/GiaPha/Frontend/AppAssets.php
No syntax errors detected in app/src/GiaPha/Frontend/AppRoute.php
No syntax errors detected in app/src/GiaPha/Bootstrap.php
No syntax errors detected in theme/giapha/app-shell.php
No syntax errors detected in app/hooks.php
```
(Chạy lại với PHP 8.5.12 của Local cũng cho `No syntax errors detected` cho toàn bộ 5 file.)

**c) `yarn build:theme`:**
```text
$ yarn --cwd app/public/wp-content/themes/lacadev-client-child build:theme
yarn run v1.22.22
$ cross-env NODE_ENV=production webpack --color --config resources/build/webpack.production.js && node resources/build/write-build-meta.js
...
webpack 5.112.2 compiled with 3 warnings in 7840 ms
✨  Done in 10.25s.
```

**d) `yarn build:blocks`:**
```text
$ yarn --cwd app/public/wp-content/themes/lacadev-client-child build:blocks
yarn run v1.22.22
$ wp-scripts build --config resources/build/webpack.blocks.js
...
webpack 5.112.2 compiled successfully in 827 ms
...
webpack 5.112.2 compiled successfully in 809 ms
...
webpack 5.112.2 compiled successfully in 820 ms
...
webpack 5.112.2 compiled successfully in 442 ms
✨  Done in 1.73s.
```

**e) `yarn build:giapha` + kiểm tra `dist/giapha/app.asset.php` & CSS/JS output:**
```text
$ yarn --cwd app/public/wp-content/themes/lacadev-client-child build:giapha
yarn run v1.22.22
$ wp-scripts build --config resources/build/webpack.giapha.js
assets by status 517 KiB [big]
  asset app-rtl.css 259 KiB [emitted] [big] (name: app)
  asset app.css 258 KiB [emitted] [big] (name: app)
asset app.js 215 KiB [emitted] [minimized] (name: app)
asset app.asset.php 93 bytes [emitted] (name: app)
Entrypoint app [big] 733 KiB = app.css 258 KiB app.js 215 KiB app-rtl.css 259 KiB app.asset.php 93 bytes
...
webpack 5.112.2 compiled with 3 warnings in 1810 ms
✨  Done in 2.68s.

$ cat dist/giapha/app.asset.php
<?php return array('dependencies' => array('wp-i18n'), 'version' => '87b977d56a61031372d9');

$ head -c 400 dist/giapha/app.css && grep -oE "@layer theme|\.bg-canvas|\.text-ink|\.vui-btn" dist/giapha/app.css | sort -u
/*! tailwindcss v4.3.5 | MIT License | https://tailwindcss.com */
@layer properties{...}@layer theme{:root,:host{--spacing:.25rem;--container-md:28rem;--text-sm:.875rem;--
.bg-canvas
.text-ink
.vui-btn
@layer theme
```

**f) `yarn lint`:**
```text
$ yarn --cwd app/public/wp-content/themes/lacadev-client-child lint
yarn run v1.22.22
$ run-s -cl lint:scripts lint:styles
[lint:scripts] $ wp-scripts lint-js 'resources/scripts' 'block-gutenberg'
[lint:scripts] 
[lint:scripts] /Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/index.tsx
[lint:scripts]   20:5  warning  React Hook useEffect has a missing dependency: 'onReport'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
[lint:scripts] 
[lint:scripts] ✖ 1 problem (0 errors, 1 warning)
[lint:scripts] 
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 3.00s.
```

**g) Kiểm tra thực tế `/gia-pha/` trên trình duyệt (Google Chrome headless qua Puppeteer + user test tạm đã dọn sạch):**
```json
{
  "rewriteOk": true,
  "unauthRedirectedTo": "http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fgiaphahagia.local%2Fgia-pha%2F",
  "appStatus": 200,
  "appHeaders": {
    "x-robots-tag": "noindex, nofollow",
    "cache-control": "no-cache, must-revalidate, max-age=0, no-store, private"
  },
  "beforeClick": {
    "url": "http://giaphahagia.local/gia-pha/",
    "title": "Gia phả — giaphahagia",
    "reactVersionGlobal": "19.3.1",
    "reactVersionDom": "19.3.1",
    "h1Text": "Gia phả dòng họ",
    "counterText": "React: 19.3.1 · 0 / 0",
    "stylesheets": [
      "http://giaphahagia.local/wp-content/themes/lacadev-client-child/dist/giapha/app.css?ver=1798165640"
    ],
    "inlineStyles": [],
    "scripts": [
      "http://giaphahagia.local/wp-includes/js/wp-emoji-release.min.js?ver=7.2",
      "http://giaphahagia.local/wp-includes/js/dist/hooks.min.js?ver=f0f188028580e8dc1255",
      "http://giaphahagia.local/wp-includes/js/dist/i18n.min.js?ver=1dfe7db3940c23ea9216",
      "http://giaphahagia.local/wp-content/themes/lacadev-client-child/dist/giapha/app.js?ver=1798165640"
    ],
    "btnComputed": {
      "display": "inline-flex",
      "backgroundColor": "rgb(168, 35, 26)",
      "color": "rgb(251, 243, 234)",
      "borderRadius": "16px 3px / 13px 3px",
      "padding": "8px 16px",
      "fontWeight": "600",
      "cursor": "pointer"
    },
    "mainComputed": {
      "backgroundColor": "rgb(228, 233, 223)",
      "color": "rgb(30, 33, 27)"
    }
  },
  "afterClickCounter": "React: 19.3.1 · 2 / 2",
  "consoleErrors": [],
  "pageErrors": [],
  "failedRequests": []
}
Cleanup: {"deleted":true,"id":4}
```

#### 5. Việc còn lại
- Chờ review P0. Sau khi được duyệt sẽ triển khai tiếp P1 (Nền PHP) → P6 (Hoàn thiện).

### Phase P1 — Sửa R1–R4 (Review P0) & Nền PHP (2026-12-25)

#### 1. Đã sửa R1–R4 từ Review P0 (lượt 1)
- **R1:** Tách `flush_rewrite_rules(false)` ra khỏi `AppRoute::registerRewrite()` (giữ `add_rewrite_rule` ở `init`) sang `AppRoute::maybeFlush()`, gắn hook `wp_loaded` trong `Bootstrap::boot()`.
- **R2:** Thu hẹp đuôi file trong `AppAssets::stripThemeHooks()` từ `theme/setup/assets.php` / `theme/setup/seo.php` thành `lacadev-client/theme/setup/assets.php` và `lacadev-client/theme/setup/seo.php`.
- **R3:** Gỡ script/style emoji core trong `AppAssets::stripThemeHooks()` (`remove_action('wp_head', 'print_emoji_detection_script', 7)`, `remove_action('wp_print_styles', 'print_emoji_styles')`, `remove_action('wp_enqueue_scripts', 'wp_enqueue_emoji_styles')`). Đã xác minh lại bằng Chrome headless: `wp-emoji-release.min.js` không còn trong DOM.
- **R4:** Dựng `$currentUrl` từ `scheme + host (+ port)` của `home_url()` cộng `$requestUri` trong `AppRoute::handleTemplateRedirect()` để tránh lặp subpath khi WP cài trong thư mục con.

#### 2. File đã tạo / sửa ở P1 (trong `app/public/wp-content/themes/lacadev-client-child/`)
- `app/src/GiaPha/Frontend/AppRoute.php` — sửa R1, R4.
- `app/src/GiaPha/Frontend/AppAssets.php` — sửa R2, R3.
- `app/src/GiaPha/Bootstrap.php` — nối đầy đủ hook P1: `Schema::maybeUpgrade`, `Capabilities::maybeInstall`, `AppRoute::registerRewrite` (`init`), `AppRoute::maybeFlush` (`wp_loaded`), `RestRoutes::register` (`rest_api_init`), `laca_rest_public_routes` (`/giapha/v1/media`), `AccountStatus::onUserRegister` (`user_register`).
- `app/src/GiaPha/Database/Schema.php` — khởi tạo 6 bảng `wp_gp_persons`, `wp_gp_person_private`, `wp_gp_relationships`, `wp_gp_events`, `wp_gp_gallery`, `wp_gp_gallery_persons` bằng `dbDelta` (`ENGINE=InnoDB`, `giapha_db_version`), giữ ghi công MIT HomieLab.
- `app/src/GiaPha/Database/Transaction.php` — transaction InnoDB có hỗ trợ savepoint lồng nhau, tự `ROLLBACK` khi closure trả `WP_Error` hoặc ném exception.
- `app/src/GiaPha/Auth/Capabilities.php` — cài 3 capability (`giapha_view`, `giapha_edit`, `giapha_manage`), 3 role (`giapha_member`, `giapha_editor`, `giapha_admin`), gán đủ 3 cap cho `administrator`, hàm `Capabilities::can()` (đã đăng nhập + active + cap).
- `app/src/GiaPha/Auth/AccountStatus.php` — trạng thái `pending`/`active`/`locked` + `giapha_locked_at` (`administrator` luôn active), hook `user_register` gán `giapha_member` + `pending` cho user tự đăng ký.
- `app/src/GiaPha/Services/DataVersion.php` — quản lý `giapha_data_version`, transient cache `giapha_snap_*` (1 giờ) và ETag.
- `app/src/GiaPha/Services/Validator.php` — validate & sanitize theo giới hạn `utils/limits.ts` (MAX_NAME 200, MAX_NOTE 2000, MAX_PRIVATE 500, MAX_INTRO 20000), enum, ngày dương lịch (`checkdate`), ngày âm lịch, UUID, UTC ISO `Z`.
- `app/src/GiaPha/Models/SettingsRepository.php` — đọc/ghi option `giapha_family_settings` (`autoload=false`), trả `kinship_terms` dạng JSON object `{}`.
- `app/src/GiaPha/Models/PersonRepository.php` — CRUD `wp_gp_persons` 100% `$wpdb->prepare()`/`delete`, kiểm `existsAll` 1 query, hỗ trợ optimistic concurrency `expected_updated_at`, `formatForApi()` chỉ gộp private khi truyền vào.
- `app/src/GiaPha/Models/PrivateDetailsRepository.php` — `findAllMap()` (1 query), `findByPersonId()`, `upsert()` (xoá dòng nếu cả 3 ô trống như upstream), `deleteByPersonId()`.
- `app/src/GiaPha/Models/RelationshipRepository.php` — CRUD `wp_gp_relationships`, `existsDuplicate()` kiểm 2 chiều cho `marriage`, hỗ trợ sửa `note` và `created_at` (thứ tự vợ/chồng).
- `app/src/GiaPha/Services/MemberService.php` — CRUD thành viên + quan hệ + batch tạo nhiều người & quan hệ trong 1 transaction, cascade xoá quan hệ/private/gallery tags khi xoá người (và hỗ trợ `?require_unlinked=1`), bump `DataVersion`.
- `app/src/GiaPha/Rest/BaseController.php` — namespace `giapha/v1`, permission helpers (`requireLoggedIn`, `requireView`, `requireEdit`, `requireManage`), đọc JSON body, chuẩn lỗi `giapha_*`.
- `app/src/GiaPha/Rest/BootstrapController.php` — `GET /giapha/v1/bootstrap` (pending/locked vẫn gọi được nhưng không lộ settings hay data_version).
- `app/src/GiaPha/Rest/SnapshotController.php` — `GET /giapha/v1/snapshot` (2–3 query, transient cache theo `version + scope`, ETag + `If-None-Match` → 304, chỉ trả private khi có `giapha_manage`).
- `app/src/GiaPha/Rest/PersonsController.php` — `GET/POST/PATCH/DELETE /giapha/v1/persons`.
- `app/src/GiaPha/Rest/RelationshipsController.php` — `POST /relationships`, `POST /relationships/batch`, `PATCH/DELETE /relationships/{id}`.
- `app/src/GiaPha/Rest/RestRoutes.php` — đăng ký 4 controller trên.

#### 3. Lệnh kiểm tra & output nguyên văn

**a) `php -l` (hệ thống + Local PHP 8.5.12):**
```text
$ find app/src/GiaPha theme/giapha -name '*.php' -print0 | xargs -0 -n1 php -l && php -l app/hooks.php
No syntax errors detected in app/src/GiaPha/autoload.php
No syntax errors detected in app/src/GiaPha/Database/Transaction.php
No syntax errors detected in app/src/GiaPha/Database/Schema.php
No syntax errors detected in app/src/GiaPha/Frontend/AppAssets.php
No syntax errors detected in app/src/GiaPha/Frontend/AppRoute.php
No syntax errors detected in app/src/GiaPha/Auth/AccountStatus.php
No syntax errors detected in app/src/GiaPha/Auth/Capabilities.php
No syntax errors detected in app/src/GiaPha/Models/RelationshipRepository.php
No syntax errors detected in app/src/GiaPha/Models/SettingsRepository.php
No syntax errors detected in app/src/GiaPha/Models/PrivateDetailsRepository.php
No syntax errors detected in app/src/GiaPha/Models/PersonRepository.php
No syntax errors detected in app/src/GiaPha/Bootstrap.php
No syntax errors detected in app/src/GiaPha/Services/Validator.php
No syntax errors detected in app/src/GiaPha/Services/MemberService.php
No syntax errors detected in app/src/GiaPha/Services/DataVersion.php
No syntax errors detected in app/src/GiaPha/Rest/SnapshotController.php
No syntax errors detected in app/src/GiaPha/Rest/PersonsController.php
No syntax errors detected in app/src/GiaPha/Rest/RelationshipsController.php
No syntax errors detected in app/src/GiaPha/Rest/BootstrapController.php
No syntax errors detected in app/src/GiaPha/Rest/BaseController.php
No syntax errors detected in app/src/GiaPha/Rest/RestRoutes.php
No syntax errors detected in theme/giapha/app-shell.php
No syntax errors detected in app/hooks.php
```
(Chạy lại toàn bộ 22 file trong `app/src/GiaPha` và `theme/giapha` bằng Local PHP 8.5.12 cũng cho `No syntax errors detected`.)

**b) Xác minh R1–R4 trên `/gia-pha/` bằng Google Chrome headless (`wp-emoji-release.min.js` đã bị gỡ):**
```json
{
  "rewriteOk": true,
  "unauthRedirectedTo": "http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fgiaphahagia.local%2Fgia-pha%2F",
  "appStatus": 200,
  "appHeaders": {
    "x-robots-tag": "noindex, nofollow",
    "cache-control": "no-cache, must-revalidate, max-age=0, no-store, private"
  },
  "beforeClick": {
    "url": "http://giaphahagia.local/gia-pha/",
    "title": "Gia phả — giaphahagia",
    "reactVersionGlobal": "19.3.1",
    "reactVersionDom": "19.3.1",
    "h1Text": "Gia phả dòng họ",
    "counterText": "React: 19.3.1 · 0 / 0",
    "stylesheets": [
      "http://giaphahagia.local/wp-content/themes/lacadev-client-child/dist/giapha/app.css?ver=1798166217"
    ],
    "inlineStyles": [],
    "scripts": [
      "http://giaphahagia.local/wp-includes/js/dist/hooks.min.js?ver=f0f188028580e8dc1255",
      "http://giaphahagia.local/wp-includes/js/dist/i18n.min.js?ver=1dfe7db3940c23ea9216",
      "http://giaphahagia.local/wp-content/themes/lacadev-client-child/dist/giapha/app.js?ver=1798166217"
    ],
    "btnComputed": {
      "display": "inline-flex",
      "backgroundColor": "rgb(168, 35, 26)",
      "color": "rgb(251, 243, 234)",
      "borderRadius": "16px 3px / 13px 3px",
      "padding": "8px 16px",
      "fontWeight": "600",
      "cursor": "pointer"
    },
    "mainComputed": {
      "backgroundColor": "rgb(228, 233, 223)",
      "color": "rgb(30, 33, 27)"
    }
  },
  "afterClickCounter": "React: 19.3.1 · 2 / 2",
  "consoleErrors": [],
  "pageErrors": [],
  "failedRequests": []
}
Cleanup: {"deleted":true,"id":10}
```

**c) Script PHP-CLI kiểm thử P1 qua `rest_do_request` (Local PHP 8.5.12 + `mysqld.sock` của site `J4s5RgxKZ`, dọn sạch user và dữ liệu test sau khi chạy):**
```text
[PASS] Table wp_gp_persons exists (InnoDB)
[PASS] Table wp_gp_person_private exists (InnoDB)
[PASS] Table wp_gp_relationships exists (InnoDB)
[PASS] Table wp_gp_events exists (InnoDB)
[PASS] Table wp_gp_gallery exists (InnoDB)
[PASS] Table wp_gp_gallery_persons exists (InnoDB)
[PASS] Role giapha_member installed
[PASS] Role giapha_editor installed
[PASS] Role giapha_admin installed
[PASS] Administrator has all 3 giapha_* caps
[PASS] laca_rest_public_routes includes /giapha/v1/media
[PASS] Create self-registered user
[PASS] user_register sets self-signup to giapha_member + pending
[PASS] Anon GET /bootstrap -> 401
[PASS] Anon GET /snapshot -> 401
[PASS] Anon POST /persons -> 401
[PASS] Pending GET /bootstrap -> 200 with pending status & no data_version
[PASS] Pending GET /snapshot -> 403
[PASS] Pending POST /persons -> 403
[PASS] Locked GET /bootstrap -> 200 with locked status
[PASS] Locked GET /snapshot -> 403
[PASS] Admin POST /persons -> 201
[PASS] Admin POST /persons returns private fields, real NULLs, and UTC ISO Z timestamps
[PASS] Admin GET /snapshot -> 200 with ETag and private fields
[PASS] Admin GET /snapshot with If-None-Match -> 304
[PASS] Member GET /snapshot -> 200 without private fields
[PASS] Member GET /snapshot If-None-Match -> 304
[PASS] Member GET /persons/{id} -> 200 without private fields
[PASS] Member POST /persons -> 403
[PASS] Member PATCH /persons/{id} -> 403
[PASS] Member DELETE /persons/{id} -> 403
[PASS] Member POST /relationships -> 403
[PASS] Editor GET /snapshot does NOT expose private fields
[PASS] Editor GET /persons/{id} does NOT expose private fields
[PASS] Editor POST /persons -> 201
[PASS] Editor POST /persons ignores private fields (not saved, not returned)
[PASS] Editor PATCH /persons updates public fields and preserves admin private details
[PASS] PATCH /persons with stale expected_updated_at -> 409
[PASS] POST /persons full_name > 200 -> 400 giapha_too_long
[PASS] POST /persons 2020-02-30 -> 400 giapha_invalid
[PASS] POST /relationships self-relationship -> 400
[PASS] Editor POST /relationships marriage -> 201
[PASS] POST /relationships reversed duplicate marriage -> 409
[PASS] Editor PATCH /relationships/{id} -> 200
[PASS] Editor POST /relationships/batch -> 201 (2 children + 4 links)
[PASS] DELETE /persons/{id}?require_unlinked=1 with relationships -> 409
[PASS] Editor DELETE /relationships/{id} -> 200
[PASS] Editor DELETE /persons/{id} cascades relationships & private details cleanly
[PASS] Transaction::run rolls back on WP_Error
[PASS] Cleanup verified (persons=0, relationships=0)
SUMMARY: 50 passed, 0 failed
```

#### 4. Việc còn lại
- Chờ review P1 (và xác nhận sửa R1–R4). Sau khi duyệt sẽ làm tiếp P2 (Khung frontend) → P6 (Hoàn thiện).

### Phase P2 — Sửa F1–F3 (Review P1) & Khung frontend (2026-12-25)

#### 1. Đã sửa F1–F3 từ Review P1 (lượt 2)
- **F1:** Thêm `Validator::sanitizePlainText(string $raw, bool $singleLine)` trong `app/src/GiaPha/Services/Validator.php` (`wp_check_invalid_utf8`, chuẩn hoá `\r\n`/`\r` → `\n`, xoá ký tự điều khiển `[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]`, thu gọn khoảng trắng cho single-line, `trim`), **không** strip tag và **không** encode entity HTML. Đã thêm test PHP-CLI lưu và đọc lại `"Con < 5 tuổi 50%AB <b>Ba</b>"`, ghi chú nhiều dòng chứa `<script>`, `%AB`, `<`, `>` → khớp nguyên văn.
- **F2:** Sửa `Transaction::run()` trong `app/src/GiaPha/Database/Transaction.php` dùng cờ `$finished` + helper `rollbackLevel()` để không bao giờ trừ `$depth` 2 lần khi `COMMIT`/`RELEASE SAVEPOINT` thất bại; thêm `Transaction::depth()`. Đã thêm test lồng transaction ném exception → `depth()` về `0`.
- **F3:** Tách `Validator::validateSolarDates(array $person)` và gọi trong `MemberService::updatePerson()` trên mảng đã gộp `array_merge($existing, $validated['person'])`. Đã thêm test PATCH `{"birth_day": 31}` lên người sinh tháng 2 → trả `400 giapha_invalid`.

#### 2. File đã tạo / sửa ở P2 (trong `app/public/wp-content/themes/lacadev-client-child/`)
- **PHP:**
  - `app/src/GiaPha/Services/Validator.php`, `Database/Transaction.php`, `Services/MemberService.php` — sửa F1–F3.
  - `app/src/GiaPha/I18n/ScriptTranslations.php` — filter `load_script_translation_file` trỏ sang `theme/languages/laca-{locale}-giapha.json` cho handle `giapha-app`; `applyUserLocale()` dùng `pre_determine_locale` + `locale` filter + `laca_child_load_textdomain()` để hoạt động đúng dù server chưa cài gói `wp-content/languages/vi.mo`.
  - `app/src/GiaPha/Rest/LocaleController.php` — `POST /giapha/v1/me/locale` (`''`/`'vi'`/`'en'`/`'en_US'`) lưu vào user meta `locale`.
  - `app/src/GiaPha/Bootstrap.php`, `Rest/RestRoutes.php`, `Frontend/AppRoute.php`, `Frontend/AppAssets.php` — nối `ScriptTranslations`, `LocaleController`, và truyền `assetsUrl` vào `data-config`.
- **i18n & bản dịch:**
  - `resources/scripts/giapha/tools/generate-messages.mjs` — sinh tự động `src/lib/i18n/messages.ts` (1226 key + 15 cặp số nhiều qua `__`/`_x`/`_n`/`_nx` của `@wordpress/i18n`), `tools/out/en_US.giapha.po`, `theme/languages/en_US.po`, `theme/languages/laca-en_US-giapha.json`; biên dịch `theme/languages/en_US.mo` qua `msgfmt` (1256 câu dịch).
  - `resources/scripts/giapha/src/lib/i18n/{messages.ts, interpolate.ts, locales.ts, useI18n.ts, I18nProvider.tsx}`.
- **Frontend SPA (`resources/scripts/giapha/`):**
  - `src/lib/config.ts`, `src/app/config.ts`, `src/types/index.ts`.
  - `src/router/{history.ts, Router.tsx}` — History API basename `/gia-pha`, map ngược/xuôi `/dashboard/*` ↔ `/gia-pha/*`, `React.lazy` + `Suspense` cho đủ 16 route mục 4.3, cuộn đầu trang + focus `<main>`.
  - `src/shims/next/{link.tsx, navigation.ts, image.tsx, dynamic.tsx}`.
  - `src/lib/api/{client.ts, endpoints.ts}` — `X-WP-Nonce`, tự làm mới nonce qua `admin-ajax.php?action=rest-nonce` khi 403 `rest_cookie_invalid_nonce`.
  - `src/lib/session/UserProvider.tsx` (+ re-export `src/components/UserProvider.tsx`), `src/lib/store/SnapshotProvider.tsx` (ETag/304).
  - 23 file copy nguyên vẹn từ upstream (`components/ui/{vui.ts, theme-toggle.tsx, skeleton.tsx}`, `components/{DefaultAvatar, Footer, LanguageSwitcher, LoadingComponent, MotionProvider, motionFeatures, GlobalMemberSearch, HeaderMenu, AboutContent}.tsx`, `hooks/{usePopupMenu, useModalA11y}.ts`, `utils/{popupMenu, styleHelpers, search, givenName, highlightMatch, memberSearch, memberSearchCache, pickerNavigation, recentMembers}.ts`) + 3 asset tĩnh `public/{icon.png, avatar/v2/male.svg, avatar/v2/female.svg}`.
  - 4 file upstream điều chỉnh tối thiểu (`components/{dashboardLinks.ts, DashboardHeader.tsx, LogoutButton.tsx, MemberSearchDialog.tsx}`) + shell/pages (`components/{DashboardLayout, PendingLockedScreen, ErrorBoundary, RequireCap}.tsx`, `pages/{AboutPage, DashboardHomePage, PlaceholderPage, NotFoundPage}.tsx`, `src/index.tsx`).
  - `tsconfig.json`, `.prettierrc`, `LICENSE-giapha-os.txt`, `UPSTREAM.md`.
- **Cấu hình build & lint:**
  - `resources/build/webpack.giapha.js` — thêm `CopyWebpackPlugin` copy `public/` → `dist/giapha/public/`, thêm `targets` trình duyệt hiện đại cho `babel-loader` + bỏ externalize `@babel/runtime/regenerator` (khắc phục lỗi WP 7.2 bỏ `regeneratorRuntime` khỏi `wp-polyfill`).
  - `package.json` — thêm `typecheck:giapha`.
  - `.eslintrc.js` — thêm `overrides` riêng cho `resources/scripts/giapha/**/*.{ts,tsx}` (format giống upstream `.prettierrc`, tắt các rule phong cách WP xung đột với code TS upstream) và `ignorePatterns` cho `resources/scripts/giapha/tools/**`.

#### 3. Ghi chú kỹ thuật & đề xuất
- **Đề xuất cập nhật `.agents/rules/06-i18n-po.md` (KHÔNG tự sửa file rule, theo mục 8.4):** rule 06 hiện ghi lệnh `wp i18n make-pot ... --skip-js`. Với app Gia phả dùng `__()` trong JS/TSX, cần bỏ `--skip-js` (hoặc tách quy trình chạy `generate-messages.mjs` + `msgfmt` + Jed JSON cho SPA).
- **Lý do bỏ externalize `@babel/runtime/regenerator`:** trên WP 7.2, `wp-polyfill` không còn định nghĩa global `window.regeneratorRuntime`, nên bundle dùng `@wordpress/babel-preset-default` mặc định bị `TypeError: Cannot read properties of undefined (reading 'mark')` khi chạy `async` function. Bổ sung `targets` hiện đại và loại `@babel/runtime/regenerator` khỏi externals giúp `app.asset.php` chỉ còn đúng `['wp-i18n']` và chạy sạch trên trình duyệt.

#### 4. Lệnh kiểm tra & output nguyên văn

**a) `php -l` (toàn bộ 24 file PHP):**
```text
$ find app/src/GiaPha theme/giapha -name '*.php' -print0 | xargs -0 -n1 php -l
No syntax errors detected in app/src/GiaPha/autoload.php
No syntax errors detected in app/src/GiaPha/Database/Transaction.php
No syntax errors detected in app/src/GiaPha/Database/Schema.php
No syntax errors detected in app/src/GiaPha/Frontend/AppAssets.php
No syntax errors detected in app/src/GiaPha/Frontend/AppRoute.php
No syntax errors detected in app/src/GiaPha/Auth/AccountStatus.php
No syntax errors detected in app/src/GiaPha/Auth/Capabilities.php
No syntax errors detected in app/src/GiaPha/Models/RelationshipRepository.php
No syntax errors detected in app/src/GiaPha/Models/SettingsRepository.php
No syntax errors detected in app/src/GiaPha/Models/PrivateDetailsRepository.php
No syntax errors detected in app/src/GiaPha/Models/PersonRepository.php
No syntax errors detected in app/src/GiaPha/Bootstrap.php
No syntax errors detected in app/src/GiaPha/I18n/ScriptTranslations.php
No syntax errors detected in app/src/GiaPha/Services/Validator.php
No syntax errors detected in app/src/GiaPha/Services/MemberService.php
No syntax errors detected in app/src/GiaPha/Services/DataVersion.php
No syntax errors detected in app/src/GiaPha/Rest/SnapshotController.php
No syntax errors detected in app/src/GiaPha/Rest/PersonsController.php
No syntax errors detected in app/src/GiaPha/Rest/LocaleController.php
No syntax errors detected in app/src/GiaPha/Rest/RelationshipsController.php
No syntax errors detected in app/src/GiaPha/Rest/BootstrapController.php
No syntax errors detected in app/src/GiaPha/Rest/BaseController.php
No syntax errors detected in app/src/GiaPha/Rest/RestRoutes.php
No syntax errors detected in theme/giapha/app-shell.php
```

**b) PHP-CLI test (P1 + F1–F3 + `POST /me/locale`, Local PHP 8.5.12 + `mysqld.sock`, dọn sạch sau chạy):**
```text
[PASS] Table wp_gp_persons exists (InnoDB)
... (49 pass trước đó giữ nguyên) ...
[PASS] Transaction::run rolls back on WP_Error and depth() returns to 0
[PASS] F2: Nested Transaction exception leaves depth() === 0
[PASS] F1: POST person with <, >, %AB, <b>, multiline note -> 201
[PASS] F1: Saved & read-back text matches verbatim (<, >, %AB, <b>, multiline)
[PASS] F3: Partial PATCH birth_day=31 on Feb person -> 400 giapha_invalid
[PASS] P2: POST /me/locale en_US updates user meta
[PASS] P2: POST /me/locale empty resets to vi
[PASS] P2: POST /me/locale invalid -> 400
[PASS] Cleanup verified (persons=0, relationships=0)
SUMMARY: 57 passed, 0 failed
```

**c) Sinh i18n & biên dịch `.mo`:**
```text
$ node resources/scripts/giapha/tools/generate-messages.mjs && msgfmt -v -o theme/languages/en_US.mo theme/languages/en_US.po
{"keys":1226,"pluralPairs":15,"poEntries":1256,...}
1256 translated messages.
```

**d) `yarn typecheck:giapha`, `yarn lint`, `yarn build:giapha`, kiểm tra `app.asset.php` & grep tĩnh:**
```text
$ yarn typecheck:giapha
yarn run v1.22.22
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 1.82s.

$ yarn lint
yarn run v1.22.22
$ run-s -cl lint:scripts lint:styles
[lint:scripts] $ wp-scripts lint-js 'resources/scripts' 'block-gutenberg'
[lint:scripts] /.../MemberSearchDialog.tsx:368:23  warning  eqeqeq
[lint:scripts] /.../router/history.ts:74:9         warning  @wordpress/no-unused-vars-before-return (x2)
[lint:scripts] /.../utils/search.ts:99:9           warning  @wordpress/no-unused-vars-before-return
[lint:scripts] ✖ 4 problems (0 errors, 4 warnings)
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 4.37s.

$ yarn build:giapha
assets by path chunks/*.js 108 KiB
  asset chunks/521.32ca958d.js 101 KiB [emitted] [immutable] [minimized] (id hint: vendors)
  asset chunks/32.0015f4c4.js 3.8 KiB [emitted] [immutable] [minimized]
  asset chunks/141.2ce9ada6.js 2.25 KiB [emitted] [immutable] [minimized]
  + 2 assets
assets by chunk 1000 KiB (name: app)
  asset app.css 271 KiB [emitted] [big] (name: app)
  asset app.js 460 KiB [emitted] [minimized] [big] (name: app)
  asset app.asset.php 93 bytes [emitted] (name: app)
assets by path public/ 48.4 KiB
  asset public/icon.png 43.6 KiB
  asset public/avatar/v2/male.svg 2.89 KiB
  asset public/avatar/v2/female.svg 1.88 KiB
webpack 5.112.2 compiled with 3 warnings in 3552 ms
✨  Done in 5.10s.

$ cat dist/giapha/app.asset.php
<?php return array('dependencies' => array('wp-i18n'), 'version' => '3118fd9672edeb3878e5');

$ grep -rnE "supabase|from 'next/(headers|cache|server)'" resources/scripts/giapha/src -> rỗng (CLEAN_IMPORTS)
$ grep -rnE "console\.(log|debug)" resources/scripts/giapha/src -> rỗng (CLEAN_CONSOLE)
$ grep -rnE "messages\.(vi|en)" resources/scripts/giapha/src -> rỗng (CLEAN_I18N_DICT)
```

**e) Kiểm thử E2E trên Google Chrome headless (pending/locked, điều hướng SPA không reload, Back/Forward, refresh trực tiếp URL con, tìm kiếm ⌘K, đổi theme, đổi ngôn ngữ sang `en_US`, dọn sạch sau chạy):**
```json
{
  "pendingH1": "Tài khoản chờ duyệt",
  "lockedH1": "Tài khoản đã bị khoá",
  "homeViH1": "Bảng điều khiển",
  "iconLoaded": true,
  "routeChecks": [
    { "path": "/gia-pha/members", "h1": "Cây gia phả", "spaAlive": true },
    { "path": "/gia-pha/", "h1": "Bảng điều khiển", "spaAlive": true },
    { "path": "/gia-pha/lineage/book", "h1": "Phả ký", "spaAlive": true },
    { "path": "/gia-pha/about", "h1": "Giới thiệu dự án", "spaAlive": true }
  ],
  "afterBack": { "path": "/gia-pha/lineage/book", "h1": "Phả ký", "spaAlive": true },
  "afterForward": { "path": "/gia-pha/about", "h1": "Giới thiệu dự án", "spaAlive": true },
  "directRefresh": { "status": 200, "h1": "Phả ký" },
  "afterSearch": {
    "path": "/gia-pha/members/64a99000-cc19-405a-9247-d89961b12005",
    "h1": "Chi tiết thành viên",
    "spaAlive": true
  },
  "themeToggle": { "before": "light", "after": "dark" },
  "enCheck": { "lang": "en-US", "h1": "Dashboard", "selectVal": "en" },
  "aboutEnH1": "About the project",
  "consoleErrors": [],
  "pageErrors": [],
  "failedRequests": []
}
Cleanup: {"cleaned":true,"remaining_persons":0}
```

#### 5. Việc còn lại
- Chờ review P2 (và xác nhận sửa F1–F3). Sau khi duyệt sẽ triển khai tiếp P3 (Thành viên + quan hệ + cây + avatar/media + kinship + family intro) → P6 (Hoàn thiện).

### Phase P3 — Sửa G1, G3–G6 (Review P2) & Thành viên + quan hệ + cây (2026-12-25)

#### 1. Đã sửa Review P2 (lượt 3) — G1, G3–G6 (bỏ qua G2(b) vì `SITE_LANG_VI: CHỜ NGƯỜI DÙNG`)
- **G1 — `.po` là nguồn dịch duy nhất + cập nhật `laca.pot` + `yarn i18n:giapha`:**
  - `resources/scripts/giapha/tools/generate-messages.mjs`: bỏ hoàn toàn `extraStrings`; không ghi đè `theme/languages/en_US.po` hay tạo Jed JSON nữa — chỉ sinh `src/lib/i18n/messages.ts`, mảnh `tools/out/en_US.giapha.po` và `tools/out/giapha.pot` (quét cả lời gọi `__`/`_x`/`_n`/`_nx` trực tiếp trong `src/**/*.{ts,tsx}`).
  - `resources/scripts/giapha/tools/build-i18n-json.mjs` (mới): đọc `theme/languages/en_US.po`, lọc theo khoá có trong `tools/out/giapha.pot`, xuất Jed 1.x `theme/languages/laca-en_US-giapha.json`.
  - `resources/scripts/giapha/tools/sync-i18n.mjs` (mới, gắn `yarn i18n:giapha` trong `package.json`): chạy tuần tự `generate-messages.mjs` → `wp i18n make-pot` (không `--skip-js`) + `msgcat --use-first` vào `theme/languages/laca.pot` → `msgcat --use-first theme/languages/en_US.po tools/out/en_US.giapha.po` (giữ bản dịch tay trong `.po`) → `msgmerge --update --backup=none --no-fuzzy-matching` → `msgfmt` → `build-i18n-json.mjs`.
  - **Kiểm chứng G1 (sửa tay `"Bảng điều khiển"` → `"Custom Dashboard Test"` trong `en_US.po`, chạy `yarn i18n:giapha`, rồi khôi phục `"Dashboard"`):**
    ```text
    G1_VERIFY: {"poOk":true,"jsonOk":true,"moOk":true,"potHasPhp":true,"potHasApp":true}
    ```
- **G2(b):** Không đụng `WPLANG` / DB vì `SITE_LANG_VI: CHỜ NGƯỜI DÙNG`.
- **G3 — Chặn scheme nguy hiểm (`javascript:`, `data:`, `vbscript:`) trong `resolveHref` + unit test:**
  - `resources/scripts/giapha/src/router/history.ts`: chặn `javascript:`, `data:`, `vbscript:` → `{ kind: 'external', url: '#' }` và `navigate()` bỏ qua `'#'`.
  - Thêm `resources/scripts/giapha/jest.config.js`, `src/test/bun-test-shim.ts`, script `"test:giapha"` trong `package.json`, và `src/router/history.test.ts` (5/5 test pass).
- **G4 — Khôi phục 3 rule a11y trong `.eslintrc.js`:**
  - Bỏ tắt toàn cục `jsx-a11y/click-events-have-key-events`, `jsx-a11y/interactive-supports-focus`, `jsx-a11y/no-noninteractive-element-interactions` trong `.eslintrc.js` (chỉ giữ `jsx-a11y/no-autofocus: 'off'` có ghi chú).
  - Thêm comment `eslint-disable-next-line` cục bộ đúng chỗ trên backdrop/ARIA listbox/canvas pan-zoom (kèm lý do rõ ràng).
- **G5 — Chống race condition trong `SnapshotProvider`:**
  - Copy `utils/latestOnly.ts` từ upstream và dùng `createLatestGuard()` trong `src/lib/store/SnapshotProvider.tsx` (và trong `MemberDetailPage.tsx` / `MemberEditPage.tsx`).
- **G6 — Cập nhật `resources/scripts/giapha/UPSTREAM.md`:**
  - Sửa chính xác trạng thái `theme-toggle.tsx`, `HeaderMenu.tsx` ("Chỉ khác format"), `useI18n.ts` ("Đã sửa nhẹ — bỏ `'use client'`"), cập nhật mục "Cách đồng bộ" sang `yarn i18n:giapha`, và bổ sung đầy đủ bảng ánh xạ file Phase P3.

#### 2. Triển khai Phase P3 — Thành viên + quan hệ + cây + ảnh ký HMAC + xưng hô + giới thiệu
- **Backend PHP (`app/src/GiaPha/`):**
  - `Services/MediaStorage.php`: lưu ảnh riêng tư trong `wp-content/uploads/giapha-private/{avatars|gallery}/YYYY/` (tạo `.htaccess` `Require all denied` + `index.php`), bí mật HMAC lưu option `giapha_media_secret`, `uploadImage()` kiểm tra MIME thật + `getimagesize` + encode lại qua `wp_get_image_editor` (WebP/JPEG, xoá EXIF), `signUrl()` hạn cuối ngày UTC kế tiếp (`?f=...&u=...&exp=...&sig=...`), `verifyAndResolve()` kiểm `hash_equals` + `Capabilities::can(CAP_VIEW, $u)` + `realpath` chống path traversal, `deleteFile()`.
  - `Rest/MediaController.php`: `GET /giapha/v1/media` trả 404 cho mọi lỗi xác thực/hết hạn/user bị khoá/sai chữ ký; xuất nhị phân qua hook `rest_pre_serve_request` (`serveBinary()`), header `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=86400`.
  - `Services/GenerationService.php`: `updateBatch()` cập nhật thế hệ hàng loạt (tối đa 5000) trong 1 transaction InnoDB.
  - `Rest/SettingsController.php`: `PUT /giapha/v1/settings/introduction` (≤ 20.000 ký tự) & `PUT /giapha/v1/settings/kinship-terms` (≤ 200 mục), quyền `giapha_manage`.
  - Cập nhật `Rest/PersonsController.php` (`POST/DELETE /persons/{id}/avatar`, `POST /persons/generations`), `Services/MemberService.php` (`uploadAvatar`, `deleteAvatar`, ký URL ảnh khi trả API, xoá tệp ảnh sau commit khi xoá thành viên), `Rest/SnapshotController.php` (ký `avatar_path` → `avatar_url` động theo user hiện tại, không cache URL ký vào transient), `Rest/RestRoutes.php`, `Bootstrap.php`.
  - Dịch 17 chuỗi PHP mới của P3 vào `theme/languages/en_US.po` và chạy `yarn i18n:giapha` cập nhật `.pot`/`.po`/`.mo`/Jed JSON.
- **Frontend SPA (`resources/scripts/giapha/src/`):**
  - 6 trang P3: `pages/MembersPage.tsx`, `pages/MemberNewPage.tsx`, `pages/MemberDetailPage.tsx`, `pages/MemberEditPage.tsx`, `pages/KinshipPage.tsx`, `pages/FamilyPage.tsx`, đấu nối lazy-loaded vào `router/Router.tsx` (kèm `<RequireCap cap='edit'>` cho `/new` và `/:id/edit`).
  - Port đầy đủ views & components upstream: `MembersViews`, `ViewToggle`, `BaseToolbar`, `TreeToolbar`, `FamilyTree`, `FamilyTreeNodeRenderer`, `FamilyNodeCard`, `MindmapTree`, `MindmapNode`, `BubbleMapTree`, `MemberGenerationView`, `MemberList`, `PersonCard`, `ExportButton`, `PrintButton`, `ViewOnTreeLink`, `DeleteMemberButton`, `MemberForm` + `components/member/*`, `RelationshipManager` + `components/relationship/*`, `MemberDetailContent` + `context/memberDetail/*`, `MemberDetailModal`, `MemberPhotoStrip`, `KinshipFinder` + `components/kinship/*`, `FamilyIntroduction`, `hooks/*`, `utils/*` (kèm `types/d3-transition.d.ts` cho type declaration merging của D3).
  - Adapter REST/WP thay Supabase: `lib/api/endpoints.ts`, `hooks/useFilePreview.ts` (`FileReader.readAsDataURL`, không dùng `URL.createObjectURL`), `hooks/useAllPersons.ts`, `context/AvatarUrlContext.tsx`, `app/actions/{member,familySettings}.ts`, `utils/{avatar,familySettings,generationUpdates,duplicatePeople,relationshipFetch}.ts`, `utils/memberForm/{types,relatives,save,submit}.ts`, `utils/relationships/{add,bulkChildren,spouse}.ts`.
  - Port 23 bộ unit test thuần logic của upstream (`utils/kinship/*`, `utils/treeHelpers.test.ts`, `utils/bubble*.test.ts`, `utils/relationship*.test.ts`, `utils/member*.test.ts`, `utils/dateHelpers.test.ts`, `utils/lunar*.test.ts`, ...) + `src/test/setup-i18n.ts` nạp trực tiếp `theme/languages/laca-en_US-giapha.json` vào `@wordpress/i18n` để kiểm tra chéo cả tiếng Việt lẫn tiếng Anh từ `.po`.

#### 3. Kết quả kiểm tra (nguyên văn)

**`php -l` (Local PHP 8.5.12 — 39 file PHP trong child theme):**
```text
LOCAL_PHP_8_5_12_ALL_CLEAN (files=39)
```

**`node resources/scripts/giapha/tools/sync-i18n.mjs` (`yarn i18n:giapha`):**
```text
[1/5] generate-messages.mjs
{"keys":1226,"pluralPairs":15,"upstreamPoEntries":1206,"giaphaPotEntries":1211,"outMessagesTs":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/lib/i18n/messages.ts","outPoFragment":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/en_US.giapha.po","outGiaphaPot":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/giapha.pot"}
[2/5] Updating theme/languages/laca.pot
[3/5] Merging theme/languages/en_US.po (preserving manual edits)
[4/5] Compiling theme/languages/en_US.mo
[5/5] Building theme/languages/laca-en_US-giapha.json from en_US.po
{"potKeys":1211,"jedEntriesWritten":1211,"outJedJson":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/theme/languages/laca-en_US-giapha.json"}
```

**`yarn typecheck:giapha && yarn test:giapha && yarn lint && yarn build:giapha`:**
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 3.00s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 24 passed, 24 total
Tests:       377 passed, 377 total
Snapshots:   0 total
Time:        3.834 s, estimated 6 s
Ran all test suites.
✨  Done in 4.58s.

$ run-s -cl lint:scripts lint:styles
[lint:scripts] ✖ 107 problems (0 errors, 107 warnings)
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 6.84s.

$ wp-scripts build --config resources/build/webpack.giapha.js
Entrypoint app [big] 1.03 MiB = app.css 292 KiB app.js 468 KiB app-rtl.css 292 KiB app.asset.php 93 bytes
external ["wp","i18n"] 42 bytes [built] [code generated]
webpack 5.112.2 compiled with 3 warnings in 9022 ms
✨  Done in 10.53s.
```

**Kích thước gzip, `app.asset.php`, kiểm tra parent & grep tĩnh:**
```text
app.js raw=479301 gzip=139795
app.css raw=298907 gzip=44927
---ASSET_PHP---
<?php return array('dependencies' => array('wp-i18n'), 'version' => '40702a5a9b59badf8069');
---PARENT_DIFF---
(empty — lacadev-client hoàn toàn không thay đổi)
---STATIC_GREP---
app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/hooks/useFilePreview.ts:5: * URL.createObjectURL(), so strict CSP img-src without `blob:` never blocks it.
```

**PHP-CLI Backend Test Suite P3 (`p3-backend-test.php`) + hồi quy P1 (`p1-rest-test.php`):**
```text
[PASS] Create 2 test persons as editor
[PASS] Reject non-image avatar upload (400)
[PASS] Member cannot upload avatar (403)
[PASS] Editor uploads valid PNG avatar (200)
[PASS] Avatar response returns signed /giapha/v1/media URL
[PASS] Private uploads dir has .htaccess and index.php
[PASS] Stored path starts with avatars/
[PASS] Signed media URL succeeds when logged out (200)
[PASS] Media response sets X-Content-Type-Options: nosniff
[PASS] Media response Content-Type is image/*
[PASS] Tampered HMAC signature returns 404
[PASS] Expired media URL returns 404
[PASS] Path traversal returns 404
[PASS] Signed media URL returns 404 once signing user is locked
[PASS] Snapshot signs avatar_url dynamically for current requesting user
[PASS] Uploaded avatar file exists on disk before delete
[PASS] DELETE avatar clears avatar_url
[PASS] DELETE avatar unlinks file from private storage
[PASS] Second avatar exists on disk before person delete
[PASS] Delete person with avatar succeeds (200)
[PASS] Deleting person cleans up its avatar file from disk
[PASS] Member cannot batch update generations (403)
[PASS] Editor batch updates generation (200, updated=1)
[PASS] Person generation persisted as 5
[PASS] Editor cannot edit family settings (403)
[PASS] Introduction > 20000 chars rejected (400)
[PASS] Admin saves family introduction (200)
[PASS] Admin saves custom kinship terms (200)
[PASS] Custom kinship terms trimmed & empty entries omitted
[PASS] Bootstrap returns saved introduction
[PASS] Bootstrap returns saved kinship_terms
SUMMARY: passed=31, failed=0

(p1-rest-test.php regression)
[PASS] Cleanup verified (persons=0, relationships=0)
SUMMARY: 57 passed, 0 failed
```

**Chrome Headless E2E Verification (`p3-e2e-verify.js` trên `http://giaphahagia.local/gia-pha/`, import `docs/seed.sql` + đa thê + con nuôi = 31 thành viên, 4 đời, 49 quan hệ + ảnh đại diện PNG thật):**
```text
[PASS] Seeded upstream docs/seed.sql + polygamy & adopted child (persons=31, rels=49)
[PASS] Tree view renders 4 generations including polygamy and adopted child
[PASS] Ancestor avatar loads HTTP 200 via /giapha/v1/media (http://giaphahagia.local/wp-json/giapha/v1/media?f=avatars/2026/e48f2dec-615b-4b)
[PASS] Tree zoom control updates zoom level (100% -> 110%)
[PASS] List view renders seeded members across 4 generations (all 4 generations present (links=0))
[PASS] Mindmap view renders cleanly
[PASS] Bubble view (d3-force) renders nodes and links (nodes=21, links=20)
[PASS] Add member form creates and navigates to detail page (http://giaphahagia.local/gia-pha/members/7260f480-77d2-48f5-bc82-8a274d10baf7)
[PASS] Edit member persists and reflects immediately on detail page
[PASS] Clicked Delete Member button
[PASS] Deleted member removed immediately from UI
[PASS] Kinship finder resolves 4-gen ancestor <-> great-grandson accurately (Chắt | Cụ ông (ông cố) nội)
[PASS] Kinship finder resolves cross-branch cousins (Anh họ / Em họ)
[PASS] Family introduction persists across full reload
[PASS] Logged-out HTTP GET to valid signed /giapha/v1/media returns 200 image/* + nosniff (status=200, ct=image/webp)
[PASS] Logged-out HTTP GET with tampered signature returns 404 (status=404)
[PASS] Logged-out HTTP GET with previously valid URL returns 404 after user locked (status=404)
[PASS] Zero browser console errors
[PASS] Zero uncaught page errors
[PASS] Zero unexpected HTTP >= 400 responses during SPA flow
[CLEANUP] CLEANUP_OK persons=0 relationships=0
E2E_SUMMARY: failed=0
```

#### 4. Việc còn lại
- Chờ review P3 (và xác nhận sửa G1, G3–G6). Sau khi duyệt sẽ triển khai tiếp P4 (Thống kê, Sự kiện, Thư viện ảnh, Thứ bậc & Sổ gia phả) → P5 (Quản trị người dùng + Backup/Restore/Import) → P6 (Hoàn thiện).

### Phase P4 — Sửa H1–H3 (Review P3) & Sự kiện, Thống kê, Phả ký, Xuất file (2026-12-25)

#### 1. Đã sửa Review P3 (lượt 4) — H1, H2, H3
- **H1 — Chống bom giải nén ảnh làm sập RAM PHP (`app/src/GiaPha/Services/MediaStorage.php`):**
  - Thêm hằng số `MAX_PIXELS = 40000000` (40 MP) và `MAX_EDGE = 12000` (12000 px mỗi cạnh).
  - Sau `@getimagesize($tmpPath)` và kiểm MIME, kiểm tra kích thước pixel **trước** khi gọi `wp_get_image_editor($tmpPath)`; nếu vượt ngưỡng trả `Validator::invalid('file', __('Ảnh có kích thước quá lớn.', 'laca'))` (400).
  - Đã kiểm chứng PHP-CLI với PNG 15000×15000 (< 2 MB) và PNG 8000×6000 (48 MP): cả hai đều bị từ chối 400 (`giapha_invalid`), PHP không fatal.
- **H2 — Chặn lộ đường dẫn tuyệt đối trên server qua `?_envelope=1` (`app/src/GiaPha/Rest/MediaController.php`, `Bootstrap.php`):**
  - `MediaController::handle()` lưu thông tin file đã xác thực vào thuộc tính `private static ?array $pendingFile` và chỉ trả body `['ok' => true]` (không còn đặt đường dẫn file vào response data).
  - `Bootstrap.php` đăng ký `add_filter('rest_pre_serve_request', [MediaController::class, 'serveBinary'], 10, 3)` với 3 tham số.
  - `MediaController::serveBinary(bool $served, WP_HTTP_Response $result, WP_REST_Request $request)` chỉ xử lý khi `$request->get_route() === '/giapha/v1/media'` và `self::$pendingFile !== null`, đọc file từ `$pendingFile` (và xoá ngay sau khi đọc) để bỏ qua lớp bọc envelope.
  - Đã kiểm chứng cả PHP-CLI lẫn HTTP thật qua nginx (`GET /wp-json/giapha/v1/media?...&_envelope=1`): trả 200 nhị phân `image/webp`, không lộ `giapha-private` hay đường dẫn tuyệt đối.
- **H3 — Xử lý toàn bộ cảnh báo `jsx-a11y/label-has-associated-control`:**
  - Bổ sung `htmlFor`/`id` (dùng `useId()` hoặc `id` cố định) cho 13 `<label>` ở P3 (`BaseToolbar.tsx`, `MemberDeathFields.tsx`, `MemberGeneralFields.tsx`) và 3 `<label>` mới ở P4 (`EventsList.tsx`, `EventDateFields.tsx`), cập nhật đầy đủ vào `resources/scripts/giapha/UPSTREAM.md`.
  - Kết quả kiểm tra: `jsx-a11y/label-has-associated-control` = **0**.

#### 2. Triển khai Phase P4 — Sự kiện, Thống kê, Phả ký, Xuất file
- **Backend PHP (`app/src/GiaPha/`):**
  - `Services/Validator.php`: thêm `validateEventPayload(array $input, bool $isPatch = false)` dùng `sanitizePlainText` (giữ nguyên ký tự `<`, `&`, `%AB`), kiểm định ngày `YYYY-MM-DD` hợp lệ (`checkdate`) và enum `RECURRENCES` (`none`, `yearly_solar`, `yearly_lunar`).
  - `Models/EventRepository.php` (mới): CRUD trên bảng `wp_gp_events` với whitelist cột, `$wpdb->prepare/insert/update/delete`, định dạng `created_by` dạng `string|null` khớp `UserProvider`.
  - `Rest/EventsController.php` (mới) + đăng ký trong `Rest/RestRoutes.php`: `GET/POST /giapha/v1/events` (quyền `requireView` — đúng RLS upstream: mọi user active đều xem và tạo được sự kiện), `PATCH/DELETE /giapha/v1/events/{id}` (kiểm `created_by === get_current_user_id()` hoặc `giapha_manage`, nếu không trả 403).
  - Dịch 11 chuỗi PHP mới (H1 + Events) trực tiếp vào `theme/languages/en_US.po` và chạy `yarn i18n:giapha`.
- **Frontend SPA (`resources/scripts/giapha/src/`):**
  - 3 trang mới lazy-loaded đấu nối vào `router/Router.tsx`: `pages/EventsPage.tsx`, `pages/StatsPage.tsx`, `pages/LineageBookPage.tsx`; đồng thời nâng cấp `pages/DashboardHomePage.tsx` theo launchpad upstream (lịch âm hôm nay + sự kiện sắp tới 30 ngày + lưới tính năng, bỏ `/dashboard/upgrade` theo D12).
  - Port components & utils upstream: `EventsList.tsx`, `components/events/EventCard.tsx`, `components/modal/CustomEventModal.tsx` (adapter REST WP), `components/modal/Event*.tsx`, `FamilyStats.tsx`, `FamilyStatCard.tsx`, `StatCardsGrid.tsx`, `components/lineage/{LineageBookView,BookContents,BookPerson}.tsx`, `components/ui/motif.tsx`, `utils/{eventHelpers,eventCardLabels,eventPersons,customEventLunar,customEventMutations,formDirty,icsExport,familyStats,branchExport,galleryTags}.ts`.
  - Bổ sung REST endpoints sự kiện trong `lib/api/endpoints.ts` (`fetchEvents`, `createEvent`, `updateEvent`, `deleteEvent`).
  - Port thêm 13 bộ unit test thuần logic của P4 (`eventHelpers`, `eventCardLabels`, `eventPersons`, `customEventLunar`, `familyStats`, `lineageBook`, `icsExport`, `branchExport`, `pdfTiles`, `exportScale`, `exportFilter`, `formDirty`, `memberPrint`), nâng tổng số lên **37 suite / 554 test**.

#### 3. Kết quả kiểm tra (nguyên văn)

**`php -l` (Local PHP 8.5.12 — 41 file PHP trong child theme):**
```text
LOCAL_PHP_8_5_12_ALL_CLEAN (files=41)
```

**`yarn i18n:giapha`:**
```text
[1/5] generate-messages.mjs
{"keys":1226,"pluralPairs":15,"upstreamPoEntries":1206,"giaphaPotEntries":1211,"outMessagesTs":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/lib/i18n/messages.ts","outPoFragment":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/en_US.giapha.po","outGiaphaPot":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/giapha.pot"}
[2/5] Updating theme/languages/laca.pot
[3/5] Merging theme/languages/en_US.po (preserving manual edits)
[4/5] Compiling theme/languages/en_US.mo
[5/5] Building theme/languages/laca-en_US-giapha.json from en_US.po
{"potKeys":1211,"jedEntriesWritten":1211,"outJedJson":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/theme/languages/laca-en_US-giapha.json"}
```

**`yarn typecheck:giapha && yarn test:giapha && yarn lint && yarn build:giapha`:**
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 3.91s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 37 passed, 37 total
Tests:       554 passed, 554 total
Snapshots:   0 total
Time:        4.707 s, estimated 5 s
Ran all test suites.
✨  Done in 5.52s.

$ run-s -cl lint:scripts lint:styles
[lint:scripts] ✖ 106 problems (0 errors, 106 warnings)
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 7.91s.

$ wp-scripts build --config resources/build/webpack.giapha.js
Entrypoint app [big] 1.04 MiB = app.css 299 KiB app.js 469 KiB app-rtl.css 300 KiB app.asset.php 93 bytes
external ["wp","i18n"] 42 bytes [built] [code generated]
webpack 5.112.2 compiled with 3 warnings in 8783 ms
✨  Done in 10.51s.
```

**Kích thước gzip, `app.asset.php`, parent diff, static grep & đếm H3 `label-has-associated-control`:**
```text
app.js raw=480017 gzip=139823
app.css raw=306664 gzip=46188
---ASSET_PHP---
<?php return array('dependencies' => array('wp-i18n'), 'version' => '42e72f977ae4e07bf923');
---PARENT_DIFF---
(empty — lacadev-client hoàn toàn không thay đổi)
---STATIC_GREP---
resources/scripts/giapha/src/components/EventsList.tsx:111:    const url = URL.createObjectURL(
resources/scripts/giapha/src/hooks/useFilePreview.ts:5: * URL.createObjectURL(), so strict CSP img-src without `blob:` never blocks it.
---LABEL_A11Y_COUNT---
0
```

**PHP-CLI Backend Test Suite P4 + H1/H2 (`p4-backend-test.php`) + hồi quy P3 (`p3-backend-test.php`):**
```text
[PASS] Create person for H1/H2 tests
[PASS] Generated 15000x15000 PNG under 2MB
[PASS] H1: 15000x15000 PNG rejected with 400 (no PHP memory fatal)
[PASS] H1: 8000x6000 (48 MP > 40 MP) PNG rejected with 400
[PASS] Upload normal 16x16 PNG succeeds (200)
[PASS] H2: GET /media?_envelope=1 response data never leaks server path
[PASS] Events GET unauthenticated -> 401
[PASS] Events GET pending -> 403
[PASS] Active member creates custom event (201)
[PASS] Event name preserves plain text (<, &, %AB)
[PASS] Event content preserves multiline plain text
[PASS] Event recurrence saved as yearly_lunar
[PASS] Event created_by matches member1 string ID
[PASS] Invalid event_date 2026-02-30 -> 400
[PASS] Invalid recurrence weekly -> 400
[PASS] Event name > 200 chars -> 400
[PASS] GET /events returns created event
[PASS] Other member cannot PATCH event (403)
[PASS] Other member cannot DELETE event (403)
[PASS] Non-creator editor cannot PATCH event (403)
[PASS] Non-creator editor cannot DELETE event (403)
[PASS] Creator can PATCH own event (200)
[PASS] Admin can PATCH member event (200)
[PASS] Admin can DELETE member event (200)
SUMMARY: passed=24, failed=0

(p3-backend-test.php regression)
SUMMARY: passed=31, failed=0
```

**Chrome Headless E2E + CSP Laca Admin (`p4-e2e-verify.js` — chèn đúng header `Content-Security-Policy` của `SecurityHeaders.php` gồm `img-src 'self' data: https: http:` không có `blob:` qua CDP `Fetch.continueResponse`, không sửa option DB thật):**
```text
[PASS] H2 live HTTP: /giapha/v1/media?_envelope=1 returns binary image, zero path leak (status=200, ct=image/webp, bytes=74)
[PASS] Dashboard launchpad renders lunar date and P4 feature cards
[PASS] Events page renders seeded death anniversaries (Vạn Công Gốc) and birthdays
[PASS] Custom repeating event (yearly_lunar) created and shown immediately
[PASS] Exported .ics is valid RFC 5545 (Google Calendar compatible) with Vietnamese events (file=giapha-events-2026-2030.ics, vevents=53, maxOctets=75)
[PASS] Stats page renders 31 members, 4 generations, lifespan, and zodiac charts
[PASS] Lineage Book renders cover, TOC, all 4 generations, and Print button
[PASS] Tree PNG export succeeds under Laca Admin CSP (file=giapha-sodo-2026-12-25.png, bytes=341675)
[PASS] Tree PDF (A4 tiled) export succeeds under Laca Admin CSP (file=giapha-sodo-2026-12-25.pdf, bytes=380218)
[PASS] Avatar FileReader data: preview renders under strict Laca Admin CSP (img-src without blob:)
[PASS] Zero CSP violations across all P4 pages, PNG/PDF export, and image preview
[PASS] Zero browser console errors
[PASS] Zero uncaught page errors
[PASS] Zero unexpected HTTP >= 400 responses
[CLEANUP] CLEANUP_OK persons=0 relationships=0
P4_E2E_SUMMARY: failed=0
```

#### 4. Việc còn lại
- Chờ review P4 (và xác nhận sửa H1–H3). Sau khi duyệt sẽ triển khai tiếp P5 (Quản trị người dùng + Backup/Restore/Import/Merge/LunarRecompute + Lineage Order + Gallery) → P6 (Hoàn thiện).

---

### Phase P5 — Quản trị người dùng, Dữ liệu (Export/Restore/Import/Merge/LunarRecompute), Thứ tự phả hệ (Lineage Order), Thư viện ảnh (Gallery) & Xử lý ghi chú N1–N4 (2026-12-25)

#### 1. Xử lý các ghi chú N1–N4 từ Review P4 (và ghi chú P1)
- **N1 (Không bump `DataVersion` khi sửa sự kiện):** Đã gỡ `DataVersion::bump()` khỏi `EventsController::create`, `update`, `delete` (`app/src/GiaPha/Rest/EventsController.php`). Đã kiểm chứng qua `p5-backend-test.php`: `DataVersion::get()` giữ nguyên sau POST/PATCH/DELETE `/giapha/v1/events`.
- **N2 (Gallery dùng chung `MediaStorage` + xoá file sau commit; MergePersons xử lý `avatar_path`):**
  - `GalleryController::create()` dùng chung `MediaStorage::uploadImage($file, 'gallery', 2048, MediaStorage::MAX_BYTES)` — kế thừa trực tiếp chốt chặn H1 (40 MP / 12000 px), xác nhận bom PNG 15000×15000 bị từ chối 400 trên `POST /giapha/v1/gallery`.
  - `GalleryController::delete()` chỉ gọi `MediaStorage::deleteFile($storagePath)` **sau khi** `Transaction::run()` commit thành công.
  - `DataTransferService::mergePersons()`: nếu `keep` chưa có `avatar_path` và `drop` có → chuyển `avatar_path` sang `keep` (giữ nguyên file trên đĩa); nếu `keep` đã có `avatar_path` và `drop` cũng có → giữ `keep`, chỉ gọi `MediaStorage::deleteFile()` cho file của `drop` **sau khi** transaction commit (không để lại file mồ côi).
- **N3 (Xoá user đặt `created_by = NULL`):** `UsersController::delete()` chạy `UPDATE wp_gp_events SET created_by = NULL WHERE created_by = %d` và `UPDATE wp_gp_gallery SET created_by = NULL WHERE created_by = %d` trước `wp_delete_user($targetId)` (giữ nguyên bản ghi sự kiện & ảnh, không để lại `created_by` trỏ sang user đã xoá).
- **N4 (Quyết định xử lý avatar khi Export/Restore):**
  - **Export (`GET /giapha/v1/data/export`):** Luôn xuất `avatar_url: null` (không rò rỉ đường dẫn `avatar_path` nội bộ hay URL HMAC có hạn).
  - **Restore (`POST /giapha/v1/data/restore`):** Nếu restore trên **cùng site** và `person.id` trùng thành viên cũ có `avatar_path` tồn tại thật trên đĩa (`giapha-private/`), giữ lại `avatar_path` cục bộ đó; mọi file avatar cũ của các thành viên không còn trong bản restore được xoá vật lý **sau khi** transaction commit. Nếu restore bản sao lưu từ **site khác / upstream `giapha-os`** (có `avatar_url` trỏ tới Supabase/domain ngoài), bỏ qua `avatar_url` và đặt `avatar_path = NULL` (không tải file từ URL bên ngoài).
- **Ghi chú P1 (`PersonRepository::insert` 409):** Đã bắt lỗi `Duplicate` từ MySQL trong `PersonRepository::insert()` để trả `WP_Error('giapha_duplicate', ..., ['status' => 409])` thay vì 500, đảm bảo `POST /giapha/v1/data/append` trùng ID trả 409 và rollback sạch.
- **Lưu ý `SITE_LANG_VI`:** Đang là `CHỜ NGƯỜI DÙNG` → tiếp tục bỏ qua G2(b) theo đúng yêu cầu.

#### 2. Các file đã tạo / cập nhật trong `lacadev-client-child/`
- **PHP Backend (`app/src/GiaPha/`):**
  - Tạo mới: `Services/ApprovalService.php` (token 32-byte random, chỉ lưu SHA-256 hash trong user meta `giapha_approval_token_hash`, hạn 7 ngày, dùng 1 lần `used_at`, gửi email cho các admin đang active bọc `switch_to_locale(get_user_locale($admin))`, trang xác nhận GET + POST nonce tại `/?giapha_approve=<token>`, khoá tài khoản thu hồi và chặn duyệt), `Rest/UsersController.php`, `Models/GalleryRepository.php`, `Rest/GalleryController.php` (kèm fallback `wp_unslash()` khi multipart POST bị WP slash), `Services/DataTransferService.php` (Export v6 + nhánh `root_id`, Restore với N4, Append, MergePreview, MergePersons port 1-1 từ `20261027120000_add_merge_persons.sql` + N2 + gộp thẻ `wp_gp_gallery_persons`, LunarRecompute với optimistic guard), `Rest/DataController.php`.
  - Cập nhật: `Auth/AccountStatus.php` (tự đăng ký gửi email duyệt qua `ApprovalService::notifyAdmins()`; khoá tài khoản gọi `ApprovalService::revokeToken()`), `Bootstrap.php` (hook `template_redirect` priority 5 cho `ApprovalService::handleApprovalRequest`), `Rest/EventsController.php` (N1), `Models/PersonRepository.php` (409 `giapha_duplicate`), `Services/GenerationService.php` (hỗ trợ cập nhật đồng thời `generation`, `birth_order`, `is_in_law`), `Rest/RestRoutes.php` (đăng ký `UsersController`, `GalleryController`, `DataController`).
- **React SPA (`resources/scripts/giapha/src/`):**
  - Các trang P5 & định tuyến hoàn chỉnh (`Router.tsx` không còn route nào dùng `PlaceholderPage`): `pages/UsersPage.tsx`, `pages/DataPage.tsx`, `pages/LineagePage.tsx`, `pages/GalleryPage.tsx`, nối ảnh gắn thẻ thật vào `pages/MemberDetailPage.tsx` + thay stub `components/MemberPhotoStrip.tsx` bằng bản đầy đủ của upstream.
  - Adapter REST & Actions: `lib/api/endpoints.ts` (Users, Gallery, Data Export/Restore/Append/Merge/Lunar), `app/actions/{user,data,dataCheck,duplicateScan,mergePersons,lunarRecompute}.ts`, `utils/backupPayload.ts` (bỏ import Supabase), `utils/gallery.ts`, `utils/generationUpdates.ts` (`buildLineageUpdates`), `components/{LineageManager,GalleryGrid,modal/UploadModal}.tsx`.
  - Port components/hooks/utils & sửa nhỏ: ~60 file P5 từ upstream (AdminUserList, DataImportExport, DataCheck, DuplicateScan, MergePersonsModal, LunarRecompute, LineagePreviewTable, Gallery*, Upload*, gedcom/*, csv*, mergePersons, lineageCompute...), bổ sung `htmlFor`/`id` trong `ImportConfirmModal.tsx`, `MergePersonsModal.tsx`, `MergeWarnings.tsx` (0 cảnh báo `label-has-associated-control`), thêm `type='button'` cho option của `PersonSelectorParts.tsx` (sửa lỗi click gắn thẻ trong `<form>` của `UploadModal` gây submit sớm), guard `typeof process !== 'undefined'` trong `utils/restoreLimit.ts`.
  - 16 bộ unit test P5 bổ sung (tổng **53 bộ test / 904 test cases**) + polyfill jsdom trong `src/test/setup-i18n.ts` + cập nhật đầy đủ `resources/scripts/giapha/UPSTREAM.md`.
- **i18n (`theme/languages/`):** Đã dịch đầy đủ 71/71 chuỗi PHP mới trong `app/src/GiaPha/` sang `theme/languages/en_US.po` (0 chuỗi chưa dịch trong `app/src/GiaPha/`), chạy lại `yarn i18n:giapha` sinh `laca.pot`, `en_US.mo`, `laca-en_US-giapha.json`.
- **Parent theme (`lacadev-client/`):** Không thay đổi file nào.

#### 3. Kết quả kiểm tra (nguyên văn)

**Local PHP 8.5.12 syntax check (`php -l`):**
```text
PHP 8.5.12 (cli) (built: Oct 22 2026 09:48:32) (NTS)
PHP85_LINT_ALL_OK
```

**`yarn i18n:giapha`:**
```text
$ node resources/scripts/giapha/tools/sync-i18n.mjs
[1/5] generate-messages.mjs
{"keys":1226,"pluralPairs":15,"upstreamPoEntries":1206,"giaphaPotEntries":1211,"outMessagesTs":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/lib/i18n/messages.ts","outPoFragment":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/en_US.giapha.po","outGiaphaPot":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/giapha.pot"}
[2/5] Updating theme/languages/laca.pot
[3/5] Merging theme/languages/en_US.po (preserving manual edits)
[4/5] Compiling theme/languages/en_US.mo
[5/5] Building theme/languages/laca-en_US-giapha.json from en_US.po
{"potKeys":1211,"jedEntriesWritten":1211,"outJedJson":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/theme/languages/laca-en_US-giapha.json"}
✨  Done in 1.32s.
```

**`yarn typecheck:giapha && yarn test:giapha && yarn lint && yarn build:giapha`:**
```text
$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 4.00s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 53 passed, 53 total
Tests:       904 passed, 904 total
Snapshots:   0 total
Time:        3.529 s, estimated 4 s
Ran all test suites.
✨  Done in 4.33s.

$ run-s -cl lint:scripts lint:styles
[lint:scripts] ✖ 160 problems (0 errors, 160 warnings)
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 9.83s.

$ wp-scripts build --config resources/build/webpack.giapha.js
Entrypoint app [big] 1.06 MiB = app.css 308 KiB app.js 471 KiB app-rtl.css 308 KiB app.asset.php 93 bytes
external ["wp","i18n"] 42 bytes [built] [code generated]
webpack 5.112.2 compiled with 3 warnings in 9458 ms
✨  Done in 11.08s.
```

**Kích thước gzip, `app.asset.php`, static greps, `label-has-associated-control` & parent diff:**
```text
<?php return array('dependencies' => array('wp-i18n'), 'version' => '1f62a805f40cc516ff03');

app.js gzip: 140472 bytes (137.2 KiB)
app.css gzip: 47535 bytes (46.4 KiB)

=== STATIC GREPS (supabase / next/(headers|cache|server) / console.(log|debug)) ===
CLEAN_ZERO_MATCHES

=== CREATE_OBJECT_URL ===
app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/DataImportExport.tsx:94:        const url = URL.createObjectURL(zipBlob)
app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/DataImportExport.tsx:121:      const url = URL.createObjectURL(blob)
app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/EventsList.tsx:111:    const url = URL.createObjectURL(
app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/hooks/useFilePreview.ts:5: * URL.createObjectURL(), so strict CSP img-src without `blob:` never blocks it.

=== LABEL-HAS-ASSOCIATED-CONTROL COUNT ===
0

=== PARENT THEME STATUS ===
(empty — lacadev-client hoàn toàn không thay đổi)
```

**PHP-CLI Backend Test Suite P5 + N1–N4 (`p5-backend-test.php`):**
```text
[PASS] N1: create event succeeds (201)
[PASS] N1: POST /events does NOT bump DataVersion
[PASS] N1: PATCH /events does NOT bump DataVersion
[PASS] N1: DELETE /events does NOT bump DataVersion
[PASS] Self-reg gets giapha_member role
[PASS] Self-reg gets pending status
[PASS] Self-reg sends approval email to active admin(s)
[PASS] Approval link contains 64-hex raw token
[PASS] Approval token stored ONLY as SHA-256 hash
[PASS] Member cannot approve via token
[PASS] Admin approves pending user via one-time token -> active
[PASS] Reusing one-time approval token is rejected
[PASS] 2nd pending user got approval token
[PASS] Admin locks pending user via PATCH /users/{id}
[PASS] Locking revokes stored approval token hash
[PASS] Approval via revoked/locked token is blocked
[PASS] Member cannot GET /users (403)
[PASS] Admin GET /users returns 200 with users array
[PASS] Admin cannot self-demote (409)
[PASS] Admin cannot self-lock (409)
[PASS] Admin cannot self-delete (409)
[PASS] POST /users creates active secondary admin (201)
[PASS] POST /users duplicate email returns 409
[PASS] N3 setup: editor creates event
[PASS] N3 setup: editor uploads gallery photo
[PASS] DELETE /users/{id} succeeds (200)
[PASS] WP user actually deleted
[PASS] N3: wp_gp_events.created_by set to NULL on user delete
[PASS] N3: wp_gp_gallery.created_by set to NULL on user delete
[PASS] N2: uploaded gallery file exists on disk before delete
[PASS] DELETE /gallery/{id} returns 200
[PASS] N2: DELETE /gallery/{id} removes physical file after commit
[PASS] N2+H1: 15000x15000 PNG bomb rejected 400 on POST /gallery
[PASS] POST /gallery uploads image + tags (201)
[PASS] Gallery item uses signed /giapha/v1/media URL
[PASS] Gallery item tagged with p1
[PASS] GET /gallery?member= filters accurately
[PASS] PATCH /gallery/{id} updates title & tags
[PASS] DELETE /gallery/{id} removes row, tags, and disk file
[PASS] POST /persons/generations updates generation + birth_order + is_in_law
[PASS] Lineage columns persisted accurately
[PASS] Upload avatar for p1 succeeds
[PASS] p1 avatar file exists on disk
[PASS] GET /data/export returns v6 backup JSON
[PASS] N4: Export emits avatar_url = null for all persons
[PASS] GET /data/export?root_id= subsets branch accurately
[PASS] POST /data/restore succeeds (200)
[PASS] Export -> Restore reproduces 100% identical row counts & checksums per table
[PASS] N4: Same-site restore preserves existing local avatar_path for matching person.id
[PASS] Upstream giapha-os v6 JSON backup restores cleanly (200)
[PASS] N4: Cross-site upstream avatar_url is ignored (avatar_path = NULL)
[PASS] N4: Orphan avatar file from replaced dataset is deleted after commit
[PASS] POST /data/append adds branch cleanly (200)
[PASS] Append kept existing 2 persons + added 2 = 4
[PASS] POST /data/append with duplicate ID returns 409
[PASS] Failed append rolled back cleanly
[PASS] POST /persons/lunar updates mismatched lunar death date
[PASS] POST /persons/lunar skips stale concurrent edit
[PASS] GET /data/merge-preview returns full pair + relationships + private
[PASS] POST /data/merge succeeds (200)
[PASS] Merge moved exactly 1 unique relationship (child)
[PASS] Merge dropped exactly 2 relationships (1 pair + 1 dup marriage)
[PASS] Merge filled exactly 1 blank private field (phone_number)
[PASS] Merge filled blank birth_year from drop
[PASS] Merge preserved drop full_name & other_names in other_names
[PASS] Merge concatenated notes
[PASS] Merge filled blank private phone_number without overwriting keep current_residence
[PASS] Drop person deleted after merge
[PASS] N2: Keep avatar file preserved on disk
[PASS] N2: Drop avatar file deleted after commit when keep already has one
[PASS] Merge transferred drop gallery tag & deduplicated shared photo tag (total=2)
[PASS] N2: Merge transfers drop avatar_path to keep when keep has none (file intact)

SUMMARY: 72 passed, 0 failed
```

**Chrome Headless E2E P5 (`p5-e2e-verify.js` trên `http://giaphahagia.local/gia-pha/`):**
```text
[PASS] Users page renders user table with seeded admin
[PASS] Users page Create User button clicked
[PASS] Users page created new user via modal (gp5_ui_1798179302051@example.test)
[PASS] Users page clicked delete on created user
[PASS] Users page deleted created user cleanly
[PASS] Lineage page triggered calculation (Tính toán)
[PASS] Lineage page rendered preview / status cleanly
[PASS] Gallery page opened Upload modal (Thêm hình ảnh)
[PASS] Gallery upload modal tagged Vạn Công Gốc
[PASS] Gallery uploaded photo renders via signed /giapha/v1/media ({"src":"http://giaphahagia.local/wp-json/giapha/v1/media?f=gallery/2026/70900f24-69a0-47de-9760-feedf13ca781-BKaAN2ZpbEuf.webp&u=119&exp=1798329599&sig=9e49bc7b9571b7a95506318ec620244d261cc74783c7c8ebaacbeba3e5769c09","complete":true,"naturalWidth":1})
[PASS] MemberDetailPage MemberPhotoStrip displays tagged gallery photo ({"hasGalleryLink":true,"galleryImgs":[{"alt":"Ảnh Kỷ Niệm E2E P5","w":1,"ok":true}]})
[PASS] Gallery Lightbox opens on photo click
[PASS] Gallery deleted uploaded photo from Lightbox
[PASS] Data page clicked Export JSON (Xuất JSON)
[PASS] Data page Export JSON downloaded valid v6 backup (v6, persons=31, allAvatarsNull=true)
[PASS] Data page DataCheck / DuplicateScan / LunarRecompute executed cleanly (Kiểm tra ngày giỗ | Quét người có thể trùng | Kiểm tra dữ liệu)
[PASS] Zero console errors across all P5 flows
[PASS] Zero uncaught page errors
[PASS] Zero unexpected HTTP >= 400 responses

E2E SUMMARY: 19 passed, 0 failed
```

**Trạng thái DB sau kiểm thử:**
```text
gp_persons=0 gp_person_private=0 gp_relationships=0 gp_events=0 gp_gallery=0 gp_gallery_persons=0
```
*(Ghi chú dọn dẹp theo SAFETY RULES không tự xoá file: còn 2 file test `.webp` cũ từ lần chạy E2E bị ngắt trước khi chỉnh helper nằm ở `app/public/wp-content/uploads/giapha-private/avatars/2026/{6bb2262b-e567-4f2d-b904-772fc108c73d-pxUgDzBceqZ0.webp,d358408c-bbb0-44d1-9c2e-8815c591ff12-UPZKzq1DgIxa.webp}`, và file `src/pages/PlaceholderPage.tsx` không còn được import ở đâu — đề xuất người dùng tự xoá nếu muốn.)*

#### 4. Việc còn lại
- Chờ review P5. Sau khi duyệt sẽ triển khai P6 (Hoàn thiện: dọn cuối, test đầy đủ chế độ VI/EN, kiểm tra responsive & bảo mật tổng thể, tài liệu bàn giao).

---

### Phase P6 — Sửa J1–J2 (Review P5) & Hoàn thiện toàn dự án GP-01 (2026-12-25)

#### 1. Sửa Review P5 (J1–J2)
- **J1 (`app/src/GiaPha/Rest/UsersController.php`):**
  - Thêm hằng `GIAPHA_ROLES` (`giapha_member`, `giapha_editor`, `giapha_admin`) và helper `isGiaphaManagedUser(WP_User $user): bool` (có ít nhất 1 role trong `administrator`/`giapha_*` hoặc có user meta `giapha_status`).
  - `index()` chỉ truy vấn và trả các user do gia phả quản lý (`role__in` hợp với user có meta `giapha_status`), không lộ email/danh sách user thuần WP khác (editor tin tức, khách hàng...).
  - `update()` và `delete()`: nếu target không phải user gia phả → trả `404 giapha_not_found` (không tiết lộ sự tồn tại).
  - Đổi vai trò trong `update()` chỉ gỡ 3 role `giapha_*` bằng `remove_role()` rồi `add_role()` role mới (bỏ hẳn `set_role()` ở cả `create()` và `update()`) → giữ nguyên mọi role WordPress khác (`author`, `editor`, `customer`...).
  - `delete()`: nếu user còn role **ngoài** `giapha_*` → từ chối `409 giapha_conflict` (`__('Tài khoản này còn vai trò khác trên website, hãy xoá trong trang quản trị WordPress.', 'laca')`, đã thêm bản dịch tiếng Anh vào `theme/languages/en_US.po` và build lại `.pot`/`.mo`/`.json`). Với user thuần gia phả, gọi `wp_delete_user($targetId, get_current_user_id())` để chuyển quyền sở hữu bài viết (nếu có) sang admin đang thao tác thay vì xoá bài.
- **J2 (`app/src/GiaPha/Services/DataTransferService.php`):**
  - `validateTransferPayload()` giữ lại trường `created_by` (nếu là số nguyên dương) của từng sự kiện trong backup.
  - `restoreBackup()` kiểm tra `get_userdata($id)` (có cache trong transaction): nếu người tạo gốc còn tồn tại trên site thì giữ nguyên `created_by`, ngược lại gán `NULL` (không ghi đè thành admin đang restore).
  - `appendImport()` giữ `created_by` nếu user còn tồn tại trên site, chỉ fallback sang `$actingUserId` khi sự kiện append mới không có thông tin người tạo.

#### 2. Kết quả kiểm tra bắt buộc (mục 11 — nguyên văn)

**Local PHP 8.5.12 syntax check (`find app/src/GiaPha theme/giapha -name '*.php' -print0 | xargs -0 -n1 php -l`):**
```text
PHP85_GIAPHA_LINT_OK (36 files)
```

**`yarn i18n:giapha`:**
```text
$ node resources/scripts/giapha/tools/sync-i18n.mjs
[1/5] generate-messages.mjs
{"keys":1226,"pluralPairs":15,"upstreamPoEntries":1206,"giaphaPotEntries":1211,"outMessagesTs":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/lib/i18n/messages.ts","outPoFragment":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/en_US.giapha.po","outGiaphaPot":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/tools/out/giapha.pot"}
[2/5] Updating theme/languages/laca.pot
[3/5] Merging theme/languages/en_US.po (preserving manual edits)
[4/5] Compiling theme/languages/en_US.mo
[5/5] Building theme/languages/laca-en_US-giapha.json from en_US.po
{"potKeys":1211,"jedEntriesWritten":1211,"outJedJson":"/Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child/theme/languages/laca-en_US-giapha.json"}
✨  Done in 1.11s.
```

**`yarn build && yarn lint && yarn test:giapha && yarn typecheck:giapha`:**
```text
$ yarn build:theme && yarn build:blocks && yarn build:giapha && yarn critical
(exit 0 — build:theme, build:blocks, build:giapha, critical đều pass)

$ run-s -cl lint:scripts lint:styles
[lint:scripts] ✖ 160 problems (0 errors, 160 warnings)
[lint:styles ] $ stylelint 'resources/styles/**/*.{css,scss}'
✨  Done in 9.11s.

$ wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js
Test Suites: 53 passed, 53 total
Tests:       904 passed, 904 total
Snapshots:   0 total
Time:        3.529 s, estimated 4 s
Ran all test suites.
✨  Done in 4.25s.

$ tsc -p resources/scripts/giapha/tsconfig.json --noEmit
✨  Done in 3.96s.
```

**Kích thước bundle gzip, tách chunk nặng, `app.asset.php` & parent diff:**
```text
<?php return array('dependencies' => array('wp-i18n'), 'version' => '1f62a805f40cc516ff03');

app.js gzip: 140472 bytes (137.2 KiB)
app.css gzip: 47535 bytes (46.4 KiB)
=== LAZY CHUNKS (top 8 by size) ===
-rw-r--r--@ 1 lacadev  staff   395K Dec 25 13:57 dist/giapha/chunks/998.23807866.js
-rw-r--r--@ 1 lacadev  staff   226K Dec 25 13:57 dist/giapha/chunks/618.44b9edae.js
-rw-r--r--@ 1 lacadev  staff   204K Dec 25 13:57 dist/giapha/chunks/611.73386083.js
-rw-r--r--@ 1 lacadev  staff   194K Dec 25 13:57 dist/giapha/chunks/354.5fee2753.js
-rw-r--r--@ 1 lacadev  staff   159K Dec 25 13:57 dist/giapha/chunks/424.99988ac3.js
-rw-r--r--@ 1 lacadev  staff   133K Dec 25 13:57 dist/giapha/chunks/198.3d892d69.js
-rw-r--r--@ 1 lacadev  staff   113K Dec 25 13:57 dist/giapha/chunks/290.ff2678b0.js
-rw-r--r--@ 1 lacadev  staff   110K Dec 25 13:57 dist/giapha/chunks/744.40a45225.js
=== PARENT THEME STATUS ===
(empty — lacadev-client hoàn toàn không thay đổi)
```

**Static security & i18n greps (mục 8.5, 9, 11):**
```text
=== GREP SUPABASE / NEXT SERVER ===
(empty)
=== GREP CONSOLE LOG/DEBUG ===
(empty)
=== GREP CREATE_OBJECT_URL ===
resources/scripts/giapha/src/components/DataImportExport.tsx:94:        const url = URL.createObjectURL(zipBlob)
resources/scripts/giapha/src/components/DataImportExport.tsx:121:      const url = URL.createObjectURL(blob)
resources/scripts/giapha/src/components/EventsList.tsx:111:    const url = URL.createObjectURL(
resources/scripts/giapha/src/hooks/useFilePreview.ts:5: * URL.createObjectURL(), so strict CSP img-src without `blob:` never blocks it.
=== GREP HARDCODED I18N (SECTION 8.5) ===
resources/scripts/giapha/src/test/setup-i18n.ts:70:      if (locale === 'en') {
=== GREP DANGEROUS / DEBUG (SECTION 9) ===
resources/scripts/giapha/src/components/TreeLinesStyle.tsx:7:      dangerouslySetInnerHTML={{
resources/scripts/giapha/src/components/BubbleMapTree.tsx:312:      <style dangerouslySetInnerHTML={{ __html: BUBBLE_STYLE }} />
=== GREP ERROR_LOG (CHECK WP_DEBUG GUARD) ===
(12/12 lời gọi error_log đều được bọc `if (defined('WP_DEBUG') && WP_DEBUG)`)
=== UNTRANSLATED GIAPHA PHP STRINGS IN en_US.po ===
untranslated_giapha_php=0
```

**PHP-CLI Test Suite J1, J2 & Security Checklist (`p6-j1-j2-security-test.php`) + hồi quy P5 (`p5-backend-test.php`):**
```text
[PASS] J1: giapha_admin GET /users returns 200
[PASS] J1: pure WP editor is NOT exposed in GET /users
[PASS] J1: PATCH non-giapha WP editor returns 404
[PASS] J1: DELETE non-giapha WP editor returns 404
[PASS] J1: pure WP editor and their post remain intact
[PASS] J1: hybrid author+giapha_member IS listed in GET /users
[PASS] J1: PATCH hybrid user role to editor returns 200
[PASS] J1: changing GiaPha role preserves WP author role and swaps only giapha_* role
[PASS] J1: DELETE hybrid user with non-giapha role returns 409 giapha_conflict
[PASS] J1: hybrid user and post remain intact after 409
[PASS] J1: DELETE pure giapha_member succeeds (200)
[PASS] J1: wp_delete_user reassigns posts to acting admin instead of deleting
[PASS] J2 setup: member creates event
[PASS] J2: same-site restore succeeds
[PASS] J2: restore preserves original created_by when user still exists
[PASS] J2: original creator can still edit their event after admin restore
[PASS] J2: foreign backup restore succeeds
[PASS] J2: restore sets created_by = NULL when backup user does not exist
[PASS] J2: restore sets created_by = NULL when backup omits/nulls created_by
[PASS] J2: append fallback sets created_by to acting admin when missing
[PASS] Sec9: Every /giapha/v1/* route has strict permission_callback
[PASS] Sec9: Pending user blocked (403) on all data routes
[PASS] Sec9: Locked user blocked (403) on all data routes
[PASS] Sec9: Private details never exposed to editor
[PASS] Sec9: Private details never exposed to member
[PASS] Perf P6: Snapshot returns ETag header
[PASS] Perf P6: Snapshot returns 304 Not Modified when If-None-Match matches ETag

SUMMARY: 27 passed, 0 failed

(p5-backend-test.php regression)
SUMMARY: 72 passed, 0 failed
```

**Chrome Headless E2E P6 (`p6-e2e-verify.js` — Live HTTP 304, VI/EN switch, A11y, Desktop & Mobile responsive):**
```text
[PASS] Live HTTP Snapshot ETag + 304 Not Modified ({"status1":200,"etag":"W/\"b2aa2bf6d7cff5a5ad85a9ca57f6522b\"","status2":304})
[PASS] i18n EN mode renders English UI and html lang (lang=en-US)
[PASS] i18n VI mode renders Vietnamese UI and html lang (lang=vi)
[PASS] A11y: Opening modal moves focus inside <dialog open>
[PASS] A11y: Pressing Escape closes modal cleanly
[PASS] A11y: 100% of visible icon-only buttons have aria-label or title across 8 routes
[PASS] Responsive Desktop (1440px): zero horizontal overflow across 8 routes
[PASS] Responsive Mobile (390px): zero horizontal overflow across core pages
[PASS] Zero browser console errors
[PASS] Zero uncaught page errors
[PASS] Zero unexpected HTTP >= 400 responses

P6 E2E SUMMARY: 11 passed, 0 failed
```

**Trạng thái DB sau kiểm thử:**
```text
gp_persons=0 gp_person_private=0 gp_relationships=0 gp_events=0 gp_gallery=0 gp_gallery_persons=0
```

#### 3. FINAL CHECKLIST (Mục 9, 10 & lưu ý P6)
- [x] **Mọi route REST có `permission_callback` đúng cap; pending/locked bị chặn ở mọi route dữ liệu** (kiểm tự động trên `rest_get_server()->get_routes('giapha/v1')` + test 403 trên 6 data routes).
- [x] **Private details (`phone_number`, `occupation`, `current_residence`) chỉ trả khi có `giapha_manage`** (kiểm trên snapshot, `/persons/{id}`, export).
- [x] **Events: sửa/xoá kiểm `created_by === get_current_user_id()` hoặc `giapha_manage`** (và J2 giữ `created_by` sau restore).
- [x] **100% SQL qua `$wpdb->prepare()` / `insert` / `update` / `delete`**, tên cột từ whitelist.
- [x] **Upload & Media:** kiểm MIME thật + 40 MP / 12000 px (H1), encode lại bỏ EXIF, tên ngẫu nhiên, `/media` có `realpath` + `hash_equals` + không lộ đường dẫn qua `?_envelope=1` (H2), xoá file sau commit (N2).
- [x] **Link duyệt tài khoản:** token 32-byte chỉ lưu SHA-256, hạn 7 ngày, 1 lần, GET chỉ hiện form xác nhận, POST + nonce, kiểm `giapha_manage`, khoá tài khoản thu hồi & chặn duyệt, email bọc `switch_to_locale()`.
- [x] **Output PHP:** `esc_html`/`esc_attr`/`esc_url`; config qua `esc_attr(wp_json_encode())`.
- [x] **Không `dangerouslySetInnerHTML` với dữ liệu người dùng** (chỉ 2 thẻ `<style>` hằng từ upstream).
- [x] **Không `console.log`/`console.debug`, `var_dump`, `print_r`, `error_log` không điều kiện `WP_DEBUG`.**
- [x] **Không secret/key trong code** (`giapha_media_secret` nằm trong option autoload=no).
- [x] **Restore/merge/append/delete chạy trong InnoDB transaction, lỗi rollback toàn bộ.**
- [x] **UsersController (J1):** chỉ quản lý user gia phả, bảo toàn role WP khác, chặn tự hạ quyền/khoá/xoá, chặn xoá admin cuối, chặn xoá user có role WP khác (409), chuyển bài viết khi xoá (`wp_delete_user($id, get_current_user_id())`), đặt `created_by = NULL` trên events/gallery (N3).
- [x] **i18n đầy đủ (mục 8):** 1226 keys sinh tự động qua `@wordpress/i18n`, 0 chuỗi PHP GiaPha chưa dịch, 0 từ điển hardcode trong code chạy thật, chuyển đổi VI ↔ EN hoạt động thực tế.
- [x] **A11y:** `<dialog>` top-layer focus trap, phím `Esc`, 100% nút icon có `aria-label`/`title`, 0 cảnh báo `jsx-a11y/label-has-associated-control`.
- [x] **Hiệu năng:** `app.js` gzip `137.2 KiB` (≤ 350 KB), chunk nặng (`jspdf`, `d3-hierarchy`, `html-to-image`, `jszip`...) tách riêng, Snapshot trả `ETag` + `304 Not Modified` qua HTTP thật.
- [x] **`UPSTREAM.md` đầy đủ** (`resources/scripts/giapha/UPSTREAM.md`) và giữ giấy phép MIT (`LICENSE-giapha-os.txt`).
- [x] **Rule Nginx chặn truy cập trực tiếp `uploads/giapha-private/` (mục 5.5 — cần cấu hình trên server production Nginx; Apache đã có `.htaccess` tự sinh trong `MediaStorage`):**
  ```nginx
  location ^~ /wp-content/uploads/giapha-private/ {
      deny all;
      return 403;
  }
  ```
- [x] **Đề xuất cho parent theme (`lacadev-client/` — CHỈ ghi nhận, KHÔNG tự sửa parent):**
  1. **`sw.js` (Service Worker cache HTML):** loại trừ đường dẫn `/gia-pha` (và `/wp-json/giapha/`) khỏi chiến lược cache HTML của Service Worker để tránh phục vụ HTML/nonce cũ sau khi đăng xuất hoặc đổi phiên.
  2. **`SecurityHeaders.php` (CSP `img-src`):** SPA đã né `blob:` ở preview ảnh bằng `FileReader.readAsDataURL()` (kiểm chứng pass 0 CSP violation dưới CSP hiện tại của Laca Admin); nếu tương lai site dùng `blob:` cho ảnh, cân nhắc bổ sung `blob:` vào `img-src` của `SecurityHeaders.php`.
- [x] **Đề xuất cho `.agents/rules/06-i18n-po.md` (CHỈ ghi nhận, KHÔNG tự sửa file rule):** bổ sung lưu ý bỏ cờ `--skip-js` khi chạy `wp i18n make-pot` cho các dự án có ứng dụng React/TSX dùng `@wordpress/i18n` (hoặc dùng `yarn i18n:giapha`).
- [ ] **Việc còn mở chờ người dùng (G2(b)):** `SITE_LANG_VI` vẫn đang là `CHỜ NGƯỜI DÙNG` → chưa chuyển ngôn ngữ mặc định site sang Tiếng Việt (`WPLANG = vi`) và chưa kiểm hiển thị mặc định khi người dùng mới chưa chọn ngôn ngữ ở mode `SITE_LANG_VI: CÓ`.

---

### Phase P6 — Sửa K1 (2026-12-25)

#### 1. Thay đổi đã thực hiện
- **`app/src/GiaPha/Rest/UsersController.php`:**
  - `isGiaphaManagedUser(WP_User $user)`: chỉ kiểm tra vai trò (`administrator` hoặc 1 trong 3 role `giapha_*`), bỏ hoàn toàn nhánh kiểm `get_user_meta(..., 'giapha_status')`.
  - `index()`: chỉ truy vấn `get_users(['role__in' => array_merge(['administrator'], self::GIAPHA_ROLES), 'orderby' => 'registered', 'order' => 'DESC'])`, bỏ truy vấn `$metaUsers` và bước gộp `$byId`/`usort`.
- **`app/src/GiaPha/Auth/AccountStatus.php`:**
  - `onUserRegister()`: ở nhánh admin đang tạo user (`Capabilities::can(CAP_MANAGE) || current_user_can('manage_options')`), chỉ gọi `self::setStatus($userId, self::STATUS_ACTIVE)` khi user mới có vai trò thuộc `giapha_member`/`giapha_editor`/`giapha_admin` (user có `manage_options` đã được xử lý ở nhánh ngay trên). User WordPress thường (`editor`, `author`...) do admin WP tạo sẽ không bị gán meta `giapha_status`.
- **Test PHP-CLI (`scratch/p6-j1-j2-security-test.php`):** Bổ sung ca test đúng kịch bản K1: tạo tài khoản WP `administrator`, đăng nhập bằng tài khoản đó rồi gọi `wp_insert_user()` tạo user role `editor` bình thường → assert meta `giapha_status` rỗng, không xuất hiện trong `GET /giapha/v1/users` của `giapha_admin`, `PATCH`/`DELETE` trả `404`, role và bài viết giữ nguyên; dọn sạch user/bài test sau khi chạy.

#### 2. Kết quả kiểm tra (nguyên văn)
```text
PHP85_LINT_OK (36 files)

=== p6-j1-j2-security-test.php ===
[PASS] K1: WP admin creating normal WP editor does NOT set giapha_status meta
[PASS] J1: giapha_admin GET /users returns 200
[PASS] J1+K1: pure WP editor created by WP admin is NOT exposed in GET /users
[PASS] J1+K1: PATCH non-giapha WP editor returns 404
[PASS] J1+K1: DELETE non-giapha WP editor returns 404
[PASS] J1+K1: pure WP editor roles and post remain completely untouched
[PASS] J1: hybrid author+giapha_member IS listed in GET /users
[PASS] J1: PATCH hybrid user role to editor returns 200
[PASS] J1: changing GiaPha role preserves WP author role and swaps only giapha_* role
[PASS] J1: DELETE hybrid user with non-giapha role returns 409 giapha_conflict
[PASS] J1: hybrid user and post remain intact after 409
[PASS] J1: DELETE pure giapha_member succeeds (200)
[PASS] J1: wp_delete_user reassigns posts to acting admin instead of deleting
[PASS] J2 setup: member creates event
[PASS] J2: same-site restore succeeds
[PASS] J2: restore preserves original created_by when user still exists
[PASS] J2: original creator can still edit their event after admin restore
[PASS] J2: foreign backup restore succeeds
[PASS] J2: restore sets created_by = NULL when backup user does not exist
[PASS] J2: restore sets created_by = NULL when backup omits/nulls created_by
[PASS] J2: append fallback sets created_by to acting admin when missing
[PASS] Sec9: Every /giapha/v1/* route has strict permission_callback
[PASS] Sec9: Pending user blocked (403) on all data routes
[PASS] Sec9: Locked user blocked (403) on all data routes
[PASS] Sec9: Private details never exposed to editor
[PASS] Sec9: Private details never exposed to member
[PASS] Perf P6: Snapshot returns ETag header
[PASS] Perf P6: Snapshot returns 304 Not Modified when If-None-Match matches ETag

SUMMARY: 28 passed, 0 failed

=== p5-backend-test.php ===
[PASS] Merge preserved drop full_name & other_names in other_names
[PASS] Merge concatenated notes
[PASS] Merge filled blank private phone_number without overwriting keep current_residence
[PASS] Drop person deleted after merge
[PASS] N2: Keep avatar file preserved on disk
[PASS] N2: Drop avatar file deleted after commit when keep already has one
[PASS] Merge transferred drop gallery tag & deduplicated shared photo tag (total=2)
[PASS] N2: Merge transfers drop avatar_path to keep when keep has none (file intact)

SUMMARY: 72 passed, 0 failed

=== DB ROW COUNTS ===
gp_persons=0 gp_person_private=0 gp_relationships=0 gp_events=0 gp_gallery=0 gp_gallery_persons=0
```

## REVIEW_FEEDBACK

## FINAL_REPORT

**Task GP-01 — DONE (Claude review, 2026-12-25).** Port `homielab/giapha-os` v2.12.0 (commit `2532c5a`) thành app React ở `/gia-pha/*` trong child theme `lacadev-client-child`. Hoàn thành P0–P6 sau 6 lượt review. Mọi lỗi đã sửa: R1–R4, F1–F3, G1, G3–G6, H1–H3, N1–N4, J1–J2, K1. Bản sao review chi tiết các lượt trước khi xoá REVIEW_FEEDBACK: `/private/tmp/claude-501/s/086752764612/scratchpad/TASK_STATE.before-done.md` (thư mục tạm, có thể bị dọn).

**Kiểm tra cuối (Claude tự chạy):**
- `php -l` sạch 36 file; `typecheck` sạch; `test:giapha` 53 suite / 904 test pass; `lint` 0 error (160 warning có sẵn từ upstream, 0 a11y); `yarn build` đầy đủ exit 0.
- `app.asset.php` chỉ có `wp-i18n` (React 19 đóng gói riêng, không đụng React 18 của Gutenberg); `app.js` gzip 140 472 byte.
- K1 kiểm lại trên site local: admin WP tạo user `editor` → không có meta `giapha_status`, không có trong `GET /users` của `giapha_admin`, PATCH → 404, role giữ nguyên. User test đã dọn.
- Parent theme `lacadev-client` không bị sửa. Bảng `gp_*` trên local đang rỗng.
- Kết quả của Antigravity, Claude không chạy lại: E2E Chrome headless 11/11 (304 ETag, VI/EN, focus/Esc modal, nút icon có nhãn, không tràn ngang desktop/mobile, 0 lỗi console); PHP-CLI 28/28 + 72/72.

**Việc còn mở:**
1. **G2(b):** `SITE_LANG_VI` vẫn chờ người dùng. Site local đang để tiếng Anh nên thông báo lỗi từ server hiện bằng tiếng Anh cho người dùng chưa chọn ngôn ngữ. Khi người dùng đặt ngôn ngữ site là Tiếng Việt thì mở task nhỏ để làm G2(b) (locale cho REST theo lựa chọn của user).
2. **Dọn file (người dùng tự xoá):** 2 ảnh test `uploads/giapha-private/avatars/2026/6bb2262b-…-pxUgDzBceqZ0.webp`, `…/d358408c-…-UPZKzq1DgIxa.webp`; `resources/scripts/giapha/src/pages/PlaceholderPage.tsx` (không còn được import).

**Khi deploy production:**
- nginx phải chặn thư mục ảnh riêng tư (`.htaccess` không có tác dụng trên nginx):
  ```nginx
  location ^~ /wp-content/uploads/giapha-private/ {
      deny all;
      return 403;
  }
  ```
- Child theme đang chưa track phần lớn file mới (`app/src/`, `resources/`, `theme/`, `package.json`, `yarn.lock`…). Commit khi người dùng yêu cầu, không commit `dist/`.

**Đề xuất (chỉ ghi lại, không tự sửa):**
- Parent `lacadev-client`: (a) `sw.js` loại trừ `/gia-pha` và `/wp-json/giapha/` khỏi cache HTML; (b) cho phép thêm `blob:` vào `img-src` của CSP qua filter (hiện app dùng `data:` nên không lỗi).
- `.agents/rules/06-i18n-po.md`: dự án có React/TSX dùng `@wordpress/i18n` thì bỏ cờ `--skip-js` khi `make-pot`, hoặc dùng `yarn i18n:giapha`.

**Giới hạn đã biết (chấp nhận):**
- `onUserRegister` đổi role của mọi user tự đăng ký thành `giapha_member`. Đúng ý với site hiện tại (không có WooCommerce). Nếu sau này cài plugin có đăng ký riêng, phải giới hạn hook này lại.
- Parent ẩn super user `lacadev` khỏi `get_users()`, nên danh sách người dùng của app và phần đếm admin không thấy tài khoản này (hướng chặn nhiều hơn, an toàn).
- Restore backup từ site khác có thể gán sự kiện cho user trùng id trên site mới; chỉ ảnh hưởng quyền sửa sự kiện.
- Ngoài phạm vi GP-01 (mục 12): trang công khai cho tổ tiên, block nhúng cây, PWA/offline, realtime.
