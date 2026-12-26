# STATUS: READY_FOR_REVIEW

ITERATION: 0
TASK: GP-07 — Chuyển Trang chủ, Lịch giỗ chạp, Liên hệ sang block Gutenberg riêng của site (bucket `giaphahagia-blocks-site`)
CHILD: app/public/wp-content/themes/lacadev-client-child (gọi tắt `child/`)
PREV: GP-06 đã code xong nhưng CHƯA review — bản lưu ở `archive/GP-06-TASK_STATE.md`. Người dùng chọn viết GP-07 luôn; Claude sẽ review GP-06 cùng lúc với GP-07. Không sửa lại GP-06 nếu không cần cho GP-07; lỗi GP-06 thấy trong lúc làm thì ghi vào EXECUTION_LOG mục "Ghi nhận GP-06".

## YÊU CẦU (người dùng)

- "chuyển các trang sang dạng block gutenberg như các site khác (ví dụ: block-gutenberg/lixroastery-blocks-site) — hiện tại khó sửa trong editor". Ảnh chụp editor trang chủ: toàn ô "Mã rút gọn" `[giapha_gio_sap_toi]`, `[giapha_hoa_van]`, `[giapha_thong_ke]`, khối HTML cho nút.
- Đã chốt: **mỗi khu một block riêng** của site; phạm vi **Trang chủ + Lịch giỗ chạp + Liên hệ**. Các trang Giới thiệu, Nhà thờ họ, Tộc ước, Hướng dẫn giữ nguyên block lõi.
- **Giao diện ngoài trang KHÔNG đổi**: trang chủ sau khi chuyển phải trông y như bản GP-06 hiện tại (Trang chủ B). Đây là việc đổi cách lắp ráp, không phải thiết kế lại.

## HIỆN TRẠNG (Claude đã đọc)

- Trang chủ (page 121, `Demo/data/pages/trang-chu.html`): group/columns + 4 khối `wp:html` (nút) + 10 `wp:shortcode`. Các khu: hero chia đôi (chữ + nút | `[giapha_gio_sap_toi so="3"]`) → `[giapha_hoa_van loai="dai"]` → `[giapha_thong_ke]` → Cội nguồn + câu đối → "Các ngày lễ trọng" (3 thẻ, mỗi thẻ có `[giapha_hoa_van loai="sen"]`) → "Tin tức & hoạt động" + `[giapha_tin_moi so="3"]` → CTA (`[giapha_hoa_van loai="trong"]` + nút).
- Lịch giỗ chạp (page 125): đoạn văn + `[giapha_lich_gio]` + đoạn lưu ý.
- Liên hệ (page 128): template `page_templates/template-contact.php` (thẻ thông tin từ Laca Theme options + bản đồ + `[laca_contact_form]`), nội dung trang chỉ là 2 đoạn văn.
- Renderer có sẵn trong `app/src/GiaPha/Frontend/PublicShortcodes.php`: `renderUpcomingAnniversaries`, `renderStats`/`getStats`, `renderMotif`, `renderLatestNews`, `renderAnniversaryCalendar`; SVG trong `app/helpers/motifs.php`.
- Đăng ký block: parent `lacadev_child_register_synced_blocks()` tự quét `block-gutenberg/<bucket>/<block>/` có `block.json`; có `render.php` thì làm `render_callback($attributes, $content)` (KHÔNG có `$block`). Build: `yarn build:blocks` (`resources/build/webpack.blocks.js` tự quét bucket). Category tự sinh từ `category.json` của bucket.
- `block-gutenberg/lixroastery-blocks-site/` trong site này chỉ còn thư mục `build/` (không có mã nguồn, không có block.json, không được đăng ký, git không track). **Không đụng, không xoá** — Claude sẽ báo người dùng tự xoá.
- Editor: parent chỉ `add_editor_style()` CSS của parent → font/token/nút `.btn-pill` của child KHÔNG có trong iframe editor.

## CURRENT_PLAN

Quy ước bắt buộc: `.agents/rules/*` (đặc biệt `04-gutenberg-blocks.md`), skill lacadev-theme mục 2.2–2.8, 2.10. Token lấy từ `child/resources/styles/theme/abstracts/_variables.scss` (đã có token GP-06), dùng `rem()`, `resFont()`, `maxWidth()/minWidth()`, biến font-weight. Text domain `laca`, msgid tiếng Việt.

### A. Bucket + nền chung cho editor

A1. Tạo `child/block-gutenberg/giaphahagia-blocks-site/category.json`: `{"title": "Gia phả họ Hà", "icon": "groups"}`.

