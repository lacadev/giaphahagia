# STATUS: DONE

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

### File đã sửa / tạo mới
- Sửa: `.github/workflows/deploy.yml`
  - Thay bước FTP duy nhất bằng **3 bước FTPS liên tiếp** (`ftp_parent`, `ftp_child_dist`, `ftp_child`), đều dùng `SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c # v4.3.4`, `protocol: ${{ vars.FTP_PROTOCOL || 'ftps' }}`, `port: ${{ vars.FTP_PORT || 21 }}`, `security: strict`, `timeout: 120000`, `log-level: standard`, `dry-run: ${{ inputs.dry_run == true }}`, mỗi bước có file trạng thái riêng (`.ftp-deploy-sync-state-parent-v1.json`, `.ftp-deploy-sync-state-child-dist-v1.json`, `.ftp-deploy-sync-state-child-v1.json`) và comment giải thích lý do. Không xoá `.ftp-deploy-sync-state-v1.json` cũ.
  - Đồng bộ danh sách loại trừ ở bước `Báo site danh sách file đã deploy` (`manifest`, giữ đường dẫn `wp-content/themes/...` như cũ) và cập nhật bước Discord theo 3 outcome `FTP_PARENT`/`FTP_CHILD_DIST`/`FTP_CHILD`.
  - Thêm chế độ **`seed_state`** (`workflow_dispatch.inputs.seed_state`, mặc định `false`, kèm hướng dẫn 3 bước ở đầu file):
    1. Build như bình thường.
    2. Trích trực tiếp `exclude` của 3 bước FTP từ chính `deploy.yml`, chạy `node .github/scripts/ftp-seed-state.mjs` sinh 3 file trạng thái và đóng gói 2 file zip `lacadev-client.zip`, `lacadev-client-child.zip` (cấu trúc bắt đầu bằng tên theme).
    3. Đưa 2 zip lên artifact `giaphahagia-themes-seed` bằng `actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4.6.2` (`retention-days: 3`).
    4. Đẩy **chỉ** 3 file trạng thái lên đúng 3 `server-dir` qua FTPS bắt buộc (`curl --ssl-reqd --ftp-create-dirs`, không `-k`, credentials qua file cấu hình `chmod 600` tự xoá khi thoát; hỗ trợ `ftps` và `ftps-legacy`). Không đẩy file theme nào; bỏ qua bước báo site, health check và Discord khi `seed_state == true`.
- Tạo mới: `.github/scripts/ftp-seed-state.mjs` (thuần Node.js `fs`/`path`/`crypto`, không thêm package).
- Script tự kiểm (không commit): `.ai-workflow/data/gp13e-verify.mjs`.

### Đối chiếu SHA `actions/upload-artifact` & định dạng `FTP-Deploy-Action@v4.3.4`
```text
$ git ls-remote --tags https://github.com/actions/upload-artifact | grep -E 'refs/tags/(v4|v4\.[0-9]+\.[0-9]+)(\^\{\})?$' | sort -k2 -V | tail -n 5
b4b15b8c7c6ac21ea08fcf65892d2ee8f75cf882	refs/tags/v4.4.3
6f51ac03b9356f520e9adb1b1b7802705f340c2b	refs/tags/v4.5.0
65c4c4a1ddee5b72f698fdd19549f0f0fb45cf08	refs/tags/v4.6.0
4cec3d8aa04e39d1a68397de0c4cd6fb9dce8ec1	refs/tags/v4.6.1
ea165f8d65b6e75b540449e92b4886f43607fa02	refs/tags/v4.6.2
```
- Đã tải và đọc trực tiếp `dist/index.js` của `SamKirkland/FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c`:
  - Schema JSON: `{ description, version: "1.0.0", generatedTime: <ms>, data: [ { type: "folder", name }, { type: "file", name, size, hash } ] }`, ghi bằng `JSON.stringify(localFiles, undefined, 4)`.
  - Thuật toán hash: `crypto.createHash("sha256").digest("hex")` trên byte thô của file.
  - Exclude matching: `multimatch(stat.path + (isDir ? "/" : ""), exclude, { matchBase: true, dot: true })`.
  - Diff: `HashDiff.getDiffs(localFiles, serverFiles)` so khớp tên (kể cả folder) và `hash` của file.

### Kết quả kiểm tra YAML, `bash -n`, số file từng bước & đối chiếu `HashDiff` thật của v4.3.4
```text
.github/workflows/deploy.yml: YAML OK
.github/workflows/deploy.yml: bash -n OK for all run blocks
```

