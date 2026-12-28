# STATUS: DONE

ITERATION: 0

TASK: GP-13 — Workflow GitHub Actions: tự deploy child theme lên hosting khi push `master`

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
"`.github` kiểm tra xem có thể deploy khi push git chưa?" → reviewer kết luận chưa; người dùng đồng ý ("có") để làm lại workflow.
Secrets đã có trên GitHub: `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`. Site production: https://giaphahagia.io.vn (LiteSpeed, PHP 8.3).

## NGUYÊN NHÂN (reviewer đã đọc)
- `.github/` (workflows + `scripts/laca-deploy-notify.sh`) **chưa được git theo dõi** → GitHub chưa có workflow nào.
- 4 file chép từ site lacadev, sai cho repo này:
  - `deploy.yml`: build `themes/lacadev` (không tồn tại → fail ở "Create config.json"); exclude `wp-content/themes/lacadev-client/**` và `lacadev-client-child/**` → không bao giờ đẩy theme gia phả; local-dir là cả `app/public/`.
  - `main.yml`, `quality.yml`: job chính trỏ `themes/lacadev` → luôn đỏ.
  - `publish-theme-updates.yml`: phát hành theme cha lên lacadev.com nhưng dùng FTP secrets của giaphahagia → tạo nhầm tag là đẩy lên sai hosting. Không thuộc repo này.
- Trong git: child theme không track `dist/`, `block-gutenberg/**/build`, `node_modules`; theme cha không track `vendor/`. Hosting đã có đủ theme cha + vendor từ bản All-in-One WP Migration.

## CURRENT_PLAN

### Nguyên tắc
- Chỉ sửa trong `.github/` của repo gốc `/Users/lacadev/Documents/wordpress/giaphahagia`. Không sửa code theme, parent, plugin, `.htaccess`, `wp-config.php`.
- Không xoá file (`rm`). File không dùng nữa: **không `git add`**, ghi vào log để người dùng tự xoá.
- Không cài/gỡ package. Chỉ dùng action có sẵn đã dùng trong file cũ: `actions/checkout@v4`, `actions/setup-node@v4`, `shivammathur/setup-php@v2`, `actions/cache@v4`, `SamKirkland/FTP-Deploy-Action@v4.3.4`.
- Không ghi secret/mật khẩu/host vào file. Mọi giá trị bí mật qua `${{ secrets.* }}`.
- Comment trong YAML: tiếng Việt, ngắn, giải thích WHY.

### A. `.github/workflows/deploy.yml` — viết lại hoàn toàn
Tên: `Deploy child theme (giaphahagia)`.

Trigger:
- `push` vào `master` với `paths`: `app/public/wp-content/themes/lacadev-client-child/**` và `.github/workflows/deploy.yml`.
- `workflow_dispatch` với input `dry_run` (boolean, default `false`).

`concurrency: { group: deploy-production, cancel-in-progress: false }`.

`env`: `THEME_DIR: app/public/wp-content/themes/lacadev-client-child`, `SITE_URL: ${{ vars.SITE_URL || 'https://giaphahagia.io.vn' }}`.

Job `deploy`, `runs-on: ubuntu-latest`, `timeout-minutes: 30`. Các bước:
1. **Kiểm tra cấu hình** (trước checkout, fail sớm, thông báo tiếng Việt rõ ràng):
   - Thiếu `secrets.FTP_SERVER` / `FTP_USERNAME` / `FTP_PASSWORD` → `exit 1`.
   - **Thiếu repository variable `FTP_SERVER_DIR` → `exit 1`**, kèm hướng dẫn: "Vào Settings → Secrets and variables → Actions → Variables, tạo FTP_SERVER_DIR = đường dẫn tới thư mục child theme trên FTP, ví dụ `/public_html/wp-content/themes/lacadev-client-child/` (tài khoản FTP mở ở thư mục gốc hosting) hoặc `/wp-content/themes/lacadev-client-child/` (tài khoản FTP mở thẳng vào public_html)". Kiểm tra giá trị kết thúc bằng `lacadev-client-child/`; sai thì `exit 1`. Lý do: không đoán thư mục gốc FTP, tránh đẩy file sai chỗ.