A2. Style dùng chung cho editor — để block trong editor trông giống ngoài trang:
- Tạo `child/resources/styles/editor-child.scss`: `@font-face` Be Vietnam Pro + Quicksand (dùng đúng file trong `resources/fonts`), biến CSS token, và các class dùng chung mà block cần: `.btn-pill` (+ `--primary/--outline/--white`), `.gp-eyebrow`, `.gp-sec-title`. **Không chép lại** — tách các phần đó trong theme ra partial (vd `resources/styles/theme/components/_buttons.scss` đã có; thêm partial `_gp-common.scss` nếu `.gp-eyebrow`/`.gp-sec-title` đang nằm trong `_home.scss`) rồi `@use`/`@import` từ cả `child.scss` lẫn `editor-child.scss`.
- Thêm entry `'editor-child'` vào `resources/build/webpack/entry.js` (cạnh `'login-child'`).
- Enqueue trong `theme/setup/assets.php` qua hook `enqueue_block_assets`, chỉ khi `is_admin()` (vào được iframe editor; không tải ngoài frontend). Dùng helper lấy URL dist giống cách `child_enqueue_login_assets()` đang làm.

A3. Helper PHP dùng chung cho render.php: nếu cần, thêm `child/app/helpers/gp-blocks.php` (đọc maxWidth/contentAlign → chuỗi style `--mw-*`/`--align-margin-*`; nạp file theo cách các helper khác trong `app/helpers/` đang được nạp). Tái dùng `laca_mw_pc_value()` có sẵn trong `block-max-width.php` nếu hợp.

### B. Tách renderer cho block dùng

B1. Trong `PublicShortcodes.php`: giữ nguyên các shortcode (tương thích ngược — trang cũ, bài viết vẫn chạy). Mỗi `render*` nhận mảng tham số đã chuẩn hoá; block gọi thẳng các hàm này từ `render.php`, KHÔNG gọi `do_shortcode()`. Giữ nguyên cache transient, kiểm tra PublicAccess, giới hạn `so` 1–10.
B2. Nhãn mà block cho sửa (tiêu đề panel "Giỗ chạp sắp tới", chữ "Cả năm", nhãn số liệu, "Tất cả tin"...) thành tham số tuỳ chọn; trống thì rơi về `__()` như hiện tại.

### C. Các block (bucket `giaphahagia-blocks-site/`)

Mọi block: đủ 6 file `block.json`/`index.js`/`edit.js`/`save.js`/`render.php`/`style.scss`; `name` = `lacadev/<tên>`; `category` = category tự sinh của bucket; `textdomain` = `laca`; `supports.html=false`; outer `<section class="container-fluid ...">` + div `__maxwidth` (trừ block tràn viền ghi rõ). Inspector theo thứ tự cố định: **"Bố cục"** (`ResponsiveRangeControl` maxWidth 3 tier; mặc định **PC 100**, Tablet 100, Mobile 100 vì các khu trang chủ đang rộng hết container — khác mặc định 50 của LixRoastery, ghi lý do trong log) → **"Căn lề"** (`ResponsiveSelectControl` "Vị trí khung" 3 tier, mặc định center) → panel nội dung → **"Giao diện"** (nếu có) cuối cùng. Thuộc tính chữ đánh dấu `"translatable": true`. Hook React khai báo ở đầu component, trước mọi `return` sớm. Dùng `useInserterPreview` + `BlockPreviewMock` cho xem trước trong trình chèn.

Tên class markup: **giữ đúng class GP-06 hiện có** (`gp-home-hero`, `gp-ritual-card`, `gp-home-cta`...) để chuyển CSS gọn; CSS của khu nào thì **chuyển từ `_home.scss` / `_anniversary-calendar.scss` / `_contact.scss` sang `style.scss` của block đó** (một nguồn, editor và frontend dùng chung). Phần còn dùng chung giữ ở partial chung (A2). Không để CSS một khu nằm ở hai nơi.