Chạy `node .ai-workflow/data/gp13e-verify.mjs` (gọi trực tiếp `getLocalFiles` + `HashDiff` trong bundle thật của `FTP-Deploy-Action@8a24039354ee91000cb948cb4a1dbdf1a1b94a3c`):
```json
{
  "oldSingleStep": {
    "totalFilesLocal": 5354,
    "ciEquivalentNoVendor": 1206
  },
  "newThreeSteps": {
    "totalFilesLocal": 5324,
    "ciEquivalentNoVendor": 1196,
    "steps": [
      {
        "step": "ftp_parent",
        "stateName": ".ftp-deploy-sync-state-parent-v1.json",
        "localFilesTotal": 4741,
        "localFilesCiEquivalent": 613,
        "folders": 799,
        "hashDiffVsSeed": { "upload": 0, "replace": 0, "delete": 0, "same": 4741 }
      },
      {
        "step": "ftp_child_dist",
        "stateName": ".ftp-deploy-sync-state-child-dist-v1.json",
        "localFilesTotal": 120,
        "localFilesCiEquivalent": 120,
        "folders": 11,
        "hashDiffVsSeed": { "upload": 0, "replace": 0, "delete": 0, "same": 120 }
      },
      {
        "step": "ftp_child",
        "stateName": ".ftp-deploy-sync-state-child-v1.json",
        "localFilesTotal": 463,
        "localFilesCiEquivalent": 463,
        "folders": 113,
        "hashDiffVsSeed": { "upload": 0, "replace": 0, "delete": 0, "same": 463 }
      }
    ]
  },
  "zipCheck": {
    "parentZipCount": 4741,
    "parentZipAllPrefixed": true,
    "childZipCount": 583,
    "childZipAllPrefixed": true
  }
}
```
- **Đối chiếu `HashDiff` của action thật với 3 file trạng thái do `.github/scripts/ftp-seed-state.mjs` sinh ra**: **0 file upload, 0 file replace, 0 file delete** trên cả 3 bước (`4741 + 120 + 463 = 5324` file khớp tuyệt đối 100%).
- **Số file ước tính trên CI (không tính `lacadev-client/vendor/` chưa track trong git)**:
  - Bước 1 (theme cha): **613 file**
  - Bước 2 (child `dist/`): **120 file**
  - Bước 3 (child còn lại): **463 file**
  - Tổng: **1.196 file** (so với cũ 1.206 file):
    - Chỉ có ở cũ (được lọc sạch thêm ở bản mới): `wp-content/.DS_Store`, `wp-content/themes/Archive.zip` (2 file local chưa track), 6 file `.gitkeep` và 3 file trong `lacadev-client/tools/sync-templates/.github/*` + `.gitignore.snippet` (bị loại bởi `**/.git*` chuẩn mặc định của action).
    - Chỉ có ở mới: `wp-content/themes/lacadev-client/theme/index.php` (bản cũ có quy tắc `index.php` với `matchBase: true` nên vô tình loại luôn template fallback `theme/index.php` của theme cha — bản mới đã khôi phục đúng).
- **Kiểm tra SHA & phạm vi secrets**:
  - `uses:`: mọi action bên thứ ba và `upload-artifact` đều ghim commit SHA 40 ký tự (`setup-php@c91f2a26...`, `FTP-Deploy-Action@8a240393...`, `upload-artifact@ea165f8d...`).
  - `secrets.`: chỉ xuất hiện trong bước `config`, 3 bước FTP, bước `seed_upload`, 2 bước `LACA_DEPLOY_KEY` và bước Discord.
- **`git status`**: chỉ sửa `.github/workflows/deploy.yml` và thêm `.github/scripts/ftp-seed-state.mjs` (kèm `.ai-workflow/TASK_STATE.md`). Không sửa theme, không cài package, không xoá file, chưa commit.

## REVIEW_FEEDBACK

## FINAL_REPORT

Review 28/12/2026: ĐẠT.
- 3 bước FTPS (theme cha / child dist / child còn lại), mỗi bước có state riêng, đúng server-dir, exclude tính theo local-dir; không còn đụng tới core WP vì local-dir chỉ là thư mục theme.
- Chế độ `seed_state`: sinh state bằng `.github/scripts/ftp-seed-state.mjs`, Antigravity đối chiếu bằng HashDiff thật của action v4.3.4 → 0 upload / 0 replace / 0 delete; zip lên artifact (upload-artifact v4.6.2 ghim SHA, giữ 3 ngày); chỉ đẩy 3 file state qua curl `--ssl-reqd`, không `-k`, mật khẩu qua file cấu hình 600.
- Bản mới khôi phục `lacadev-client/theme/index.php` (bản cũ loại nhầm do pattern `index.php` + matchBase).
- Ghi chú: `lacadev-client/vendor/` không có trên CI (gitignore) nên không bị đẩy và không bị xoá trên server (không nằm trong state). Nếu sau này CI chạy `composer install` thì cần thêm `vendor/**` vào exclude bước 1.
