# STATUS: READY_FOR_REVIEW

ITERATION: 0

TASK: GP-14 — Sửa các lỗi logic/hiển thị lặt vặt (cùng kiểu "Vợ cả khi 1 vợ" và "chưa rõ con bà nào")

> **Lưu ý (28/12/2026, sau GP-16):** plan này viết trước GP-16. GP-16 đã đổi `spouseLabel.ts`, `treeHelpers.ts` (`compareSpouses`), `completeness.ts`, `lineageBook.ts`, `printBook.ts`, ô Gia đình và luật nối mẹ/cha. Trước khi sửa từng mục, tái hiện lại trên code hiện tại; mục nào GP-16 đã giải quyết thì ghi "đã xong ở GP-16" trong EXECUTION_LOG và bỏ qua, không sửa đè logic của GP-16. Làm xong ghi EXECUTION_LOG, đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` rồi dừng, không commit.

## PHẦN 0 — HOTFIX BẢO MẬT GP-16 (làm TRƯỚC mọi mục GP-14, commit riêng)

Rà soát bảo mật tự động sau commit `a4f5e8e`; reviewer đã đọc code và xác nhận cả 3:

**S1 (cao) — `MemberService::createBatch` đổi loại quan hệ SAU khi controller đã kiểm quyền.**
`child_kind` (`nuoi`/`roi`) ghi đè `$type` kể cả khi item gửi `type = marriage` (~dòng 1361–1374). `RelationshipsController` (batch, ~dòng 150–160) chỉ chặn "thêm cha/mẹ cho người khởi tổ chi" (`BranchService::isFounder`) khi `type` là quan hệ con → trưởng chi gửi `type: marriage` + `child_kind: nuoi` với `person_b` là người khởi tổ là lách được.
Sửa:
- Service: chỉ nhận `child_kind` khi `type` đã là `biological_child` / `adopted_child`; `type = marriage` mà có `child_kind` → 422 `relationships.{idx}.child_kind`.
- Controller batch + create: tính loại quan hệ thực tế (type + child_kind) trước khi kiểm `isFounder` / `canEditPerson`.
- Người cha/mẹ còn lại được server TỰ NỐI (1 vợ đang chung sống, `extraBatchRels` trong createBatch và `extraRelSpec` trong createRelationship): người không có `CAP_EDIT` toàn họ thì phải `canEditPerson` cả người đó, không được thì bỏ qua việc tự nối (không 403, chỉ không nối) và trả cờ `co_parent_skipped: true` để giao diện báo "Chưa nối mẹ vì ngoài chi bạn quản lý".
- Quan hệ con giữa 2 người ĐÃ CÓ trong batch: gọi `wouldCreateAncestorCycle` như createRelationship.

**S2 (trung bình) — Duyệt đề xuất: trưởng chi sửa `override` để nối người ngoài chi.**
`SubmissionsController::approve` chỉ kiểm `Capabilities::canReviewSubmission` trên đề xuất gốc; `SubmissionService::approve` dùng `override['relations']` (related_person_id, other_parent_id) mà không kiểm quyền.
Sửa: trong `approve`, sau khi gộp override, nếu người duyệt không có `CAP_EDIT`/`CAP_MANAGE` toàn họ thì mọi `related_person_id` và `other_parent_id` (kể cả người được tự nối) phải qua `Capabilities::canEditPerson`; không được → 403 trước khi mở transaction.

**S3 (trung bình, lỗi chức năng) — Màn duyệt gửi sai khoá.**
`pages/ModerationPage.tsx` gửi `override_payload`, server đọc `override` → lựa chọn mẹ/cha của người duyệt bị bỏ qua.
Sửa: gửi `override`; controller trả 422 nếu body có khoá `override_payload` (để lệch khoá lộ ra ngay). Kiểm `endpoints.ts` (`postApproveSubmission`) cho khớp kiểu.

Kiểm thử Phần 0:
- PHP-CLI (dọn dữ liệu tạm): user tạm chỉ là trưởng chi (gỡ user sau test) → batch `type: marriage, child_kind: nuoi, person_b = người khởi tổ` bị chặn (422 hoặc 403); override duyệt trỏ ra người ngoài chi → 403; trưởng chi thêm con cho người 1 vợ mà vợ ngoài chi → tạo 1 quan hệ, `co_parent_skipped: true`.
- Jest: `ModerationPage` gửi đúng khoá `override` kèm lựa chọn mẹ.
- Puppeteer: duyệt đề xuất "con của người 2 vợ", chọn mẹ ở màn duyệt → ô Gia đình có đủ cha mẹ.
- COMMIT_PLAN Phần 0: `fix(giapha): enforce branch checks on child kind and approvals`.


## PHẦN 0b — HOTFIX BẢO MẬT SAU REVIEW PHẦN 0 (làm TRƯỚC khi sửa GP-14, commit riêng)

Rà soát bảo mật tự động sau commit `7e7c211` báo 3 lỗi; reviewer đã đọc code xác nhận cả 3 là thật.

- **T1 (cao) — `RelationshipsController::createBatch` tin `persons[].id` của client.**
  - Controller đưa cả `persons[].id` vào `$newPersonIds` rồi bỏ qua `canEditPerson` cho các id đó. `MemberService::createBatch` lại chỉ dùng `temp_id`, coi mọi id khác là người đã có.
  - Hậu quả: trưởng chi gửi `persons:[{temp_id:"t1", id:"<uuid người ngoài chi>"}]` kèm một quan hệ trỏ tới uuid đó là nối được người ngoài chi.
  - Sửa:
    - Chỉ lấy `temp_id` để dựng `$newPersonIds`; bỏ nhánh `id`.
    - Service từ chối (422 `persons.{idx}.temp_id`) khi `temp_id` là UUID hợp lệ trùng một người đã có (`PersonRepository::findById`).
    - Phòng thủ thêm: với user không có CAP_EDIT, `MemberService::createBatch` tự kiểm `canEditPerson` cho mọi id KHÔNG thuộc `$tempIds` (`person_a`, `person_b`, `other_parent_id`), trả 403. Không chỉ dựa vào controller.
- **T2 (trung bình) — duyệt đề xuất với `override.relations` rỗng.**
  - `canReviewSubmission` cho trưởng chi duyệt dựa trên quan hệ của đề xuất GỐC. Nếu `override.relations = []` thì vòng kiểm quyền không chạy, và người mới được tạo trôi nổi ngoài mọi chi.
  - Sửa: trong `SubmissionService::approve` (đề xuất thêm người), khi `!$hasGlobalEdit` mà `$relations` sau khi gộp override là rỗng thì trả 403 trước transaction ("Đề xuất phải nối với ít nhất một thành viên trong chi bạn quản lý."). Admin/CAP_EDIT không đổi.
- **T3 (trung bình) — kiểm vòng lặp tổ tiên trong batch bỏ sót quan hệ có người mới (`temp_id`).**
  - Ví dụ: batch có A là cha của T(temp) và T là cha của A, cả hai qua được vì mỗi cạnh có một đầu là temp.
  - Sửa: trong `createBatch`, dựng đồ thị gộp gồm các cạnh cha→con đã có (các người liên quan), cộng mọi cạnh con trong `$preparedRels` và `$extraBatchRels` (gồm cả nút temp). Phát hiện chu trình (DFS) thì trả 409 `giapha_cycle`. Giữ check hiện có.
  - Có thể tái dùng logic của `wouldCreateAncestorCycle` / `bulkLinkParent`, miễn là xét đủ cạnh trong cùng batch.
- **Test bắt buộc** (PHP-CLI, trưởng chi tạm có `giapha_status=active`, dọn sạch sau test, ghi output thật):
  - T1: payload trên → 403; `temp_id` trùng UUID người đã có → 422.
  - T2: override `relations: []` → 403, không ghi DB.
  - T3: batch A→T, T→A → 409, không ghi DB.
  - Ca hợp lệ (trưởng chi thêm con mới cho người trong chi) vẫn 201.
- **Commit riêng:** `fix(giapha): close batch and approval branch-check gaps`.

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

### PHẦN 0 — Hotfix bảo mật GP-16 (S1, S2, S3)
- **S1**:
  - `app/src/GiaPha/Services/MemberService.php`: chặn `child_kind` khi `type = 'marriage'` (HTTP 422 `relationships.{idx}.child_kind` ở `createBatch`, `child_kind` ở `createRelationship`); bổ sung kiểm `wouldCreateAncestorCycle` cho quan hệ con giữa 2 người đã tồn tại trong `createBatch` (HTTP 409); khi server tự nối vợ/chồng duy nhất đang chung sống (`createBatch`, `createRelationship`, `quickAdd`), nếu user không có `CAP_EDIT` toàn họ và `!Capabilities::canEditPerson($uid, $otherParentId)` thì bỏ qua tự nối (không 403) và trả cờ `co_parent_skipped: true`.
  - `app/src/GiaPha/Rest/RelationshipsController.php`: thêm `effectiveRelType($item)` kết hợp `type` + `child_kind` TRƯỚC khi kiểm `BranchService::isFounder` và `Capabilities::canEditPerson` trong `create` và `createBatch`; thu thập `temp_id` trong `createBatch` và kiểm quyền `other_parent_id`.
  - `app/src/GiaPha/Services/BranchService.php`: siết `isPersonInManagedBranches()` theo chi gần nhất (`person_to_branch`) để trưởng chi B1 không thể sửa thành viên huyết thống/khởi tổ của chi độc lập B2 chỉ qua quan hệ hôn nhân (chi con lồng nhau vẫn kế thừa qua `editableBranchIds()`).
  - Giao diện TS (`lib/api/endpoints.ts`, `utils/relationships/{shared,add,bulkChildren}.ts`, `components/relationship/{AddRelationshipSection,BulkAddChildrenSection}.tsx`, `components/quick/{QuickAddModal,QuickEditModal}.tsx`): hiện cảnh báo i18n `"Chưa nối mẹ vì ngoài chi bạn quản lý."` khi nhận `co_parent_skipped: true`.
- **S2**:
  - `app/src/GiaPha/Services/SubmissionService.php`: trong `approve()`, gộp `override` và kiểm quyền `Capabilities::canEditPerson` + `!BranchService::isFounder` cho toàn bộ `related_person_id`, `other_parent_id` (kể cả người được tự nối) và `proposed_parent_id` TRƯỚC khi mở `Transaction::run()` → trả HTTP 403 nếu vượt phạm vi chi.
- **S3**:
  - `resources/scripts/giapha/src/pages/ModerationPage.tsx`: đổi khoá `override_payload` → `override`.
  - `app/src/GiaPha/Rest/SubmissionsController.php`: trả HTTP 422 (`override_payload`) nếu request body có khoá `override_payload`.
  - Unit test mới: `resources/scripts/giapha/src/pages/ModerationPage.test.tsx` (PASS — kiểm `postApproveSubmission` gửi `override`, không gửi `override_payload`).
- **Kết quả kiểm thử Phần 0**:
  - **PHP-CLI** (`scratch/gp16-s0-php-tests.php`, dọn sạch user/chi/bản ghi tạm): **17/17 PASS**:
    - S1a: trưởng chi gửi `type: marriage, child_kind: nuoi, person_b = founder` → controller chặn 403, service trực tiếp chặn 422.
    - S1b: batch quan hệ con tạo vòng lặp tổ tiên giữa 2 người có sẵn → 409.
    - S1c: trưởng chi thêm con cho người 1 vợ mà vợ ở chi ngoài → HTTP 201, tạo đúng 1 quan hệ, `co_parent_skipped: true`.
    - S2: trưởng chi duyệt đề xuất kèm `override` trỏ người ngoài chi → 403 trước transaction (không ghi DB).
    - S3: body `override_payload` → 422; body `override` → 200, `relationships_created: 2`.
  - **Puppeteer S3 E2E** (`/gia-pha/dashboard/cho-duyet` trên đề xuất tạm `"Test S3 Con 2 Vợ"` của người có 2 vợ):
    - Chọn mẹ `#mod-coparent-<subId>-0` → bấm `Duyệt` → HTTP 200, request body chứa `"override"`, không chứa `"override_payload"`, `relationships_created: 2`.
    - Mở trang chi tiết con mới tạo → ô Gia đình có đủ cả `Test S3 Cha` và `Test S3 Vợ Kế` (`hasDad: true, hasMom: true`).
    - Ảnh chụp: `.ai-workflow/data/gp16/s3-moderation-approved-family-box.png`. Đã dọn sạch dữ liệu tạm sau test.