| Block | Loại | Thuộc tính (mặc định = nội dung trang chủ hiện tại) | Editor | render.php |
|---|---|---|---|---|
| `gp-hero` | Hero chia đôi, có InnerBlocks cột phải | `eyebrow`, `title` (h1), `lead`, `primaryText`/`primaryUrl` ("Xem cây gia phả", `/gia-pha/`), `secondaryText`/`secondaryUrl` ("Lịch sử dòng họ", `/gioi-thieu/`), maxWidth PC mặc định 100 | `RichText` tại chỗ cho eyebrow/title/lead/chữ nút; URL trong inspector (`URLInput` hoặc `TextControl`); cột phải `InnerBlocks` với `allowedBlocks: ['lacadev/gp-upcoming']`, `template: [['lacadev/gp-upcoming']]`, `templateLock: 'all'` | In chữ (`wp_kses_post` cho RichText, `esc_url` cho URL) + `$content` cho cột phải; icon cây ở nút chính giữ như GP-06. `save.js` trả `<InnerBlocks.Content />` |
| `gp-upcoming` | Danh sách giỗ chạp sắp tới (động) | `count` 1–10 (3), `heading` ("Giỗ chạp sắp tới"), `moreText` ("Cả năm"), `moreUrl` (`/lich-gio-chap/`) | `ServerSideRender`; inspector chỉnh số mốc + nhãn | `renderUpcomingAnniversaries` (B1). Dùng được độc lập ngoài hero |
| `gp-motif-band` | Dải hoa văn chia khu (tràn viền) | `variant`: `dai` (mặc định) — chỉ giữ biến thể đang dùng | `ServerSideRender` | `renderMotif` / `laca_gp_band_svg`; `aria-hidden="true"`. Không panel Bố cục/Căn lề (tràn viền, ghi lý do trong block.json `description`) |
| `gp-stats` | 3 ô số liệu (số tự tính) | `items`: mảng 3 phần tử `{key, label, show}` với key là `members` / `generations` / `families` — nhãn mặc định như hiện tại | `ServerSideRender` + inspector sửa nhãn, bật/tắt từng ô | `getStats()` + nhãn; số luôn tính từ dữ liệu, không cho nhập tay |
| `gp-origin` | Cội nguồn + câu đối | `eyebrow`, `title`, `content` (RichText nhiều đoạn), `buttonText`/`buttonUrl`, `coupletLine1`, `coupletLine2`, `coupletCaption` | `RichText` tại chỗ cho tất cả chữ; URL ở inspector | In theo thuộc tính |
| `gp-rituals` | "Các ngày lễ trọng" | `eyebrow`?, `title`, `items`: mảng `{title, when, desc}` (3 mục hiện tại) | Tiêu đề + chữ trong thẻ sửa bằng `RichText` tại chỗ; panel "Danh sách lễ" thêm/xoá/sắp xếp mục, **mỗi mục thu gọn được** (skill lacadev-theme 2.5 — mục có ≥2 trường) ; icon sen in sẵn | Lặp `items`, sen qua `laca_gp_lotus_svg` |
| `gp-news` | Tin tức & hoạt động | `title`, `moreText`/`moreUrl` (`/tin-tuc/`), `count` 1–6 (3) | `ServerSideRender` + inspector | `renderLatestNews` |
| `gp-cta` | Kêu gọi cuối trang | `title`, `desc`, `buttonText`/`buttonUrl` (`/gia-pha/`), `showDrum` (true) | `RichText` tại chỗ cho tiêu đề, mô tả, chữ nút; trống đồng nền chỉ là trang trí: trong editor hiện bằng nền CSS đơn giản hoặc bỏ qua, không cần vẽ SVG | In theo thuộc tính + `laca_gp_drum_svg` |
| `gp-anniversary-calendar` | Lịch giỗ chạp cả năm | `showUndated` (true) — giữ đúng tham số shortcode `[giapha_lich_gio]` đang hỗ trợ | `ServerSideRender` | `renderAnniversaryCalendar`; vẫn đọc `?nam=` như hiện tại |
| `gp-contact` | Thông tin liên hệ + bản đồ + form | `infoTitle` ("Thông tin ban liên lạc"), `showMap` (true), `showForm` (true) | `ServerSideRender` | Chuyển phần thân `template-contact.php` (thẻ thông tin, bản đồ, form) vào đây; đọc Laca Theme options như cũ; bản đồ vẫn `wp_kses` với whitelist iframe hiện có; form qua `do_shortcode('[laca_contact_form]')` (shortcode của parent — được phép gọi). |

Ghi chú C:
- Nếu khi dựng thấy một ô trong bảng không hợp lý (vd `gp-cta`), chọn cách đơn giản nhất cho admin sửa được chữ, ghi lý do vào log; không tự thêm block/thuộc tính ngoài bảng.
- `ServerSideRender` import từ `@wordpress/server-side-render` (đã có sẵn trong `@wordpress/scripts`? — kiểm tra; nếu phải cài package thì **dừng, ghi vào log, không cài**).
- `template-contact.php`: **không xoá** (tương thích). Sau khi chuyển, trang Liên hệ dùng template mặc định + block `gp-contact`; template cũ có thể gọi lại chung hàm render (không lặp markup ở 2 nơi).