2. `actions/checkout@v4`.
3. Setup PHP 8.3 (`coverage: none`) → **`php -l`** mọi `*.php` trong `$THEME_DIR` (trừ `node_modules`, `vendor`), cách làm như bước "Kiểm tra cú pháp PHP" của file cũ (gom lỗi, có lỗi thì `exit 1`).
4. Setup Node 20.x, `cache: yarn`, `cache-dependency-path: ${{ env.THEME_DIR }}/yarn.lock`.
5. Trong `$THEME_DIR`: `cp config.json.dist config.json` → `yarn install --frozen-lockfile`.
6. Kiểm tra chặn deploy: `yarn lint`, `yarn typecheck:giapha`, `yarn test:giapha` (không `continue-on-error`).
7. Build: `yarn build:theme`, `yarn build:blocks`, `yarn build:giapha`. **Không** chạy `yarn critical` (cần site WP đang chạy). Critical CSS trên server giữ bản hiện có; `lacadev_critical_css_path` đã tự rơi về đường dẫn mặc định khi thiếu file.
8. Kiểm tra kết quả build tồn tại (fail nếu thiếu): `dist/styles/child.css`, `dist/child.js`, thư mục output của `build:giapha` (đọc `resources/build/webpack.giapha.js` để lấy đúng đường dẫn), ít nhất 1 `block-gutenberg/*/*/build/index.asset.php`.
9. `SamKirkland/FTP-Deploy-Action@v4.3.4`:
   - `server/username/password`: secrets. `protocol: ftps` **chỉ khi** thêm được biến tuỳ chọn `vars.FTP_PROTOCOL` (mặc định `ftp` nếu trống) — dùng `${{ vars.FTP_PROTOCOL || 'ftp' }}`.
   - `local-dir: ${{ env.THEME_DIR }}/` ; `server-dir: ${{ vars.FTP_SERVER_DIR }}`.
   - `state-name: .ftp-deploy-sync-state.json`.
   - `dry-run: ${{ inputs.dry_run == true }}`.
   - `dangerous-clean-slate: false` (mặc định, ghi rõ để không ai bật).
   - `exclude` (glob của action, tương đối với local-dir):
     ```
     **/.git*
     **/.git*/**
     **/node_modules/**
     **/.DS_Store
     config.json
     config.json.dist
     package.json
     yarn.lock
     composer.lock
     package-lock.json
     .eslintrc*
     .stylelintrc*
     .prettierrc*
     .editorconfig
     tsconfig*.json
     **/*.scss
     **/*.ts
     **/*.tsx
     **/*.map
     **/*.test.*
     **/__tests__/**
     **/*.md
     dist/bundle-report.html
     resources/scripts/**
     resources/styles/**
     resources/build/**
     app/src/GiaPha/Demo/tools/**
     ```
     **Bắt buộc giữ lại** (không được exclude): `resources/data/**` (dữ liệu ĐVHC gói sẵn — `DvhcSyncService` đọc lúc chạy), `dist/**`, `block-gutenberg/**` (block.json, render.php, build/), `theme/**`, `app/**` (trừ Demo/tools), `languages`/`theme/languages/*.po|.mo|.json`, `style.css`, `screenshot.png`.
     Trước khi chốt: `grep` toàn bộ PHP của child xem có `require`/`file_get_contents`/`file_exists` nào đọc vào thư mục bị exclude không (đặc biệt `resources/`, `tools/`). Có thì bỏ thư mục đó khỏi exclude và ghi log.
   - Lưu ý cho log: action chỉ xoá trên server file mà chính nó đã upload trước đó (theo state file); lần đầu không có state → upload toàn bộ, **không xoá** file có sẵn trên server.
10. **Kiểm tra site sau deploy** (`if: success() && inputs.dry_run != true`): curl `SITE_URL` + `/`, `/gia-pha/`, `/wp-json/giapha/v1/snapshot` (hoặc endpoint public nhẹ nhất có sẵn — đọc `Rest/*Controller.php` để chọn), timeout 30s, UA `LacaDeploy healthcheck`, thêm `?deploy_check=${{ github.run_id }}`.
    - Fail nếu HTTP ≥ 500 / `000` / nội dung chứa `critical error|Fatal error|There has been a critical`.
    - HTTP 404 ở `/gia-pha/` hoặc `/wp-json/` → **warning** (`::warning::`) "Có thể thiếu .htaccess / chưa lưu Permalinks", không fail (lỗi cấu hình hosting, không do deploy).
11. Thông báo Discord: giữ khối cũ nhưng **tuỳ chọn** (`if: always() && env.DISCORD_DEPLOY_WEBHOOK != ''`), sửa lại nhãn bước cho khớp các bước mới. Bỏ hẳn 2 bước LACA_DEPLOY_KEY/manifest (site này chưa cấu hình Discord Hub deploy receiver) — `.github/scripts/laca-deploy-notify.sh` không commit.

