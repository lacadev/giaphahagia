# STATUS: DONE

ITERATION: 1
TASK: GP-09 — Thay dữ liệu mẫu bằng gia phả thật họ Hà (từ thư mục `info/`) + cài đặt "Đời bắt đầu"
CHILD: app/public/wp-content/themes/lacadev-client-child (`gp/` = `child/app/src/GiaPha`, `src/` = `child/resources/scripts/giapha/src`)
PREV: GP-08b DONE, chưa commit (bản lưu `archive/GP-08b-TASK_STATE.md`).

## NGUỒN DỮ LIỆU (Claude đã đọc, chép lại bên dưới — Antigravity KHÔNG cần đọc lại ảnh)
- `info/tailieu.pdf` (9 trang ảnh chụp, trùng lặp): trang 2–7 cuốn gia phả — "Lời nói đầu", nguồn gốc dòng họ, tờ tấu thời Lê Thái Tổ, người soạn **Hà Tuấn, ngày 22/4/1986**. Không có cây phả hệ.
- 3 ảnh `.jpg`: trang 41, 42, 43 — phả hệ chi ông Hà Văn Hanh từ đời XI đến XVI (bảng dưới).
- `info/` chứa tài liệu gia đình: **không commit, không copy vào theme**; chỉ dùng nội dung đã chép ở đây.

## NGƯỜI DÙNG CHỐT (26/12/2026)
- Giữ số đời theo sách (ông Tăng = **Đời thứ 11**) → thêm cài đặt "Đời bắt đầu".
- "(CS)" = **chết sớm** → `is_deceased = 1`, ghi chú "Mất sớm (CS)", không ngày mất.
- "Hai vị vô danh" → thêm 2 người tên "Vô danh".
- Xoá **toàn bộ** dữ liệu gia phả hiện tại + 4 tin tức mẫu; **giữ trang và menu**; viết lại trang Giới thiệu + khối Cội nguồn trang chủ theo PDF.

## CURRENT_PLAN

Chỉ sửa trong child theme + dữ liệu DB local. Không sửa parent, không cài/gỡ package, không commit. Mọi thao tác xoá dữ liệu: **sao lưu DB trước** (mysqldump ra thư mục scratch của Antigravity, ghi đường dẫn + dung lượng).

### A. Cài đặt "Đời bắt đầu" (code)
- Thêm setting `generation_start` (int 1–99, mặc định 1) vào `SettingsRepository` (family settings) + `PUT /settings/options` (manage only, `absint`, kẹp 1–99) + ô nhập trong panel cài đặt quản trị (`AutoBackupAndSettingsPanel.tsx` hoặc trang Cài đặt hiện có): nhãn "Đời của người đứng đầu cây", help "Ví dụ gia phả giấy bắt đầu từ đời thứ 11 thì nhập 11."
- `GenerationService::syncAll()` (và mọi chỗ tính đời cho người mới/người không có cha mẹ): người gốc (không cha mẹ, không phải dâu/rể) nhận `generation = generation_start`; con = cha/mẹ + 1; dâu/rể = đời vợ/chồng. Đổi setting → chạy `syncAll()` + `DataVersion::bump()` + ghi audit.
- Rà nơi giả định đời bắt đầu từ 1: bộ lọc đời trong `MemberList`/deepSearch, sách gia phả (chương "Đời thứ N"), thống kê "số đời" (= max − min + 1, không phải max), form thêm thành viên hiển thị "Đời thứ N", `ScaleSeeder`, test. Thêm test PHP + TS cho start = 11.

### B. Sao lưu rồi xoá dữ liệu cũ (DB local)
1. `mysqldump` toàn bộ DB local → ghi đường dẫn, dung lượng, số dòng các bảng `wp_gp_*` trước khi xoá.
2. `wp giapha demo remove --chi-gia-pha --dry-run` → ghi output; rồi chạy thật `--yes --chi-gia-pha` (gỡ người/quan hệ/sự kiện/album mẫu/tài khoản demo theo manifest).
3. Xoá 2 người không có trong manifest (người dùng tự thêm khi thử): `476f7261-341c-4019-991f-319c7c9bc450` Hà Duy An, `a4449fae-107c-4b79-a0b8-0fbad06feeaa` Nguyễn Hạnh — qua `MemberService`/repo (xoá quan hệ, ảnh nếu có). Sau bước này `wp_gp_persons`, `wp_gp_relationships`, `wp_gp_person_private`, `wp_gp_events`, `wp_gp_gallery*`, `wp_gp_submissions`, `wp_gp_audit_log`, `wp_gp_subscribers` đều = 0 (audit/submissions/subscribers chỉ chứa dữ liệu thử → xoá hết).
4. Xoá 4 bài tin tức mẫu: ID `129, 131, 132, 133` (`wp_delete_post($id, true)`) + ảnh đại diện của chúng nếu ảnh đó do seeder tạo (có trong manifest hoặc chỉ gắn với bài đó). Giữ chuyên mục.
5. Theme Options do seeder điền (vd. ngày giỗ tổ, địa chỉ, SĐT, email, tên nhà thờ họ mẫu): **xoá về trống** những giá trị là dữ liệu mẫu (đối chiếu `old_theme_options` trong manifest), giữ `clan_name` = "Họ Hà". Ghi trước/sau.
6. Sau cùng: các trang, menu, chuyên mục, 6 ảnh Hướng dẫn giờ là nội dung thật → **xoá option `giapha_demo_manifest`** để lệnh `demo remove` không bao giờ xoá nhầm chúng; cập nhật `doc/GIAPHA-PRODUCTION.md` + `Demo/README.md`: site đã có dữ liệu thật, không chạy `demo seed/remove` trên site này. Flush transient (`PublicShortcodes::flushCache()`), `DataVersion::bump()`.

### C. Nhập gia phả thật (DB local)
- Viết lệnh CLI `wp giapha import-json <file>` (hoặc dùng `DataTransferService::appendImport` nếu đủ) — đi qua Validator + audit, idempotent theo id cố định. File dữ liệu `gp/Data/ha-gia-phai-hanh.json` (thư mục mới, **không** nằm trong `Demo/`), UUID cố định dạng `ha000000-0000-4000-8000-0000000000NN` theo số thứ tự bảng dưới.
- Trước khi nhập: đặt `generation_start = 11`. Sau khi nhập: `syncAll()`, kiểm đời của từng người khớp cột "Đời".
- Quy ước: "Ông" → `male`, "Bà" → `female`, "Vô danh" → `other`; vợ → `female`, `is_in_law = 1`, quan hệ `marriage`; con → `biological_child` với cha (và mẹ khi sách ghi rõ cha mẹ là một cặp có "Sinh hạ"; con ông Hợi thì **chỉ gắn cha** vì ông có 2 vợ, sách không ghi con bà nào). `birth_order` = số thứ tự trong sách. Không ngày sinh/mất nào được ghi → để trống. `other_names` lấy phần "cải/tự/tức". Ghi chú `note` lấy phần chú thích còn lại, thêm "[Theo gia phả giấy 1986, trang N]".
- **Đã mất:** người có (CS), người ghi rõ đã mất (liệt sĩ, bị giết), và toàn bộ đời XI–XII (sinh trước 1900). Người đời XIII trở xuống không ghi gì → để `is_deceased = 0` (người dùng cập nhật sau).

