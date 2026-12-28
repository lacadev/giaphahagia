# STATUS: READY_FOR_DEV

ITERATION: 0

TASK: GP-14 — Sửa các lỗi logic/hiển thị lặt vặt (cùng kiểu "Vợ cả khi 1 vợ" và "chưa rõ con bà nào")

> **Lưu ý (28/12/2026, sau GP-16):** plan này viết trước GP-16. GP-16 đã đổi `spouseLabel.ts`, `treeHelpers.ts` (`compareSpouses`), `completeness.ts`, `lineageBook.ts`, `printBook.ts`, ô Gia đình và luật nối mẹ/cha. Trước khi sửa từng mục, tái hiện lại trên code hiện tại; mục nào GP-16 đã giải quyết thì ghi "đã xong ở GP-16" trong EXECUTION_LOG và bỏ qua, không sửa đè logic của GP-16. Làm xong ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` rồi dừng, không commit.

## YÊU CẦU NGƯỜI DÙNG (28/12/2026)
"rà soát lại logic xem còn những lỗi nào lặt vặt giống như 2 lỗi đã bắt trước đó?" → reviewer chạy 3 nhóm rà soát trên dữ liệu thật (84 người, 131 quan hệ) bằng jest harness ngoài dự án. Mọi lỗi dưới đây đã tái hiện bằng code chạy thật hoặc đọc code không thể sai. Reviewer đã tự kiểm lại các mục đánh dấu ✔.
Harness để Antigravity tự kiểm: `/private/tmp/claude-501/s/086752764612/scratchpad/audit/` (data.json, jest.audit.config.js, thư mục k/ c/ t/ chứa script tái hiện + out). Chạy từ thư mục child theme: `npx jest --config /private/tmp/claude-501/s/086752764612/scratchpad/audit/jest.audit.config.js <k|c|t>/`. KHÔNG copy data.json (dữ liệu gia phả thật) vào dự án; test đơn vị mới trong dự án dùng dữ liệu tổng hợp.

## NGUYÊN TẮC
- Chỉ sửa child theme `lacadev-client-child` (TS/TSX trong `resources/scripts/giapha/src`, PHP trong `app/src/GiaPha`). Không sửa parent, không cài package, không sửa hàng loạt DB, không xoá file.
- Mọi câu chữ mới qua i18n (`lib/i18n/messages.ts` với `__()` domain `laca`, PHP `__()`), msgid tiếng Việt; cập nhật `.pot` + `.po/.mo` như các task trước.
- Mỗi sửa đổi có unit test (dữ liệu tổng hợp) tái hiện lỗi trước khi sửa.
- Không đổi dữ liệu đã lưu; sửa ở lớp tính toán/hiển thị, trừ khi mục ghi rõ "khi lưu mới".

## CURRENT_PLAN

### A. Vợ/chồng & cha mẹ (cùng kiểu lỗi đã bắt)
A1 ✔ **Thêm vợ thứ hai → cả hai hiện "Vợ kế", vợ mới đứng trước** (lỗi do GP-12): `utils/treeHelpers.ts` `spouseRankFromNote`/`compareSpouses` — note rỗng = Infinity nên "Vợ kế"(=2) xếp trước vợ đầu. Sửa: thứ bậc tương đối ("kế", "sau") xếp SAU người không ghi thứ bậc; người không ghi thứ bậc so theo `createdAt` của hôn nhân rồi năm sinh. Kết quả mong đợi: vợ đầu (note rỗng) đứng đầu, nhãn "Vợ cả"; vợ thêm sau "Vợ kế". Áp cho mọi chỗ dùng compareSpouses/spouseRoleLabel (cây, mindmap, quick card, phả ký, bảng, RelationshipList, dropdown mẹ của QuickAdd). Test: 2 vợ (null 2020, "Vợ kế" 2021) → ['Vợ cả' W1, 'Vợ kế' W2]; 3 vợ; vợ có "Vợ hai" rõ ràng.
A2 **Thêm con hàng loạt không chọn sẵn mẹ khi cha chỉ có 1 vợ**: `components/relationship/BulkAddChildrenSection.tsx:41` (+ reset ở onCancel) → khởi tạo bằng `pickDefaultOtherParentId(...)` như QuickAddModal.
A3 **Dropdown vợ/chồng ở thêm con hàng loạt in nguyên note** (`BulkAddChildrenForm.tsx:78` "(Vợ cả)") → dùng `spouseRoleLabel` với `spouseCount`.
A4 ✔ **Danh sách dâu/rể ở trang thành viên nối nguyên note** (`utils/relationshipFetch.ts:105` → "… - Vợ cả", "… - Chồng") → chỉ nối khi `!isPureRankSpouseNote(note)`, hoặc nhãn `spouseRoleLabel` khi người đó có ≥2 vợ/chồng.
A5 **Quick Edit "Thêm quan hệ có sẵn" bỏ qua vợ/chồng duy nhất** (`components/quick/QuickEditModal.tsx:627-638`): "Con của X" khi X có đúng 1 vợ/chồng → hiện checkbox (tick sẵn) "Cũng là con của bà/ông …" như QuickAdd; "Cha/Mẹ của Y" khi người đang sửa có đúng 1 vợ/chồng → tương tự.
A6 **Thêm cha/mẹ nhanh luôn mặc định giới tính Nam** (`QuickAddModal.tsx:69-74`) → mặc định ngược giới người cha/mẹ đã có; khi người con đã có đúng 1 cha/mẹ thì hiện checkbox (tick sẵn) "Kết hôn với …" và PHP `MemberService` quickAdd kind 'parent' tạo hôn nhân trong cùng transaction nếu được yêu cầu (kiểm quyền như hiện tại).
A7 **Form thành viên đầy đủ lưu vợ/chồng thành người trong họ** (`MemberForm.tsx`): có dòng "Vợ/Chồng của X" và không có dòng "Con của" → mặc định `isInLaw = true` (người dùng vẫn bỏ tick được).
A8 **Thêm anh/chị/em nhanh** khi người gốc chỉ có cha mà cha có đúng 1 vợ → nối cả mẹ (cùng logic A2).
A9 **Danh sách thành viên xếp 2 vợ theo tên** (`utils/memberSorting.ts:146-160`) → khi cùng là vợ/chồng của một người, so bằng `compareSpouses` (sau khi sửa A1).

### B. Xưng hô (utils/kinship)
B1 ✔ **Vợ duy nhất của cha bị gọi "Mẹ kế"** khi con chỉ nối với cha (`resolve.ts:127-137` viaSpouseOfA, `:185-195` viaSpouseOfB). Thực tế: Nguyễn Thị Lệ Quyên ↔ Hà Công Quân "Mẹ kế/Con riêng của chồng". Sửa: nếu người con chỉ có 1 cha/mẹ được ghi và cha/mẹ đó có đúng 1 vợ/chồng → "Mẹ"/"Con" kèm cờ phỏng đoán (giống `spouseOfAncestor`, cho phép depth 1); nếu cha/mẹ có ≥2 vợ/chồng → kết quả "chưa xác định" (vd "Mẹ hoặc mẹ kế"), không khẳng định "Mẹ kế". Chỉ trả "Mẹ kế/Bố dượng" khi con đã có đủ cha mẹ ruột khác người này.
B2 ✔ **Con dâu gọi mẹ chồng là "Vợ của Bố"** (`terms.ts` `SPOUSE_OF_RELATIVE` thiếu 'Bố'/'Mẹ') → "Mẹ chồng"/"Bố chồng"/"Mẹ vợ"/"Bố vợ" theo giới.
B3 ✔ **Vợ/chồng của ông/cụ/kỵ bên nội-ngoại rơi về "Vợ của …"** (94 cặp trong dữ liệu thật: "Vợ của Cụ ông Chú", "Vợ của Ông họ", "Vợ của Kỵ Chú", "Vợ của Ông Bác/Chú") → trong `lookupInLaw`: tách tiền tố thế hệ (Ông/Bà/Cụ ông/Cụ bà/Kỵ), tra từ lõi (Chú→Thím, Bác→Bác gái theo quy ước hiện có, Cô→Dượng, Cậu→Mợ, Dì→Dượng), gắn lại tiền tố theo giới người dâu/rể; thêm 'Ông họ'↔'Bà họ'. Sau sửa: grep lại dump cặp, không còn "Vợ của"/"Chồng của" khi đã có từ chuẩn.
B4 **Thứ tự sinh: một bên birth_order=1, bên kia trống → coi là "không rõ"** (`blood.ts:24-29`) → người có thứ tự 1 là lớn nhất (trừ khi cả hai đều 1). Áp cho anh/chị/em và bác/chú.
B5 **Anh chị em cùng cha khác mẹ bị gọi "Anh chị em ruột"** (`blood.ts:234-254`) → thêm cờ/kind `halfSiblings` khi không cùng đủ cha mẹ (hiện "Anh/chị/em cùng cha khác mẹ"; nếu một bên thiếu mẹ thì "Anh/chị/em (chưa rõ mẹ)"). Kiểm tra lại nhánh "Chị em dâu/Anh em cột chèo" (`resolve.ts:279`).
B6 **Quan hệ trực hệ ghi "Tổ tiên chung: <chính người đó>"** (`kinshipText.ts:110-114`) → bỏ phần tổ tiên chung khi kind = direct.
B7 **Vợ/chồng của anh chị cả mất thứ bậc** (`terms.ts:278-285` "Chị dâu" thay vì "Chị Hai") → theo quy ước miền Trung: vợ anh Hai gọi "Chị Hai", chồng chị Ba gọi "Anh Ba" (thứ bậc theo người trong họ). Giữ nhất quán với Thím Ba/Dượng Ba.
B8 **Thứ tự > 19**: nhãn "Con thứ 20" nhưng gợi ý nhập trống (`householdRank.ts:77-90`) → gợi ý "→ con thứ %d".
B9 **Con một hiện "Thứ Hai (con đầu)"** (`householdRank.ts:60`) → nếu không có anh chị em (cùng cha hoặc cùng mẹ) thì hiện "Con một"; giữ "Thứ Hai (con đầu)" khi có ≥2 con.

### C. Ngày giỗ, ngày mất, mừng thọ
C1 ✔ **Thẻ thành viên ghi "Giỗ năm nay" cho ngày giỗ năm sau** (`context/MemberDetailContent.tsx:827`, `utils/memberTableFormat.ts` computeNextDeathAnniversary) → trả kèm năm âm được chọn; "Giỗ năm nay" chỉ khi trùng năm âm hiện tại, ngược lại "Giỗ sắp tới: {date}". Thực tế: Hà Quang Hồng, Lê Thị Bốn, Hà Vô Danh đều hiện ngày 2027 dưới "năm nay".
C2 **Sinh nhật người đã mất hiện tuổi như còn sống** (`utils/eventCardLabels.ts:94`) → người đã mất: không hiện "N tuổi" (hoặc "Thọ N tuổi" nếu có năm mất; dùng câu riêng qua i18n).
C3 ✔ **"Đã mất nhưng thiếu năm mất" dù có năm mất âm lịch** (`utils/dataChecks.ts:188`, thực tế Hà Văn Tiên) → điều kiện `death_year == null && death_lunar_year == null`. Rà các check tương tự trong `completeness.ts`.
C4 **Thống kê tuổi thọ bỏ người chỉ có năm mất âm** (`utils/familyStats.ts:12, 91`) → lấy thêm `death_lunar_*`, dùng `death_year ?? death_lunar_year`.
C5 **"Đã mất" không thống nhất**: trang Sự kiện chỉ dùng `is_deceased` (`utils/eventHelpers.ts:176, 197`), nơi khác dùng `isEffectivelyDeceased` → dùng chung một helper cho mọi nơi (Sự kiện, thẻ, completeness, mừng thọ TS).
C6 **PHP mừng thọ tính cả người có ngày mất nhưng chưa tick đã mất** (`Services/LongevityService.php:45`) → loại khi có bất kỳ trường `death_*`/`death_lunar_*`, khớp TS.
C7 **PHP mừng thọ không nhắc người sinh ngày 30 âm khi tháng đó thiếu** + tháng nhuận (`LongevityService.php:178`) → dùng `LunarCalendar::lunarAnniversaryInYear(...)` (có kẹp ngày + xử lý nhuận) rồi so với ngày dương mục tiêu, khớp TS.
C8 **Email tổng hợp ghi năm sinh dương kèm can chi năm âm** (`Services/ReminderService.php:618-625`, "Sinh năm 1957 (Bính Thân)") → in năm âm cùng can chi, hoặc "1957 (âm lịch Bính Thân 1956)".
C9 **Lưu nhanh ngày mất âm (không có năm âm) → giỗ hiện vào chính ngày mất, thẻ ghi "Giỗ thường" thay vì "Giỗ đầu"** (`eventHelpers.ts:247`, `memberTableFormat.ts:309-374`, `CompletenessPage.tsx handleSaveDeathDate`) → khi lưu nhanh có `death_year` thì tính và lưu luôn `death_lunar_year` (khi lưu mới); lớp hiển thị: thiếu năm âm nhưng có năm dương thì suy ra năm âm từ ngày dương nếu đủ ngày/tháng, nếu không thì không liệt kê giỗ trước/bằng năm mất.
C10 PHP `DeathAnniversaryService.php:144-145`: chỉ có ngày âm (không có dương) thì đổi ngày với `leap=false` → dùng cờ nhuận đã lưu (nếu schema có), nếu không có cờ thì ghi chú giới hạn trong log.

### D. Thông tin còn thiếu, trùng người, bảng
D1 **Tiêu đề nhóm "Chưa rõ mẹ / cha (con bà nào)"** (`utils/completeness.ts:146`) → "Chưa nối đủ cha / mẹ".
D2 **Quét trùng báo 2 "Vô danh" là trùng** (`utils/duplicatePeople.ts:91-107`) → bỏ qua tên giữ chỗ ("Vô danh", tên không rõ của GEDCOM) khi gom theo tên.
D3 **Ngưỡng "đời 13 trở xuống chưa rõ còn sống" là tuyệt đối** (`completeness.ts:200`) → tính tương đối theo `generation_start` (đời thứ 3 của sổ trở xuống), giữ cấu hình được.
D4 **% hoàn thiện làm tròn lên 100% khi còn mục thiếu** (`completeness.ts:592, 597`) → `Math.floor`; chi không có mục kiểm nào hiện "—".
D5 **Con nuôi** nối 1 cha/mẹ nuôi → không đưa câu "Chưa nối với mẹ — có thể là bà X" (chỉ áp cho con ruột).
D6 ✔ **Chữ "cụ" trong bảng không bao giờ hiện** (`utils/memberTableFormat.ts:52-53` so `gen <= 2` tuyệt đối, sổ bắt đầu đời 11) → so `gen - generationStart + 1 <= 2`.
D7 **Bảng đặt nhóm "Chưa rõ đời" lên đầu** (`MemberTableView.tsx:181-192`) → xếp cuối, khớp `sortPersonsByGeneration`.
D8 **Giới tính "khác"**: `QuickAddModal.tsx:335` "Mẹ của người con", `QuickEditModal.tsx:1618` "Con của bà:", `lineage/LineagePreviewTable.tsx:97,109` "Dâu" → dùng câu trung tính khi gender = other (`inLawOther`, "Cha/mẹ của người con", "Con của:").
D9 **Câu cứng không qua i18n** (`memberTableFormat.ts:254-262, 367` tên thứ, "nhuận"; `canChiHour.ts:46` "giờ {chi}") → đưa vào `messages.ts`.
D10 `context/MemberDetailContent.tsx:287-291` tự xếp con bằng `birth_order ?? 999` → dùng `compareBirth` như cây/phả ký.

### E. Kiểm tra (ghi output thật vào EXECUTION_LOG)
1. Unit test mới cho từng mục A–D (dữ liệu tổng hợp); `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint`, `yarn build` exit 0; `php -l` các file PHP đã sửa.
2. Chạy lại harness k/ c/ t/ trên dữ liệu thật, ghi trước/sau: số cặp "Vợ của/Chồng của" (trước 94), các cặp "Mẹ kế" của Quyên/Hường/Hạnh, nhãn thẻ giỗ 3 người, Hà Văn Tiên trong dataChecks, thứ tự vợ của Hà Văn Hợi trong danh sách, chữ "cụ" trong bảng.
3. PHP: test CLI cho LongevityService (ngày 30 âm, người có ngày mất chưa tick), ReminderService digest line, quickAdd parent + hôn nhân (bản ghi tạm, dọn về đúng baseline persons=84, relationships=131).
4. Ảnh chụp (1440 + 390) vào `.ai-workflow/design/gp14/`: quick card người có 2 vợ sau khi thêm vợ hai, trang thành viên mục dâu/rể, thẻ giỗ, hộp xưng hô Quyên↔Quân.
5. Không chạy "Nối mẹ hàng loạt" trên dữ liệu thật (người dùng tự làm qua UI).

Xong A → E: ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng, không commit.


### G. Việc nhỏ dời từ review GP-15
G1 `utils/printBook.ts` `buildFamilyGroups`: nhóm "Chưa rõ cha mẹ trong sách" đang gắn cho cả cụ tổ (đời đầu của sách) và trưởng chi khi in theo chi. Sửa: người thuộc đời nhỏ nhất trong sách → nhãn "Đời đầu trong sách"; khi in theo chi, người gốc chi → "Trưởng chi". Chỉ giữ "Chưa rõ cha mẹ trong sách" cho người ở đời sau mà không có cha mẹ trong phạm vi. Test cả 3 ca.
G2 PDF mẫu A/D/E khoảng 8,5 MB (B/C/F khoảng 1,5 MB): tìm nguyên nhân (nghi hoa văn trống đồng ở mỗi trang mở chương bị raster), giảm dưới 3 MB mà không đổi hình thức. Ghi số MB trước/sau.

## EXECUTION_LOG

## REVIEW_FEEDBACK

## FINAL_REPORT
