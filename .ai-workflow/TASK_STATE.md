# STATUS: DONE

ITERATION: 0
TASK: GP-19b — Chặn thổi số lượt xem: giới hạn theo IP + bỏ xoá cache summary mỗi lượt

## CURRENT_PLAN

### Bối cảnh
Đây là kết quả review bảo mật tự động sau commit `a1b3439` (GP-19), mức MEDIUM. Reviewer đã xác nhận đúng.
- `ViewStatsRepository::recordIfNew()` chặn trùng bằng `sha256(ipHash|UA|type|id|date)`. UA do client gửi, nên một IP đổi UA liên tục có thể:
  - (a) thổi lượt xem của bất kỳ album/người/site nào lên vô hạn;
  - (b) ghi không giới hạn dòng vào `gp_view_dedupe` từ khách ẩn danh.
- Mỗi lượt được tính đều `invalidateSummaryCache()`, nên transient summary gần như vô dụng và tốn thêm ghi DB.

Vẫn giữ UA trong khoá chặn trùng, để nhiều người trong cùng mạng nhà (chung IP, khác máy) vẫn được tính riêng. Nhưng thêm **trần theo IP** ở phía server.

### 1. Schema — `Database/Schema.php`
- `DB_VERSION` → **1.6.1**.
- `gp_view_dedupe` thêm 2 cột và 1 index (dbDelta tự thêm cột vào bảng đã có):
  ```sql
  ip_key  CHAR(24) NOT NULL DEFAULT '',   -- substr(GuestGuard::getIpHash(), 0, 24)
  obj_key CHAR(24) NOT NULL DEFAULT '',   -- substr(sha256(type|id), 0, 24)
  KEY ip_date (ip_key, view_date, obj_key)
  ```
  Giữ nguyên `PRIMARY KEY (hash)` và `KEY view_date`. Dòng cũ có `ip_key = ''` vô hại, cron 2 ngày tự dọn.

### 2. `Models/ViewStatsRepository.php` — `recordIfNew()`
Thêm 2 hằng:
- `MAX_DEVICES_PER_IP_OBJECT_DAY = 5`: một IP tối đa 5 "máy" (UA khác nhau) được tính cho cùng 1 đối tượng trong 1 ngày. Đủ cho một gia đình chung Wi-Fi.
- `MAX_VIEWS_PER_IP_DAY = 300`: một IP tối đa 300 lượt được tính mỗi ngày, cộng mọi đối tượng.

Thứ tự trong `recordIfNew`:
1. Tính `$date`, `$ipHash`, `$ipKey`, `$objKey`, `$hash` (hash giữ công thức cũ).
2. Nếu `hash` đã có trong dedupe → `return false`. Kiểm bằng `SELECT 1 ... WHERE hash = %s LIMIT 1`, để không tốn insert.
3. **Kiểm trần bằng 1 query:**
   ```sql
   SELECT COUNT(*) AS day_total, SUM(obj_key = %s) AS obj_total
   FROM gp_view_dedupe WHERE ip_key = %s AND view_date = %s
   ```
   - `obj_total >= 5` hoặc `day_total >= 300` → `return false`. Không ghi dedupe, không ghi stats.
4. `INSERT IGNORE` dedupe, gồm `ip_key`, `obj_key`. `rows_affected === 0` → `return false` (an toàn khi 2 request trùng chạy song song).
5. Upsert `view_stats` như cũ → `return true`.
- Mọi query qua `$wpdb->prepare`.
- Không lưu IP thô. `ip_key` là đoạn đầu của hash đã có salt.

### 3. `Rest/ViewsController.php`
- `record()`: **bỏ** gọi `invalidateSummaryCache()` sau mỗi lượt được tính. Summary tự hết hạn sau TTL 5 phút.
  - Giữ invalidate ở: xoá album, gộp người.
- Trần bị chạm vẫn trả **200** với `counted: false` và số hiện tại (giống bot/admin). Không trả 429 để client không báo lỗi.
- Giới hạn độ dài UA trước khi dùng (đã `substr` 255 trong repo, giữ nguyên).

### 4. Kiểm tra bắt buộc
- `php -l` 3 file.
- PHP-CLI (dọn dữ liệu test sau khi chạy):
  1. Cùng IP, 6 UA khác nhau, cùng 1 album, cùng ngày → total = **5**, lần 6 `false`.
  2. Cùng IP, 301 đối tượng khác nhau (có thể giả lập bằng cách chèn sẵn 300 dòng dedupe cho `ip_key` đó) → lượt 301 `false`.
  3. IP khác → vẫn tính bình thường.
  4. Hôm sau → trần reset.
  5. Hash trùng → `false`, không chạy query trần. Đếm `$wpdb->num_queries` để chắc.
  6. Nâng DB 1.6.0 → 1.6.1: cột và index mới có mặt, chạy `install()` lần 2 không lỗi, dữ liệu `view_stats` cũ còn nguyên.
  7. POST thành công **không** xoá transient summary. Xoá album **có** xoá.
- Các test của GP-19 vẫn pass (chạy lại script PHP-CLI GP-19).
- `yarn lint` (0 error). Không đổi JS thì không cần build lại SPA. Nếu có đổi JS thì chạy `yarn typecheck:giapha` + `yarn test:giapha` + `yarn build`.
- Ghi `## EXECUTION_LOG`, đổi dòng 1 thành `# STATUS: READY_FOR_REVIEW`, dừng. Không commit.

## EXECUTION_LOG