### D. Chuyển nội dung trang

D1. Trước khi ghi, lưu `post_content` hiện tại của page 121, 125, 128 ra `.ai-workflow/design/gp07/<slug>-cu.html` (ghi output `wc -c`).
D2. Viết nội dung mới bằng block markup (block động: comment tự đóng kèm attrs; hero có inner block), cập nhật **cả** `Demo/data/pages/trang-chu.html`, `lich-gio-chap.html`, `lien-he.html` lẫn post_content local (qua PHP-CLI `wp_update_post`, chỉ 3 trang này). Trang Liên hệ: bỏ chọn template cũ (`_wp_page_template` = `default`), giữ 2 đoạn văn giới thiệu bằng block lõi phía trên `gp-contact`. Trang Lịch giỗ: giữ 2 đoạn văn lõi, thay shortcode bằng `gp-anniversary-calendar`.
D3. Mở 3 trang trong editor: **không** còn ô "Mã rút gọn" / "HTML tuỳ chỉnh"; không có cảnh báo "Khối này chứa nội dung không mong muốn" / "Không hợp lệ".

### E. Kiểm tra (ghi output thật vào EXECUTION_LOG)

E1. `php -l` mọi file PHP mới/sửa; `yarn lint` 0 lỗi; `yarn build` (gồm build:blocks) thoát mã 0; `yarn typecheck:giapha` và `yarn test:giapha` vẫn pass (không đụng app nhưng chạy để chắc).
E2. Danh sách block đăng ký: in `WP_Block_Type_Registry` lọc `lacadev/gp-` → đủ 10 block, category "Gia phả họ Hà".
E3. Ảnh chụp frontend trang chủ 1440 & 390 **trước** (chụp trước khi sửa) và **sau**, đặt cạnh nhau trong `design/gp07/`; khác biệt phải ≈ 0 (nêu rõ chỗ lệch nếu có). Trang Lịch giỗ, Liên hệ: ảnh sau 1440 & 390. Không cuộn ngang ở 390.
E4. Ảnh chụp editor (đăng nhập admin `lacadev`) trang chủ: các khu hiện đúng hình như ngoài trang (font Quicksand/Be Vietnam Pro, nút pill), bấm vào tiêu đề sửa được tại chỗ; sidebar của 1 block có panel đúng thứ tự Bố cục → Căn lề → nội dung → Giao diện.
E5. Thử sửa: đổi tiêu đề hero + thêm 1 lễ trọng trong editor qua PHP-CLI/REST hoặc Puppeteer, lưu, xem frontend đổi đúng; rồi **trả lại nội dung D2** (ghi output).
E6. Shortcode cũ vẫn chạy: render `do_shortcode('[giapha_gio_sap_toi so="2"]')` ra HTML có 2 mốc.
E7. Không sửa parent, không cài/gỡ package, không xoá file, không commit, tắt server/watcher khi xong. Liệt kê file đã tạo/sửa.

## EXECUTION_LOG

### Ảnh chụp TRƯỚC khi sửa (baseline GP-06)
- Đã chụp trước khi chỉnh sửa bất kỳ file nào:
  - `.ai-workflow/design/gp07/trang-chu-truoc-1440.png` (840,840 bytes)
  - `.ai-workflow/design/gp07/trang-chu-truoc-390.png` (762,916 bytes)

### Phần A — Bucket + nền chung cho editor + helper PHP
- **A1:** Tạo `child/block-gutenberg/giaphahagia-blocks-site/category.json`: `{"title": "Gia phả họ Hà", "icon": "groups"}`.
- **A2:**
  - Tách phần dùng chung (`.gp-eyebrow`, `.gp-motif-lotus`, `.gp-sec-title`, `.gp-block__maxwidth`) ra `child/resources/styles/theme/components/_gp-common.scss`; `@use` chung từ cả `resources/styles/child.scss` lẫn `resources/styles/editor-child.scss` (không chép lặp).
  - Tạo `child/resources/styles/editor-child.scss` nạp `@font-face` Be Vietnam Pro + Quicksand (`_fonts.scss`), `.btn-pill*` (`_buttons.scss`), `_gp-common.scss`, và nền giấy `#fbf7ef` / màu chữ cho `.editor-styles-wrapper`.
  - Thêm entry `'editor-child': utils.srcStylesPath('editor-child.scss')` vào `child/resources/build/webpack/entry.js`.
  - Enqueue `dist/styles/editor-child.css` trong `child/theme/setup/assets.php` qua hook `enqueue_block_assets`, chỉ chạy khi `is_admin()` (vào được iframe editor, không tải ngoài frontend).
