# STATUS: DONE

ITERATION: 0

TASK: GP-13c — Đưa deploy.yml của giaphahagia về đúng khung lixroastery (giữ các phần bắt buộc riêng + gia cố bảo mật đã duyệt)

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
"Đưa giaphahagia về đúng khung của lixroastery" — để các site cùng kiểu theme cha + child dùng chung một khung deploy. Reviewer commit + push sau khi DONE.

## KHUNG MẪU
`/Users/lacadev/Documents/wordpress/lixroastery/.github/workflows/deploy.yml` + `.github/scripts/laca-deploy-notify.sh` (CHỈ ĐỌC, không sửa repo lixroastery). Bản `giaphahagia/.github/scripts/laca-deploy-notify.sh` hiện có giống hệt bản lixroastery (reviewer đã `diff`). Parent giaphahagia có `DeployReceiver` (`laca_discord_hub_deploy`) nên các bước báo site dùng được.

## CURRENT_PLAN
Chỉ sửa trong `.github/` của repo giaphahagia. Không sửa theme, không xoá file, không cài package, không ghi secret, không chạy FTP thật.

### A. Viết lại `.github/workflows/deploy.yml` theo khung lixroastery
Chép **đúng cấu trúc, thứ tự bước, tên bước, comment** của lixroastery, chỉ thay các chỗ sau:
1. **Giữ nguyên như lixroastery:**
   - `on.push.branches: [main, master]` (không `paths` lọc), `concurrency` như lixroastery (nếu có).
   - Các bước: Checkout (fetch-depth 0) → Liệt kê file thay đổi → Setup PHP → Kiểm tra cú pháp PHP → Báo site bắt đầu deploy (LACA_DEPLOY_KEY, tuỳ chọn) → Node → config.json → yarn install → build:theme → build:blocks → FTP → Báo site danh sách file đã deploy (manifest) → Kiểm tra site sau deploy → Thông báo Discord.
   - FTP: `local-dir: app/public/`, `server-dir: /public_html/`, `include: wp-content/themes/**`, toàn bộ danh sách `exclude` của lixroastery, cùng comment giải thích.
   - Bước manifest: giữ nguyên logic (find `wp-content/themes`, exclude khớp bước FTP).
2. **Thay cho giaphahagia (bắt buộc):**
   - `SITE_URL` mặc định `https://giaphahagia.io.vn`.
   - `state-name: .ftp-deploy-sync-state-v1.json` (site mới, chưa có state; comment theo kiểu lixroastery "tăng số khi server lệch git").
   - Thêm bước **`yarn build:giapha`** ngay sau `build:blocks` (comment: app gia phả React, `dist/giapha/` không track trong git — thiếu bước này thì `/gia-pha/` trắng trang).
   - Thêm vào `exclude` (đồng bộ cả bước manifest):
     `wp-content/ai1wm-backups/**`, `wp-content/themes/**/*.po~`, `wp-content/themes/lacadev-client/releases/**`, `wp-content/themes/lacadev-client/tools/release/**`, `wp-content/themes/lacadev-client-child/app/src/GiaPha/Demo/tools/**`, `wp-content/themes/**/dist/bundle-report.html`.
   - **Không** exclude `resources/**` của child (PHP đọc `resources/data/dvhc/`, `resources/images/favicon/`, fallback `resources/scripts/sw.js`).
3. **Giữ các gia cố bảo mật đã duyệt ở GP-13b** (lixroastery chưa có, không bỏ):
   - `permissions: contents: read`; job `if: github.ref == 'refs/heads/master'` (vẫn để trigger `[main, master]` như khung, `if` chỉ chạy master); `environment: production` (+ `url`).
   - Action bên thứ ba khoá SHA đã đối chiếu: `shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0`, `SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4`.
   - FTP: `protocol: ${{ vars.FTP_PROTOCOL || 'ftps' }}`, `port: ${{ vars.FTP_PORT || 21 }}`, `security: strict`; thêm 1 bước "Kiểm tra cấu hình deploy" đầu job (thiếu 3 secret FTP → lỗi; `FTP_PROTOCOL` khác `ftps`/`ftps-legacy` → lỗi). **Bỏ** biến `FTP_SERVER_DIR` (khung dùng `/public_html/` cố định).
   - Secret chỉ ở bước dùng nó: `DISCORD_DEPLOY_WEBHOOK` trong env bước Discord (rỗng → exit 0); `LACA_DEPLOY_KEY` trong env của 2 bước báo site (rỗng → exit 0) thay vì env cấp workflow. Điều kiện `if:` không được đọc secret qua `env` cấp workflow nữa.
   - `workflow_dispatch` với `dry_run` (boolean) — giữ; `dry-run: ${{ inputs.dry_run == true }}`; bỏ qua health check + manifest khi dry run.