| # | Đời | Họ tên | Giới | Cha / mẹ (theo #) | TT | Tên khác | Ghi chú / trạng thái |
|---|---|---|---|---|---|---|---|
| 01 | XI | Hà Văn Tăng | Ông | — | — | ông Tăng | Đã mất. Sách chỉ ghi "ông Tăng" (cha ông Hanh); họ tên đầy đủ chưa rõ → `full_name` "Hà Văn Tăng", note "Sách ghi: ông Tăng" |
| 02 | XII | Hà Văn Hanh | Ông | 01 | — | cải Long, tự Thắng, tức ông Thăng | Đã mất. Sinh hạ 10 người. Trang 41 |
| 03 | XII | Đoàn Thị Khái | Bà (vợ 02) | — | — | — | Đã mất. Phái ông Tạo, Mỹ An, Đông Yên |
| 04 | XIII | Hà Văn Thăng | Ông | 02+03 | 1 | — | |
| 05 | XIII | Hà Văn Siêu | Ông | 02+03 | 2 | — | |
| 06 | XIII | Hà Văn Cầm | Ông | 02+03 | 3 | tự Thưởng, tức ông Thơ | **Đã mất** — liệt sĩ chống Pháp (trang 42) |
| 07 | XIII | Vô danh | other | 02+03 | 4 | — | "Hai vị vô danh" |
| 08 | XIII | Vô danh | other | 02+03 | 4 | — | "Hai vị vô danh" |
| 09 | XIII | Hà Văn Hợi | Ông | 02+03 | 5 | tự Hưu, tức ông Trợ | Trang 42 ghi "Hà Hợi" |
| 10 | XIII | Hà Thị Giáp | Bà | 02+03 | 6 | — | |
| 11 | XIII | Hà Văn Hảo | Ông | 02+03 | 7 | tự Thúc Diễn | Đi bộ đội chống Pháp, (năm 1986) ở Thanh Hóa. Trang 43 in "Hà Hão" |
| 12 | XIII | Hà Thị Canh | Bà | 02+03 | 8 | — | |
| 13 | XIII | Hà Nhâm | Ông | 02+03 | 9 | tự Thúc Lương, tức ông Lễ | |
| 14 | XIII | Hà Văn Móc | Ông | 02+03 | 10 | tự Châu | **Đã mất** — cán bộ cộng sản, đi tập kết, sau bị giết ở Bến Vảng, Tam Kỳ |
| 15 | — | Trần Thị Bế | Bà (vợ 06) | — | — | — | Sinh hạ 8 người |
| 16 | XIV | Hà Văn Thơ | Ông | 06+15 | 1 | — | |
| 17 | XIV | Hà Thị Nhạn | Bà | 06+15 | 2 | — | |
| 18 | XIV | Hà Văn Hồng | Ông | 06+15 | 3 | — | (1986) ở Tây Viên, Quế Sơn; người giữ tư liệu "Phái nhứt, Chi nhì, nhánh 4" |
| 19 | XIV | Hà Thị Đào | Bà | 06+15 | 4 | — | |
| 20 | XIV | Hà Văn Cam | Ông | 06+15 | 5 | — | |
| 21 | XIV | Hà Văn Quyít | Ông | 06+15 | 6 | — | Sách in "Quyit" (có thể là Quyết — người dùng xác nhận sau) |
| 22 | XIV | Hà Văn Quới | Ông | 06+15 | 7 | — | |
| 23 | XIV | Hà Thị Quả | Bà | 06+15 | 8 | — | |
| 24 | — | Lê Thị Bốn | Bà (vợ 18) | — | — | — | Sinh hạ 10 người |
| 25 | XV | Hà Văn Dũng | Ông | 18+24 | 1 | — | |
| 26 | XV | Hà Văn Tiến | Ông | 18+24 | 2 | — | |
| 27 | XV | Hà Thị Anh | Bà | 18+24 | 3 | — | |
| 28 | XV | Hà Văn Vũ | Ông | 18+24 | 4 | — | |
| 29 | XV | Hà Văn Hoang | Ông | 18+24 | 5 | — | (CS) → đã mất |
| 30 | XV | Hà Văn Cung | Ông | 18+24 | 6 | — | (CS) → đã mất |
| 31 | XV | Hà Văn Kinh | Ông | 18+24 | 7 | — | |
| 32 | XV | Hà Văn Sữ | Ông | 18+24 | 8 | — | Chữ in mờ, có thể là "Sử" |
| 33 | XV | Hà Thị Dung | Bà | 18+24 | 9 | — | |
| 34 | XV | Hà Văn Dưỡng | Ông | 18+24 | 10 | — | |
| 35 | — | Đỗ Thị Loan | Bà (vợ 26) | — | — | — | Sách để trống tên con (đời XVI) |
| 36 | — | Đặng Thị Thìn | Bà (vợ 20) | — | — | — | Sinh hạ 2 người |
| 37 | XV | Hà Văn Sanh | Ông | 20+36 | 1 | — | |
| 38 | XV | Hà Văn Lý | Ông | 20+36 | 2 | — | |
| 39 | — | Trương Thị Loan | Bà (vợ 21) | — | — | — | |
| 40 | XV | Hà Thị Nguyệt | Bà | 21+39 | 1 | — | |
| 41 | XV | Hà Thị Nga | Bà | 21+39 | 2 | — | |
| 42 | XV | Hà Công Anh | Ông | 21+39 | 3 | — | (CS) → đã mất |
| 43 | XV | Hà Thị Liên | Bà | 21+39 | 4 | — | |
| 44 | — | Nguyễn Thị Tiến | Bà (vợ 09) | — | — | — | Vợ cả (thứ tự hôn nhân 1) |
| 45 | — | Nguyễn Thị Bảy | Bà (vợ kế 09) | — | — | tức Đoan | Vợ kế (thứ tự hôn nhân 2) |
| 46 | XIV | Hà Văn Trợ | Ông | 09 | 1 | — | (CS) → đã mất |
| 47 | XIV | Hà Thị Tử | Bà | 09 | 2 | tức Ba | (CS) → đã mất |
| 48 | XIV | Hà Văn Kỳ | Ông | 09 | 3 | — | (CS) → đã mất |
| 49 | XIV | Hà Văn Tỵ | Ông | 09 | 4 | — | (CS) → đã mất |
| 50 | XIV | Hà Thị Sáu | Bà | 09 | 5 | — | (CS) → đã mất |
| 51 | XIV | Hà Hòa | Ông | 09 | 6 | — | (1986) ở Duy Trinh, Duy Xuyên |
| 52 | XIV | Hà Thị Mậu | Bà | 09 | 7 | — | |
| 53 | — | Phạm Thị Hoa | Bà (vợ 51) | — | — | — | |
| 54 | XV | Hà Công Hải | Ông | 51+53 | 1 | — | Sách để trống con thứ 2, 3 |