- **A3:** Tạo `child/app/helpers/gp-blocks.php` cung cấp `laca_gp_align_margin_css()`, `laca_gp_block_maxwidth_style()` (tái dùng `laca_mw_pc_value()` khi có), và `laca_gp_render_contact_body()` (renderer dùng chung cho cả block `gp-contact` lẫn `template-contact.php`); nạp tại `child/app/hooks.php`.

### Phần B — Tách renderer trong PublicShortcodes & template-contact
- **B1/B2:** Cập nhật `child/app/src/GiaPha/Frontend/PublicShortcodes.php`:
  - Giữ nguyên 6 shortcode cũ (`[giapha_thong_ke]`, `[giapha_link_dang_ky]`, `[giapha_lich_gio]`, `[giapha_gio_sap_toi]`, `[giapha_hoa_van]`, `[giapha_tin_moi]`), giữ nguyên transient cache, kiểm tra `PublicAccess`, giới hạn `so` 1–10.
  - Chuẩn hoá tham số mảng cho các hàm `renderStats` (`items` với `key/label/show`, số luôn tính từ `getStats()`, bổ sung `.gp-stats--cols-{n}`), `renderUpcomingAnniversaries` (`count`/`so`, `heading`, `moreText`, `moreUrl`), `renderMotif` (`variant`/`loai`, `size`/`co`), `renderLatestNews` (`count`/`so`), `renderAnniversaryCalendar` (`showUndated`). Nhãn để trống tự rơi về `__()` textdomain `laca`.
  - Enqueue style handle của block (`block-gp-*`) khi shortcode cũ chạy để đảm bảo tương thích ngược không cần giữ CSS trùng trong theme.
  - `child/theme/page_templates/template-contact.php`: giữ nguyên file (không xoá), gọi lại `laca_gp_render_contact_body()` và `wp_enqueue_style('block-gp-contact')`, bỏ trùng markup.

### Phần C — 10 block trong `block-gutenberg/giaphahagia-blocks-site/`
- Kiểm tra `@wordpress/server-side-render`: **không cần cài package** — `@wordpress/dependency-extraction-webpack-plugin` (đi kèm `@wordpress/scripts`) tự ánh xạ sang external `['wp', 'serverSideRender']` (handle `wp-server-side-render`).
- Helper JS dùng chung: `child/block-gutenberg/giaphahagia-blocks-site/gp-block-layout.js` (`GpLayoutPanels` cố định thứ tự **Bố cục** → **Căn lề**, `getGpMaxWidthStyle`).
- **Lý do mặc định `maxWidth` = 100 / 100 / 100 (khác 50 của LixRoastery):** toàn bộ các khu trên trang chủ Gia phả họ Hà (hero, thống kê, cội nguồn, lễ trọng, tin tức, CTA) và 2 trang Lịch giỗ chạp / Liên hệ đều trải rộng hết bề rộng container `1160px`; đặt mặc định 100 giúp giao diện khớp 100% bản GP-06 ngay khi chèn block mà không cần kéo lại thanh trượt.
- Tạo đủ 10 block × 6 file (`block.json`, `index.js`, `edit.js`, `save.js`, `render.php`, `style.scss`):
  1. `lacadev/gp-hero` (RichText tại chỗ + InnerBlocks cột phải khoá `['lacadev/gp-upcoming']`, `save.js` trả `<InnerBlocks.Content />`)
  2. `lacadev/gp-upcoming` (`ServerSideRender`, `count` 1–10, `heading`, `moreText`, `moreUrl`)
  3. `lacadev/gp-motif-band` (`ServerSideRender`, tràn viền `variant: "dai"`, không panel Bố cục/Căn lề — đã ghi lý do trong `description`)
  4. `lacadev/gp-stats` (`ServerSideRender`, 3 chỉ số tự tính `members`/`generations`/`families`, bật/tắt & sửa nhãn)
  5. `lacadev/gp-origin` (RichText tại chỗ cho eyebrow/title/content/buttonText/coupletLine1/coupletLine2/coupletCaption; `buttonUrl` ở inspector)
  6. `lacadev/gp-rituals` (RichText tại chỗ cho tiêu đề & các thẻ + panel "Danh sách lễ" thêm/xoá/đổi thứ tự, **mỗi mục thu gọn được**; hoa sen qua `laca_gp_lotus_svg`)
  7. `lacadev/gp-news` (`ServerSideRender`, `title`, `count` 1–6, `moreText`, `moreUrl`)
  8. `lacadev/gp-cta` (RichText tại chỗ + panel theo đúng thứ tự Bố cục → Căn lề → Liên kết nút bấm → Giao diện (`showDrum`); trong editor hiện nền CSS nhẹ thay SVG trống đồng, frontend in `laca_gp_drum_svg`)
  9. `lacadev/gp-anniversary-calendar` (`ServerSideRender`, `showUndated`, vẫn hỗ trợ `?nam=`)
  10. `lacadev/gp-contact` (`ServerSideRender`, `infoTitle`, `showMap`, `showForm`, gọi `laca_gp_render_contact_body()`)