4. **Không thêm** lint/typecheck/test vào deploy.yml (khung lixroastery không có; đã có ở `ci.yml` cho PR). Giữ `ci.yml` như hiện tại.
5. Health check: như lixroastery (`/`, `/wp-login.php`) **thêm** `/gia-pha/` và `/wp-json/giapha/v1/health`, 404 ở 2 đường dẫn mới chỉ `::warning::`.

### B. `.github/scripts/laca-deploy-notify.sh`
Commit file hiện có (giống hệt lixroastery), không sửa nội dung.

### C. File không dùng (giữ như GP-13: không `git add`, không xoá)
`.github/workflows/main.yml`, `quality.yml`, `publish-theme-updates.yml` — ghi lại trong log để người dùng tự xoá. (lixroastery có `main.yml` riêng; giaphahagia dùng `ci.yml` thay thế.)

### D. Kiểm tra (ghi output thật vào EXECUTION_LOG)
1. YAML hợp lệ (ruby) cho `deploy.yml`, `ci.yml`, `dependabot.yml`; `bash -n` các khối `run:`.
2. `diff -u /Users/lacadev/Documents/wordpress/lixroastery/.github/workflows/deploy.yml .github/workflows/deploy.yml` → dán vào log; reviewer đối chiếu mọi khác biệt phải thuộc mục A.2/A.3/A.5.
3. Mô phỏng danh sách upload: `rsync -an` từ `app/public/` với include `wp-content/themes/**` + toàn bộ exclude (dịch sang rsync) vào thư mục rỗng trong scratch → tổng số file, xác nhận có `wp-content/themes/lacadev-client-child/dist/giapha/app.js`, `.../resources/data/dvhc/`, `wp-content/themes/lacadev-client/dist/`; không có `node_modules`, `ai1wm-backups`, `wp-config.php`, `uploads/`, `.htaccess`, `*.po~`.
4. Mô phỏng bước cấu hình với `FTP_PROTOCOL` rỗng/ftps/ftps-legacy/ftp/sftp.
5. `grep -n "secrets\." .github/workflows/deploy.yml` → secret chỉ nằm ở bước cấu hình, bước FTP, bước báo site, bước Discord.

Xong: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng, không commit.

## EXECUTION_LOG

### Phần A, B, C — Tóm tắt thay đổi
- **`.github/workflows/deploy.yml`**: viết lại bám sát 100% khung `/Users/lacadev/Documents/wordpress/lixroastery/.github/workflows/deploy.yml`, chỉ thay đổi các điểm thuộc A.2 (`SITE_URL` mặc định `https://giaphahagia.io.vn`, `state-name: .ftp-deploy-sync-state-v1.json`, thêm bước `yarn build:giapha`, thêm 6 mục `exclude` riêng của giaphahagia và đồng bộ trong bước manifest, không exclude `resources/**` của child), A.3 (`permissions: contents: read`, `workflow_dispatch` với `dry_run`, `if: github.ref == 'refs/heads/master'`, `environment: production`, bước `Kiểm tra cấu hình deploy` bắt buộc FTPS, `protocol`/`port`/`security: strict`, khoá SHA 2 action bên thứ ba, cô lập `DISCORD_DEPLOY_WEBHOOK` và `LACA_DEPLOY_KEY` ở riêng bước dùng), và A.5 (health check thêm `/gia-pha/` và `/wp-json/giapha/v1/health`, trả `::warning::` khi 404).
- **`.github/workflows/ci.yml`** & **`.github/dependabot.yml`**: giữ nguyên như GP-13b.
- **`.github/scripts/laca-deploy-notify.sh`**: giữ nguyên không sửa (giống hệt bản lixroastery), sẵn sàng để reviewer `git add` + commit khi `DONE`.
- **File cũ không dùng (KHÔNG `git add`, KHÔNG xoá — người dùng tự xoá khi tiện)**:
  - `.github/workflows/main.yml`
  - `.github/workflows/quality.yml`
  - `.github/workflows/publish-theme-updates.yml`