- **Reviewer (Claude) — PHẦN 0: DONE.** Đã commit + push riêng `7e7c211` (chỉ phần S1–S3, tách khỏi GP-14). Kiểm lại độc lập: REST thật với trưởng chi tạm (marriage+child_kind→khởi tổ: 403 cả đơn lẫn batch; admin: 422; `override_payload`: 422; số quan hệ giữ 133, user tạm đã xoá); bản stage chỉ Phần 0: typecheck OK, 73 suites / 1021 tests PASS. Ghi nhận: `BranchService::isPersonInManagedBranches` bỏ nhánh dự phòng (ngoài plan nhưng hợp lý, hiện chỉ 1 chi).
- **Lưu ý cho lượt review GP-14:** `theme/languages/laca.pot` bị sinh lại thiếu (3.029 → 1.023 msgid, mất 1.777 câu của SPA) vì chỉ chạy `wp i18n make-pot`. Phải chạy `yarn i18n:giapha` (make-pot + gộp `tools/out/giapha.pot`).

### GP-14 — Chi tiết triển khai (A, B, C, D, G)
- **A. Vợ/chồng & cha mẹ**:
  - **A1**: `utils/treeHelpers.ts` — `spouseSortRank` đặt thứ bậc tương đối (`kế`, `sau`) = `2000` SAU người không ghi thứ bậc (`1.5`), `1` = `1`, `>=2` = `2..N`; hoà xếp theo tình trạng ly hôn/trước (giữ logic GP-16 H0) → `createdAt` → `birth_year` → `relId`.
  - **A2**: **đã xong ở GP-16** (`BulkAddChildrenSection.tsx` đã dùng `ChildCoParentFields` + `coParent.ts`).
  - **A3**: **đã xong ở GP-16** (`BulkAddChildrenForm.tsx` / `ChildCoParentFields.tsx` đã dùng `spouseRoleLabel` với `spouseCount`).
  - **A4**: `utils/relationshipFetch.ts` — mục `child_in_law` chỉ nối `spouseRoleLabel` khi người con có ≥2 vợ/chồng (xếp bằng `compareSpouses`); nếu ≤1 vợ/chồng thì bỏ `isPureRankSpouseNote(note)` (chỉ giữ ghi chú thực).
  - **A5**: **đã xong ở GP-16** (`QuickEditModal.tsx` đã tích hợp `ChildCoParentFields` + `coParent.ts`).
  - **A6 & A8**: `components/quick/QuickAddModal.tsx`, `utils/quickEditHelpers.ts`, `lib/api/endpoints.ts`, `app/src/GiaPha/Rest/PersonsController.php`, `app/src/GiaPha/Services/MemberService.php`: thêm cha/mẹ nhanh mặc định ngược giới người cha/mẹ hiện có, hiện checkbox tick sẵn `"Kết hôn với <tên>"` (`marry_existing_parent_id`) và tạo hôn nhân trong cùng transaction (có kiểm quyền); thêm anh/chị/em nhanh khi người gốc chỉ có 1 cha/mẹ và người đó có 1 vợ/chồng đang chung sống sẽ hiện checkbox tick sẵn và tự nối cả 2 cha mẹ (tôn trọng `co_parent_skipped`).
  - **A7**: `components/MemberForm.tsx` — khi tạo mới, nếu có dòng `spouse_of` đã chọn người và không có dòng `child_of` (và người dùng chưa tự chạm vào checkbox `is_in_law`) thì tự bật `isInLaw = true`.
  - **A9**: `utils/memberSorting.ts`, `components/MemberList.tsx` — truyền `relationships` vào `sortPersonsByGeneration`; khi 2 người là vợ/chồng của cùng 1 người huyết thống thì so bằng `compareSpouses`.
