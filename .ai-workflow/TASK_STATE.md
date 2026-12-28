# STATUS: DONE

ITERATION: 0

TASK: GP-13b — Gia cố bảo mật workflow deploy (FTPS, khoá action theo SHA, secret, chỉ deploy từ master)

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
Người dùng đồng ý ("có") sửa 4 điểm do công cụ quét bảo mật báo trên `.github/workflows/deploy.yml` (đã push ở 06802fe). Sau khi reviewer duyệt DONE, reviewer tự commit + push (như GP-13).

## NGUYÊN NHÂN
1. [HIGH] `protocol: ${{ vars.FTP_PROTOCOL || 'ftp' }}` → mặc định FTP thường, mật khẩu + file đi dạng không mã hoá.
2. [MEDIUM] `SamKirkland/FTP-Deploy-Action@v4.3.4`, `shivammathur/setup-php@v2` khoá theo tag (tag có thể bị dời), trong khi action FTP được cầm secret.
3. [MEDIUM] `DISCORD_DEPLOY_WEBHOOK` đặt ở `env` cấp job → mọi bước đều thấy secret.
4. [MEDIUM] `workflow_dispatch` chạy được trên nhánh bất kỳ; nhánh đó có thể tự sửa workflow mà vẫn đọc secret FTP.

## CURRENT_PLAN
Chỉ sửa `.github/workflows/deploy.yml` và `.github/workflows/ci.yml`. Không sửa code theme, không xoá file, không cài package, không ghi secret/host vào file, không chạy FTP thật. Comment YAML tiếng Việt, ngắn, nói WHY.

### A. Bắt buộc FTPS (deploy.yml)
- Bước "Kiểm tra cấu hình deploy": đọc `FTP_PROTOCOL: ${{ vars.FTP_PROTOCOL || 'ftps' }}`; chỉ chấp nhận `ftps` hoặc `ftps-legacy`, giá trị khác (kể cả `ftp`) → `::error::` tiếng Việt ("Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH") rồi `exit 1`.
- Bước FTP: `protocol: ${{ vars.FTP_PROTOCOL || 'ftps' }}`, thêm `security: strict` (kiểm tra chứng chỉ server). Thêm biến `vars.FTP_PORT` tuỳ chọn → `port: ${{ vars.FTP_PORT || 21 }}` (FTPS explicit dùng 21; `ftps-legacy` thường 990 — ghi trong comment).
- Ghi chú ở comment: nếu chứng chỉ hosting không khớp tên miền FTP_SERVER (cPanel dùng chứng chỉ của hostname máy chủ), người dùng đặt FTP_SERVER bằng hostname đó thay vì hạ `security`. **Không** thêm lựa chọn `loose`.

### B. Khoá action bên thứ ba theo SHA (deploy.yml + ci.yml)
- Lấy SHA thật của commit (không phải SHA của annotated tag) bằng:
  `git ls-remote https://github.com/SamKirkland/FTP-Deploy-Action 'refs/tags/v4.3.4' 'refs/tags/v4.3.4^{}'`
  `git ls-remote --tags https://github.com/shivammathur/setup-php | grep -E 'refs/tags/2\.[0-9]+\.[0-9]+(\^\{\})?$' | sort -V | tail` → chọn bản `2.x.y` mới nhất, dùng dòng `^{}` nếu có.
- Viết dạng `uses: SamKirkland/FTP-Deploy-Action@<40 ký tự> # v4.3.4`, `uses: shivammathur/setup-php@<40 ký tự> # 2.x.y`. Ghi lệnh + output `ls-remote` vào EXECUTION_LOG để reviewer đối chiếu.
- `actions/checkout`, `actions/setup-node`, `actions/cache` (của GitHub) giữ nguyên tag `@v4`.
- Thêm `.github/dependabot.yml` (file mới) với `package-ecosystem: github-actions`, `directory: /`, `schedule: interval: monthly`, để tự mở PR cập nhật SHA. (Chỉ cấu hình cho github-actions, không thêm npm/composer.)