### B. `.github/workflows/ci.yml` — mới (thay `main.yml` + `quality.yml`)
Tên `Child theme CI`. Trigger: `pull_request` vào `master` (paths child theme + `.github/workflows/**`) và `workflow_dispatch`. (Push vào master đã được deploy.yml kiểm tra, không chạy trùng.)
Các bước = A.2 → A.8 (php -l, install, lint, typecheck, test, build, kiểm tra output). Không có FTP.

### C. File không dùng
- **Không `git add`**: `.github/workflows/main.yml`, `.github/workflows/quality.yml`, `.github/workflows/publish-theme-updates.yml`, `.github/scripts/laca-deploy-notify.sh`. Không xoá — ghi vào EXECUTION_LOG danh sách để người dùng tự xoá. Commit đúng 2 file `deploy.yml`, `ci.yml`.

### D. Kiểm tra (ghi output thật vào EXECUTION_LOG)
1. Cú pháp YAML: `python3 -c "import yaml,sys;[yaml.safe_load(open(f)) for f in sys.argv[1:]]" .github/workflows/deploy.yml .github/workflows/ci.yml` (nếu python không có PyYAML thì `ruby -ryaml -e 'ARGV.each{|f| YAML.load_file(f)}' …`). Có `actionlint` sẵn thì chạy thêm (không cài mới).
2. Mô phỏng bước build trên máy: trong child theme chạy đúng chuỗi A.5 → A.8 (`cp config.json.dist /tmp/...` — **không ghi đè `config.json` local đang dùng**: nếu đã có `config.json` thì bỏ qua bước cp), ghi exit code từng lệnh.
3. Liệt kê file sẽ upload: dùng `rsync -an --exclude …` (cùng danh sách exclude, dịch sang cú pháp rsync) từ child theme vào một thư mục rỗng trong scratch/tmp → ghi tổng số file, dung lượng, và xác nhận có `resources/data/dvhc/`, `dist/child.js`, `block-gutenberg/.../build/`, không có `node_modules`, `.ts`, `.scss`, `*.md`. (Chỉ `-n` dry-run, không copy thật.)
4. Grep exclude vs PHP như mục A.9.
5. Không đụng DB, không chạy FTP thật từ máy.

### E. Sau khi reviewer duyệt DONE → commit + push (theo quy ước người dùng 27/12/2026)
Xem `## COMMIT_PLAN` sẽ được reviewer thêm khi DONE.

Khi xong A → D: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng lại.

## EXECUTION_LOG

### Phần A — `.github/workflows/deploy.yml`
- Đã viết lại hoàn toàn `.github/workflows/deploy.yml` (`Deploy child theme (giaphahagia)`):
  - Trigger: `push` vào `master` với `paths` gồm `app/public/wp-content/themes/lacadev-client-child/**` và `.github/workflows/deploy.yml`; hỗ trợ `workflow_dispatch` với input `dry_run` (boolean, mặc định `false`).
  - `concurrency`: `deploy-production`, `cancel-in-progress: false`.
  - Bước 1 (`config`, chạy trước checkout): kiểm tra 3 secrets bắt buộc (`FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`) và repository variable `FTP_SERVER_DIR` (bắt buộc tồn tại và kết thúc đúng bằng `lacadev-client-child/`, kèm hướng dẫn chi tiết cách tạo ở Settings → Secrets and variables → Actions → Variables).
  - Bước 2–9: `actions/checkout@v4`, liệt kê file thay đổi, `shivammathur/setup-php@v2` (PHP 8.3, `coverage: none`) + `php -l` toàn bộ `*.php` của child theme (trừ `node_modules`/`vendor`), `actions/setup-node@v4` (Node 20.x, cache yarn theo `yarn.lock`), `cp config.json.dist config.json` + `yarn install --frozen-lockfile`, chạy `yarn lint`, `yarn typecheck:giapha`, `yarn test:giapha` (không `continue-on-error`), chạy `yarn build:theme`, `yarn build:blocks`, `yarn build:giapha` (không chạy `yarn critical`), kiểm tra file build đầu ra (`dist/styles/child.css`, `dist/child.js`, `dist/sw.js`, `dist/giapha/app.js`, `dist/giapha/app.css`, `dist/giapha/app.asset.php`, `dist/admin-gallery/index.asset.php`, `resources/data/dvhc/meta.json` và ≥ 1 `block-gutenberg/*/*/build/index.asset.php`).
  - Bước 10 (`ftp`): `SamKirkland/FTP-Deploy-Action@v4.3.4` với `protocol: ${{ vars.FTP_PROTOCOL || 'ftp' }}`, `local-dir: ${{ env.THEME_DIR }}/`, `server-dir: ${{ vars.FTP_SERVER_DIR }}`, `state-name: .ftp-deploy-sync-state.json`, `dry-run: ${{ inputs.dry_run == true }}`, `dangerous-clean-slate: false`, danh sách `exclude` theo mục A.9 (bổ sung thêm `postcss.config.js`, `tailwind.config.js`, `**/*.po~`, `doc/**` — toàn bộ đã đối chiếu PHP không đọc lúc chạy).
  - Bước 11 (`health`, `if: success() && inputs.dry_run != true`): kiểm tra 3 đường dẫn `/` , `/gia-pha/`, `/wp-json/giapha/v1/health` (chọn `HealthController::check()` vì là endpoint public nhẹ nhất, `permission_callback: __return_true`, chỉ chạy `SELECT 1`, trả `200`/`503` kèm `Cache-Control: no-store`). Fail khi HTTP `000` / `>= 500` / body chứa `critical error|Fatal error|There has been a critical`; trả `::warning::` (không fail) nếu `/gia-pha/` hoặc `/wp-json/giapha/v1/health` trả `404`.
  - Bước 12 (`Thông báo Discord`): chỉ chạy khi `env.DISCORD_DEPLOY_WEBHOOK != ''` (đặt ở job-level `env:` đúng quy tắc GitHub Actions cho `secrets`), nhãn khớp các bước mới, đã bỏ hoàn toàn `LACA_DEPLOY_KEY` và manifest.