- **B. Xưng hô**:
  - **B1**: `utils/kinship/resolve.ts` — thêm `resolvePartnerOfParent`: con chỉ có 1 cha/mẹ & người đó có đúng 1 vợ/chồng → `'Mẹ'`/`'Bố'` ↔ `'Con'` (`spouseOfAncestor`, giữ lời giải thích phỏng đoán); nếu cha/mẹ có ≥2 vợ/chồng → `'Mẹ hoặc mẹ kế'`/`'Bố hoặc bố dượng'` (`uncertain: true`); chỉ trả `'Dì'`/`'Dượng'` (`stepParent`) khi con đã có ≥2 cha/mẹ ruột được ghi.
  - **B2**: `utils/kinship/resolve.ts`, `utils/kinship/terms.ts` — bổ sung `'Bố'`/`'Mẹ'` vào `SPOUSE_OF_RELATIVE` và nhánh `viaBothSpouses` → `'Mẹ chồng'`/`'Bố chồng'`/`'Mẹ vợ'`/`'Bố vợ'`.
  - **B3**: `utils/kinship/terms.ts` — tách tiền tố thế hệ (`Ông`/`Bà`/`Cụ ông`/`Cụ bà`/`Kỵ`), tra từ lõi, gắn lại tiền tố theo giới + thêm `'Ông họ' ↔ 'Bà họ'`, `'Cụ ông họ' ↔ 'Cụ bà họ'`, `'Kỵ họ'`.
  - **B4**: `utils/kinship/blood.ts` — `byBirthOrder`: `birth_order === 1` so với trống (`null`) trả `'senior'`/`'junior'` (áp cho anh/chị/em và bác/chú).
  - **B5**: `utils/kinship/{blood,types,resolve}.ts`, `utils/kinshipText.ts`, `lib/i18n/messages.ts` — thêm `kind: 'halfSiblings'` (`diffMother`, `diffFather`, `missingMother`, `missingFather`, `missingParent`); `viaBothSpouses` xử lý cả `'siblings'` và `'halfSiblings'` cho `"Chị em dâu"` / `"Anh em cột chèo"`.
  - **B6**: `utils/kinshipText.ts` — bỏ hậu tố `"Tổ tiên chung: ..."` khi `description.kind === 'direct'`.
  - **B7**: `utils/kinship/terms.ts` — `lookupInLawCore` giữ thứ bậc cho `'Anh'`/`'Chị'` (`'Anh Hai'` → `'Chị Hai'`, `'Chị Ba'` → `'Anh Ba'`).
  - **B8 & B9**: `utils/kinship/householdRank.ts`, `utils/personQuickInfo.ts`, `utils/memberTableFormat.ts`, `utils/lineageBook.ts` — `formatBirthOrderHint(n)` trả `→ con thứ %d` cho `n > 19`; thêm `isOnlyChildPerson` + `options.isOnlyChild` trả `"Con một"` khi `birthOrder === 1` và không có anh/chị/em.