- **Một nguồn CSS duy nhất:** đã chuyển toàn bộ CSS từng khu từ `resources/styles/theme/pages/_home.scss`, `components/_anniversary-calendar.scss`, `pages/_contact.scss` (phần thân) sang `style.scss` của từng block tương ứng; chỉnh `_common-blocks.scss` thành `.entry-content > section:not([class*="gp-"])` để mỗi block GP tự kiểm soát padding chính xác; bổ sung `.gp-prose:has(.gp-contact), .gp-prose:has(.gp-anniversary-calendar)` trong `_general.scss` để mở rộng container 1160px cho 2 trang mặc định nhưng giữ đoạn văn ở `72ch`.
- Đồng bộ `laca.pot` qua `node resources/scripts/giapha/tools/sync-i18n.mjs`.

### Phần D — Sao lưu và chuyển nội dung trang 121, 125, 128
- **D1 — Sao lưu `post_content` cũ (`wc -c`):**
```text
     826 /Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/design/gp07/lich-gio-chap-cu.html
     464 /Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/design/gp07/lien-he-cu.html
    8616 /Users/lacadev/Documents/wordpress/giaphahagia/.ai-workflow/design/gp07/trang-chu-cu.html
    9906 total
```
- **D2 — Cập nhật `Demo/data/pages/{trang-chu,lich-gio-chap,lien-he}.html`, `Demo/data/site.php` (bỏ template cũ ở `lien-he`) và cập nhật 3 trang local qua `wp_update_post`:**
```text
121 (trang-chu): updated (281 bytes), template=, blocks=[lacadev/gp-hero, lacadev/gp-motif-band, lacadev/gp-stats, lacadev/gp-origin, lacadev/gp-rituals, lacadev/gp-news, lacadev/gp-cta]
125 (lich-gio-chap): updated (808 bytes), template=, blocks=[core/paragraph, lacadev/gp-anniversary-calendar, core/paragraph]
128 (lien-he): updated (497 bytes), template=default, blocks=[core/paragraph, core/paragraph, lacadev/gp-contact]
```
- **D3 — Kiểm tra trong editor (admin `lacadev`):** cả 3 trang đều `shortcodes: []`, `invalid: []` (0 khối `core/shortcode`, 0 `core/html`, 0 cảnh báo "Khối này chứa nội dung không mong muốn" / "Không hợp lệ").

### Phần E — Kiểm tra (output thật)

#### E1 — PHP syntax, Lint, Build, Typecheck, Unit Tests
- `php -l` toàn bộ 16 file PHP mới/sửa (`gp-blocks.php`, `hooks.php`, `PublicShortcodes.php`, `assets.php`, `template-contact.php`, `Demo/data/site.php`, 10× `render.php`): `No syntax errors detected` (exit 0).
- `lint-js 'resources/scripts' 'block-gutenberg'`: `✖ 161 problems (0 errors, 161 warnings)` (exit 0; 0 lỗi và 0 cảnh báo trong `block-gutenberg/giaphahagia-blocks-site`).
- `stylelint 'resources/styles/**/*.{css,scss}' 'block-gutenberg/giaphahagia-blocks-site/**/*.scss'`: exit 0 (0 lỗi).
- Build đầy đủ:
  - `webpack --config resources/build/webpack.production.js && node resources/build/write-build-meta.js`: exit 0 (`styles/child.css 42.7 KiB`, `styles/editor-child.css 7.21 KiB`).
  - `wp-scripts build --config resources/build/webpack.blocks.js`: exit 0 (build đủ 10 block `giaphahagia-blocks-site/*/build/`).
  - `wp-scripts build --config resources/build/webpack.giapha.js`: exit 0.
  - `node resources/build/critical.js`: exit 0 (`critical-home.css 32.6 KB`, `critical-page.css 26.4 KB`, `critical-single.css 27.7 KB`).