### GP-19b — Chặn thổi số lượt xem: giới hạn theo IP + bỏ xoá cache summary mỗi lượt
- **Đã sửa**:
  - `app/src/GiaPha/Database/Schema.php`: nâng `DB_VERSION` từ `1.6.0` → `1.6.1`; thêm 2 cột `ip_key CHAR(24) NOT NULL DEFAULT ''`, `obj_key CHAR(24) NOT NULL DEFAULT ''` và index `KEY ip_date (ip_key, view_date, obj_key)` vào bảng `wp_gp_view_dedupe` (giữ nguyên `PRIMARY KEY (hash)` và `KEY view_date`).
  - `app/src/GiaPha/Models/ViewStatsRepository.php`: thêm 2 hằng `MAX_DEVICES_PER_IP_OBJECT_DAY = 5`, `MAX_VIEWS_PER_IP_DAY = 300`; cập nhật `recordIfNew()`:
    1. Tính `$ipKey = substr(GuestGuard::getIpHash(), 0, 24)`, `$objKey = substr(hash('sha256', "$type|$objectId"), 0, 24)`, giữ nguyên công thức `$hash`.
    2. Kiểm tra trùng hash trước bằng `SELECT 1 ... WHERE hash = %s LIMIT 1` (trùng → `return false` ngay bằng 1 query, không chạy query trần).
    3. Kiểm trần IP bằng 1 query `SELECT COUNT(*) AS day_total, COALESCE(SUM(obj_key = %s), 0) AS obj_total FROM wp_gp_view_dedupe WHERE ip_key = %s AND view_date = %s`; nếu `obj_total >= 5` hoặc `day_total >= 300` → `return false` (không ghi dedupe, không ghi stats).
    4. `INSERT IGNORE` dedupe (kèm `ip_key`, `obj_key`), rồi upsert `wp_gp_view_stats`.
  - `app/src/GiaPha/Rest/ViewsController.php`: bỏ gọi `invalidateSummaryCache()` trong `record()` (summary tự hết hạn sau TTL 5 phút; giữ nguyên invalidate khi xoá album và gộp người); giới hạn độ dài UA 255 ký tự; khi chạm trần vẫn trả HTTP 200 với `counted: false` và số hiện tại.
  - Không sửa JS/TS/CSS nên không build lại SPA.

- **Kết quả kiểm tra (verbatim)**:
  - **`php -l`** (3 file PHP):
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Database/Schema.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Models/ViewStatsRepository.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Rest/ViewsController.php
```
  - **PHP-CLI GP-19b** (`scratch/gp19b-php-tests.php`, đủ 7 kịch bản mục 4 + dọn về baseline):
```text
PASS: Test 6: DB_VERSION upgraded 1.6.0 -> 1.6.1 (got 1.6.1)
PASS: Test 6: ip_key, obj_key columns and 3-col ip_date index exist after idempotent install()
PASS: Test 6: Existing view_stats row preserved intact (views=42)
Baseline DB: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
PASS: Test 1: Same IP + 6 UAs on same album -> first 5 true, 6th false (total=5, dedupeRows=5)
PASS: Test 5: Duplicate hash returned false with exactly 1 query (no cap query, delta=1)
PASS: Test 3: Different IP counted normally (res=true, total=6)
PASS: Test 4: Next day cap resets for same IP (res=true, total=7)
PASS: Test 2: 301st view from same IP blocked (res=false, albumBTotal=0, dedupeRows=300)
PASS: Test 2 (REST): Capped IP returns 200 with counted=false (got status=200)
PASS: Test 7: Summary transient warmed
PASS: Test 7: Successful POST /views kept summary transient intact (counted=true, transientPresent=true)
PASS: Test 7: DELETE /gallery/albums/{id} invalidated summary transient (status=200)
PASS: Cleanup verified: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
SUMMARY: 13 passed, 0 failed
```
  - **PHP-CLI GP-19 regression** (`scratch/gp19-php-tests.php`):
```text
PASS: Test 10: DB_VERSION >= 1.6.0 (got 1.6.1)
PASS: Test 10: Both wp_gp_view_stats and wp_gp_view_dedupe tables exist after idempotent install()
PASS: Test 1..9 all passed
PASS: Cleanup verified: persons=84, rels=133, albums=1, view_stats=0, view_dedupe=0
SUMMARY: 12 passed, 0 failed
```
  - **`yarn lint`**:
```text
[lint:scripts] ✖ 306 problems (0 errors, 306 warnings)
[lint:styles ] 0 errors (Done in 26.33s, exit 0)
```

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-19b DONE (lượt 0). Đã xử lý finding MEDIUM của security review sau commit a1b3439.
- Dedupe thêm `ip_key` + `obj_key` + index `ip_date` (DB 1.6.1).
- `recordIfNew` chạy theo thứ tự:
  1. hash trùng → false bằng 1 query;
  2. 1 query trần: ≤5 máy/IP/đối tượng/ngày, ≤300 lượt/IP/ngày;
  3. INSERT IGNORE;
  4. upsert stats.
- Chạm trần vẫn trả 200, counted=false.
- Bỏ invalidate summary mỗi lượt; vẫn invalidate khi xoá album, gộp người.
- Reviewer đọc diff 3 file: đúng plan, mọi query đều qua prepare, không lưu IP thô. Request song song có thể vượt trần thêm vài lượt (đọc rồi mới ghi, không khoá), chấp nhận được.
- php -l, PHP-CLI GP-19b 13/13 + GP-19 12/12, lint 0 error: theo EXECUTION_LOG.