### C. Secret Discord chỉ ở bước gửi (deploy.yml)
- Bỏ `DISCORD_DEPLOY_WEBHOOK` khỏi `env` cấp job.
- Bước Discord: `if: always()`, đặt `DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}` trong `env` của bước, dòng đầu script: `[ -z "$DISCORD_DEPLOY_WEBHOOK" ] && { echo "Không cấu hình Discord, bỏ qua."; exit 0; }`.

### D. Chỉ deploy từ master + GitHub Environment (deploy.yml)
- Job `deploy`: thêm `if: github.ref == 'refs/heads/master'` và `environment: { name: production, url: ${{ vars.SITE_URL || 'https://giaphahagia.io.vn' }} }`.
- Comment ghi rõ: `if` một mình chưa đủ (nhánh khác tự sửa được workflow); chặn thật nằm ở cấu hình Environment `production` trên GitHub (Deployment branches = chỉ `master`) + chuyển 3 secret FTP vào Environment đó. Secret ở cấp repo vẫn dùng được trong Environment nên workflow chạy được ngay cả trước khi người dùng chuyển.
- Workflow `permissions: contents: read` ở cấp workflow cho cả deploy.yml và ci.yml (quyền tối thiểu cho GITHUB_TOKEN).

### E. Kiểm tra (ghi output thật vào EXECUTION_LOG)
1. YAML hợp lệ bằng ruby như GP-13 cho `deploy.yml`, `ci.yml`, `dependabot.yml`; `bash -n` các khối `run:`.
2. `grep -n "uses:" .github/workflows/*.yml` (chỉ deploy.yml, ci.yml) → 2 action bên thứ ba đều là SHA 40 ký tự hex.
3. Mô phỏng bước kiểm tra cấu hình bằng bash cục bộ với các giá trị `FTP_PROTOCOL` = rỗng / `ftps` / `ftps-legacy` / `ftp` / `sftp` → chỉ 3 trường hợp đầu exit 0.
4. `grep -n "DISCORD_DEPLOY_WEBHOOK"` → chỉ xuất hiện trong bước Discord.
5. Không đụng theme/DB, không chạy FTP thật.

Xong A → E: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng lại. Không commit (reviewer commit + push sau khi DONE).

## EXECUTION_LOG

### Phần A — Bắt buộc FTPS + `security: strict` (`.github/workflows/deploy.yml`)
- Bước `config` (`Kiểm tra cấu hình deploy`): thêm `FTP_PROTOCOL: ${{ vars.FTP_PROTOCOL || 'ftps' }}`, kiểm tra `protocol="${FTP_PROTOCOL:-ftps}"` chỉ chấp nhận `ftps` hoặc `ftps-legacy`; giá trị khác (gồm `ftp`, `sftp`, …) in `::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH...` và `exit 1`.
- Bước `ftp` (`Deploy child theme qua FTPS`): đặt `protocol: ${{ vars.FTP_PROTOCOL || 'ftps' }}`, `port: ${{ vars.FTP_PORT || 21 }}` (comment rõ FTPS explicit dùng cổng 21, `ftps-legacy` thường dùng cổng 990) và `security: strict` (không thêm lựa chọn `loose`, kèm comment hướng dẫn dùng hostname máy chủ cPanel khi chứng chỉ không khớp tên miền).