- `tsc -p resources/scripts/giapha/tsconfig.json --noEmit`: exit 0.
- `wp-scripts test-unit-js --config resources/scripts/giapha/jest.config.js`:
```text
Test Suites: 57 passed, 57 total
Tests:       916 passed, 916 total
Snapshots:   0 total
Time:        9.176 s
```

#### E2 — `WP_Block_Type_Registry` lọc `lacadev/gp-`
```text
 1. lacadev/gp-anniversary-calendar    | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-anniversary-calendar | editor_script=block-gp-anniversary-calendar-editor
 2. lacadev/gp-contact                 | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-contact | editor_script=block-gp-contact-editor
 3. lacadev/gp-cta                     | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-cta | editor_script=block-gp-cta-editor
 4. lacadev/gp-hero                    | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-hero | editor_script=block-gp-hero-editor
 5. lacadev/gp-motif-band              | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-motif-band | editor_script=block-gp-motif-band-editor
 6. lacadev/gp-news                    | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-news | editor_script=block-gp-news-editor
 7. lacadev/gp-origin                  | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-origin | editor_script=block-gp-origin-editor
 8. lacadev/gp-rituals                 | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-rituals | editor_script=block-gp-rituals-editor
 9. lacadev/gp-stats                   | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-stats | editor_script=block-gp-stats-editor
10. lacadev/gp-upcoming                | cat=giaphahagia-blocks-site (Gia phả họ Hà (icon=groups)) | style=block-gp-upcoming | editor_script=block-gp-upcoming-editor
TOTAL lacadev/gp-* = 10
```

#### E3 — Frontend 1440 & 390 (trước vs sau)
- So sánh trực quan `trang-chu-truoc-1440.png` vs `trang-chu-sau-1440.png` và `trang-chu-truoc-390.png` vs `trang-chu-sau-390.png`: bố cục, màu sắc, font, khoảng cách, hoa văn trùng khớp ≈ 100%, không có độ lệch nhìn thấy được.
- Thông số Puppeteer (0 console error, 0 page error, 0 HTTP 4xx/5xx, 0 cuộn ngang ở 390px):
  - `/` (`trang-chu-sau-1440.png`, `trang-chu-sau-390.png`): desktop `1440/1440` (h=2537px), mobile `390/390` (h=4724px).
  - `/lich-gio-chap/` (`lich-gio-chap-sau-1440.png`, `lich-gio-chap-sau-390.png`): desktop `1440/1440` (h=5755px), mobile `390/390` (h=8564px).
  - `/lien-he/` (`lien-he-sau-1440.png`, `lien-he-sau-390.png`): desktop `1440/1440` (h=1614px), mobile `390/390` (h=2576px).

#### E4 — Editor (đăng nhập admin `lacadev`)
- Ảnh chụp: `.ai-workflow/design/gp07/editor-trang-chu-1440.png`, `.ai-workflow/design/gp07/editor-inspector-1440.png`.
- Kiểm tra tự động trên iframe editor trang 121:
  - `inIframe: true`, `hasEditorChildCss: true`
  - `loadedFonts`: `Be Vietnam Pro (400, 600)`, `Quicksand (400, 600, 700)`
  - `.gp-home-hero__title`: `h1Text: "Gia phả họ Hà"`, `contenteditable: "true"`, `fontFamily: "Quicksand, sans-serif"`
  - `.btn-pill--primary`: `backgroundColor: "rgb(138, 28, 28)"`, `borderRadius: "999px"`
  - Thứ tự panel sidebar của `lacadev/gp-cta`: `["Bố cục", "Căn lề", "Liên kết nút bấm", "Giao diện", "Nâng cao"]` (đúng thứ tự quy ước).
  - Ghi chú console wp-admin: 1 request `403 http://giaphahagia.local/wp-admin/admin-ajax.php` do phiên cookie chèn trực tiếp không chạy vòng login form nonce (không phải từ block hay asset của GP-07; `pageErrors: []`).

#### E5 — Thử sửa & trả lại nội dung D2
```json
{
  "afterMod": {
    "heroH1": "Gia phả họ Hà — Kiểm thử GP-07",
    "rituals": [
      "Lễ giỗ tổ họ Hà",
      "Tảo mộ tiết Thanh minh",
      "Họp họ đầu xuân & Khuyến học",
      "Lễ kiểm thử GP-07"
    ]
  },
  "afterRestore": {
    "heroH1": "Gia phả họ Hà",
    "rituals": [
      "Lễ giỗ tổ họ Hà",
      "Tảo mộ tiết Thanh minh",
      "Họp họ đầu xuân & Khuyến học"
    ]
  }
}
```