### Phần D.1 — Cú pháp YAML & `bash -n`
```text
.github/workflows/deploy.yml: YAML OK
.github/workflows/deploy.yml: bash -n OK for all run blocks
.github/workflows/ci.yml: YAML OK
.github/workflows/ci.yml: bash -n OK for all run blocks
.github/dependabot.yml: YAML OK
```

### Phần D.2 — `diff -u /Users/lacadev/Documents/wordpress/lixroastery/.github/workflows/deploy.yml .github/workflows/deploy.yml`
```diff
--- /Users/lacadev/Documents/wordpress/lixroastery/.github/workflows/deploy.yml	2026-11-19 10:23:27
+++ .github/workflows/deploy.yml	2026-12-28 11:21:40
@@ -3,7 +3,18 @@
 on:
   push:
     branches: [main, master]
+  workflow_dispatch:
+    inputs:
+      dry_run:
+        description: 'Chạy thử (build & mô phỏng FTP, không upload lên hosting)'
+        required: false
+        type: boolean
+        default: false
 
+# Giới hạn quyền tối thiểu cho GITHUB_TOKEN (chỉ đọc mã nguồn).
+permissions:
+  contents: read
+
 # Không cho 2 lần deploy chạy chồng nhau (FTP ghi đè lẫn nhau + manifest giám sát file lệch).
 concurrency:
   group: deploy-production
@@ -11,15 +22,47 @@
 
 env:
   # Repository variable SITE_URL (Settings → Secrets and variables → Actions → Variables).
-  SITE_URL: ${{ vars.SITE_URL || 'https://lixroastery.com' }}
-  # Thiếu secret nào thì bước tương ứng tự bỏ qua — không làm hỏng deploy.
-  DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}
-  LACA_DEPLOY_KEY: ${{ secrets.LACA_DEPLOY_KEY }}
+  SITE_URL: ${{ vars.SITE_URL || 'https://giaphahagia.io.vn' }}
 
 jobs:
   deploy:
     runs-on: ubuntu-latest
+    # Chỉ chạy deploy từ master; if một mình chưa đủ vì nhánh khác có thể tự sửa workflow.
+    # Lớp chặn thật nằm ở cấu hình Environment 'production' trên GitHub (Deployment branches = chỉ master)
+    # kết hợp chuyển 3 secret FTP vào Environment đó (secret cấp repo vẫn dùng được trước khi chuyển).
+    if: github.ref == 'refs/heads/master'
+    environment:
+      name: production
+      url: ${{ vars.SITE_URL || 'https://giaphahagia.io.vn' }}
     steps:
+      # Fail sớm nếu thiếu secret FTP bắt buộc hoặc cấu hình giao thức không mã hoá.
+      - name: Kiểm tra cấu hình deploy
+        id: config
+        env:
+          FTP_SERVER: ${{ secrets.FTP_SERVER }}
+          FTP_USERNAME: ${{ secrets.FTP_USERNAME }}
+          FTP_PASSWORD: ${{ secrets.FTP_PASSWORD }}
+          FTP_PROTOCOL: ${{ vars.FTP_PROTOCOL || 'ftps' }}
+        run: |
+          err=0
+          for name in FTP_SERVER FTP_USERNAME FTP_PASSWORD; do
+            if [ -z "${!name}" ]; then
+              echo "::error::Thiếu secret bắt buộc: ${name}"
+              err=1
+            fi
+          done
+
+          protocol="${FTP_PROTOCOL:-ftps}"
+          case "$protocol" in
+            ftps|ftps-legacy) ;;
+            *)
+              echo "::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH. Giá trị hiện tại: ${protocol}"
+              err=1
+              ;;
+          esac
+
+          exit "$err"
+
       - name: Checkout code
         uses: actions/checkout@v4
         with:
@@ -37,9 +80,9 @@
           echo "count=$(wc -l < "$RUNNER_TEMP/changes.txt" | tr -d ' ')" >> "$GITHUB_OUTPUT"
 
       # Chặn deploy nếu có file PHP lỗi cú pháp — 1 lỗi gõ nhầm là đủ làm sập cả site
-      # (hosting đang chạy PHP 8.3).
+      # (hosting đang chạy PHP 8.3). Khoá action bên thứ ba theo commit SHA để tránh tag bị dời.
       - name: Setup PHP
-        uses: shivammathur/setup-php@v2
+        uses: shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0
         with:
           php-version: '8.3'
           coverage: none
@@ -58,9 +101,12 @@
           fi
 
       - name: Báo site bắt đầu deploy
-        if: env.LACA_DEPLOY_KEY != ''
+        if: inputs.dry_run != true
         continue-on-error: true
+        env:
+          LACA_DEPLOY_KEY: ${{ secrets.LACA_DEPLOY_KEY }}
         run: |
+          [ -z "$LACA_DEPLOY_KEY" ] && { echo "Không cấu hình LACA_DEPLOY_KEY, bỏ qua."; exit 0; }
           jq -n --arg run "${{ github.run_id }}" --arg sha "${{ github.sha }}" '{phase: "start", run_id: $run, commit: $sha}' > "$RUNNER_TEMP/start.json"
           bash .github/scripts/laca-deploy-notify.sh "$RUNNER_TEMP/start.json"
 
@@ -95,24 +141,31 @@
         working-directory: app/public/wp-content/themes/lacadev-client-child
         run: yarn build:blocks
 
+      # App gia phả React (dist/giapha/) không track trong git — thiếu bước này thì /gia-pha/ trắng trang.
+      - name: Build Gia phả SPA (dist/giapha/)
+        working-directory: app/public/wp-content/themes/lacadev-client-child
+        run: yarn build:giapha
+
       - name: Deploy Theme & Plugins
         id: ftp
-        uses: SamKirkland/FTP-Deploy-Action@v4.3.4
+        uses: SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4
         with:
           server: ${{ secrets.FTP_SERVER }}
           username: ${{ secrets.FTP_USERNAME }}
           password: ${{ secrets.FTP_PASSWORD }}
+          protocol: ${{ vars.FTP_PROTOCOL || 'ftps' }}
+          port: ${{ vars.FTP_PORT || 21 }} # FTPS explicit dùng cổng 21; ftps-legacy thường dùng cổng 990
+          security: strict # nếu chứng chỉ hosting cấp theo hostname cPanel, đặt FTP_SERVER bằng hostname đó thay vì hạ security
+          dry-run: ${{ inputs.dry_run == true }}
           server-dir: /public_html/ # deploy thẳng vào gốc public_html/ của hosting (không có thư mục app/ trên server)
 
           # local-dir làm gốc đồng bộ — bỏ hẳn tiền tố app/public/, server
           # chỉ có wp-content/... ở gốc (không có thư mục app/ trên server).
           local-dir: app/public/
 
-          # File ghi nhớ đồng bộ trên server. Đổi tên (v2, 19/11/2026) để ép 1 lần
-          # upload lại toàn bộ theme: file cũ còn liệt kê vendor/enshrined đã mất
-          # trên server → mỗi lần deploy cố xoá → lỗi 550; và vì nội dung trùng
-          # nên không bao giờ upload lại. Lần sau server lệch git: tăng số v3, v4…
-          state-name: .ftp-deploy-sync-state-v2.json
+          # File ghi nhớ đồng bộ trên server (v1 cho site mới).
+          # Lần sau server lệch git: tăng số v2, v3…
+          state-name: .ftp-deploy-sync-state-v1.json
 
           # Chỉ deploy 2 thư mục quan trọng (đường dẫn tính từ local-dir ở trên)
           include: |
@@ -151,6 +204,12 @@
             wp-content/themes/**/.gitignore
             wp-content/themes/**/.DS_Store
             wp-content/themes/**/*.scss
+            wp-content/themes/**/*.po~
+            wp-content/themes/**/dist/bundle-report.html
+            wp-content/themes/lacadev-client/releases/**
+            wp-content/themes/lacadev-client/tools/release/**
+            wp-content/themes/lacadev-client-child/app/src/GiaPha/Demo/tools/**
+            wp-content/ai1wm-backups/**
             wp-content/plugins/**
             wp-content/uploads/**
             wp-admin/**
@@ -188,18 +247,23 @@
       # đây là thay đổi "do deploy". Danh sách đuôi file phải khớp FileWatch\Scope::CODE_EXTENSIONS.
       - name: Báo site danh sách file đã deploy
         id: manifest
-        if: success() && env.LACA_DEPLOY_KEY != ''
+        if: success() && inputs.dry_run != true
         continue-on-error: true
         env:
+          LACA_DEPLOY_KEY: ${{ secrets.LACA_DEPLOY_KEY }}
           COMMIT_MSG: ${{ github.event.head_commit.message }}
           AUTHOR: ${{ github.event.head_commit.author.name || github.actor }}
           RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
         run: |
+          [ -z "$LACA_DEPLOY_KEY" ] && { echo "Không cấu hình LACA_DEPLOY_KEY, bỏ qua."; exit 0; }
           cd app/public
           # Loại trừ khớp với "exclude" của bước FTP — file không deploy thì không khai trong manifest.
           find wp-content/themes -type f -not -path '*/node_modules/*' -not -name '*.md' \
             -not -path '*/doc/*' -not -path '*/theme-server/*' -not -name 'build-release.sh' \
             -not -name 'postcss.config.js' -not -name 'tailwind.config.js' -not -name '.eslintrc.js' \
+            -not -path 'wp-content/themes/lacadev-client/releases/*' \
+            -not -path 'wp-content/themes/lacadev-client/tools/release/*' \
+            -not -path 'wp-content/themes/lacadev-client-child/app/src/GiaPha/Demo/tools/*' \
             \( -name '*.php' -o -name '*.phtml' -o -name '*.phar' -o -name '*.pht' -o -name '*.php[3-8]' \
                -o -name '*.inc' -o -name '*.js' -o -name '*.ini' -o -name '*.sh' -o -name '*.py' -o -name '*.pl' \
                -o -name '*.cgi' -o -name '.htaccess' -o -name '.user.ini' \) -print0 \
@@ -218,15 +282,18 @@
 
       - name: Kiểm tra site sau deploy
         id: health
-        if: success()
+        if: success() && inputs.dry_run != true
         run: |
           : > "$RUNNER_TEMP/health.txt"
           bad=0
-          for path in "/" "/wp-login.php"; do
+          for path in "/" "/wp-login.php" "/gia-pha/" "/wp-json/giapha/v1/health"; do
             code="$(curl -s -o "$RUNNER_TEMP/page.html" -w '%{http_code}' -A 'Mozilla/5.0 (LacaDeploy healthcheck)' --max-time 30 "${SITE_URL%/}${path}?deploy_check=${{ github.run_id }}" || echo 000)"
-            if [ "$code" -ge 500 ] || [ "$code" = "000" ] || grep -qiE 'critical error|Fatal error|There has been a critical' "$RUNNER_TEMP/page.html"; then
+            if [ "$code" = "000" ] || [ "$code" -ge 500 ] || grep -qiE 'critical error|Fatal error|There has been a critical' "$RUNNER_TEMP/page.html"; then
               echo "❌ ${path} → HTTP ${code}" >> "$RUNNER_TEMP/health.txt"
               bad=1
+            elif [ "$code" = "404" ] && { [ "$path" = "/gia-pha/" ] || [ "$path" = "/wp-json/giapha/v1/health" ]; }; then
+              echo "⚠️ ${path} → HTTP 404 (Có thể thiếu .htaccess / chưa lưu Permalinks)" >> "$RUNNER_TEMP/health.txt"
+              echo "::warning::${path} trả về HTTP 404 — Có thể thiếu .htaccess / chưa lưu Permalinks"
             else
               echo "✅ ${path} → HTTP ${code}" >> "$RUNNER_TEMP/health.txt"
             fi
@@ -235,24 +302,32 @@
           exit "$bad"
 
       - name: Thông báo Discord
-        if: always() && env.DISCORD_DEPLOY_WEBHOOK != ''
+        if: always()
         env:
+          DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}
           COMMIT_MSG: ${{ github.event.head_commit.message }}
           AUTHOR: ${{ github.event.head_commit.author.name || github.actor }}
           RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
           COMMIT_URL: ${{ github.server_url }}/${{ github.repository }}/commit/${{ github.sha }}
+          CONFIG: ${{ steps.config.outcome }}
           LINT: ${{ steps.phplint.outcome }}
           FTP: ${{ steps.ftp.outcome }}
           HEALTH: ${{ steps.health.outcome }}
           MANIFEST: ${{ steps.manifest.outcome }}
+          DRY_RUN: ${{ inputs.dry_run == true }}
           JOB: ${{ job.status }}
         run: |
-          if [ "$LINT" = "failure" ]; then
+          [ -z "$DISCORD_DEPLOY_WEBHOOK" ] && { echo "Không cấu hình Discord, bỏ qua."; exit 0; }
+          if [ "$CONFIG" = "failure" ]; then
+            title="⛔ Chặn deploy: lỗi cấu hình FTP/FTPS / Deploy blocked: FTP config error"; color=15158332
+          elif [ "$LINT" = "failure" ]; then
             title="⛔ Chặn deploy: lỗi cú pháp PHP / Deploy blocked: PHP syntax error"; color=15158332
           elif [ "$FTP" = "failure" ]; then
             title="❌ Deploy thất bại / Deploy failed"; color=15158332
           elif [ "$HEALTH" = "failure" ]; then
             title="🔥 Deploy xong nhưng site đang lỗi / Deployed but site is DOWN"; color=15158332
+          elif [ "$JOB" = "success" ] && [ "$DRY_RUN" = "true" ]; then
+            title="🧪 Dry-run thành công / Dry-run succeeded"; color=3447003
           elif [ "$JOB" = "success" ]; then
             title="✅ Deploy thành công / Deploy succeeded"; color=3066993
           elif [ "$JOB" = "cancelled" ]; then
@@ -272,7 +347,7 @@
           fi
           health="$(cat "$RUNNER_TEMP/health.txt" 2>/dev/null || true)"
           monitor="—"
-          if [ "$MANIFEST" = "success" ]; then
+          if [ "$MANIFEST" = "success" ] && [ -s "$RUNNER_TEMP/finish-response.json" ]; then
             monitor="$(jq -r '"✅ " + ((.data.matched // 0) | tostring) + " file ghi nhận" + (if ((.data.mismatched // []) | length) > 0 then " · ⚠️ " + ((.data.mismatched | length) | tostring) + " file lệch" else "" end)' "$RUNNER_TEMP/finish-response.json" 2>/dev/null || echo "?")"
           elif [ "$MANIFEST" = "failure" ]; then
             monitor="⚠️ Không gửi được manifest tới site"
```