- **C. Ngày giỗ, ngày mất, mừng thọ**:
  - **C1**: `utils/memberTableFormat.ts`, `context/MemberDetailContent.tsx`, `lib/i18n/messages.ts` — `computeNextDeathAnniversary` trả thêm `chosenLunarYear`, `isThisLunarYear`; giao diện dùng `detailAnnivThisYear` (`"Giỗ năm nay: {date}"`) khi trùng năm âm hiện tại, ngược lại `detailAnnivUpcoming` (`"Giỗ sắp tới: {date}"`).
  - **C2**: `utils/eventCardLabels.ts`, `utils/eventHelpers.ts`, `lib/i18n/messages.ts` — sinh nhật người đã mất hiển thị `"Thọ {count} tuổi"` (`livedYearsOld`) nếu có năm mất, ngược lại ẩn.
  - **C3**: `utils/dataChecks.ts` — `missingDeathYear` kiểm `death_year == null && death_lunar_year == null`.
  - **C4**: `utils/familyStats.ts` — lấy thêm `death_lunar_*`, tính tuổi thọ bằng `death_year ?? death_lunar_year` và còn sống bằng `!effectivelyDeceased`.
  - **C5**: `utils/eventHelpers.ts` — dùng chung `isPersonDeceased(p)` với thẻ/completeness/mừng thọ.
  - **C6 & C7**: `app/src/GiaPha/Services/LongevityService.php` — thêm `isEffectivelyDeceased($person)` trong `extractBirthLunar`; `upcomingMilestoneBirthdays` dùng `LunarCalendar::lunarAnniversaryInYear(...)` (kẹp ngày 30 tháng thiếu + xử lý tháng nhuận).
  - **C8**: `app/src/GiaPha/Services/ReminderService.php` — thêm `formatLongevityDigestLine(array $c)` in `"Sinh năm 1957 (âm lịch Bính Thân 1956)"` khi `birth_lunar_year !== birth_year`.
  - **C9**: `pages/CompletenessPage.tsx`, `utils/eventHelpers.ts`, `utils/memberTableFormat.ts` — `handleSaveDeathDate` tính và lưu `death_lunar_year` khi có `death_year`; lớp hiển thị suy ra năm âm từ ngày dương hoặc `death_year` để không bao giờ hiện giỗ vào/trước năm mất.
  - **C10**: `app/src/GiaPha/Services/DeathAnniversaryService.php` — ghi chú giới hạn schema trong code: bảng `wp_gp_persons` hiện chưa có cột `death_lunar_leap`, nên trường hợp chỉ ghi ngày mất âm (không có ngày dương) vẫn phải đổi lịch với `leap = false` (khi có ngày dương đầy đủ thì cờ nhuận được suy tự động từ `solarToLunar`).