#### E6 — Tương thích ngược shortcode cũ
- `do_shortcode('[giapha_gio_sap_toi so="2"]')`: `shortcode_len=18847, li_count=2` (đúng 2 mốc).

#### E7 — Phạm vi & vệ sinh
- `git diff --stat -- app/public/wp-content/themes/lacadev-client/`: trống (0 file parent bị sửa).
- `git diff -- app/public/wp-content/themes/lacadev-client-child/package.json yarn.lock`: trống (không cài/gỡ package).
- Không xoá file nào (`template-contact.php` và `block-gutenberg/lixroastery-blocks-site/` được giữ nguyên).
- Không commit/push; không còn dev server/watcher hay tiến trình nền nào đang chạy.

### Ghi nhận GP-06
- Trên trang chủ (`/`), header logo (`header.php`) đang render thẻ `<h1>Họ Hà</h1>` khi `is_front_page()`, dẫn tới trang chủ có 2 thẻ `<h1>` (logo ở header và `<h1>Gia phả họ Hà</h1>` trong hero). Giữ nguyên theo ràng buộc GP-07 không sửa GP-06, ghi nhận để reviewer xử lý khi review GP-06.

## REVIEW_FEEDBACK

## FINAL_REPORT

Đã hoàn thành chuyển đổi 3 trang **Trang chủ (121)**, **Lịch giỗ chạp (125)** và **Liên hệ (128)** sang 10 block Gutenberg riêng trong bucket `block-gutenberg/giaphahagia-blocks-site/` (category **Gia phả họ Hà**), giữ nguyên giao diện frontend GP-06 và hiển thị đồng bộ font/màu/nút ngay trong trình soạn thảo Gutenberg.

### Danh sách file đã tạo mới (trong `lacadev-client-child/`)
- `app/helpers/gp-blocks.php`
- `resources/styles/editor-child.scss`
- `resources/styles/theme/components/_gp-common.scss`
- `block-gutenberg/giaphahagia-blocks-site/category.json`
- `block-gutenberg/giaphahagia-blocks-site/gp-block-layout.js`
- 10 thư mục block (`gp-hero`, `gp-upcoming`, `gp-motif-band`, `gp-stats`, `gp-origin`, `gp-rituals`, `gp-news`, `gp-cta`, `gp-anniversary-calendar`, `gp-contact`), mỗi thư mục gồm đủ 6 file nguồn (`block.json`, `index.js`, `edit.js`, `save.js`, `render.php`, `style.scss`) + thư mục `build/` sinh bởi `build:blocks`.

### Danh sách file đã sửa (trong `lacadev-client-child/`)
- `app/hooks.php`
- `app/src/GiaPha/Frontend/PublicShortcodes.php`
- `app/src/GiaPha/Demo/data/pages/trang-chu.html`
- `app/src/GiaPha/Demo/data/pages/lich-gio-chap.html`
- `app/src/GiaPha/Demo/data/pages/lien-he.html`
- `app/src/GiaPha/Demo/data/site.php`
- `resources/build/webpack/entry.js`
- `resources/styles/child.scss`
- `resources/styles/theme/components/_anniversary-calendar.scss`
- `resources/styles/theme/layout/_common-blocks.scss`
- `resources/styles/theme/layout/_general.scss`
- `resources/styles/theme/pages/_contact.scss`
- `resources/styles/theme/pages/_home.scss`
- `theme/page_templates/template-contact.php`
- `theme/setup/assets.php`
- `theme/languages/laca.pot` (và file sinh kèm `resources/scripts/giapha/tools/out/*`)

### File kiểm chứng lưu trong `.ai-workflow/design/gp07/`
- Sao lưu nội dung cũ: `trang-chu-cu.html`, `lich-gio-chap-cu.html`, `lien-he-cu.html`
- Ảnh frontend trước/sau: `trang-chu-truoc-1440.png`, `trang-chu-truoc-390.png`, `trang-chu-sau-1440.png`, `trang-chu-sau-390.png`, `lich-gio-chap-sau-1440.png`, `lich-gio-chap-sau-390.png`, `lien-he-sau-1440.png`, `lien-he-sau-390.png`
- Ảnh editor admin: `editor-trang-chu-1440.png`, `editor-inspector-1440.png`