### Phần D.3 — Mô phỏng upload (`rsync -an` từ `app/public/` vào thư mục rỗng trong scratch)
```text
Number of files: 6857
Number of files transferred: 5853
Total file size: 70065439 B (~66.8 MiB — tính cả lacadev-client/vendor/ trên máy local; trên CI vendor/ không track trong git)
Total transferred file size: 70065439 B

--- Required paths ---
wp-content/themes/lacadev-client-child/dist/giapha/app.js
wp-content/themes/lacadev-client-child/resources/data/dvhc/meta.json
wp-content/themes/lacadev-client-child/resources/images/favicon/
wp-content/themes/lacadev-client/dist/
dvhc_count=111
parent_dist_count=28

--- Excluded paths (must all be 0) ---
node_modules=0
ai1wm_backups=0
wp_config=0
uploads=0
htaccess=0
po_tilde=0
bundle_report=0
demo_tools=0
parent_releases=0
parent_tools_release=0
```

### Phần D.4 — Mô phỏng bước `config` với các giá trị `FTP_PROTOCOL`
```text
FTP_PROTOCOL=<empty>      -> exit=0 
FTP_PROTOCOL=ftps         -> exit=0 
FTP_PROTOCOL=ftps-legacy  -> exit=0 
FTP_PROTOCOL=ftp          -> exit=1 ::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH. Giá trị hiện tại: ftp
FTP_PROTOCOL=sftp         -> exit=1 ::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH. Giá trị hiện tại: sftp
```