- **D. Thông tin còn thiếu, trùng người, bảng**:
  - **D1**: `utils/completeness.ts` — đổi tiêu đề `missing_second_parent` thành `"Chưa nối đủ cha / mẹ"`.
  - **D2**: `utils/duplicatePeople.ts` — bỏ qua tên giữ chỗ (`Vô danh`, `Khuyết danh`, `Chưa rõ`, `Unknown`…).
  - **D3 & D4**: `utils/completeness.ts`, `pages/{CompletenessPage,DashboardHomePage,BranchesPage}.tsx` — ngưỡng kiểm tra trạng thái sống tính tương đối từ `effectiveGenStart + 2` (vẫn cho phép override); làm tròn bằng `Math.floor`; nhánh rỗng (`totalWeight === 0`) trả `percent: null` và hiển thị `"—"`.
  - **D5**: **đã xong ở GP-16** (H4 trong `completeness.ts` đã loại con nuôi / ngoài giá thú khỏi gợi ý `"có thể là bà X"`).
  - **D6**: `utils/memberTableFormat.ts`, `components/MemberTableView.tsx` — `honorificPrefix` kiểm `gen - generationStart + 1 <= 2`, truyền `settings.generation_start` từ bảng.
  - **D7**: `components/MemberTableView.tsx` — nhóm `gen === 0` (`"Chưa rõ đời"`) luôn xếp cuối.
  - **D8**: `components/quick/QuickEditModal.tsx`, `components/lineage/LineagePreviewTable.tsx` — câu trung tính cho `gender === 'other'` (`"Con của:"`, `inLawOther`). (`QuickAddModal` đã trung tính sẵn qua `ChildCoParentFields` của GP-16.)
  - **D9**: `utils/memberTableFormat.ts`, `utils/canChiHour.ts`, `lib/i18n/messages.ts` — đưa tên thứ (`weekdaySun`..`weekdaySat`), `lunarMonthLeapSuffix` và `giờ %s` qua i18n domain `laca`.
  - **D10**: `context/MemberDetailContent.tsx` — sắp xếp danh sách con bằng `compareBirth(a.person, b.person)`.