- **Lưu ý cơ chế state file FTP lần đầu**: `SamKirkland/FTP-Deploy-Action@v4.3.4` chỉ xoá trên server các file mà chính nó đã upload trước đó (theo `.ftp-deploy-sync-state.json`); lần chạy đầu chưa có state file → action sẽ upload toàn bộ child theme và **không xoá** các file có sẵn trên hosting (như critical CSS đang có).
- **Cấu hình người dùng cần thêm trên GitHub trước khi chạy thật**: vào `Settings → Secrets and variables → Actions → Variables`, tạo `FTP_SERVER_DIR` kết thúc bằng `lacadev-client-child/` (vd `/public_html/wp-content/themes/lacadev-client-child/` hoặc `/wp-content/themes/lacadev-client-child/`); tuỳ chọn thêm `FTP_PROTOCOL=ftps` nếu hosting hỗ trợ FTPS và `SITE_URL` (mặc định `https://giaphahagia.io.vn`).

### Phần B — `.github/workflows/ci.yml`
- Đã tạo mới `.github/workflows/ci.yml` (`Child theme CI`):
  - Trigger: `pull_request` vào `master` (`paths`: `app/public/wp-content/themes/lacadev-client-child/**` và `.github/workflows/**`) và `workflow_dispatch`.
  - `concurrency`: `ci-${{ github.ref }}`, `cancel-in-progress: true`.
  - Chạy đủ chuỗi A.2 → A.8 (`checkout`, PHP 8.3 + `php -l`, Node 20.x + cache yarn, `cp config.json.dist config.json` + `yarn install --frozen-lockfile`, `yarn lint`, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn build:theme`, `yarn build:blocks`, `yarn build:giapha`, kiểm tra file build đầu ra). Không có bước FTP.

### Phần C — File cũ không dùng (KHÔNG `git add`, KHÔNG xoá)
Danh sách 4 file kế thừa từ site lacadev không dùng cho repo `giaphahagia`, đề xuất người dùng tự xoá thủ công khi tiện:
1. `.github/workflows/main.yml`
2. `.github/workflows/quality.yml`
3. `.github/workflows/publish-theme-updates.yml`
4. `.github/scripts/laca-deploy-notify.sh`

### Phần D — Kết quả kiểm tra

#### D.1. Cú pháp YAML & shell trong `run:`
```text
$ python3 -c "import yaml,sys;[yaml.safe_load(open(f)) for f in sys.argv[1:]]" .github/workflows/deploy.yml .github/workflows/ci.yml
ModuleNotFoundError: No module named 'yaml'

$ ruby -ryaml ... .github/workflows/deploy.yml .github/workflows/ci.yml
.github/workflows/deploy.yml: YAML OK (jobs: deploy)
.github/workflows/deploy.yml: bash -n OK for all run blocks
.github/workflows/ci.yml: YAML OK (jobs: ci)
.github/workflows/ci.yml: bash -n OK for all run blocks

$ command -v actionlint
actionlint: not installed
```

#### D.2. Mô phỏng chuỗi kiểm tra & build trên máy (không ghi đè `config.json` local)
```text
=== D.2a: PHP lint ===
PHP lint OK (150 files, exit=0)

=== D.2b: config.json check ===
Local config.json exists -> skip overwrite; testing cp config.json.dist to scratch
cp config.json.dist exit=0

=== Yarn quality & build ===
=== yarn lint === (exit=0)
=== yarn typecheck:giapha === (exit=0)
=== yarn test:giapha ===
Test Suites: 68 passed, 68 total
Tests:       971 passed, 971 total
Time:        3.453 s
=== yarn build:theme === (exit=0)
=== yarn build:blocks === (exit=0)
=== yarn build:giapha === (exit=0)
=== verify_build ===
-rw-r--r--@ 1 lacadev  staff    49K Dec 26 23:34 dist/styles/child.css
-rw-r--r--@ 1 lacadev  staff    33K Dec 27 13:26 dist/child.js
-rw-r--r--@ 1 lacadev  staff   3.3K Dec 26 20:34 dist/sw.js
-rw-r--r--@ 1 lacadev  staff   511K Dec 28 10:42 dist/giapha/app.js
-rw-r--r--@ 1 lacadev  staff   342K Dec 28 10:42 dist/giapha/app.css
-rw-r--r--@ 1 lacadev  staff    93B Dec 28 10:42 dist/giapha/app.asset.php
-rw-r--r--@ 1 lacadev  staff   149B Dec 28 10:41 dist/admin-gallery/index.asset.php
-rw-r--r--@ 1 lacadev  staff   427B Dec 27 11:22 resources/data/dvhc/meta.json
block_count=30
EXIT_CODES: lint=0 typecheck=0 test=0 build:theme=0 build:blocks=0 build:giapha=0 verify=0
```

#### D.3. Mô phỏng danh sách upload (`rsync -an` dry-run vào thư mục rỗng trong scratch)
```text
Number of files: 708
Number of files transferred: 582
Total file size: 13642462 B (~13.0 MiB)
Total transferred file size: 13642462 B

=== Required files check ===
dist/child.js
dist/sw.js
dist/admin-gallery/index.asset.php
dist/giapha/app.asset.php
dist/giapha/app.css
dist/giapha/app.js
dist/styles/child.css
resources/data/dvhc/meta.json
resources/images/favicon/
theme/style.css
theme/languages/en_US.mo
theme/languages/laca-en_US-giapha.json
dvhc_files=111
favicon_files=7
block_build_asset_files=30

=== Excluded patterns check (must all be 0) ===
node_modules=0
ts_tsx=0
scss=0
md=0
po_tilde=0
config_json=0
bundle_report=0
demo_tools=0
resources_scripts_styles_build=0
doc=0

=== Top-level entries ===
./
app/
block-gutenberg/
dist/
resources/
theme/
```

#### D.4. Grep PHP đối chiếu với danh sách `exclude`
- Đã grep toàn bộ `app/`, `theme/`, `block-gutenberg/` (`*.php`) cho `resources/`, `tools/`, `doc/`, `config.json`, `sw.js`, `CHILD_RESOURCES_DIR`, `CHILD_DIST_DIR`, `file_get_contents`, `file_exists`, `is_readable`, `require`, `require_once`:
  - `theme/header.php:20-45` và `theme/giapha/app-shell.php:23-42` đọc `resources/images/favicon/*` → `resources/images/**` **được giữ lại** (không exclude).
  - `app/src/GiaPha/Services/DvhcSyncService.php` đọc `resources/data/dvhc/` → `resources/data/**` **được giữ lại** (không exclude).
  - `app/src/GiaPha/Frontend/AppRoute.php:123-125` ưu tiên đọc `dist/sw.js` (được `CopyWebpackPlugin` trong `webpack.production.js` copy từ `resources/scripts/sw.js` mỗi lần `yarn build:theme`), chỉ fallback sang `resources/scripts/sw.js` khi thiếu `dist/sw.js`. Đã bổ sung kiểm tra bắt buộc `dist/sw.js` ở bước `verify_build`, nên giữ `resources/scripts/**` trong `exclude` hoàn toàn an toàn.
  - `app/src/GiaPha/Admin/GiaPhaAdminMenu.php` đọc `dist/admin-gallery/index.asset.php` + CSS (được `build:blocks` sinh ra, giữ trong `dist/**`).
  - `app/src/GiaPha/Frontend/AppAssets.php` đọc `dist/giapha/{app.css,app.js,app.asset.php,public/}` (được `build:giapha` sinh ra, giữ trong `dist/**`).
  - `app/src/GiaPha/Demo/DemoSeeder.php` đọc `app/src/GiaPha/Demo/data/*` (không exclude; chỉ exclude `app/src/GiaPha/Demo/tools/**` là script CLI dev `lunar-fixtures.php`).
  - Không có file PHP runtime nào đọc `resources/styles/**`, `resources/build/**`, `doc/**`, `config.json`, `postcss.config.js`, `tailwind.config.js`.

#### Trạng thái Git (chưa commit/push)
```text
 M .ai-workflow/TASK_STATE.md
?? .github/scripts/laca-deploy-notify.sh
?? .github/workflows/ci.yml
?? .github/workflows/deploy.yml
?? .github/workflows/main.yml
?? .github/workflows/publish-theme-updates.yml
?? .github/workflows/quality.yml
```
Không sửa file nào trong `app/public/wp-content/themes/`, không sửa DB, không chạy FTP thật.

## REVIEW_FEEDBACK

## FINAL_REPORT
**Reviewer (Claude) duyệt 28/12/2026 — GP-13 ĐẠT, ITERATION 0.** Người dùng yêu cầu reviewer tự commit + push khi DONE.

- `deploy.yml`: fail sớm nếu thiếu secret FTP hoặc `vars.FTP_SERVER_DIR` (bắt buộc kết thúc `lacadev-client-child/`); php -l, lint, typecheck, test chặn deploy; build theme/blocks/giapha; kiểm tra file build; FTP chỉ child theme, `dangerous-clean-slate: false`, có `dry_run`; health check `/`, `/gia-pha/`, `/wp-json/giapha/v1/health` (404 chỉ cảnh báo); Discord tuỳ chọn. Không có secret ghi cứng.
- `ci.yml`: cùng chuỗi kiểm tra cho PR + chạy tay.
- Reviewer xác nhận: YAML hợp lệ (ruby); file CI build cần (`yarn.lock`, `config.json.dist`, `package.json`, `lacadev-client/resources/**` gồm 3 file `scripts/lib/*`) đều được git track; build local không cần `node_modules` của theme cha → kết quả D.2 đại diện cho CI.
- Danh sách exclude khớp với chỗ PHP đọc lúc chạy (giữ `resources/data/`, `resources/images/`, `dist/`).
- File cũ không commit, người dùng tự xoá: `.github/workflows/main.yml`, `quality.yml`, `publish-theme-updates.yml`, `.github/scripts/laca-deploy-notify.sh`.

Ghi nhận cho sau (không chặn): state file `.ftp-deploy-sync-state.json` nằm trong thư mục child theme trên server, truy cập công khai được qua URL (lộ danh sách file + hash, không lộ nội dung). Có thể chặn bằng `.htaccess` trong child theme ở task sau.


- Đã viết lại `.github/workflows/deploy.yml` (chỉ build & deploy FTP child theme `lacadev-client-child`, kiểm tra `FTP_SERVER_DIR` bắt buộc, hỗ trợ `dry_run`, health check `/`, `/gia-pha/`, `/wp-json/giapha/v1/health`, thông báo Discord tuỳ chọn) và tạo mới `.github/workflows/ci.yml` cho PR vào `master`.
- Đã xác minh cú pháp YAML + `bash -n`, chạy mô phỏng đầy đủ chuỗi PHP lint (150 file, exit 0), `yarn lint`, `yarn typecheck:giapha`, `yarn test:giapha` (68 suites / 971 tests), `yarn build:theme`, `yarn build:blocks`, `yarn build:giapha`, kiểm tra đầu ra build (exit 0) và `rsync -an` dry-run (582 file, ~13.0 MiB, giữ đủ `resources/data/dvhc/`, `resources/images/favicon/`, `dist/`, 30 Gutenberg block builds; 0 file loại trừ).
- 4 file `.github/` cũ không dùng (`main.yml`, `quality.yml`, `publish-theme-updates.yml`, `scripts/laca-deploy-notify.sh`) giữ nguyên không xoá, chờ người dùng xoá thủ công.
- Đã chuyển trạng thái sang `# STATUS: READY_FOR_REVIEW`, chờ reviewer duyệt `DONE` trước khi commit & push.
