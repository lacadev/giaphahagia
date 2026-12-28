# STATUS: READY_FOR_DEV

ITERATION: 0

TASK: GP-13e — Chia bước deploy FTPS thành 3 bước có file trạng thái riêng + chế độ `seed_state` sau khi tải theme thủ công

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
Deploy run #4 vẫn lỗi "Server sent FIN packet unexpectedly" sau 22m39s. Người dùng: "hãy cứ làm toàn bộ, tôi sẽ upload theme thủ công tạm thời để tránh deploy nhiều file quá".

## NGUYÊN TẮC
- Chỉ sửa `.github/workflows/deploy.yml` và thêm `.github/scripts/ftp-seed-state.mjs`. Không cài package, không xoá file, không đụng secret.
- Giữ FTPS bắt buộc (`security: strict`), action pin SHA, `environment: production`, `if master`, `permissions: contents: read`.
- Sau đó: GP-14 (plan ở `.ai-workflow/archive/GP-14-PLAN-chua-lam.md`). GP-15 đã DONE (`archive/GP-15-TASK_STATE.md`).

## CURRENT_PLAN

**Hiện trạng**
- Run #4 (commit 0c49566) vẫn lỗi `Error: Server sent FIN packet unexpectedly, closing connection.` sau 22m39s. Run trước lỗi y vậy sau 33 phút.
- Khoảng 1.237 file, FTPS mở một kênh TLS cho từng file, tốc độ khoảng 1 file/giây.
- Hosting cắt phiên sau khoảng 20–30 phút.

**Vì sao chạy lại cũng không khá hơn**
- FTP-Deploy-Action chỉ ghi file trạng thái `.ftp-deploy-sync-state-v1.json` lên server SAU KHI đẩy xong toàn bộ.
- Bị cắt giữa chừng thì server không có file trạng thái, nên lần sau lại đẩy lại từ đầu và không bao giờ tiến được.

**Cách sửa**
Thay bước FTP duy nhất trong `.github/workflows/deploy.yml` bằng **3 bước liên tiếp**. Mỗi bước dùng đúng action đã pin SHA (`SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4`) và giữ nguyên `server/username/password/protocol/port/security: strict/timeout: 120000/log-level/dry-run`. Mỗi bước có file trạng thái riêng, nên bước nào xong là lưu tiến độ của bước đó.

| Bước | local-dir | server-dir | state-name | Số file ước tính |
| --- | --- | --- | --- | --- |
| 1. Theme cha | `app/public/wp-content/themes/lacadev-client/` | `/public_html/wp-content/themes/lacadev-client/` | `.ftp-deploy-sync-state-parent-v1.json` | khoảng 650 |
| 2. Theme con – bản build | `app/public/wp-content/themes/lacadev-client-child/dist/` | `/public_html/wp-content/themes/lacadev-client-child/dist/` | `.ftp-deploy-sync-state-child-dist-v1.json` | khoảng 120 |
| 3. Theme con – phần còn lại | `app/public/wp-content/themes/lacadev-client-child/` | `/public_html/wp-content/themes/lacadev-client-child/` | `.ftp-deploy-sync-state-child-v1.json` | khoảng 470 |

**Quy tắc exclude**
- Đường dẫn exclude giờ tính theo `local-dir` của từng bước. Phải viết lại danh sách đang có:
  - bỏ tiền tố `wp-content/themes/**/` → dùng `**/doc/**`, `**/node_modules/**`, `**/*.scss`, `**/*.map`, `**/*.test.*`, `**/__tests__/**`, `**/tsconfig*.json`, `**/jest.config.*`, `**/.DS_Store`, `**/*.po~`, `**/*.md`, `composer.json`, `composer.lock`, `package.json`, `yarn.lock`, `config.json`, `config.json.dist`, `postcss.config.js`, `tailwind.config.js`, `.eslintrc.js`, `.stylelintrc.json`, `.editorconfig`, `.gitignore`, `theme-server/**`, `build-release.sh`, `dist/bundle-report.html`…
  - Bước 1 thêm `releases/**`, `tools/release/**`.
  - Bước 3 thêm `dist/**` (bước 2 đã lo), `resources/scripts/**`, `resources/styles/**`, `resources/build/**`, `**/*.ts`, `**/*.tsx`, `app/src/GiaPha/Demo/tools/**`.
  - Kết quả mỗi bước phải ra đúng tập file như cấu hình cũ, không thêm và không bớt.