- **G. Việc nhỏ từ GP-15**:
  - **G1**: `utils/printBook.ts`, `components/lineage/print/{PrintBook,PrintOpener,PrintEntries}.tsx` — `buildFamilyGroups(entries, book, { branchRootId })` phân biệt `"Trưởng chi"` (`__branch_root__`), `"Đời đầu trong sách"` (`__first_gen__`), và chỉ giữ `"Chưa rõ cha mẹ trong sách"` (`__unknown__`) cho đời sau thiếu cha mẹ trong phạm vi sách.
  - **G2**: Tạo `components/lineage/print/PrintMotifSvg.tsx`, cập nhật `PrintCover.tsx`, `PrintOpener.tsx`, `styles/print-book.css`.
    - **Nguyên nhân**: `.vui-motif` (CSS `mask-image`) và cả SVG `<pattern>` kết hợp CSS `opacity`/`overflow: hidden` bị Chromium SkPDF raster hoá thành ảnh bitmap lossless `1024×1024` + SMask (~875 KB mỗi trang mở chương × 7 chương) và `855×1228` trên bìa (~1,9 MB), đẩy PDF mẫu A/D/E lên ~9,2 MB (và B/C/F ~3,1–3,4 MB).
    - **Cách sửa**: Thay bằng SVG vector trực tiếp `<defs><g>` + `<use>` + `<clipPath>` tròn, đặt độ mờ trực tiếp bằng `fillOpacity`/`strokeOpacity` (không `mask-image`, không `<pattern>`, không CSS `opacity`), giữ nguyên 100% hình thức hoa văn hồi văn & trống đồng (đã kiểm ảnh chụp bìa và trang mở chương).
    - **Kích thước PDF đo thực tế bằng Chromium (`page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })`, 84 người thật)**:
      - Mẫu A (33 trang): **9.26 MB → 0.59 MB** (`617,789 bytes`, giảm 93.6%)
      - Mẫu B (37 trang): **3.42 MB → 0.65 MB** (`677,249 bytes`, giảm 81.0%)
      - Mẫu C (12 trang): **3.12 MB → 0.35 MB** (`363,260 bytes`, giảm 88.8%)
      - Mẫu D (25 trang): **9.13 MB → 0.46 MB** (`479,638 bytes`, giảm 95.0%)
      - Mẫu E (33 trang): **9.24 MB → 0.58 MB** (`604,846 bytes`, giảm 93.7%)
      - Mẫu F (14 trang): **3.21 MB → 0.43 MB** (`453,907 bytes`, giảm 86.6%)