### Phần B — Khoá action bên thứ ba theo commit SHA & tạo `.github/dependabot.yml`
Lệnh và output `git ls-remote` thật:
```text
$ git ls-remote https://github.com/SamKirkland/FTP-Deploy-Action 'refs/tags/v4.3.4' 'refs/tags/v4.3.4^{}'
8a24039354ee91000cb948cb4a1dbdf1a1b94a3c	refs/tags/v4.3.4

$ git ls-remote --tags https://github.com/shivammathur/setup-php | grep -E 'refs/tags/(v2|2\.[0-9]+\.[0-9]+)(\^\{\})?$' | sort -k2 -V | tail -n 15
ccf2c627fe61b1b4d924adfcbd19d661a18133a0	refs/tags/2.35.2
20529878ed81ef8e78ddf08b480401e6101a850f	refs/tags/2.35.3
ec406be512d7077f68eed36e63f4d91bc006edc4	refs/tags/2.35.4
bf6b4fbd49ca58e4608c9c89fba0b8d90bd2a39f	refs/tags/2.35.5
db91e1a0e48e84637d325a7ee4d2677e146ceec4	refs/tags/2.36.0
44454db4f0199b8b9685a5d763dc37cbf79108e1	refs/tags/2.36.0^{}
fcafdd6392932010c2bd5094439b8e33be2a8a09	refs/tags/2.37.0
accd6127cb78bee3e8082180cb391013d204ef9f	refs/tags/2.37.0^{}
7c071dfe9dc99bdf297fa79cb49ea005b9fcadbc	refs/tags/2.37.1
f3e473d116dcccaddc5834248c87452386958240	refs/tags/2.37.2
4424c9aab975b57bd706ee5a39c6b4334d6e4f60	refs/tags/2.40.0
eb7c497e18156a6bbabfef1d3a82760b9eda3962	refs/tags/2.40.0^{}
c91f2a269170e088f7ac26baf75b2ed61772ce8a	refs/tags/2.41.0
5f1304b0609e3fa262f44beac993bd4bafd5ce26	refs/tags/v2
c91f2a269170e088f7ac26baf75b2ed61772ce8a	refs/tags/v2^{}
```
- Đã ghim:
  - `SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4` (`deploy.yml`)
  - `shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0` (`deploy.yml`, `ci.yml` — trùng đúng commit `v2^{}`)
  - Giữ nguyên `actions/checkout@v4` và `actions/setup-node@v4`.
- Đã tạo `.github/dependabot.yml` chỉ cấu hình `package-ecosystem: github-actions`, `directory: /`, `schedule.interval: monthly`.

### Phần C — Thu hẹp phạm vi secret Discord (`.github/workflows/deploy.yml`)
- Đã bỏ `DISCORD_DEPLOY_WEBHOOK` khỏi `env` cấp job.
- Bước `Thông báo Discord`: `if: always()`, đặt `DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}` trong `env` riêng của bước; dòng đầu script: `[ -z "$DISCORD_DEPLOY_WEBHOOK" ] && { echo "Không cấu hình Discord, bỏ qua."; exit 0; }`.

### Phần D — Chỉ deploy từ `master`, GitHub Environment `production` & `permissions: contents: read`
- Thêm `permissions: { contents: read }` ở cấp workflow cho cả `.github/workflows/deploy.yml` và `.github/workflows/ci.yml`.
- Thêm `if: github.ref == 'refs/heads/master'` và `environment: { name: production, url: ${{ vars.SITE_URL || 'https://giaphahagia.io.vn' }} }` vào job `deploy` (kèm comment rõ vai trò bảo vệ thật ở GitHub Environment `production` + chuyển 3 secret FTP vào Environment đó).

### Phần E — Output kiểm tra thực tế
```text
=== E.1: YAML & bash -n ===
.github/workflows/deploy.yml: YAML OK
.github/workflows/deploy.yml: bash -n OK for all run blocks
.github/workflows/ci.yml: YAML OK
.github/workflows/ci.yml: bash -n OK for all run blocks
.github/dependabot.yml: YAML OK

=== E.2: grep uses: ===
.github/workflows/deploy.yml:88:        uses: actions/checkout@v4
.github/workflows/deploy.yml:105:        uses: shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0
.github/workflows/deploy.yml:128:        uses: actions/setup-node@v4
.github/workflows/deploy.yml:200:        uses: SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4
.github/workflows/ci.yml:31:        uses: actions/checkout@v4
.github/workflows/ci.yml:35:        uses: shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0
.github/workflows/ci.yml:57:        uses: actions/setup-node@v4

=== E.3: Simulate config step with FTP_PROTOCOL cases ===
FTP_PROTOCOL=<empty>      -> exit=0 
FTP_PROTOCOL=ftps         -> exit=0 
FTP_PROTOCOL=ftps-legacy  -> exit=0 
FTP_PROTOCOL=ftp          -> exit=1 ::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH. Giá trị hiện tại: ftp
FTP_PROTOCOL=sftp         -> exit=1 ::error::Chỉ cho phép FTPS để mật khẩu không bị gửi dạng chữ thường. Nếu hosting không hỗ trợ FTPS, cần chuyển sang SFTP/SSH. Giá trị hiện tại: sftp

=== E.4: grep DISCORD_DEPLOY_WEBHOOK ===
.github/workflows/deploy.yml:275:          DISCORD_DEPLOY_WEBHOOK: ${{ secrets.DISCORD_DEPLOY_WEBHOOK }}
.github/workflows/deploy.yml:290:          [ -z "$DISCORD_DEPLOY_WEBHOOK" ] && { echo "Không cấu hình Discord, bỏ qua."; exit 0; }
.github/workflows/deploy.yml:352:          curl -sS --fail-with-body --max-time 30 -H "Content-Type: application/json" --data-binary @"$RUNNER_TEMP/discord.json" "$DISCORD_DEPLOY_WEBHOOK" || echo "::warning::Không gửi được thông báo Discord"

=== E.5: git status & diff stat ===
 M .ai-workflow/TASK_STATE.md
 M .github/workflows/ci.yml
 M .github/workflows/deploy.yml
?? .github/dependabot.yml
?? .github/scripts/laca-deploy-notify.sh
?? .github/workflows/main.yml
?? .github/workflows/publish-theme-updates.yml
?? .github/workflows/quality.yml
```
Không sửa file theme/DB, không xoá file, không cài package, không chạy FTP thật.