- Khối core WP / plugins / uploads không cần nữa vì `local-dir` đã chỉ trỏ vào theme.
- `app/public/wp-content/index.php` (file duy nhất ngoài theme) không cần deploy.

**Các phần khác trong workflow**
- Bước "Báo site danh sách file đã deploy" phải dùng lại đúng danh sách loại trừ mới (comment trong file đã yêu cầu khớp). Đường dẫn gửi lên vẫn là `wp-content/themes/...` như cũ.
- Giữ nguyên `dry_run`, health check, notify, FTPS bắt buộc, `environment`, `if master`, `permissions`.
- Thêm comment ngắn giải thích vì sao chia 3 bước: file trạng thái chỉ ghi khi bước xong.
- **Không xoá** file trạng thái cũ `.ftp-deploy-sync-state-v1.json` trên server qua workflow. Reviewer sẽ nhắn người dùng tự xoá nếu muốn.

**Kiểm tra**
- Kiểm cú pháp YAML (`ruby -ryaml -e 'YAML.load_file(".github/workflows/deploy.yml")'`).
- Viết script nhỏ (để trong `.ai-workflow/data/`, không commit) liệt kê tập file mỗi bước theo exclude mới, so với tập file của cấu hình cũ, và ghi số file từng bước vào log. Tổng phải bằng nhau, trừ `wp-content/index.php`.
- `git diff` chỉ có `deploy.yml`.

**Bổ sung GP-13e-2 — chế độ "ghi sẵn trạng thái" sau khi người dùng tải theme thủ công**
- Bối cảnh: người dùng (28/12) sẽ tạm tải theme lên hosting bằng tay để tránh lần deploy đầu quá nhiều file. Hiện server không có file trạng thái nào, nên lần push kế tiếp vẫn đẩy lại toàn bộ.
- Thêm input `seed_state` (boolean, mặc định false) vào `workflow_dispatch`. Khi `seed_state == true`:
  1. Build như thường (giống deploy).
  2. Đóng gói đúng tập file của từng bước (theme cha, child `dist/`, child còn lại) thành 2 zip `lacadev-client.zip`, `lacadev-client-child.zip`, cấu trúc thư mục bắt đầu bằng tên theme. Đưa lên artifact bằng `actions/upload-artifact`, pin SHA của bản v4 mới nhất (kiểm bằng `git ls-remote`), `retention-days: 3`.
  3. Sinh 3 file trạng thái đúng ĐỊNH DẠNG và THUẬT TOÁN mà FTP-Deploy-Action v4.3.4 dùng:
     - Đọc `dist/index.js` của action tại SHA đã pin để lấy: cấu trúc JSON (`description`, `version`, `generatedTime`, `data[]` có `type/name/size/hash`), mục thư mục, thuật toán hash, cách so exclude.
     - Viết `.github/scripts/ftp-seed-state.mjs` (Node, không thêm package; dùng `crypto`, `fs`). Hash phải khớp từng byte với cách action tính.
     - Tự kiểm: chạy action thật với `dry-run: true` cạnh file seed và ghi vào log rằng dry-run báo 0 file cần đẩy, hoặc so với state mà action sinh ra nếu action có ghi file local.
  4. Tải CHỈ 3 file trạng thái lên đúng `server-dir` của từng bước, qua FTPS bắt buộc (`curl --ssl-reqd` hoặc lftp có sẵn trên runner, kiểm chứng chỉ, không `-k`). Không đẩy file theme nào.
  5. Bỏ qua health check và notify deploy khi `seed_state`.
- Cách dùng (ghi comment đầu file workflow):
  1. Chạy workflow với `seed_state`.
  2. Tải artifact về, giải nén hai zip vào `public_html/wp-content/themes/` trên hosting, ghi đè.
  3. Từ lần push sau chỉ đẩy file thay đổi.
  - Zip lấy từ CI nên hash khớp tuyệt đối với file trạng thái. Zip tự build ở máy local có thể lệch vài file `dist/`; các file đó sẽ được đẩy lại lần sau, không hại gì.
- Không xoá gì trên server, không đụng `.ftp-deploy-sync-state-v1.json` cũ.


Xong: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng, không commit (reviewer review rồi commit + push).

## EXECUTION_LOG

## REVIEW_FEEDBACK

## FINAL_REPORT