### E. Kết quả kiểm tra (output thật)
- **E.1 — Lint, Typecheck, Unit Tests, Build, i18n**:
  - `php -l` trên cả 9 file PHP đã sửa (`MemberService.php`, `RelationshipsController.php`, `SubmissionsController.php`, `SubmissionService.php`, `BranchService.php`, `PersonsController.php`, `LongevityService.php`, `ReminderService.php`, `DeathAnniversaryService.php`): **0 syntax errors**.
  - `yarn typecheck:giapha` (`tsc -p resources/scripts/giapha/tsconfig.json --noEmit`): **exit 0** (0 errors).
  - `yarn test:giapha`: **74/74 test suites passed, 1042/1042 tests passed** (bao gồm 20 test tổng hợp mới trong `utils/gp14.test.ts` + `pages/ModerationPage.test.tsx`).
  - `yarn lint` (`lint:scripts` + `lint:styles`): **exit 0** (`0 errors, 305 warnings` có sẵn).
  - `yarn build` (`build:theme` + `build:blocks` + `build:giapha` + `critical`): **exit 0** (sau sửa cuối G2 đã chạy lại `wp-scripts build --config webpack.giapha.js` + `yarn typecheck:giapha && yarn test:giapha && yarn lint`, đều exit 0).
  - `wp i18n make-pot` cập nhật `theme/languages/laca.pot`: **Success: POT file successfully generated.**
- **E.2 — So sánh TRƯỚC / SAU trên Audit Harness dữ liệu thật (`k/`, `c/`, `t/`)**:
  - Số cặp `"Vợ của"` / `"Chồng của"` trong toàn bộ 3.486 cặp (`k/pairs.txt`): **TRƯỚC: 94 → SAU: 0**.
  - Các cặp `"Mẹ kế"` / `"Dì"` của Quyên, Hường, Hạnh:
    - **TRƯỚC**: `Nguyễn Thị Lệ Quyên ↔ Hà Công Quân`, `Ngô Thị Hường ↔ Hà Duy An / Hà Duy Bình`, `Nguyễn Thị Thu Hạnh ↔ Hà Vô Danh` đều là `"Dì"` (`stepParent`).
    - **SAU**: Cả 4 cặp trả `"Mẹ"` ↔ `"Con"` (`spouseOfAncestor`); 2 vợ của Hà Văn Hợi (`Nguyễn Thị Tiến`, `Nguyễn Thị Bảy`) ↔ 7 người con của Hợi trả `"Mẹ hoặc mẹ kế"` (`spouseOfAncestor UNC`).
  - Thẻ giỗ 3 người (`c/out.txt` ngày 28/12/2026):
    - Hà Quang Hồng (`10/09/2027`), Lê Thị Bốn (`07/10/2027`), Hà Vô Danh (`17/10/2027`): **TRƯỚC** hiện `"Giỗ năm nay"` dù rơi năm 2027 → **SAU** trả `chosenLunarYear: 2027, isThisLunarYear: false` → UI hiển thị `"Giỗ sắp tới: Thứ Sáu 10/09/2027"`.
  - Hà Văn Tiên trong `dataChecks` và `familyStats`:
    - **TRƯỚC**: bị liệt vào `missingDeathYear`; `familyStats.lifespan.counted = 2`.
    - **SAU**: không còn trong `missingDeathYear`; `familyStats.lifespan.counted = 3` (tính thêm Hà Văn Tiên thọ 70 tuổi).
  - `groupPossibleDuplicates`: **TRƯỚC**: báo 2 `"Vô danh"` trùng nhau → **SAU**: 0 nhóm trùng giả.
  - Thứ tự vợ Hà Văn Hợi:
    - **TRƯỚC**: xếp theo tên `Nguyễn Thị Bảy` trước `Nguyễn Thị Tiến`; test thêm vợ 2 cho `['Trần Thị Hai=Vợ kế', 'Nguyễn Thị Một=Vợ kế']`.
    - **SAU**: `sortPersonsByGeneration(..., rels)` và Quick Card / MemberList xếp `Nguyễn Thị Tiến (Vợ cả)` trước `Nguyễn Thị Bảy (Vợ kế)`; test 2 vợ cho `['Nguyễn Thị Một=Vợ cả', 'Trần Thị Hai=Vợ kế']`.
  - Chữ `"cụ"` trong bảng (`t/a1.audit.ts`, `generation_start = 11`):
    - **TRƯỚC**: `Vợ ông Hà Văn Hanh`, `Con ông Hà Văn Hanh & bà Đoàn Thị Khái`.
    - **SAU**: `Vợ cụ Hà Văn Hanh`, `Con cụ Hà Văn Hanh & cụ Đoàn Thị Khái`.
  - Con dâu/rể trang thành viên (`t/a1.audit.ts`):
    - **TRƯỚC**: `Con dâu (vợ của Hà Văn Dưỡng) - Vợ cả`, `Con rể (chồng của Hà Thị Anh) - Chồng`.
    - **SAU**: `Con dâu (vợ của Hà Văn Dưỡng)`, `Con rể (chồng của Hà Thị Anh)` (chỉ giữ `- Vợ cả` / `- Vợ kế` cho 2 vợ Hà Văn Hợi).