- Ngoài bảng (không nhập, ghi vào note của #02): đầu trang 41 có "13) Ông Hà Văn Mạch" thuộc danh sách anh em đời trước — không rõ cha mẹ.
- Thứ tự vợ: dùng trường thứ tự hôn nhân sẵn có (nếu có) để #44 hiện "Vợ cả", #45 "Vợ hai/Vợ kế"; con ông Hợi hiện dưới cha.
- Kết quả mong đợi: 54 người, đời 11–15 (thủy tổ #01 = Đời thứ 11), không ai lơ lửng ngoài #01. Ghi bảng kiểm `# → đời tính được` vào log.

### D. Nội dung trang (DB local + `Demo/data/pages` KHÔNG cần sửa — đó là dữ liệu mẫu cũ)
- Sao lưu `post_content` cũ của trang Giới thiệu (122), Trang chủ (121) ra `.ai-workflow/design/gp09/*-cu.html` trước khi sửa.
- **Giới thiệu (122)**: viết lại bằng block lõi (heading/paragraph/list/quote), nội dung **chỉ lấy từ PDF**, sửa chính tả hiển nhiên (vd. "chữ việc" → "chữ Việt"), không thêm sự kiện ngoài tài liệu:
  1. *Lời nói đầu* — đoạn mở "Muôn vật trong vũ trụ đều có nguồn gốc…"; tộc Hà soạn gia phả bằng chữ Việt dựa trên tài liệu chữ Nho và lời truyền miệng của các bô lão.
  2. *Các nơi giữ tư liệu* (danh sách): làng Bằng An (ông Hà Hàm, tức ông Cửu Hàm — Điện An, Điện Bàn); làng Giáp Tư (ông Hà Nghĩnh, Hà Kỳ Ngộ, Hà Phước Bang — Đà Nẵng); Phái 2 Phú Quý (cháu ông Hà Tiếp — Cổ Tháp, Duy Xuyên; Hà Chân — Bình Thạnh, TP.HCM); Chi 3 phái 3 Phú Quý (Hà Lễ, Hà Cúc — TP.HCM); Phái nhứt chi nhì nhánh 4 (Hà Văn Hồng — Tây Viên, Quế Sơn); Phái nhứt chi nhì nhánh 3 (Hà Như Anh — Mê-Bu, Đức Linh, Thuận Hải); Phái nhứt chi 2 nhánh 1 (Hà Cảnh — Sùng Nhơn, Đức Linh); Phái nhứt chi 2 nhánh 2 (Hà Tuấn — TP.HCM). Không ghi số nhà/địa chỉ chi tiết. Nơi chưa sưu tập: Tân Điền (Nghi Xuân), Vĩnh Châu (Nghệ An), Đại Đăng (Thanh Hóa).
  3. *Nguồn gốc*: tổ tiên người phương Bắc, phía nam sông Trường Giang, giống Âu Việt – Lạc Việt; bị lấn dần xuống phía nam, trụ lại Cao Bằng; theo tờ tấu ngày 12 tháng 5 năm Lê Thái Tổ thứ 6, cùng 20 tộc (cộng 24 người) vào trấn Nam Định mở mang bờ cõi, lập làng lập xã; sau vào đất Quảng Nam (thời Lê Thánh Tông lập đạo Quảng Nam 1471). Tóm tắt ngắn, 2–3 đoạn.
  4. *Tờ tấu*: trích ngắn danh sách người họ Hà trong tờ tấu (Hà Phước Hồ, con Hà Phước Hải, cháu Hà Phước Viễn, chắt Hà Phước Đăng; Hà Ngọc Khánh, Hà Đức Hại — 2 vị tiền hiền Giáp 5 Điện Bàn; Hà Phước Dương, Hà Ngọc Cách, Hà Đức Kế) và ghi chú: bản chính đã thất lạc, chỉ còn bản sao (năm 1944).
  5. Dòng kết: "Bản gia phả do ông **Hà Tuấn** soạn thảo ngày 22 tháng 4 năm 1986… chắc chắn chưa hoàn chỉnh, là cơ sở để con cháu đời sau bổ sung." + lời mời đóng góp (link `/gia-pha/dong-gop`).
- **Trang chủ (121)**: sửa thuộc tính các block (không đổi cấu trúc block): `gp-hero` / `gp-origin` / `gp-cta` / `gp-rituals` — bỏ mọi chi tiết bịa của bản mẫu (tên người mẫu, "Thôn Đông", ngày giỗ cụ thể, số thế hệ cứng…); thay bằng câu ngắn lấy từ mục 3 ở trên (gốc Cao Bằng → Nam Định → Quảng Nam; gia phả soạn 1986). Chỗ không có thông tin thật thì viết trung tính (không bịa) và **liệt kê trong log** để người dùng bổ sung (vd. ngày giỗ tổ, địa chỉ nhà thờ họ). `gp-stats` tự tính nên không sửa.
- Trang Nhà thờ họ (123), Tộc ước (124) đang là văn mẫu: không có tư liệu thật → thay bằng 1 đoạn ngắn "Nội dung đang được Ban liên lạc họ Hà biên soạn." (giữ trang, giữ menu) và ghi log.

### E. Kiểm tra
- PHP test: start=11 → đời 11–15 đúng như bảng; đổi start về 1 → đời 1–5; trả lại 11.
- REST: `/snapshot` khách = 54 người, 0 dữ liệu mẫu; `/events` rỗng; `/gallery` rỗng (block thư viện hiện trạng thái rỗng đẹp); trang Tin tức rỗng không lỗi; trang chủ không còn tên người mẫu (grep HTML các tên mẫu cũ: "Hà Văn Tổ", "Hà Văn Trưởng", "Lê Thị Gấm", "Thôn Đông" → 0).
- Puppeteer 1440/390: `/gia-pha/members?view=tree` (bắt đầu từ Hà Văn Tăng, badge "Đời thứ 11"), chi tiết #06 Hà Văn Cầm, #09 Hà Văn Hợi (2 vợ, con hiện dưới cha), trang Giới thiệu, trang chủ. Ảnh vào `.ai-workflow/design/gp09/`.
- `php -l`, `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` (exit 0), `yarn build`.
- Ghi output thật vào EXECUTION_LOG từng phần (A → E), xong đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`.

## EXECUTION_LOG

### Phần A — Cài đặt "Đời bắt đầu" (`generation_start`)
- Backend PHP:
  - `gp/Models/SettingsRepository.php`: bổ sung `generation_start` (mặc định `1`, kẹp `1–99` qua `absint`) trong `get()`, `getForApi()`, `saveOptions()`.
  - `gp/Rest/SettingsController.php`: khi `PUT /giapha/v1/settings/options` đổi `generation_start` → tự gọi `GenerationService::syncAll($newStart)`, ghi `AuditLog`, gọi `PublicShortcodes::flushCache()` và `DataVersion::bump()`.
  - `gp/Services/GenerationService.php`: `syncAll(?int $generationStart = null)` đọc `generation_start`, gán người gốc (không cha mẹ, không phải dâu/rể) = `$startGen`, con = cha/mẹ + 1, dâu/rể = đời vợ/chồng, giới hạn vòng lặp `$startGen + count - 1`.
  - `gp/Frontend/PublicShortcodes.php`: `getStats()` tính số thế hệ bằng `MAX(generation) - MIN(generation) + 1` (hiển thị **5** thế hệ truyền nối cho đời 11–15, thay vì 15).
  - `gp/Demo/ScaleSeeder.php`: đọc `generation_start` khi sinh dữ liệu thử tải.
- Frontend SPA (`src/`):
  - `src/lib/api/endpoints.ts`, `src/lib/session/UserProvider.tsx`: bổ sung `generation_start` vào `FamilySettingsData` + cache `getGenerationStart()` đồng bộ từ `/bootstrap`.
  - `src/utils/lineageCompute.ts`, `src/utils/syncGenerations.ts`, `src/components/LineageManager.tsx`, `src/components/MemberForm.tsx`: truyền và tôn trọng `generationStart` (mặc định 1, kẹp 1–99; `maxGeneration = startGen + persons.length - 1`).
  - `src/utils/treeRoot.ts`: chọn gốc mặc định theo đời nhỏ nhất của nhánh huyết thống (thay vì cố định `generation === 1`).
  - `src/components/AutoBackupAndSettingsPanel.tsx`: thêm ô nhập số `"Đời của người đứng đầu cây"` (`1–99`) kèm gợi ý `"Ví dụ gia phả giấy bắt đầu từ đời thứ 11 thì nhập 11."`.
  - Bổ sung sửa nhỏ phát hiện khi kiểm tra `#09 Hà Văn Hợi`: `src/utils/relationshipOrder.ts` truyền `note: r.note ?? null` vào `compareSpouses()` và `src/context/MemberDetailContent.tsx` sắp xếp danh sách vợ/chồng theo `compareSpouses()` để `"Vợ cả"` luôn đứng trước `"Vợ kế"`.
  - Bổ sung unit test cho `generationStart = 11` trong `src/utils/syncGenerations.test.ts`.

### Phần B — Sao lưu DB & xoá dữ liệu mẫu / thử cũ
- B.1 Sao lưu DB trước khi xoá:
  - Tệp: `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/gp09-before.sql` (`1.5M`)
  - Số dòng trước khi xoá: `BEFORE_COUNTS={"gp_persons":46,"gp_person_private":26,"gp_relationships":74,"gp_events":5,"gp_gallery_albums":4,"gp_gallery":16,"gp_gallery_persons":15,"gp_submissions":0,"gp_audit_log":23,"gp_subscribers":0}`
- B.2 Gỡ gia phả mẫu theo manifest:
  - Dry-run (`wp giapha demo remove --chi-gia-pha --dry-run`): dự kiến gỡ `persons: 44, relationships: 73, private: 26, events: 5, gallery_albums: 4, gallery: 16`, giữ `attachments: 6, pages: 9, posts: 5, menus: 2, categories: 3`, giữ 2 thành viên ngoài manifest.
  - Chạy thật (`wp giapha demo remove --yes --chi-gia-pha`): `Success: Đã gỡ riêng dữ liệu gia phả mẫu, giữ nguyên trang/bài/menu/Theme Options và cập nhật manifest.`
- B.3 Xoá 2 người ngoài manifest & dọn bảng thử:
  - `B3_DELETED_EXTRA={"476f7261-341c-4019-991f-319c7c9bc450":"deleted","a4449fae-107c-4b79-a0b8-0fbad06feeaa":"deleted"}`
  - Dọn `wp_gp_submissions`, `wp_gp_audit_log`, `wp_gp_subscribers` và `giapha_family_settings.introduction` mẫu.
  - Toàn bộ 10 bảng `wp_gp_*` sau bước B: `B_AFTER_COUNTS={"gp_persons":0,"gp_person_private":0,"gp_relationships":0,"gp_events":0,"gp_gallery_albums":0,"gp_gallery":0,"gp_gallery_persons":0,"gp_submissions":0,"gp_audit_log":0,"gp_subscribers":0}`
- B.4 Xoá 4 bài tin tức mẫu (`129, 131, 132, 133`; cả 4 bài đều `thumb_id: 0`, giữ nguyên chuyên mục):
  - `B4_DELETED_POSTS={"129":{"deleted":true,"thumb_id":0},"131":{"deleted":true,"thumb_id":0},"132":{"deleted":true,"thumb_id":0},"133":{"deleted":true,"thumb_id":0}}`
- B.5 Xoá Theme Options mẫu về trống, giữ `_clan_name = "Họ Hà"`:
  - Trước: `{"_address":"Thôn Đông, xã Mẫu Sơn (địa chỉ mẫu)","_ancestral_anniversary":"Mùng 10 tháng 3 âm lịch","_ancestral_hall_name":"Nhà thờ họ Hà","_email":"lienhe@example.test","_phone_number":"0900 000 000"}`
  - Sau: `{"_address":"","_ancestral_anniversary":"","_ancestral_hall_name":"","_email":"","_phone_number":"","_clan_name":"Họ Hà"}`
- B.6 Xoá `giapha_demo_manifest` (`B6_MANIFEST_DELETED=yes`), cập nhật cảnh báo không chạy `demo seed/remove` trong `doc/GIAPHA-PRODUCTION.md` và `app/src/GiaPha/Demo/README.md`, flush cache & bump `DataVersion`.

### Phần C — Nhập gia phả thật họ Hà (54 người, chi ông Hà Văn Hanh, đời 11–15)
- Tạo `app/src/GiaPha/Services/JsonImporter.php` + lệnh WP-CLI `wp giapha import-json <file>` (đi qua `Validator`, chạy trong 1 `Transaction`, idempotent theo UUID, ghi `AuditLog`, gọi `GenerationService::syncAll()`).
- Tạo tệp dữ liệu `app/src/GiaPha/Data/ha-gia-phai-hanh.json` (54 thành viên, 89 quan hệ: 9 hôn nhân + 80 cha/mẹ–con; lưu ý UUID dùng tiền tố hex hợp lệ `aa000000-0000-4000-8000-0000000000NN` thay vì ký tự `h` không phải hệ thập lục phân để vượt qua `wp_is_uuid()` và `BaseController::UUID_PATTERN`).
- Chạy nhập 2 lần liên tiếp (idempotent):
  - Lần 1: `Success: Đã nhập JSON: +54 thành viên (bỏ qua 0), +89 quan hệ (bỏ qua 0), đời bắt đầu = 11.`
  - Lần 2: `Success: Đã nhập JSON: +0 thành viên (bỏ qua 54), +0 quan hệ (bỏ qua 89), đời bắt đầu = 11.`
- Kết quả kiểm kết nối & bảng đời (`TOTAL_PERSONS=54 TOTAL_RELS=89`, `CONNECTED_COUNT=54 FLOATING=[]`):
  - `#01:11(Hà Văn Tăng) | #02:12(Hà Văn Hanh) | #03:12(Đoàn Thị Khái) | #04:13(Hà Văn Thăng) | #05:13(Hà Văn Siêu) | #06:13(Hà Văn Cầm) | #07:13(Vô danh) | #08:13(Vô danh) | #09:13(Hà Văn Hợi) | #10:13(Hà Thị Giáp) | #11:13(Hà Văn Hảo) | #12:13(Hà Thị Canh) | #13:13(Hà Nhâm) | #14:13(Hà Văn Móc) | #15:13(Trần Thị Bế) | #16:14(Hà Văn Thơ) | #17:14(Hà Thị Nhạn) | #18:14(Hà Văn Hồng) | #19:14(Hà Thị Đào) | #20:14(Hà Văn Cam) | #21:14(Hà Văn Quyít) | #22:14(Hà Văn Quới) | #23:14(Hà Thị Quả) | #24:14(Lê Thị Bốn) | #25:15(Hà Văn Dũng) | #26:15(Hà Văn Tiến) | #27:15(Hà Thị Anh) | #28:15(Hà Văn Vũ) | #29:15(Hà Văn Hoang) | #30:15(Hà Văn Cung) | #31:15(Hà Văn Kinh) | #32:15(Hà Văn Sữ) | #33:15(Hà Thị Dung) | #34:15(Hà Văn Dưỡng) | #35:15(Đỗ Thị Loan) | #36:14(Đặng Thị Thìn) | #37:15(Hà Văn Sanh) | #38:15(Hà Văn Lý) | #39:14(Trương Thị Loan) | #40:15(Hà Thị Nguyệt) | #41:15(Hà Thị Nga) | #42:15(Hà Công Anh) | #43:15(Hà Thị Liên) | #44:13(Nguyễn Thị Tiến) | #45:13(Nguyễn Thị Bảy) | #46:14(Hà Văn Trợ) | #47:14(Hà Thị Tử) | #48:14(Hà Văn Kỳ) | #49:14(Hà Văn Tỵ) | #50:14(Hà Thị Sáu) | #51:14(Hà Hòa) | #52:14(Hà Thị Mậu) | #53:14(Phạm Thị Hoa) | #54:15(Hà Công Hải)`

### Phần D — Nội dung trang công khai (DB local)
- Sao lưu nội dung cũ ra `.ai-workflow/design/gp09/`: `trang-chu-cu.html` (322B), `gioi-thieu-cu.html` (3359B), `nha-tho-ho-cu.html` (2409B), `toc-uoc-cu.html` (2963B).
- Cập nhật 4 trang (`PAGES_UPDATED=121,122,123,124`) + `giapha_family_settings.introduction`:
  - **Giới thiệu (122):** viết bằng block lõi (`heading`, `quote`, `paragraph`, `list`) theo đúng 5 mục từ bản gia phả 1986 (Lời nói đầu, Các nơi lưu giữ tư liệu không ghi số nhà, Nguồn gốc Âu Việt – Lạc Việt → Cao Bằng → Nam Định → Quảng Nam 1471, Tờ tấu thời Lê Thái Tổ kèm bản sao 1944, Lời kết ông Hà Tuấn 22/4/1986 + link `/gia-pha/dong-gop`).
  - **Trang chủ (121):** giữ nguyên cấu trúc 9 block; cập nhật thuộc tính `gp-hero`, `gp-origin`, `gp-rituals`, `gp-cta` sang nội dung thật/trung tính; `gp-stats` tự động hiển thị **54** thành viên · **5** thế hệ truyền nối · **9** gia đình.
  - **Nhà thờ họ (123) & Tộc ước (124):** thay bằng đoạn trung tính `"Nội dung đang được Ban liên lạc họ Hà biên soạn."` (giữ trang & menu).
- **Danh mục nội dung đang để trung tính/trống để Ban liên lạc bổ sung sau:**
  - Theme Options: địa chỉ nhà thờ họ (`_address`), tên nhà thờ họ (`_ancestral_hall_name`), ngày giỗ tổ (`_ancestral_anniversary`), SĐT (`_phone_number`), email (`_email`).
  - Trang chủ khối `gp-rituals`: ngày cụ thể của Lễ giỗ tổ, Tảo mộ và Họp họ.
  - Nội dung chi tiết trang Nhà thờ họ (123) và Tộc ước (124); tin tức mới và ảnh tư liệu thư viện ảnh; ngày sinh/mất của 54 thành viên (bản giấy 1986 không ghi).

### Phần E — Kiểm tra toàn diện
- Kiểm tra chuyển `generation_start` qua REST `PUT /giapha/v1/settings/options`:
  - `SWITCH_TO_1=http:200 min:1 max:5`
  - `SWITCH_BACK_11=http:200 min:11 max:15`
- Kiểm tra REST công khai (khách):
  - `E_REST={"snapshotHttp":200,"persons":54,"relationships":89,"minGen":11,"maxGen":15,"snapDemoHits":[],"eventsHttp":200,"eventsCount":0,"galleryHttp":200,"galleryItems":0,"galleryTotal":0}`
- Kiểm tra HTML công khai (0 vết tên mẫu `"Hà Văn Tổ"`, `"Hà Văn Trưởng"`, `"Lê Thị Gấm"`, `"Thôn Đông"`, `"Hà Duy An"`):
  - `E_HTML_CHECK={"home":{"status":200,"demoHits":[]},"gioi-thieu":{"status":200,"demoHits":[]},"tin-tuc":{"status":200,"demoHits":[]},"thu-vien-anh":{"status":200,"demoHits":[]},"nha-tho-ho":{"status":200,"demoHits":[]},"toc-uoc":{"status":200,"demoHits":[]}}`
- Kiểm tra Puppeteer (1440px & 390px) và ảnh chụp tại `.ai-workflow/design/gp09/`:
  - `E_PUPPETEER={"tree1440":{"hasHaVanTang":true,"hasHaVanHanh":true,"scrollWidth":1440,"innerWidth":1440},"tree390":{"scrollWidth":390,"innerWidth":390},"detail06":{"hasName":true,"hasGen13":true,"hasNote":true,"hasWife":true,"hasChildHong":true},"detail09":{"hasName":true,"hasGen13":true,"hasWife1":true,"hasWife2":true,"hasVoCa":true,"hasVoKe":true,"hasChildHoa":true,"hasChildTro":true},"gioiThieu1440":{"hasHaTuan":true,"hasCaoBang":true,"hasQuangNam":true,"hasToTau":true,"scrollWidth":1440,"innerWidth":1440},"gioiThieu390":{"scrollWidth":390,"innerWidth":390},"home1440":{"has54":true,"has1986":true,"hasCaoBang":true,"hasDemoTo":false,"hasDemoThonDong":false,"scrollWidth":1440,"innerWidth":1440},"home390":{"scrollWidth":390,"innerWidth":390},"galEmpty":{"emptyShown":true,"emptyText":"Chưa có album ảnh nào trong thư viện."},"consoleErrors":[],"pageErrors":[]}`
  - Đã đối chiếu trực quan `tree-1440.png`, `detail-06-cam-1440.png`, `detail-09-hoi-1440.png` (`Nguyễn Thị Tiến (Vợ cả)` đứng trước `Nguyễn Thị Bảy (Vợ kế)`, 7 con dưới cha), `gioi-thieu-1440.png`, `home-1440.png` (`54` thành viên · `5` thế hệ · `9` gia đình), `gallery-empty-1440.png`.
- Kiểm tra công cụ & build:
  - `php -l` toàn bộ child theme: `PHP_LINT_EXIT=0` (`135` tệp sạch)
  - `yarn typecheck:giapha`: `exit 0`
  - `yarn test:giapha`: `Test Suites: 59 passed, 59 total`, `Tests: 922 passed, 922 total` (`exit 0`)
  - `yarn lint`: `0 errors` cả JS và SCSS (`YARN_LINT_EXIT=0`)
  - `yarn build` & `yarn i18n:giapha`: `exit 0` (critical CSS home 33.7KB / page 29.0KB / single 28.1KB; `laca.pot` đồng bộ)
- Phạm vi: chỉ sửa trong `lacadev-client-child` + DB local; không đọc/copy tệp trong `info/`, không sửa parent `lacadev-client/`, không đổi `package.json`/`yarn.lock`, không commit, không có tiến trình nền chạy sót.

### Lượt 1 — R1…R7
- **R1 — Di chuyển tệp JSON gia phả thật ra ngoài web root:**
  - Chuyển `app/src/GiaPha/Data/ha-gia-phai-hanh.json` → `.ai-workflow/data/ha-gia-phai-hanh.json` (`30K`), xoá thư mục rỗng `app/src/GiaPha/Data/`.
  - Cập nhật đường dẫn trong `doc/GIAPHA-PRODUCTION.md` và `app/src/GiaPha/Demo/README.md`.
  - Kiểm tra:
    - `curl -s -o /dev/null -w "OLD_URL_HTTP=%{http_code}\n" http://giaphahagia.local/wp-content/themes/lacadev-client-child/app/src/GiaPha/Data/ha-gia-phai-hanh.json` → `OLD_URL_HTTP=404`
    - `wp giapha import-json /Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/data/ha-gia-phai-hanh.json` → `Success: Đã nhập JSON: +0 thành viên (bỏ qua 54), +0 quan hệ (bỏ qua 89), đời bắt đầu = 11.`
- **R3 — Menu quản trị "Gia phả" trong wp-admin & sửa editor block `gp-gallery`:**
  - Tạo `app/src/GiaPha/Admin/GiaPhaAdminMenu.php` (menu cấp 1 **"Gia phả"**, icon `dashicons-groups`, quyền `giapha_manage`, trang con **"Thư viện ảnh"**, **"Ảnh chờ duyệt"** có badge đếm số album chờ, và link **"Mở ứng dụng gia phả ↗"** → `/gia-pha/`). Gắn `DemoAdminPage` làm trang con có điều kiện chỉ khi tồn tại option `giapha_demo_manifest` (site hiện tại đã bỏ manifest nên không đăng ký).
  - Nâng cấp REST & Repository: `GalleryAlbumRepository::paginateAlbums` hỗ trợ lọc `status` (`all|approved|pending|rejected`), `search`, `include_empty` cho riêng quản trị `giapha_manage` (khách luôn bị ép `approved` + có ảnh); `GalleryController::update` hỗ trợ chuyển ảnh sang album khác (`album_id`) và tự cập nhật `cover_id`; mọi thao tác ghi trong `GalleryController`, `GalleryModerationService`, `SettingsController` đều ghi `AuditLog`, `DataVersion::bump()`, `PublicShortcodes::flushCache()`.
  - Dựng giao diện quản trị bằng `@wordpress/element` + `@wordpress/components` + `@wordpress/api-fetch` + `@wordpress/i18n` (external `wp.*`, không cài package mới): `resources/scripts/admin/gallery/{index,api,AlbumsManager,AlbumEditModal,PendingModerator}.js` + `resources/styles/admin/gallery.scss`, cấu hình entry trong `resources/build/webpack.blocks.js` → `dist/admin-gallery/index.{js,css,asset.php}` (`33.8 KB` JS, `dependencies: ['react', 'wp-api-fetch', 'wp-components', 'wp-element', 'wp-i18n']`, 0 `regeneratorRuntime`).
  - Sửa block editor `gp-gallery/render.php` + `edit.js` + `style.scss`: kiểm tra trực tiếp trong Gutenberg editor trang `Thư viện ảnh` (ID 155) — `cardCount: 0`, hiện thông báo rỗng và nút **"Quản lý thư viện ảnh"** tới `admin.php?page=giapha-gallery` (không có mock/cache nào giữ 4 album cũ; có thể do tab editor mở trước khi xoá dữ liệu mẫu ở GP-09).
  - Kết quả kiểm thử E2E (Chrome/Puppeteer + REST):
    - Menu admin: `hasTopMenu: true`, 3 mục con đúng; empty state: `"Chưa có album nào — Thêm album đầu tiên"`.
    - Tạo album 3 ảnh trong wp-admin: `notice: 'Đã tạo album "Album thử nghiệm Giỗ tổ" (3 ảnh).'` → hiển thị ở `/thu-vien-anh/` và block trang chủ `gp-gallery-teaser`.
    - Sửa album: đổi thứ tự `↓`, đặt ảnh bìa (`feedback: "Đã đặt làm ảnh bìa album."`), hiện đủ 3 hàng ảnh + thẻ `"Ảnh bìa"`.
    - Khách gửi album 2 ảnh (`POST /giapha/v1/gallery/submit` → `HTTP 201`, `status: "pending"`): trang **"Ảnh chờ duyệt"** hiện badge `"1"`, `"Còn 14 ngày tự xoá"`, bỏ chọn 1 ảnh rồi duyệt 1/2 ảnh → công khai thành công, badge biến mất (`badgeStillThere: false`).
    - Tài khoản không có `giapha_manage` (`subscriber`): `canManage: false`, `POST /giapha/v1/gallery/albums` → `HTTP 403`.
    - Đã dọn sạch toàn bộ album & submission test sau khi chụp: `{"persons":54,"rels":89,"albums":0,"photos":0,"submissions":0}`.
- **R4 — Block trang chủ "Album ảnh mới" (`lacadev/gp-gallery-teaser`):**
  - Tạo đủ 6 tệp trong `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/` (`block.json`, `index.js`, `edit.js`, `save.js`, `render.php`, `style.scss`), panel theo chuẩn `Bố cục → Căn lề → Nội dung → Giao diện`.
  - Sao lưu `post_content` trang chủ 121 ra `.ai-workflow/design/gp09/trang-chu-truoc-r4.html`, chèn `<!-- wp:lacadev/gp-gallery-teaser /-->` giữa `gp-rituals` và `gp-news`.
  - Kiểm tra: khi có album → hiện `"Hình ảnh dòng họ"` + `"Xem thư viện →"` + thẻ ghép 3 ảnh dẫn tới `/thu-vien-anh/?album=<id>` và mở thẳng trình xem album (`viewerOpen: true, gridItems: 3`); khi 0 album → ẩn hoàn toàn ngoài trang chủ (`teaserHidden: true`).
- **R5 — Lối vào thẳng danh sách thành viên cho người lớn tuổi:**
  - Cập nhật `gp-hero` (`block.json`, `edit.js`, `render.php`, `style.scss`) & `gp-cta` (`block.json`, `render.php`) + trang chủ 121: nút chính `"Danh sách thành viên"` → `/gia-pha/members` (`primaryHeight: 50px`, `primaryFontSize: 17.5px`), nút phụ `"Xem cây gia phả"` → `/gia-pha/members?view=tree`, nút `gp-cta` → `/gia-pha/members`.
  - Thêm form `"Tìm người trong gia phả"` ngay dưới nút hero gửi `GET /gia-pha/members?q=...`.
  - Test E2E gõ `"hoi"` (không dấu) và bấm Tìm → chuyển sang `/gia-pha/members/?q=hoi`, ô tìm điền sẵn `"hoi"`, lọc ra đúng `"Hà Văn Hợi"` (`hasHaVanHoi: true, hasHaVanTang: false`).
- **R6 — Footer gọn (thay R2):**
  - Cập nhật `theme/footer.php` và `resources/styles/theme/layout/_footer.scss`: bỏ hẳn menu footer và 2 khối "Liên kết nhanh"; giữ logo + tên dòng họ + câu châm ngôn (`clan_motto` hoặc mặc định qua `__()`: `"Uống nước nhớ nguồn — Con cháu thảo hiền, dòng họ hưng thịnh"`); ẩn từng mục liên hệ trống và ẩn cả cột liên hệ khi tất cả đều trống; 2 cột cân đối trên desktop (`gridCols: "618.125px 457.875px"` khi có liên hệ), 1 cột trên mobile; dòng cuối `"© 2026 Gia phả họ Hà · Xây dựng bởi lacadev.com"`.
  - Kiểm tra & chụp cả 2 trạng thái (chưa có liên hệ & nhập thử liên hệ rồi trả về trống `{"hall":"","addr":"","phone":"","email":""}`).
- **R7 — Danh sách thành viên (cột Cha mẹ / vợ chồng & nút sắp xếp):**
  - `src/utils/memberTableFormat.ts` dùng chung `shortDisplayName` (từ cuối) từ `@/utils/kinshipModeStore` → hiển thị `"Con ông Hanh & bà Khái"`, `"Vợ ông Hanh"`, `"Vợ cả ông Hợi"`, `"Con ông Hòa"` (`hasOldVanHanh: false, hasOldVanTang: false`). Bổ sung unit test trong `memberTableFormat.test.ts`.
  - `src/components/MemberListToolbar.tsx`: đổi nhãn sang `"Theo đời (Tăng dần)"` / `"Theo đời (Giảm dần)"` qua `__('...', 'laca')` và nới rộng `sm:w-60` (`sortWidth: 240px` ở 1440px, `324px` ở 390px, không bị cắt chữ).
- **Kiểm tra công cụ & build sau Lượt 1:**
  - `php -l` toàn bộ child theme: `PHP_LINT_EXIT=0 FILES=138`
  - `tsc` (`typecheck:giapha`): `TYPECHECK_EXIT=0`
  - `jest` (`test:giapha`): `Test Suites: 59 passed, 59 total`, `Tests: 923 passed, 923 total`
  - `eslint` + `stylelint` (`lint`): `0 errors` (`YARN_LINT_EXIT=0`)
  - `webpack.production.js`, `webpack.blocks.js`, `webpack.giapha.js`, `critical.js` (home 37.0KB / page 29.0KB / single 27.4KB), `sync-i18n.mjs`: đều exit `0`.
  - Ảnh kiểm chứng mới tại `.ai-workflow/design/gp09/`: `admin-gallery-empty-1440.png`, `admin-gallery-list-1440.png`, `admin-gallery-edit-1440.png`, `admin-gallery-pending-1440.png`, `editor-gp-gallery-empty-1440.png`, `home-with-album-1440.png`, `home-1440.png`, `home-390.png`, `footer-no-contact-1440.png`, `footer-no-contact-390.png`, `footer-with-contact-1440.png`, `footer-with-contact-390.png`, `members-list-1440.png`, `members-list-390.png`.
  - Ràng buộc: chỉ sửa trong `lacadev-client-child` + `.ai-workflow/` + DB local; không cài/gỡ package, không sửa parent, không xoá dữ liệu thật (54 người, 89 quan hệ nguyên vẹn), không commit.

## REVIEW_FEEDBACK

## FINAL_REPORT

### Danh sách tệp đã tạo / sửa (GP-09 + Lượt 1 R1…R7)
- **Tạo mới:**
  - `.ai-workflow/data/ha-gia-phai-hanh.json` (chuyển từ `app/src/GiaPha/Data/` ở R1)
  - `app/src/GiaPha/Services/JsonImporter.php`
  - `app/src/GiaPha/Admin/GiaPhaAdminMenu.php`
  - `resources/scripts/admin/gallery/index.js`
  - `resources/scripts/admin/gallery/api.js`
  - `resources/scripts/admin/gallery/AlbumsManager.js`
  - `resources/scripts/admin/gallery/AlbumEditModal.js`
  - `resources/scripts/admin/gallery/PendingModerator.js`
  - `resources/styles/admin/gallery.scss`
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery-teaser/{block.json,index.js,edit.js,save.js,render.php,style.scss}`
- **Chỉnh sửa:**
  - `app/src/GiaPha/Bootstrap.php`
  - `app/src/GiaPha/Admin/DemoAdminPage.php`
  - `app/src/GiaPha/Models/GalleryAlbumRepository.php`
  - `app/src/GiaPha/Models/SettingsRepository.php`
  - `app/src/GiaPha/Rest/GalleryController.php`
  - `app/src/GiaPha/Rest/SettingsController.php`
  - `app/src/GiaPha/Services/GalleryModerationService.php`
  - `app/src/GiaPha/Services/GenerationService.php`
  - `app/src/GiaPha/Frontend/PublicShortcodes.php`
  - `app/src/GiaPha/Demo/ScaleSeeder.php`
  - `app/src/GiaPha/Demo/README.md`
  - `doc/GIAPHA-PRODUCTION.md`
  - `resources/build/webpack.blocks.js`
  - `block-gutenberg/giaphahagia-blocks-site/gp-gallery/{edit.js,render.php,style.scss}`
  - `block-gutenberg/giaphahagia-blocks-site/gp-hero/{block.json,edit.js,render.php,style.scss}`
  - `block-gutenberg/giaphahagia-blocks-site/gp-cta/{block.json,render.php}`
  - `theme/footer.php`
  - `resources/styles/theme/layout/_footer.scss`
  - `resources/scripts/giapha/src/lib/api/endpoints.ts`
  - `resources/scripts/giapha/src/lib/session/UserProvider.tsx`
  - `resources/scripts/giapha/src/utils/lineageCompute.ts`
  - `resources/scripts/giapha/src/utils/syncGenerations.ts`
  - `resources/scripts/giapha/src/utils/syncGenerations.test.ts`
  - `resources/scripts/giapha/src/utils/treeRoot.ts`
  - `resources/scripts/giapha/src/utils/relationshipOrder.ts`
  - `resources/scripts/giapha/src/utils/memberTableFormat.ts`
  - `resources/scripts/giapha/src/utils/memberTableFormat.test.ts`
  - `resources/scripts/giapha/src/context/MemberDetailContent.tsx`
  - `resources/scripts/giapha/src/components/AutoBackupAndSettingsPanel.tsx`
  - `resources/scripts/giapha/src/components/LineageManager.tsx`
  - `resources/scripts/giapha/src/components/MemberForm.tsx`
  - `resources/scripts/giapha/src/components/MemberListToolbar.tsx`
  - `theme/languages/laca.pot` (qua `sync-i18n.mjs`)
- **Tư liệu & ảnh kiểm chứng:** `.ai-workflow/design/gp09/` (`trang-chu-cu.html`, `trang-chu-truoc-r4.html`, `gioi-thieu-cu.html`, `nha-tho-ho-cu.html`, `toc-uoc-cu.html`, `tree-1440.png`, `tree-390.png`, `detail-06-cam-1440.png`, `detail-09-hoi-1440.png`, `gioi-thieu-1440.png`, `gioi-thieu-390.png`, `home-1440.png`, `home-390.png`, `home-with-album-1440.png`, `gallery-empty-1440.png`, `admin-gallery-empty-1440.png`, `admin-gallery-list-1440.png`, `admin-gallery-edit-1440.png`, `admin-gallery-pending-1440.png`, `editor-gp-gallery-empty-1440.png`, `footer-no-contact-1440.png`, `footer-no-contact-390.png`, `footer-with-contact-1440.png`, `footer-with-contact-390.png`, `members-list-1440.png`, `members-list-390.png`).

GP-09 đạt (review 27/12/2026, sau lượt 1):
- Dữ liệu thật 54 người / 89 quan hệ khớp bảng plan; đời bắt đầu = 11; dữ liệu mẫu + 4 tin mẫu đã xoá; DB backup trước khi xoá.
- R1 file JSON thật không còn công khai (404); R3 menu wp-admin "Gia phả" (Thư viện ảnh, Ảnh chờ duyệt có badge, cap giapha_manage, khách 403); R4 block gp-gallery-teaser; R5 nút "Danh sách thành viên" + ô tìm → /gia-pha/members?q=; R6 footer gọn; R7 tên trong bảng + nhãn sắp xếp.
- Reviewer chạy lại: typecheck exit 0, jest 923/923, yarn lint 0 lỗi (191 warning).
- Còn lại chuyển sang GP-10: ảnh admin-gallery-edit-1440.png chụp lúc modal đang mờ dần (chữ chồng lên nhau) → chụp lại/kiểm tra.