## REVIEW_FEEDBACK

## FINAL_REPORT
**Reviewer (Claude) duyệt 28/12/2026 — GP-13b ĐẠT, ITERATION 0.**
- A: mặc định `ftps`, bước cấu hình chặn mọi giao thức khác `ftps`/`ftps-legacy`; `security: strict`; `port` tuỳ chọn qua `vars.FTP_PORT`.
- B: reviewer tự chạy `git ls-remote` đối chiếu: `SamKirkland/FTP-Deploy-Action` v4.3.4 = `8a24039354ee91000cb948cb4a1dbdf1a1b94a3c`, `shivammathur/setup-php` 2.41.0 (bản 2.x mới nhất) = `c91f2a269170e088f7ac26baf75b2ed61772ce8a` — khớp (tag nhẹ, không có `^{}`). `dependabot.yml` cập nhật github-actions hàng tháng.
- C: `DISCORD_DEPLOY_WEBHOOK` chỉ ở env của bước Discord, rỗng thì thoát 0.
- D: `if: github.ref == 'refs/heads/master'`, `environment: production`, `permissions: contents: read` ở cả deploy.yml và ci.yml.
- YAML hợp lệ (ruby) cho cả 3 file.
Việc người dùng làm trên GitHub: Environment `production` → Deployment branches chỉ `master`, chuyển 3 secret FTP vào đó; tạo `FTP_SERVER_DIR`.


- Đã gia cố 4 điểm bảo mật trong `.github/workflows/deploy.yml`, `.github/workflows/ci.yml` và tạo mới `.github/dependabot.yml`:
  1. Bắt buộc FTPS (`ftps` / `ftps-legacy`), chặn `ftp`/`sftp`/khác ở bước `config`, bật `security: strict` và `port: ${{ vars.FTP_PORT || 21 }}`.
  2. Ghim 2 action bên thứ ba theo commit SHA 40 ký tự thật từ `git ls-remote` (`SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4`, `shivammathur/setup-php@c91f2a269170e088f7ac26baf75b2ed61772ce8a # 2.41.0`) và bật Dependabot hàng tháng cho `github-actions`.
  3. Đưa `DISCORD_DEPLOY_WEBHOOK` vào riêng `env` của bước `Thông báo Discord` (`if: always()`, tự bỏ qua nếu rỗng).
  4. Thêm `permissions: contents: read` ở cấp workflow cho cả `deploy.yml` và `ci.yml`, thêm `if: github.ref == 'refs/heads/master'` và `environment: production` cho job `deploy`.
- Toàn bộ kiểm tra phần E đạt (YAML + `bash -n`, SHA 40 ký tự, mô phỏng 5 giá trị `FTP_PROTOCOL`, phạm vi `DISCORD_DEPLOY_WEBHOOK`). Đã đổi trạng thái sang `# STATUS: READY_FOR_REVIEW`, chưa commit.