### Phần D.5 — `grep -n "secrets\." .github/workflows/deploy.yml`
```text
42:          FTP_SERVER: ${{ secrets.FTP_SERVER }}
43:          FTP_USERNAME: ${{ secrets.FTP_USERNAME }}
44:          FTP_PASSWORD: ${{ secrets.FTP_PASSWORD }}
107:          LACA_DEPLOY_KEY: ${{ secrets.LACA_DEPLOY_KEY }}
153:          server: ${{ secrets.FTP_SERVER }}
154:          username: ${{ secrets.FTP_USERNAME }}
155:          password: ${{ secrets.FTP_PASSWORD }}
253:          LACA_DEPLOY_KEY: ${{ secrets.LACA_DEPLOY_KEY }}
307:          DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}
```

### Trạng thái Git (chưa commit)
```text
 M .ai-workflow/TASK_STATE.md
 M .github/workflows/deploy.yml
?? .github/scripts/laca-deploy-notify.sh
?? .github/workflows/main.yml
?? .github/workflows/publish-theme-updates.yml
?? .github/workflows/quality.yml
```
Không sửa theme, không xoá file, không cài package, không ghi secret, không chạy FTP thật.

## REVIEW_FEEDBACK

## FINAL_REPORT
**Reviewer (Claude) duyệt 28/12/2026 — GP-13c ĐẠT, ITERATION 0.**
- `diff -u` với lixroastery: mọi khác biệt thuộc A.2 (SITE_URL, state-name v1, `build:giapha`, exclude bổ sung ai1wm-backups/po~/releases/tools/release/Demo tools/bundle-report), A.3 (permissions, `if` master, environment production, SHA pin, FTPS + strict + bước kiểm tra cấu hình, secret ở env bước, dry_run) và A.5 (health thêm `/gia-pha/`, `/wp-json/giapha/v1/health`, 404 chỉ cảnh báo). Không còn `FTP_SERVER_DIR`.
- YAML hợp lệ; secret chỉ ở bước cấu hình, FTP, 2 bước báo site, Discord.
- Ghi nhận (giống lixroastery, không chặn): state file `.ftp-deploy-sync-state-v1.json` nằm ở gốc `/public_html/` → truy cập công khai được; theme cha được đẩy từ repo site (đã chấp nhận khi chọn khung lixroastery).


- Đã viết lại `.github/workflows/deploy.yml` theo đúng khung `lixroastery/.github/workflows/deploy.yml`, chỉ áp dụng đúng các khác biệt ở mục A.2 (`SITE_URL` `https://giaphahagia.io.vn`, `state-name: .ftp-deploy-sync-state-v1.json`, bước `yarn build:giapha`, 6 mục `exclude` bổ sung đồng bộ cả bước manifest), mục A.3 (gia cố bảo mật GP-13b: `permissions: contents: read`, `if: master`, `environment: production`, FTPS bắt buộc + `security: strict`, SHA 2 action bên thứ ba, cô lập mọi secret ở đúng bước sử dụng, `workflow_dispatch` `dry_run`), và mục A.5 (health check thêm `/gia-pha/` và `/wp-json/giapha/v1/health` với 404 chỉ warning).
- Giữ nguyên `.github/scripts/laca-deploy-notify.sh` (giống hệt lixroastery) để reviewer commit kèm `deploy.yml`; không đụng `main.yml`, `quality.yml`, `publish-theme-updates.yml`.
- Toàn bộ kiểm tra D.1–D.5 đạt; đã đổi trạng thái sang `# STATUS: READY_FOR_REVIEW`, dừng và không commit.