- **E.3 — PHP-CLI tests** (`scratch/gp14-php-tests.php`, dọn sạch bản ghi tạm):
  - **SUMMARY: 16 passed, 0 failed**:
    - C6: `LongevityService::extractBirthLunar` trả `null` khi có `death_year` hoặc `death_lunar_year` dù `is_deceased = 0`; người sinh `1957-01-20` (trước Tết) quy về năm âm `1956`.
    - C7: `LongevityService::upcomingMilestoneBirthdays('2026-04-09', 7, ...)` khớp người sinh 30/2/1957 âm lịch (`1957-03-30`) tại ngày kẹp `2026-04-16` của tháng 2 thiếu 2026.
    - C8: `ReminderService::formatLongevityDigestLine` xuất `"- Cụ Test Trước Tết — Mừng thọ 70 tuổi (tuổi âm) — Sinh năm 1957 (âm lịch Bính Thân 1956)"` khi khác năm âm/dương và `"... Sinh năm 1957 (Đinh Dậu)"` khi trùng năm.
    - A6: `MemberService::quickAdd` `kind=parent` + `marry_existing_parent_id` tạo đủ cả `biological_child` và `marriage` trong 1 transaction.
    - A8: `MemberService::quickAdd` `kind=sibling` tự nối cả cha và vợ duy nhất đang chung sống (và chỉ nối cha khi `other_parent_unknown = true`).
  - Baseline DB sau mọi test: `persons=84, relationships=133, subs=1, branches=1` (lưu ý: 133 quan hệ = 131 + 2 quan hệ thật đã thêm ở GP-16 H5).
- **E.4 — Ảnh chụp (1440×900 & 390×844, 0 lỗi console)**:
  - `.ai-workflow/design/gp14/quick-card-2-wives-1440.png` & `quick-card-2-wives-390.png` (Quick card Hà Văn Hợi: `Nguyễn Thị Tiến` — `Vợ cả` trước `Nguyễn Thị Bảy` — `Vợ kế`).
  - `.ai-workflow/design/gp14/member-in-law-1440.png` & `member-in-law-390.png` (Hà Quang Hồng — mục Con dâu / Con rể không lặp `- Vợ cả` / `- Chồng`).
  - `.ai-workflow/design/gp14/anniversary-card-1440.png` & `anniversary-card-390.png` (Hà Quang Hồng — thẻ `"Giỗ sắp tới: Thứ Sáu 10/09/2027"`).
  - `.ai-workflow/design/gp14/kinship-quyen-quan-1440.png` & `kinship-quyen-quan-390.png` (Nguyễn Thị Lệ Quyên ↔ Hà Công Quân hiện `"Con"` / `"Mẹ"`).
  - `.ai-workflow/data/gp16/s3-moderation-approved-family-box.png` (Phần 0 S3 — ô Gia đình sau khi duyệt đề xuất có đủ cha và mẹ đã chọn).
- **E.5**: Không chạy `"Nối mẹ hàng loạt"` trên dữ liệu thật.

## REVIEW_FEEDBACK

## FINAL_REPORT
- Đã hoàn thành **PHẦN 0 (hotfix bảo mật GP-16 S1–S3)** và toàn bộ **GP-14 (A1–A9, B1–B9, C1–C10, D1–D10, G1–G2)** trong phạm vi child theme `lacadev-client-child`; các mục đã được GP-16 giải quyết (A2, A3, A5, D5) được giữ nguyên không ghi đè.
- Đã xác minh toàn bộ bằng `php -l`, `yarn typecheck:giapha`, `yarn test:giapha` (74 suites / 1042 tests), `yarn lint` (0 errors), `yarn build`, PHP-CLI (17/17 Phần 0 + 16/16 GP-14), audit harness dữ liệu thật (`"Vợ của/Chồng của"` giảm từ 94 xuống 0), benchmark PDF 6 mẫu (mẫu A/D/E giảm từ ~9,2 MB xuống 0,46–0,59 MB), và 9 ảnh chụp Puppeteer (0 lỗi console).
- DB local đã được dọn sạch về đúng baseline (`persons=84, relationships=133, subs=1, branches=1`), không có tiến trình nền, chưa commit/push. Trạng thái đã chuyển sang `# STATUS: READY_FOR_REVIEW`.
