# STATUS: DONE

ITERATION: 2

TASK: GP-02 — Lớp giao diện site "Laca Theme" + chỉ tiếng Việt + dữ liệu mẫu (child theme `lacadev-client-child`)

GP-01 (port giapha-os, DONE) đã lưu ở `.ai-workflow/archive/GP-01-TASK_STATE.md`. Cần bối cảnh của app `/gia-pha/*` thì đọc mục FINAL_REPORT trong file đó.

DEPS_APPROVED: KHÔNG CẦN — GP-02 không cài package npm/composer nào. Người dùng đã yêu cầu ngày 2026-12-25, nên được phép: tải gói ngôn ngữ core `vi` của WordPress, tải 2 font Google (giấy phép OFL) vào thư mục theme, và ghi dữ liệu mẫu vào DB local bằng lệnh seed ở mục 6.

---

## YÊU CẦU (từ người dùng, 2026-12-25)
> mọi thứ nên làm ở child theme
> và hiện tại thấy thiếu laca theme (hãy kiểm tra child theme ở jackacademy/app/public/wp-content/themes/lacadev-client-child)
> và ở site này không cần đa ngôn ngữ, chỉ cần tiếng Việt
> tạo sẵn các mẫu (các trang, các nhánh mối quan hệ...) nói chung là dữ liệu mẫu để nhìn thấy rõ ràng như nào
> lên plan chi tiết 1 lần để antigravity code

## CURRENT_PLAN

### 0. Bối cảnh và kết quả khảo sát (Claude đã kiểm tra)

**0.1 "Thiếu Laca Theme" là gì.**
- Child theme của site gia phả hiện chỉ là **bản khung (starter)**. Thư mục `theme/` chỉ có `functions.php`, `style.css`, `setup/assets.php`, `giapha/app-shell.php` và `languages/`.
- Child theme của jackacademy có đủ lớp giao diện site:
  - Trang cài đặt **"Laca Theme"** trong wp-admin (`theme/setup/theme-options.php`, Carbon Fields, slug `app-theme-options.php`). Parent đang trỏ tới trang này (`ConfigGuidePage`: "Menu Laca Theme (Branding, Contact, Footer)…"). Site gia phả không có trang đó nên menu biến mất.
  - Các template `header.php`, `footer.php`, `front-page.php`, `page.php`, `home.php`, `single.php`, `archive.php`, `search.php`, thư mục `template-parts/`, `page_templates/template-contact.php` và `setup/page_meta.php`.
  - SCSS trong `resources/styles/theme/{abstracts,base,layout,components,pages}`, JS trong `resources/scripts/theme/components/*`, favicon trong `resources/images/favicon/*`.
- Header và footer của parent chỉ là khung rỗng (`<div class="wrapper"><div>`). Vì vậy các trang ngoài app hiện không có header, menu hay footer.

**0.2 Phần của jackacademy KHÔNG port** (riêng cho site học IELTS):
- Mọi thứ liên quan `jea`/`Jea*`/LMS: `app/src/Lms`, `theme/jea`, các file `*-jea_vocab_*`.
- Newsletter: `app/src/Newsletter`, `NewsletterAjaxHandler`, `template-parts/newsletter-form.php`, tab Newsletter.
- `CptGridAjaxHandler`, `language-switcher.php`, `menus.php` (location `header-right-menu`).
- `loop-product.php`, `loop-service.php`, `rating-box.php`, hook `kk-star-ratings`.
- Google Fonts Nunito/Caveat, các block trong `jackacademy-blocks-site/*`.
- `top-hero-helpers.php`: phụ thuộc block `lacadev/top-hero-block`, mà site này không có.
- `list-table-fields.php`, `taxonomy-helpers.php`, `ajax-pagination-markup.php`: chỉ port khi template đã port thật sự gọi tới.

**0.3 "Mọi thứ làm ở child theme".** **Không được sửa** parent `lacadev-client`. Hai đề xuất sửa parent từ GP-01 được xử lý như sau:
- **Service worker cache HTML của `/gia-pha`:** file `dist/sw.js` là do **webpack của child** copy từ `../lacadev-client/resources/scripts/sw.js` (`resources/build/webpack.production.js:75`, `webpack.development.js:59`). Chỉ cần đổi nguồn copy sang bản riêng của child (mục 3.3).
- **CSP thiếu `blob:`:** không cần làm. `SecurityHeaders.php:142` đã cho phép `img-src 'self' data: https: http:`, và app đang dùng `data:` để xem trước ảnh.

**0.4 Chỉ tiếng Việt.**
- Site chỉ có một ngôn ngữ, nhưng rule i18n vẫn giữ: mọi câu hiển thị đi qua `__()`, `esc_html__()`… với msgid tiếng Việt, domain `laca`.
- Chỉ bỏ hai thứ: phần **chuyển ngôn ngữ** và việc **duy trì bản dịch tiếng Anh**.
- Không xoá file (SAFETY RULES). File thừa chỉ ngừng dùng và được liệt kê để người dùng tự xoá.

**0.5 Dữ liệu mẫu.**
- Upstream có `docs/seed.sql`: dòng họ Vạn, 4 đời, 27 người, chỉ có quan hệ `marriage` và `biological_child`. Chừng đó chưa đủ để "nhìn thấy rõ".
- GP-02 dùng bộ dữ liệu riêng: họ **Hà**, 6 đời, 45 người, phủ mọi kiểu nhánh (mục 6.3). Kèm theo trang, menu, tin tức, sự kiện, thư viện ảnh và tài khoản mẫu.
- Mọi dữ liệu đều gắn nhãn "mẫu" và gỡ được bằng một lệnh.

**0.6 Hiện trạng DB local** (Claude chỉ đọc, không sửa):
- `blogname='giaphahagia'`, `show_on_front='posts'`, `WPLANG=''` (chưa có thư mục `wp-content/languages/`), `timezone_string=''`, `users_can_register=0`.
- Chưa có menu nào. Hai location `main-menu`/`footer-menu` do parent đăng ký.
- Có 2 page đã publish ("Sample Page"…), 1 page nháp, 1 post ("Hello world").
- Không có plugin. Các bảng `wp_gp_*` đang rỗng.
- Super user `lacadev` (ID 1) bị parent ẩn khỏi `get_users()`.

### 1. Nguyên tắc bắt buộc
- Chỉ sửa/tạo file trong `app/public/wp-content/themes/lacadev-client-child/`. Chỉ ghi DB local qua lệnh seed (mục 6). Không sửa parent, core, `wp-config.php`, plugins, `.htaccess`.
- **Không xoá file/thư mục**, kể cả file thừa sau khi bỏ tiếng Anh. Ghi danh sách vào EXECUTION_LOG, mục "File người dùng tự xoá".
- **Đọc file nguồn của jackacademy trước khi port**, và chỉ đọc, không sửa jackacademy.
- Port xong không còn chữ hay thương hiệu JEA nào: `JEA IELTS`, `jea-`, `btn-jea-pill`, `footer--jea`, "Dream · Learn · Achieve", `\JeaRoles`.
- Theo `.agents/rules/01–06` và skill `lacadev-theme`:
  - Đặt tên BEM, dùng token SCSS, không hardcode mã hex ngoài `_variables.scss`.
  - Dùng `rem()`, `resFont()`, `maxWidth()`/`minWidth()`.
  - Escape mọi output, có nonce cho mọi form.
  - Mỗi trang đúng một `<h1>`. Nút chỉ có icon phải có `aria-label`.
  - Overlay và popup đóng được bằng phím Esc và có bẫy focus.
  - Không dùng jQuery.
- Câu hiển thị trong template, PHP và JS đi qua gettext (msgid tiếng Việt). **Ngoại lệ:** nội dung mẫu (bài viết, trang, tên người, JSON gia phả) là **dữ liệu**, nằm trong file data của seeder, không bọc `__()`.
- Không commit. Không để `yarn dev` hay watcher chạy nền.

### 2. Thiết kế (token và bố cục)

**2.1 Token** — trong `resources/styles/theme/abstracts/_variables.scss`. Giữ dòng `@forward "@parent/styles/theme/abstracts/variables";` như jackacademy, rồi khai báo:

| Biến | Giá trị | Dùng cho |
|---|---|---|
| `$primaryColor` | `#8a1c1c` (đỏ son) | nút chính, link, tiêu đề cần nhấn |
| `$primaryDark` | `#5e1212` | trạng thái hover, nền hero và footer |
| `$accentColor` | `#b07d2b` (vàng đồng) | đường viền trang trí, icon, chữ **từ 24px trở lên** (chữ nhỏ không đủ tương phản) |
| `$accentSoft` | `#f3e7cf` | nền khối nhấn nhẹ |
| `$pageBg` / `$lightColor` | `#fbf7ef` (nền màu giấy) | nền trang |
| `$cardBg` / `$white` | `#ffffff` | thẻ |
| `$darkColor` / `$textColor` | `#2a211b` | chữ chính |
| `$mutedColor` | `#6b5d52` | chữ phụ (tương phản khoảng 5.8:1 trên `$pageBg`) |
| `$borderColor` | `#e7dccb` | viền |
| `$errorColor` / `$successColor` | `#b42318` / `#2f7a4b` | thông báo |
| `$mainFont` | `"Be Vietnam Pro", -apple-system, "Segoe UI", Roboto, sans-serif` | chữ thường |
| `$subFont` | `"Noto Serif", Georgia, "Times New Roman", serif` | tiêu đề h1–h3, logo dạng chữ |

- Khai báo đủ mọi biến mà SCSS port từ jackacademy dùng tới (`$navyColor`, `$borderColor`, `$cardShadow`…).
- Biến không còn ý nghĩa thì map sang một token ở bảng trên, hoặc bỏ luôn chỗ dùng.
- Không giữ biến riêng của JEA (`$rank*`, `$progressGreen`…) nếu không còn chỗ nào dùng.

**2.2 Font** — tự host, không gọi Google Fonts khi trang chạy:
- Tải file woff2 subset `latin` + `latin-ext` + `vietnamese` về `resources/fonts/`: Noto Serif 400/700 và Be Vietnam Pro 400/500/600 (nguồn Google Fonts, giấy phép OFL).
- Khai báo `@font-face` trong `resources/styles/theme/base/_fonts.scss`, có `font-display: swap` và `unicode-range` theo từng subset.
- Ghi tên font và giấy phép OFL vào `resources/fonts/LICENSE-fonts.txt`.
- Preload đúng 2 file (Be Vietnam Pro 400 và Noto Serif 700) qua filter `lacadev_preload_fonts` trong `app/hooks.php`. Xem `app/hooks.php` của jackacademy để biết filter này trả mảng theo dạng nào.

**2.3 Bố cục chung**
- **Header:** nền trắng, sticky.
  - Bên trái: logo (lấy từ Laca Theme → Logo). Không có logo thì hiện tên site bằng `$subFont`.
  - Ở giữa: menu `main-menu`.
  - Bên phải: nút tìm kiếm (mở popup) và một nút tài khoản. Đã đăng nhập thì hiện **"Vào gia phả"** (`home_url('/gia-pha/')`) kèm link "Đăng xuất". Chưa đăng nhập thì hiện **"Đăng nhập"** (`wp_login_url(home_url('/gia-pha/'))`).
  - Mobile: nút hamburger mở overlay. Overlay đóng bằng Esc và có bẫy focus.
- **Footer:** nền `$primaryDark`, chữ trắng, phía trên có một đường viền trang trí màu `$accentColor`. Nội dung:
  - Tên dòng họ và câu khẩu hiệu.
  - Địa chỉ nhà thờ họ, điện thoại, email (lấy từ Laca Theme).
  - Menu `footer-menu`.
  - Mạng xã hội: chỉ hiện mạng có URL, **không** in link `#`.
  - Dòng `© {năm} {tên site}`.
- **Nút nổi:** nút liên hệ (floating contact) và nút lên đầu trang, port từ jackacademy. Chỉ hiện nút nào có dữ liệu.
- **Trang con** (page, single, archive, search):
  - Có `page-hero` gồm tiêu đề h1 và breadcrumb, nền `$accentSoft` với họa tiết viền mảnh.
  - Nội dung rộng tối đa khoảng 760px với bài viết, 1200px với dạng lưới.

**2.4 Trang chủ**
- `front-page.php` chỉ render `the_content()`. Bố cục đến từ nội dung block mẫu (mục 6.4).
- Mỗi section là một core Group block có `className` riêng, SCSS trong `pages/_home.scss` tạo kiểu theo class đó:
  1. `gp-home-hero`: nền `$primaryDark` có họa tiết CSS nhẹ (không dùng ảnh). Gồm h1 tên dòng họ (`$subFont`), dòng phụ "Uống nước nhớ nguồn", và 2 nút "Xem gia phả" (`/gia-pha/`), "Lịch sử dòng họ" (`/gioi-thieu/`).
  2. `gp-home-stats`: shortcode `[giapha_thong_ke]` (mục 5), hiện 3 ô số: thành viên, số đời, số gia đình.
  3. `gp-home-intro`: 2 cột. Cột trái là đoạn giới thiệu ngắn và link "Đọc thêm". Cột phải là khối trích câu đối hoặc gia huấn, đặt trong khung viền màu đồng.
  4. `gp-home-rituals`: 3 thẻ ngày lễ trong năm (Giỗ tổ, Thanh minh, Họp họ đầu xuân), nội dung tĩnh.
  5. `gp-home-news`: core block `latest-posts` (3 bài, có ngày và trích đoạn), kèm nút "Xem tất cả tin".
  6. `gp-home-cta`: tiêu đề "Bạn là con cháu họ Hà?", nút "Đăng ký tài khoản", và dòng chữ nhỏ "Tài khoản mới cần trưởng ban liên lạc duyệt trước khi xem gia phả." Nút render qua shortcode `[giapha_link_dang_ky]` (dùng `wp_registration_url()`) để URL không bị ghi cứng.
- Responsive: mọi lưới về 1 cột ở `maxWidth($sm)`, không tràn ngang ở chiều rộng 390px.

### 3. Phase Q0 — Nền: chỉ tiếng Việt và hạ tầng child

**3.1 Bỏ nút chuyển ngôn ngữ trong app `/gia-pha`**
- `resources/scripts/giapha/src/components/{AboutContent,HeaderMenu,PendingLockedScreen,DashboardHeader}.tsx`: bỏ import và thẻ `<LanguageSwitcher />`. Giữ nguyên phần markup còn lại, không để khoảng trống làm lệch bố cục.
- `lib/i18n/I18nProvider.tsx`:
  - Locale cố định là `'vi'`.
  - Bỏ `setLocale`/`updateLocale`. Nếu type của context cần field này thì gán hàm rỗng; nếu không thì bỏ khỏi type và sửa các chỗ dùng.
  - `document.documentElement.lang` luôn là `vi`.
- `lib/api/endpoints.ts`: bỏ `updateLocale`.
- `lib/i18n/messages.ts` và các lời gọi `__()` của `@wordpress/i18n`: **giữ nguyên**. msgid đã là tiếng Việt, đúng rule, và dễ lấy cập nhật từ upstream.
- Test: sửa hoặc bỏ các test chuyển sang `en` (`src/test/setup-i18n.ts` và test liên quan) cho khớp hành vi mới. `yarn test:giapha` phải pass.
- Ghi các file đã sửa vào `resources/scripts/giapha/UPSTREAM.md`, lý do: "site chỉ tiếng Việt".

**3.2 Bỏ phía PHP**
- `Rest/RestRoutes.php`: bỏ `LocaleController::register()`.
- `Bootstrap.php`: bỏ filter `load_script_translation_file` → `ScriptTranslations`. Sau bước này không còn chỗ nào gọi `ScriptTranslations::applyUserLocale`.
- `Frontend/AppAssets.php`: bỏ `wp_set_script_translations(...)`. Giá trị `'locale'` trong config luôn là `'vi'`.
- Grep sau khi sửa: `grep -rnE "LocaleController|ScriptTranslations|updateLocale|LanguageSwitcher|laca-en_US-giapha" app/src theme resources/scripts/giapha/src`. Kết quả chỉ còn **chính các file không còn dùng**; liệt kê chúng vào "File người dùng tự xoá".
- Lệnh `i18n:giapha` trong `package.json` (`tools/sync-i18n.mjs`): chỉ giữ bước sinh `messages.ts` và cập nhật `theme/languages/laca.pot`. Bỏ các bước merge `en_US.po`, build `.mo` và build `laca-en_US-giapha.json`.
- **Gói ngôn ngữ core:**
  - Chạy `wp language core install vi --activate` bằng wp-cli của Local, trong thư mục `app/public`.
  - Không có wp-cli thì ghi lại, bỏ qua bước này, và để người dùng tự chọn Cài đặt → Tổng quan → Ngôn ngữ = Tiếng Việt.
  - Kiểm tra: `get_locale() === 'vi'`, trang `/wp-login.php` hiện tiếng Việt.
- Sau khi locale là `vi`, `laca_child_load_textdomain()` sẽ tìm `theme/languages/vi.mo`. Không có file đó là đúng, vì msgid đã là tiếng Việt. Kiểm tra không phát sinh notice hay warning.

**3.3 Service worker riêng của child**
- Tạo `resources/scripts/sw.js` là bản sao của `../lacadev-client/resources/scripts/sw.js`. Đầu file ghi comment nêu nguồn và lý do có bản riêng.
- Thêm điều kiện loại trừ: request có `url.pathname` bắt đầu bằng `/gia-pha` thì không cache, đi thẳng ra mạng. Đặt cạnh các điều kiện `/wp-admin`, `/wp-json/` có sẵn (khoảng dòng 83–92 của bản gốc).
- `resources/build/webpack.production.js:75` và `webpack.development.js:59`: đổi `from` sang `resources/scripts/sw.js` của child.
- Kiểm tra sau khi build: `grep -c "gia-pha" dist/sw.js` cho kết quả từ 1 trở lên.

**3.4 Cấu hình build**
- `config.json` (và `config.json.dist` nếu có chứa domain): đổi `development.url` thành `http://giaphahagia.local`. Hiện giá trị này là `lixroastery.local`, nên critical CSS đang lấy nhầm từ site khác.
- Thêm `critical.urls` (cách đọc ở `resources/build/critical.js:27–31`): `{ "home": "/", "page": "/gioi-thieu/", "single": "/<slug bài mẫu đầu tiên>/" }`.
- Port filter `lacadev_critical_css_path` từ `app/hooks.php` của jackacademy. Bỏ nhánh `top-hero-block`, chỉ giữ `home`/`single`/`page`.
- `yarn critical` chỉ chạy **sau** khi đã seed (phase Q3), vì cần trang thật.

**Q0 đạt khi:**
- Mọi màn của `/gia-pha/` (dashboard, about, chờ duyệt/bị khoá) không còn nút đổi ngôn ngữ, và có `html[lang="vi"]`.
- `yarn typecheck:giapha`, `yarn test:giapha`, `yarn lint` đều pass; `php -l` sạch.
- `dist/sw.js` có điều kiện loại trừ `/gia-pha`.
- `get_locale()` là `vi`, hoặc EXECUTION_LOG ghi rõ lý do chưa cài được.

### 4. Phase Q1 — Lớp giao diện "Laca Theme" (port từ jackacademy)

Nguồn: `/Users/lacadev/Documents/wordpress/jackacademy/app/public/wp-content/themes/lacadev-client-child/`. Đích: child theme của giaphahagia, giữ cùng đường dẫn tương đối.

**4.1 `theme/functions.php`** — trong `after_setup_theme` (priority 20), thêm `require_once` cho `theme-options.php` và `page_meta.php`. Không thêm `language-switcher.php` hay `menus.php`.

**4.2 `theme/setup/theme-options.php`**
- Khai báo container: `Container::make('theme_options', __('Laca Theme', 'laca'))->set_page_file('app-theme-options.php')->set_page_menu_position(3.1)`. Phải giữ đúng slug này để `ConfigGuidePage` và `ConfigRegistry` của parent nhận ra.
- Các tab:
  - **Thương hiệu:** `logo`, `logo_white`, `default_image` (giữ tên field như jackacademy).
  - **Giao diện:** `layout_container_mode`. Site này đã có helper `app/helpers/layout-mode.php`; đối chiếu các giá trị của select với helper đó.
  - **Liên hệ:** `address`, `googlemap`, `phone_numbers` (complex gồm name/phone), `email`, `phone_number`, `hour_working`, `facebook`, `youtube`, `tiktok`, `zalo`.
    - Bỏ `linkedin` và `instagram` nếu footer không dùng tới.
    - **Bỏ hậu tố `. currentLanguage()`** trong tên field. Site chỉ có một ngôn ngữ, và `getOption()` vẫn đọc đúng vì `currentLanguage()` trả `''` khi không có WPML/Polylang.
  - **Dòng họ (tab mới):**
    - `clan_name` ("Tên dòng họ", ví dụ "Họ Hà") và `clan_motto` ("Câu khẩu hiệu", ví dụ "Uống nước nhớ nguồn").
    - `ancestral_hall_name` ("Tên nhà thờ họ") và `ancestral_anniversary` ("Ngày giỗ tổ (âm lịch)", nhập chữ tự do).
    - `footer_note` (textarea, "Ghi chú cuối trang").
    - Header và footer dùng `clan_name`. Trường này trống thì dùng `get_bloginfo('name')`.
  - **Footer:** `footer_links_col1`, `footer_links_col2` (complex gồm name/url). Bỏ `footer_company_name`, `footer_business_reg`, `footer_badges`, `footer_dmca_badge` vì không hợp với một trang gia phả.
  - **Block Marketplace:** giữ nguyên (gọi class của parent, có kiểm `class_exists`).
  - **Scripts:** giữ nguyên.
  - Bỏ tab Newsletter và tab JEA.
- Viết lại đoạn mô tả HTML ở đầu mỗi tab cho đúng ngữ cảnh gia phả.
- Nhãn field viết tiếng Việt qua `__()`. **Không** để nhãn rỗng `__('', 'laca')` như bản gốc; field nào chưa có nhãn thì đặt nhãn thật.

**4.3 `theme/setup/page_meta.php`** — port nguyên bản (checkbox `hide_breadcrumb`, context `side`).

**4.4 Template** — port rồi sửa như sau:
- `theme/header.php`: làm theo mục 2.3.
  - Bỏ khối xử lý `jea-hero-block` và hàm `laca_page_starts_with_top_hero()`.
  - h1 ẩn ở trang chủ chỉ in ra khi nội dung trang chủ **không** có sẵn h1. Kiểm `has_block('core/heading')` với `level` 1, **hoặc** class `gp-home-hero` (hero mẫu đã có h1).
  - Dùng `wp_login_url()` và `wp_logout_url(home_url('/'))`, không ghi cứng `/dang-nhap/`.
- `theme/footer.php`: làm theo mục 2.3. Giữ hàm `laca_footer_social_icon()`. Bỏ newsletter, câu motto và chữ JEA. Giữ nút liên hệ nổi.
- `theme/front-page.php`, `page.php`, `home.php`, `single.php`, `archive.php`, `search.php`:
  - Port và bỏ mọi nhánh xử lý CPT của JEA, product, service.
  - Ảnh đại diện dùng `theResponsivePostThumbnail()`. Bài không có ảnh thì dùng `default_image` (rule 01, mục 3).
- `theme/template-parts/`: `breadcrumb.php`, `page-hero.php` (bỏ nhánh `jea_vocab_set` và `project_page_*`), `post-hero.php`, `loop-post.php`, `share_box.php`, `comment-single.php`. `search.php` gọi `loop-{post_type}`, nên phải có fallback về `loop-post.php` cho kết quả là `page`.
- `theme/page_templates/template-contact.php`:
  - Port bố cục 2 cột: thông tin liên hệ và bản đồ `googlemap`.
  - **Form dùng shortcode hiện tại của parent:** `do_shortcode('[laca_contact_form]')` (`App\Features\ContactForm`, action `laca_cf_submit`). **Không** dùng handler cũ `laca_contact_submit`.
- `theme/screenshot.png`: không bắt buộc.

**4.5 `app/hooks.php`** — thêm vào sau khối hạ tầng block hiện có, **trước** dòng bootstrap `GiaPha`:
- Breadcrumb: filter `laca_seo/frontend/breadcrumb/items` (đổi "Home" thành "Trang chủ") và `laca_seo/frontend/breadcrumb/html` (dấu phân cách `/`).
- `wp_nav_menu_objects`: sửa lỗi mục `page_for_posts` bị đánh dấu active sai (port nguyên bản).
- `lacadev_async_style_handles`: thêm `child-dist-css`, `wp-block-library`.
- `lacadev_critical_css_path` (mục 3.4) và `lacadev_preload_fonts` (mục 2.2).
- Port nguyên các phần: defer jQuery và bỏ jquery-migrate, dequeue `comment-reply` khi không cần, CSS inline cho `wp-block-accordion-panel`.
- Emoji: GP-01 đã gỡ script emoji trên route app. Chỉ port khối gỡ emoji cho toàn site nếu parent chưa làm. Kiểm trước bằng `grep -rn print_emoji_detection_script ../lacadev-client` để tránh làm 2 lần.
- **Không** port: kk-star-ratings, Newsletter, Lms, filter `laca_csp_frame_src` của JEA, Google Fonts Nunito.

**4.6 SCSS** — `resources/styles/child.scss` dùng `@use` cho các partial:
- `theme/base/fonts`.
- `layout/{common-blocks,general,header,footer,archive,single-post,floating-contact}`.
- `components/{buttons,breadcumb,pagination,share-post,contact-form}`.
- `pages/{contact,search-results,home}` (`home` là file mới).

Cách port từ jackacademy:
- Đổi class `btn-jea-pill*` thành `btn-pill*`.
- Thay mọi mã hex rời bằng token.
- Bỏ phần chỉ phục vụ JEA (`footer--jea`, `jea-script-text`…).
- Không port `cpt-grid`, `stats-info`, `newsletter`, `jea-*`.
- `_header.scss` của jackacademy dài 946 dòng. Chỉ giữ các selector mà `header.php` mới thật sự dùng.

**4.7 JS** — `resources/scripts/theme/index.js` và thư mục `components/`:
- Port `sticky-header.js`, `floating-contact.js`, `share-popup.js`, `search-popup.js`.
- `aos-global.js`: chỉ port khi bundle của parent có AOS. Kiểm trước; không có thì bỏ.
- Bỏ `hero-effects.js`, `newsletter-form.js`, `footer-contact-form.js` (form liên hệ do parent lo) và mọi file `jea-*`.
- Lưu ý comment trong jackacademy: menu mobile do `theme.js` của parent khởi tạo, không khởi tạo lại lần nữa.

**4.8 Favicon** — trong `resources/images/favicon/`:
- Tạo `favicon.svg`: chữ "Hà" (vẽ bằng path theo `$subFont`, hoặc dùng font serif của hệ thống), nền `$primaryColor`, chữ `$accentSoft`, bo góc.
- Xuất PNG 96/180/192/512, `favicon.ico` và `site.webmanifest` (`name` = "Gia phả họ Hà", `theme_color` = `#8a1c1c`), bằng công cụ có sẵn trên máy (ví dụ `sips` hoặc `rsvg-convert`). Không có công cụ thì chỉ dùng bản SVG và ghi lại.
- `header.php` chỉ in favicon của theme khi `!has_site_icon()`, giống bản gốc.

**Q1 đạt khi:**
- wp-admin có menu **Laca Theme** với đủ các tab ở mục 4.2, và lưu được.
- Trang ngoài app có header, footer, menu đúng mục 2.3 ở cả 1440px và 390px.
- Overlay mobile và popup tìm kiếm đóng được bằng Esc, có bẫy focus.
- `grep -rniE "jea|JEA IELTS|Dream &middot;" theme app/hooks.php resources/styles resources/scripts/theme` không trả kết quả nào.
- `yarn build`, `yarn lint` và `php -l` đều sạch.

### 5. Shortcode công khai (child)
Tạo `app/src/GiaPha/Frontend/PublicShortcodes.php`, đăng ký trong `Bootstrap` ở hook `init`:
- **`[giapha_thong_ke]`:** in 3 số tổng hợp, không có tên người nào.
  - Tổng thành viên: `COUNT(*)` bảng persons.
  - Số đời: `MAX(generation)`.
  - Số gia đình: số quan hệ `marriage`.
  - Cache bằng transient `giapha_public_stats_{DataVersion::current()}` trong 12 giờ (xem `Services/DataVersion.php` để biết cách lấy version).
  - Bảng rỗng thì không in gì.
  - Markup BEM: `gp-stats`, `gp-stats__item`, `gp-stats__value`, `gp-stats__label`. Nhãn đi qua `esc_html__()`.
- **`[giapha_link_dang_ky]`:**
  - `users_can_register` đang bật: in `<a class="btn-pill btn-pill--primary">` trỏ tới `wp_registration_url()`, nhãn `__('Đăng ký tài khoản', 'laca')`.
  - Đang tắt: in link đăng nhập `wp_login_url(home_url('/gia-pha/'))`.
- Hai shortcode này không lộ dữ liệu cá nhân. Số liệu chỉ là tổng hợp, không thuộc phạm vi "trang công khai cho tổ tiên" (phần đó vẫn chưa làm).

### 6. Phase Q2 — Bộ dữ liệu mẫu (WP-CLI, gỡ được)

**6.1 Vị trí và lệnh**
- File:
  - `app/src/GiaPha/Demo/DemoCommand.php`: đăng ký trong `Bootstrap` khi `defined('WP_CLI') && WP_CLI`, bằng `WP_CLI::add_command('giapha demo', DemoCommand::class)`.
  - `app/src/GiaPha/Demo/DemoSeeder.php`: phần logic.
- Dữ liệu nằm trong `app/src/GiaPha/Demo/data/`:
  - `family.json`: đúng định dạng backup của app (`version`, `persons`, `relationships`, `person_details_private`, `custom_events`), và phải qua được `DataTransferService::validateTransferPayload`.
  - `pages/*.html` và `posts/*.html`: markup block.
  - `site.php`: mảng option, menu và theme option.
- Lệnh:
  - `wp giapha demo seed`: chạy toàn bộ mục 6.2 đến 6.6.
  - `wp giapha demo status`: in số lượng và nội dung manifest.
  - `wp giapha demo remove --yes`: gỡ đúng những gì seed đã tạo, trả lại các option về giá trị cũ.
- **Chặn ghi đè:** `seed` từ chối (exit 1, kèm thông báo rõ) khi `wp_gp_persons` có dữ liệu không thuộc manifest, hoặc khi manifest đã tồn tại. Không có cờ `--force`.
- **Manifest:** option `giapha_demo_manifest` (autoload `no`).
  - Lưu ID của post, page, term, menu, user, attachment (nếu có), và UUID của person, event, gallery.
  - Lưu **giá trị cũ** của mọi option mà seed thay đổi: `blogname`, `blogdescription`, `show_on_front`, `page_on_front`, `page_for_posts`, `timezone_string`, `date_format`, `users_can_register`, `nav_menu_locations`, và các theme option Carbon Fields.
  - Ghi manifest **trước** mỗi bước, để seed có lỗi giữa chừng thì `remove` vẫn gỡ được.
- `remove` chỉ xoá những gì có trong manifest:
  - Person: xoá trong một `Transaction`.
    - Quan hệ: xoá theo `person_a`/`person_b`, không theo id, vì restore sinh lại id quan hệ.
    - Xoá luôn thông tin riêng tư, tag trong thư viện ảnh, mục thư viện ảnh kèm file (qua `MediaStorage::deleteFile`), và sự kiện theo id.
    - Sau đó gọi `DataVersion::bump()` và xoá transient thống kê.
  - Post/page: `wp_delete_post($id, true)`.
  - User: `wp_delete_user($id, <id admin đang chạy lệnh, hoặc 1>)`.
  - Menu: `wp_delete_nav_menu`. Term: `wp_delete_term`.
  - Cuối cùng khôi phục các option về giá trị cũ.
- Lệnh chỉ chạy được từ CLI. **Không** tạo endpoint REST hay trang admin cho việc seed.

**6.2 Cấu hình site** (giá trị cũ lưu vào manifest):
- `blogname` = "Gia phả họ Hà", `blogdescription` = "Uống nước nhớ nguồn".
- `timezone_string` = `Asia/Ho_Chi_Minh`, `date_format` = `d/m/Y`, `time_format` = `H:i`.
- `users_can_register` = 1, để luồng "tự đăng ký → chờ duyệt" của app chạy được (`onUserRegister` chuyển user mới thành `giapha_member` ở trạng thái pending). Giữ nguyên `default_role`.
- Theme option của Laca Theme, ghi bằng `carbon_set_theme_option`. Mọi giá trị đều là **mẫu, hư cấu**:
  - `clan_name` "Họ Hà", `clan_motto` "Uống nước nhớ nguồn".
  - `ancestral_hall_name` "Nhà thờ họ Hà", `ancestral_anniversary` "Mùng 10 tháng 3 âm lịch".
  - `address` "Thôn Đông, xã Mẫu Sơn (địa chỉ mẫu)".
  - `phone_number` "0900 000 000", `email` "lienhe@example.test", `hour_working` "Chủ nhật, 8:00–11:00".
  - Để trống mạng xã hội và `googlemap` (template phải hiển thị được khi các trường này trống).
  - `footer_links_col1/2`: link tới các trang mẫu.

**6.3 Gia phả họ Hà (`family.json`)**

Quy ước chung:
- UUID dạng `de000000-0000-4000-8000-0000000000NN`, với NN là số thứ tự trong bảng dưới.
- Mọi `note` kết thúc bằng ` [Dữ liệu mẫu]`.
- Người đã mất: có `death_*`, `death_lunar_*` và `burial_place` ("Nghĩa trang dòng họ Hà, thôn Đông (mẫu)").
- Người còn sống: có `person_details_private` (SĐT `0900 000 0NN`, nghề nghiệp, nơi ở).
- `birth_order` theo thứ tự anh chị em. `is_in_law` = 1 cho dâu và rể.

| NN | Tên | Giới | Đời | Năm | Ghi chú cấu trúc |
|---|---|---|---|---|---|
| 01 | Hà Văn Tổ | nam | 1 | 1880–1950 | thủy tổ; giỗ âm 10/3 |
| 02 | Nguyễn Thị Hiền | nữ (dâu) | 1 | 1884–1960 | vợ cả của 01 |
| 03 | Trần Thị Lành | nữ (dâu) | 1 | 1890–1972 | **vợ hai** của 01 (đa thê) |
| 04 | Hà Văn Trưởng | nam | 2 | 1905–1975 | con 01+02, order 1, chi trưởng |
| 05 | Hà Thị Mai | nữ | 2 | 1908–1990 | con 01+02, order 2, lấy chồng họ khác |
| 06 | Hà Văn Thứ | nam | 2 | 1912–1985 | **con 01+03** (con vợ hai), order 3, chi thứ |
| 07 | Lê Thị Gấm | nữ (dâu) | 2 | 1907–1980 | vợ 04 |
| 08 | Phạm Văn Kiên | nam (rể) | 2 | 1904–1970 | chồng 05 |
| 09 | Đỗ Thị Nhàn | nữ (dâu) | 2 | 1915–1999 | vợ 06 |
| 10 | Hà Văn An | nam | 3 | 1930–2005 | con 04+07, order 1 |
| 11 | Hà Văn Bình | nam | 3 | 1933–1952 | con 04+07, order 2, **mất trẻ**, không vợ con |
| 12 | Hà Thị Cúc | nữ | 3 | 1936–2020 | con 04+07, order 3 |
| 13 | Phạm Văn Đức | nam | 3 | 1932–2010 | con 05+08 (**cháu ngoại**) |
| 14 | Hà Văn Phúc | nam | 3 | 1940– | con 06+09, order 1, còn sống |
| 15 | Hà Văn Lộc | nam | 3 | 1943–2015 | con 06+09, order 2 |
| 16 | Vũ Thị Hoa | nữ (dâu) | 3 | 1934–2018 | vợ 10 |
| 17 | Bùi Văn Tâm | nam (rể) | 3 | 1934–2001 | chồng 12 |
| 18 | Ngô Thị Thu | nữ (dâu) | 3 | 1945– | vợ 14 |
| 19 | Đinh Thị Xuân | nữ (dâu) | 3 | 1946–1975 | **vợ trước** của 15, mất sớm |
| 20 | Mai Thị Hạnh | nữ (dâu) | 3 | 1950– | **vợ sau** của 15 (tái hôn) |
| 21 | Hà Quang Minh | nam | 4 | 1958– | con 10+16, order 1, **trưởng tộc hiện tại** |
| 22 | Hà Thị Lan | nữ | 4 | 1961– | con 10+16, order 2 |
| 23 | Hà Quang Huy | nam | 4 | 1965– | con 10+16, order 3, chưa lập gia đình |
| 24 | Bùi Thị Ngọc | nữ | 4 | 1960– | con 12+17 (cháu ngoại) |
| 25 | Hà Đức Thắng | nam | 4 | 1968– | con 14+18, order 1 |
| 26 | Hà Thị Thủy | nữ | 4 | 1970– | con 14+18, order 2 |
| 27 | Hà Văn Nam | nam | 4 | 1970– | con 15+19 |
| 28 | Hà Văn Bắc | nam | 4 | 1978– | con 15+20 (**anh em cùng cha khác mẹ** với 27) |
| 29 | Hà Thị Yến | nữ | 4 | 1975– | **con nuôi** của 14+18 (`adopted_child`) |
| 30 | Trịnh Thị Loan | nữ (dâu) | 4 | 1960– | vợ 21 |
| 31 | Lý Văn Sơn | nam (rể) | 4 | 1958– | chồng 22 |
| 32 | Phan Thị Diệu | nữ (dâu) | 4 | 1970– | vợ 25 |
| 33 | Cao Thị Hằng | nữ (dâu) | 4 | 1972– | vợ 27 |
| 34 | Hà Quang Khánh | nam | 5 | 1985– | con 21+30, order 1 |
| 35 | Hà Thị An | nữ | 5 | 20/05/1990– | con 21+30, order 2, **sinh đôi** với 36 (cùng ngày) |
| 36 | Hà Thị Ái | nữ | 5 | 20/05/1990– | con 21+30, order 3, sinh đôi |
| 37 | Hà Minh Tuấn | nam | 5 | 1995– | con 25+32 |
| 38 | Hà Ngọc Anh | nữ | 5 | 1998– | con 25+32 |
| 39 | Hà Gia Bảo | nam | 5 | 2000– | con 27+33; private `current_residence` "California, Hoa Kỳ" (**ở nước ngoài**) |
| 40 | Lý Hà Vy | nữ | 5 | 1987– | con 22+31 (cháu ngoại) |
| 41 | Hoàng Thị Mỹ | nữ (dâu) | 5 | 1987– | vợ 34 |
| 42 | Hà Quang Phát | nam | 6 | 2015– | con 34+41, **trẻ nhỏ** |
| 43 | Hà Bảo Châu | nữ | 6 | 2019– | con 34+41 |
| 44 | Hà Văn Đạo | nam | 3 | không rõ | con 06+09, order 3, **thiếu năm sinh/năm mất**, `is_deceased`=1, note "Chưa rõ năm sinh, theo lời kể của các cụ" (để xem tính năng Kiểm tra dữ liệu) |
| 45 | Hà Quang Minh | nam | 4 | 1958– | **bản ghi trùng** với 21, không có quan hệ, note "Bản ghi trùng để thử tính năng Gộp thành viên" |

- **Quan hệ:**
  - `marriage` cho mọi cặp vợ chồng: 01–02, 01–03, 04–07, 05–08, 06–09, 10–16, 12–17, 14–18, 15–19, 15–20, 21–30, 22–31, 25–32, 27–33, 34–41.
  - Con dùng `biological_child` từ **cả cha lẫn mẹ**, theo hướng `person_a` = cha/mẹ, `person_b` = con. Đối chiếu với `docs/seed.sql` của upstream và `Validator`.
  - Người 29 dùng `adopted_child` từ cả 14 và 18.
- **Ngày mất âm lịch:** tính từ ngày dương bằng thư viện âm lịch mà app đang dùng (xem `app/actions/lunarRecompute.ts`), hoặc chạy `LunarRecompute` sau khi seed. Không tự bịa cặp ngày dương/âm lệch nhau.
- **Đời:** đặt `generation` khớp bảng. Sau khi seed, tính năng kiểm tra "thứ tự phả hệ" của app không được báo lệch.
- **Sự kiện** (`custom_events`, 5 mục): `content` kết thúc bằng ` [Sự kiện mẫu]`, `created_by` = NULL. Đặt `event_date` đúng ngữ nghĩa của `recurrence`. Đọc `Validator::validateEventPayload` và màn Sự kiện để xác định với `yearly_lunar` thì ngày được lưu là dương hay âm, rồi ghi rõ vào EXECUTION_LOG.
  - "Giỗ tổ họ Hà" (`yearly_lunar`, 10/3 âm).
  - "Tảo mộ Thanh minh" (`yearly_solar`, 05/04).
  - "Họp họ đầu xuân" (`yearly_lunar`, 06/01 âm).
  - "Lễ khuyến học" (`yearly_solar`, 20/08).
  - "Tu bổ mái nhà thờ họ" (`none`, 15/03/2027).
- **Cài đặt gia phả** (`SettingsRepository::saveIntroduction`): 2–3 đoạn giới thiệu về dòng họ (hư cấu, ghi "[Nội dung mẫu]"). Giữ mặc định cho danh xưng (kinship terms).
- **Cách nạp:** dùng `DataTransferService::restoreBackup($payload)` (chạy trong transaction, có validate). Chỉ gọi **sau khi** đã kiểm bảng rỗng như mục 6.1.
  - Lấy UUID của person và event từ payload, ghi vào manifest.
  - Restore trả `WP_Error` thì in lỗi, exit 1, không chạy tiếp.

**6.4 Trang (page)** — dùng core block. Mỗi trang kết thúc bằng đoạn "[Nội dung mẫu — sửa trong trang quản trị]".

| Slug | Tiêu đề | Nội dung | Ghi chú |
|---|---|---|---|
| `trang-chu` | Trang chủ | các section ở 2.4 | `show_on_front=page`, `page_on_front` |
| `gioi-thieu` | Lịch sử dòng họ | nguồn gốc, các chi, thủy tổ, phả đồ tóm tắt bằng danh sách | |
| `nha-tho-ho` | Nhà thờ họ | lịch sử xây dựng, quy định thắp hương, địa chỉ | con của `gioi-thieu` |
| `toc-uoc` | Tộc ước | 8–10 điều quy ước dòng họ, dạng danh sách | con của `gioi-thieu` |
| `lich-gio-chap` | Lịch giỗ chạp | bảng (core table) các ngày giỗ/lễ trong năm, cột Âm lịch / Dương lịch tham khảo / Ghi chú | nội dung tĩnh |
| `huong-dan` | Hướng dẫn sử dụng gia phả | đăng ký → chờ duyệt → xem cây (Cây/Mindmap), tìm danh xưng, xuất PDF; vai trò thành viên/biên tập/quản trị | |
| `tin-tuc` | Tin tức | để trống | `page_for_posts` |
| `lien-he` | Liên hệ | đoạn mở đầu | `_wp_page_template` = template Contact (đúng tên file ở 4.4) |

Với trang và bài có sẵn ("Sample Page", "Hello world", trang privacy nháp): **không xoá, không sửa**, chỉ không đưa vào menu.

**6.5 Tin tức (post) và chuyên mục**
- Chuyên mục (tạo nếu chưa có): "Tin dòng họ", "Khuyến học", "Giỗ chạp".
- 5 bài, ngày đăng rải trong năm 2026. Mỗi bài có 3–5 đoạn và 1 heading h2, đoạn cuối là "[Bài viết mẫu]":
  - "Lễ giỗ tổ họ Hà năm Bính Ngọ 2026"
  - "Trao 15 suất học bổng khuyến học cho con cháu"
  - "Hoàn thành tu bổ mái nhà thờ họ"
  - "Họp mặt đầu xuân và mừng thọ các cụ"
  - "Kêu gọi bổ sung thông tin cho gia phả"
- Bài không có ảnh thì template dùng `default_image`. Seeder **không** tải ảnh từ internet.

**6.6 Menu, tài khoản, thư viện ảnh**
- **Menu:**
  - "Menu chính", gán vào location `main-menu`: Trang chủ · Giới thiệu (menu con: Lịch sử dòng họ, Nhà thờ họ, Tộc ước) · Tin tức · Lịch giỗ chạp · Gia phả (custom link `/gia-pha/`) · Liên hệ.
  - "Menu cuối trang", gán vào `footer-menu`: Lịch sử dòng họ · Tộc ước · Hướng dẫn sử dụng · Liên hệ.
- **Tài khoản mẫu:** email `@example.test`, mật khẩu sinh bằng `wp_generate_password(16)`. Mật khẩu **chỉ in ra CLI một lần**, không lưu ở đâu.
  - `demo-quantri` (`giapha_admin`, active)
  - `demo-bientap` (`giapha_editor`, active)
  - `demo-thanhvien` (`giapha_member`, active)
  - `demo-choduyet` (`giapha_member`, pending)
  - `demo-bikhoa` (`giapha_member`, locked)
  - Tạo bằng `wp_insert_user` sau khi gọi `wp_set_current_user(1)` (để đi vào nhánh admin của `onUserRegister`), rồi đặt trạng thái bằng `AccountStatus::setStatus`.
  - Trong lúc seed, chặn gửi email thật bằng `add_filter('pre_wp_mail', '__return_false')`.
- **Thư viện ảnh** (chỉ làm khi `function_exists('imagecreatetruecolor')`):
  - Sinh 4 ảnh PNG 1200×800 bằng GD (nền màu theo token, chữ "Ảnh mẫu N — …"). Đưa qua `MediaStorage::uploadImage(..., 'gallery')`, hoặc đúng service mà `GalleryController` đang dùng.
  - Tiêu đề 4 ảnh: "Lễ giỗ tổ 2025", "Nhà thờ họ sau tu bổ", "Họp họ đầu xuân", "Trao học bổng".
  - Mỗi ảnh gắn tag 2–4 người.
  - Máy không có GD thì bỏ qua bước này và in cảnh báo.
- **Avatar thành viên:** không tạo. App sẽ hiện chữ cái đầu của tên.

**Q2 đạt khi:**
- `wp giapha demo seed` chạy xong với exit 0.
- `wp giapha demo status` khớp: 45 person, đủ quan hệ như mục 6.3, 5 event, 8 page, 5 post, 3 chuyên mục, 2 menu, 5 user, 4 ảnh (nếu có GD).
- Chạy `seed` lần 2 thì bị từ chối (exit 1) và DB không thay đổi gì.
- `remove --yes` đưa DB về đúng như trước khi seed. So sánh trước/sau:
  - Số dòng trong các bảng `wp_gp_*` bằng 0.
  - Các option ở mục 6.2 về giá trị cũ.
  - Không còn page, post, menu, user, term mẫu nào.
  - "Sample Page" và "Hello world" vẫn còn nguyên.
- `seed` lại lần nữa thì thành công. **Kết thúc phase ở trạng thái ĐÃ SEED** để người dùng xem.
- Có test PHP-CLI kiểm tra các điều trên (script đặt trong scratchpad, không để trong theme).

### 7. Phase Q3 — Kiểm tra giao diện và hoàn thiện
- Chạy `yarn critical` (sau khi đã seed). Kiểm tra `dist/styles/critical*.css` được lấy từ `giaphahagia.local`, không phải lixroastery.
- Chụp màn hình bằng Chrome headless ở 1440px và 390px, lưu trong scratchpad, liệt kê đường dẫn vào EXECUTION_LOG. Các trang: Trang chủ, Lịch sử dòng họ, Tộc ước, Lịch giỗ chạp, Tin tức, 1 bài viết, Liên hệ, kết quả tìm kiếm "giỗ", trang 404, `/wp-login.php`.
- Đăng nhập `demo-quantri`, vào `/gia-pha/`, chụp các màn:
  - Cây (cả dạng Cây và Mindmap): thấy đủ 6 đời, 2 vợ của 01, 2 vợ của 15, con nuôi 29, cặp sinh đôi 35/36.
  - Danh sách thành viên.
  - Chi tiết thành viên 21 (có thông tin riêng tư).
  - Tìm danh xưng giữa 42 và 13.
  - Sự kiện, Thống kê, Thư viện ảnh.
  - Kiểm tra dữ liệu (thấy cảnh báo cho 44) và Tìm trùng (thấy cặp 21/45).
- Đăng nhập `demo-choduyet` thì thấy màn chờ duyệt (không có nút đổi ngôn ngữ). Đăng nhập `demo-bikhoa` thì thấy màn bị khoá.
- Trên mọi trang kể trên phải đạt:
  - 0 lỗi console, 0 response HTTP ≥ 400 (trừ trang 404 chủ đích), không tràn ngang.
  - Đúng một `<h1>`; nút chỉ có icon có `aria-label`; chữ thường có tương phản từ 4.5:1 trở lên.

**Q3 đạt khi:** mọi lệnh ở mục 8 chạy sạch, đủ ảnh chụp, và FINAL checklist trong EXECUTION_LOG đã tích đủ.

### 8. Lệnh kiểm tra bắt buộc (ghi output thật vào EXECUTION_LOG)
```bash
cd /Users/lacadev/Documents/wordpress/giaphahagia/app/public/wp-content/themes/lacadev-client-child
find app theme -name '*.php' -not -path '*/node_modules/*' -print0 | xargs -0 -n1 php -l   # 0 lỗi (PHP của Local)
yarn build            # build:theme + build:blocks + build:giapha + critical
yarn lint             # 0 error
yarn test:giapha
yarn typecheck:giapha
yarn i18n:giapha      # chỉ còn messages.ts + laca.pot
grep -rniE "jea|JEA IELTS" theme app/hooks.php resources/styles resources/scripts/theme      # rỗng
grep -rnE "LanguageSwitcher|updateLocale" resources/scripts/giapha/src --include=*.tsx --include=*.ts | grep -v "components/LanguageSwitcher.tsx"   # rỗng
git -C ../lacadev-client status --short    # rỗng (parent không đổi)
```
PHP-CLI và wp-cli của Local:
- PHP: `$HOME/Library/Application Support/Local/lightning-services/php-8.5.12+0/bin/darwin-arm64/bin/php`
- Socket: `$HOME/Library/Application Support/Local/run/J4s5RgxKZ/mysql/mysqld.sock`
- Site: `http://giaphahagia.local`

Lệnh `wp` chạy trong thư mục `app/public`. Nếu `wp` không kết nối được DB thì thêm `--path`, và truyền `-d mysqli.default_socket=...` qua biến `WP_CLI_PHP_ARGS`.

### 9. Ngoài phạm vi
- Trang công khai/SEO cho từng tổ tiên, block Gutenberg nhúng cây, PWA cho app.
- Sửa parent theme (kể cả `sw.js` gốc và CSP).
- Đổi giao diện bên trong app `/gia-pha` (giữ nguyên design system vui).
- Nội dung thật của dòng họ: người dùng tự thay sau khi `remove`, hoặc sửa trực tiếp trên dữ liệu mẫu.

### 10. Rủi ro
| Rủi ro | Cách xử lý |
|---|---|
| SCSS của jackacademy dùng biến/class JEA làm build lỗi | Khai báo đủ token ở 2.1; port từng partial và build lại sau mỗi partial |
| Template port gọi hàm không tồn tại ở site này | Grep mọi lời gọi hàm trong file port; chỉ gọi hàm có ở parent/child, hoặc bọc `function_exists` |
| `restoreBackup` từ chối payload (sai hướng quan hệ, sai UUID) | Đối chiếu `validateTransferPayload` và `docs/seed.sql`; validate trước khi ghi |
| `remove` xoá nhầm dữ liệu thật | Chỉ xoá theo manifest; `seed` từ chối khi đã có dữ liệu ngoài manifest |
| Không tải được gói `vi` (máy offline) | Ghi lại, để người dùng tự chọn trong Cài đặt → Tổng quan |
| Critical CSS sinh ra trước khi có trang | Chỉ chạy `yarn critical` sau khi seed (Q3) |

### 11. Quy trình
Làm lần lượt Q0 → Q1 → Q2 → Q3 trong cùng một lượt. Mỗi phase ghi kết quả vào EXECUTION_LOG, mục "Phase Qx", kèm tiêu chí "đạt khi". Chỉ dừng giữa chừng khi bị chặn (ví dụ thiếu quyền hay mạng); khi đó ghi rõ lý do và đổi STATUS thành `READY_FOR_REVIEW`. Xong Q3 thì đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW` và dừng lại.

## EXECUTION_LOG

### Phase Q0 — Chỉ tiếng Việt + Service Worker child + cấu hình build
- **Gói ngôn ngữ WP core `vi`:** Đã cài và kích hoạt qua WP-CLI (`wp language core install vi --activate`). `get_locale()` trả `vi`.
- **Gỡ đổi ngôn ngữ trong app `/gia-pha`:**
  - Đã gỡ `<LanguageSwitcher />` khỏi `AboutContent.tsx`, `HeaderMenu.tsx`, `PendingLockedScreen.tsx`, `DashboardHeader.tsx`.
  - `I18nProvider.tsx`: cố định `locale = 'vi'`, `document.documentElement.lang = 'vi'`, `setLocale` là no-op.
  - `src/lib/api/endpoints.ts`: gỡ `updateLocale`.
  - `src/test/setup-i18n.ts` và 5 bộ test (`kinshipText.test.ts`, `eventCardLabels.test.ts`, `eventHelpers.test.ts`, `icsExport.test.ts`, `dateHelpers.test.ts`): bỏ mock `laca-en_US-giapha.json`, giữ test tiếng Việt.
  - `tools/sync-i18n.mjs`: rút gọn còn 2 bước (`generate-messages.mjs` + cập nhật `theme/languages/laca.pot`), bỏ bước tạo `en_US.po`/`.mo`/`.json`.
  - PHP: gỡ `LocaleController::register()` trong `Rest/RestRoutes.php`, gỡ filter `ScriptTranslations` trong `Bootstrap.php`, gỡ `ScriptTranslations::applyUserLocale()` trong `Frontend/AppRoute.php`, gỡ `wp_set_script_translations()` và cố định `'locale' => 'vi'` trong `Frontend/AppAssets.php`.
  - Cập nhật `resources/scripts/giapha/UPSTREAM.md` ghi rõ các thay đổi Q0.
- **Service Worker & `config.json`:**
  - Tạo `resources/scripts/sw.js` ở child theme, loại trừ `/gia-pha` và `/gia-pha/*` khỏi cache SW.
  - Trỏ `resources/build/webpack.production.js` và `webpack.development.js` sang `../scripts/sw.js`.
  - Cập nhật `config.json`: `development.url = "http://giaphahagia.local"`, bổ sung `critical.urls` (`home: "/"`, `page: "/gioi-thieu/"`, `single: "/le-gio-to-ho-ha-nam-binh-ngo-2026/"`).
- **Kết quả kiểm tra Q0:**
  - `PHP85_LINT_OK` (0 lỗi cú pháp).
  - `yarn i18n:giapha`: chạy 2 bước (`[1/2] generate-messages.mjs` + `[2/2] Updating theme/languages/laca.pot`), exit 0.
  - `yarn typecheck:giapha`: 0 lỗi.
  - `yarn test:giapha`: `Test Suites: 53 passed, 53 total | Tests: 901 passed, 901 total`.
  - `yarn lint`: 0 error.
  - `yarn build:theme && yarn build:giapha`: thành công; `grep -c "gia-pha" dist/sw.js` = `1`.
  - Grep `LanguageSwitcher|updateLocale` trong `src/` (trừ file không còn dùng `components/LanguageSwitcher.tsx`): rỗng.

### Phase Q1 — Lớp giao diện "Laca Theme" + Font tự host + Shortcode công khai
- **Font tự host (OFL-1.1):**
  - Đã tải 15 tệp `.woff2` (`Be Vietnam Pro` 400/500/600 và `Noto Serif` 400/700, subset `vietnamese`, `latin-ext`, `latin`) vào `resources/fonts/` kèm `resources/fonts/LICENSE-fonts.txt`.
  - Khai báo `@font-face` (`font-display: swap` + `unicode-range`) trong `resources/styles/theme/base/_fonts.scss` (đường dẫn `../fonts/*.woff2`).
  - `app/hooks.php`: filter `lacadev_preload_fonts` đọc `dist/manifest.json` preload đúng 2 font (`fonts/be-vietnam-pro-400-vietnamese.89d2b6c228.woff2`, `fonts/noto-serif-700-vietnamese.874029aedd.woff2`); filter `lacadev_resource_hints` trả `[]` (không gọi Google Fonts).
- **Favicon:** Tạo `resources/images/favicon/favicon.svg` (nền `#8a1c1c`, viền `#b07d2b`, chữ "Hà" `#f3e7cf`) và `site.webmanifest`. (Máy không cài `rsvg-convert`/`PIL`, dùng SVG + manifest theo mục 4.8.)
- **Theme Options & Meta:**
  - `theme/setup/theme-options.php`: đăng ký trang Carbon Fields `Laca Theme` (`app-theme-options.php`) với 7 tab (Thương hiệu, Giao diện, Dòng họ, Liên hệ, Chân trang, Block Marketplace, Scripts), nhãn tiếng Việt chuẩn qua `__()`, không dùng hậu tố `currentLanguage()`.
  - `theme/setup/page_meta.php`: hộp `hide_breadcrumb`.
  - `theme/functions.php`: nạp `theme-options.php` và `page_meta.php`.
- **Shortcode công khai (`app/src/GiaPha/Frontend/PublicShortcodes.php`):**
  - `[giapha_thong_ke]`: tổng thành viên, số thế hệ (MAX `generation`), số gia đình (`marriage`), cache transient `giapha_public_stats_{DataVersion::get()}` TTL 12 giờ; trả chuỗi rỗng khi DB chưa có thành viên.
  - `[giapha_link_dang_ky]`: hiển thị nút "Đăng ký tài khoản" khi `users_can_register = 1`, rơi về "Đăng nhập" khi tắt, hoặc "Vào ứng dụng Gia phả" khi đã đăng nhập.
- **Templates & SCSS & JS:**
  - Đã tạo 8 template chính (`header.php`, `footer.php`, `front-page.php`, `page.php`, `home.php`, `single.php`, `archive.php`, `search.php`), 6 `template-parts/` (`breadcrumb`, `page-hero`, `post-hero`, `loop-post`, `share_box`, `comment-single`) và `page_templates/template-contact.php` (dùng `[laca_contact_form]` và `googlemap` đã kiểm soát).
  - Đã tạo `resources/styles/child.scss` + 17 partial trong `resources/styles/theme/` (chỉ khai báo hex tại `abstracts/_variables.scss`, palette `#8a1c1c` / `#6a1414` / `#b07d2b` / `#fbf9f4`).
  - Đã tạo `resources/scripts/theme/index.js` và 5 module (`sticky-header.js`, `floating-contact.js`, `share-popup.js`, `search-popup.js`, `overlay-a11y.js` dùng `MutationObserver` trên `#header-overlay`, không gắn trùng click lên `#btn-hamburger`).
- **Kết quả kiểm tra Q1:**
  - `PHP85_LINT_OK` (0 lỗi).
  - `grep -rniE "jea|JEA IELTS|Dream &middot;" theme app/hooks.php resources/styles resources/scripts/theme`: rỗng.
  - `grep -rnE "#[0-9a-fA-F]{3,8}\b" resources/styles --exclude=_variables.scss`: rỗng.
  - `yarn lint`: 0 error.
  - `yarn build:theme && yarn build:blocks && yarn build:giapha`: thành công; `http://giaphahagia.local/` trả HTTP 200, preload đúng 2 font `.woff2`, 0 request Google Fonts.

### Phase Q2 — Seeder dữ liệu mẫu WP-CLI (`wp giapha demo`)
- **Xác minh ngữ nghĩa `event_date` cho `yearly_lunar` (yêu cầu mục 6.3):**
  - Đã kiểm tra `app/src/GiaPha/Services/Validator.php::validateEventPayload` (kiểm tra `YYYY-MM-DD` bằng `checkdate($mo, $d, $y)` theo dương lịch) và `resources/scripts/giapha/src/utils/eventHelpers.ts::computeEvents` (`const lunar = recurrence === 'yearly_lunar' ? solarToLunar(y, m, d) : null`).
  - Kết luận: **`event_date` luôn lưu ngày DƯƠNG LỊCH (`YYYY-MM-DD`)**. Với `yearly_lunar`, ứng dụng đổi ngày dương đó sang âm lịch qua `solarToLunar` để lấy ngày/tháng âm lịch rồi lặp hằng năm theo lịch âm Việt Nam.
  - Do đó trong `family.json`, ngày dương lịch mốc 2025 đã được tính chính xác bằng `lunarToSolar` của chính app:
    - `"Giỗ tổ họ Hà"` (`10/03 ÂL`) → `2025-04-07` (round-trip `solarToLunar`: `10/03/2025 ÂL`, không nhuận; hiển thị 2027 là `16/04/2027 (Âm lịch: 10/03)`, trùng khớp tuyệt đối với Giỗ cụ Hà Văn Tổ).
    - `"Họp họ đầu xuân"` (`06/01 ÂL`) → `2025-02-03` (round-trip `solarToLunar`: `06/01/2025 ÂL`, không nhuận; hiển thị 2027 là `11/02/2027 (Âm lịch: 06/01)`).
  - Ngày mất cụ thủy tổ 01 (`10/03/1950 ÂL`) cũng được tính bằng `lunarToSolar(1950, 3, 10)` → `26/04/1950` dương lịch; toàn bộ 17 người đã mất có đủ ngày mất dương đều được tính `death_lunar_*` bằng `solarToLunar` (màn "Tính lại ngày giỗ âm lịch" báo **0 lệch**).
- **Cấu trúc triển khai Q2:**
  - `app/src/GiaPha/Demo/data/family.json`: 45 thành viên (6 đời, UUID `de000000-0000-4000-8000-000000000001..45`), 71 quan hệ (15 `marriage`, 54 `biological_child` từ cả cha lẫn mẹ, 2 `adopted_child` cho người 29 từ 14 & 18), 26 bản ghi riêng tư, 5 sự kiện tuỳ chỉnh.
  - `app/src/GiaPha/Demo/data/pages/*.html`: 8 trang Core Gutenberg blocks (`trang-chu`, `gioi-thieu`, `nha-tho-ho`, `toc-uoc`, `lich-gio-chap`, `huong-dan`, `tin-tuc`, `lien-he`).
  - `app/src/GiaPha/Demo/data/posts/*.html`: 5 bài viết tin tức năm 2026.
  - `app/src/GiaPha/Demo/data/site.php`, `DemoSeeder.php`, `DemoCommand.php`; đăng ký lệnh `giapha demo` trong `Bootstrap.php` chỉ khi `defined('WP_CLI') && WP_CLI`.
- **Kết quả chạy test tự động (`scratch/q2-demo-test.php`):**
  ```text
  PHP85_LINT_OK
  GD available: YES
  Registered page templates: {"page_templates\/template-contact.php":"Trang Liên hệ"}
  PASS [pre-seed persons=0]
  PASS [pre-seed no manifest]
  PASS [seed1 exit 0] — persons: 45, relationships: 71, private: 26, events: 5, gallery: 4, pages: 8, posts: 5, categories: 3, menus: 2, users: 5
  PASS [status1 exit 0]
  PASS [seeded persons=45] / [seeded relationships=71] / [seeded private=26] / [seeded events=5] / [seeded gallery=4] / [seeded gallery files=4]
  PASS [seeded blogname] / [seeded users_can_register=1] / [seeded theme option clan_name]
  PASS [Sample Page untouched after seed] / [Hello world untouched after seed]
  Shortcode [giapha_thong_ke]: 45 Thành viên được ghi chép | 6 Thế hệ truyền nối | 15 Gia đình trong phả hệ
  Shortcode [giapha_link_dang_ky]: <a class="btn-pill btn-pill--primary btn-pill--lg" href="http://giaphahagia.local/wp-login.php?action=register">Đăng ký tài khoản</a>
  PASS [seed2 refused exit 1] / [tables unchanged after refused seed2]
  PASS [remove without --yes refused exit 1]
  PASS [remove --yes exit 0]
  PASS [all wp_gp_* tables back to 0] / [all wp_options restored] / [nav_menu_locations restored] / [family_settings restored] / [theme_options restored]
  PASS [manifest deleted] / [gallery files removed] / [Sample Page preserved] / [Hello world preserved]
  PASS [final re-seed exit 0] / [5 demo user passwords generated] / [final status exit 0]
  ALL Q2 TESTS PASSED!
  ```
- Trạng thái DB hiện tại: **ĐÃ SEED** để người dùng kiểm tra ngay.

### Phase Q3 — Critical CSS, Kiểm tra lệnh bắt buộc & Chụp ảnh Chrome Headless
- **Critical CSS (`yarn build` bao gồm `yarn critical` sau khi seed):**
  ```text
  Starting Critical CSS generation for 3 page type(s)...
  Extracting critical CSS [home] from: http://giaphahagia.local/?lacadev_no_critical=1
  ✅ critical-home.css (30.5 KB)
  Extracting critical CSS [page] from: http://giaphahagia.local/gioi-thieu/?lacadev_no_critical=1
  ✅ critical-page.css (26.2 KB)
  Extracting critical CSS [single] from: http://giaphahagia.local/le-gio-to-ho-ha-nam-binh-ngo-2026/?lacadev_no_critical=1
  ✅ critical-single.css (27.2 KB)
  ✨  Done in 46.58s.
  ```
  `grep -rn "lixroastery" dist/styles/critical-home.css dist/styles/critical-page.css dist/styles/critical-single.css dist/styles/critical.css`: `(none)`.
- **Output các lệnh kiểm tra bắt buộc (mục 8):**
  - `find app theme -name '*.php' -not -path '*/node_modules/*' -print0 | xargs -0 -n1 "$PHP85" -l`: `PHP85_LINT_OK` (0 lỗi).
  - `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `critical` đều thành công).
  - `yarn lint`: exit 0 (`lint:scripts` 0 error / 160 warnings upstream; `lint:styles` 0 error).
  - `yarn test:giapha`: `Test Suites: 53 passed, 53 total | Tests: 901 passed, 901 total` (3.54s).
  - `yarn typecheck:giapha`: exit 0 (0 lỗi).
  - `yarn i18n:giapha`: exit 0 (`[1/2] generate-messages.mjs` + `[2/2] Updating theme/languages/laca.pot`).
  - `grep -rniE "jea|JEA IELTS" theme app/hooks.php resources/styles resources/scripts/theme`: rỗng.
  - `grep -rnE "LanguageSwitcher|updateLocale" resources/scripts/giapha/src --include='*.tsx' --include='*.ts' | grep -v "components/LanguageSwitcher.tsx"`: rỗng.
  - `git -C ../lacadev-client status --short -- .`: rỗng (`PARENT_DIR_CHANGES=0`, parent theme không thay đổi).
- **Kiểm định giao diện bằng Chrome Headless (`scratch/q3-e2e-screenshots.mjs` + `scratch/q3-extra-spa-shots.mjs`):**
  - Tổng cộng **34 ảnh chụp** lưu tại `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/q3-screenshots/`:
    - Công khai (1440px & 390px, 20 ảnh): `public-{home,gioi-thieu,toc-uoc,lich-gio-chap,tin-tuc,single-post,lien-he,search,404,wp-login}-{1440,390}.png`.
    - Ứng dụng `/gia-pha/*` (14 ảnh): `giapha-tree-1440.png`, `giapha-tree-390.png`, `giapha-mindmap-1440.png`, `giapha-members-1440.png`, `giapha-members-list-1440.png`, `giapha-member-21-1440.png`, `giapha-kinship-42-13-1440.png`, `giapha-events-1440.png`, `giapha-stats-1440.png`, `giapha-gallery-1440.png`, `giapha-data-check-1440.png`, `giapha-lineage-1440.png`, `giapha-pending-1440.png`, `giapha-locked-1440.png`.
  - **Kết quả kiểm định tự động (0 thất bại):**
    - 0 lỗi console, 0 pageerror, 0 response HTTP ≥ 400 (trừ `/khong-ton-tai-404/` chủ đích).
    - 0 tràn ngang trên cả 1440px và 390px.
    - Đúng 1 thẻ `<h1>` trên mọi trang công khai; 100% nút chỉ icon có `aria-label`; chữ thường đạt tương phản ≥ 4.5:1; 0 link Google Fonts ngoài.
    - Tương tác công khai: popup tìm kiếm mở → AJAX search `"giỗ"` trả kết quả → nhấn `Esc` đóng và trả focus về `#btn-search-open`; overlay menu 390px mở → nhấn `Esc` đóng và trả focus về `#btn-hamburger`.
    - Ứng dụng `/gia-pha/*`:
      - Cây & Mindmap (đã mở rộng): hiện đủ 6 đời, 2 vợ của cụ 01 (Hiền, Lành), 2 vợ của 15 (Xuân, Hạnh), con nuôi 29 (Hà Thị Yến), cặp sinh đôi 35/36 (Hà Thị An, Hà Thị Ái), đời 6 (Hà Quang Phát, Hà Bảo Châu).
      - Chi tiết thành viên 21 (`Hà Quang Minh`): hiển thị đủ thông tin riêng tư (`0900 000 021`, `Kỹ sư xây dựng (hưu trí)`, `Quận Hoàn Kiếm, Hà Nội (mẫu)`) và 3 ảnh gắn thẻ.
      - Tra cứu danh xưng giữa 42 (`Hà Quang Phát`) và 13 (`Phạm Văn Đức`): `Ông họ` / `Cháu họ` (tổ tiên chung: Hà Văn Tổ).
      - Thư viện ảnh: cả 4 ảnh mẫu tải thành công (`naturalWidth > 0`, URL ký HMAC HTTP 200).
      - Kiểm tra dữ liệu & Sao lưu: "Tính lại ngày giỗ âm lịch" báo **0 lệch**; "Người có thể trùng" phát hiện đúng 1 cặp trùng (`Hà Quang Minh` 21 & 45); "Kiểm tra dữ liệu" phát hiện đúng cảnh báo cho `Hà Văn Đạo` (44, thiếu năm sinh & năm mất) và bản ghi rời 45.
      - Thứ tự gia phả (`LineageManager`): 0 lệch thế hệ trên toàn bộ 44 người có quan hệ (01–44); chỉ hiển thị 3 dòng do thiết kế chủ đích (bản ghi trùng rời 45 chưa có quan hệ và thứ tự chữ cái cặp sinh đôi 35/36 cùng ngày sinh).
      - `demo-choduyet` → màn "Tài khoản chờ duyệt" (`lang="vi"`, không có nút đổi ngôn ngữ); `demo-bikhoa` → màn "Tài khoản đã bị khoá" (`lang="vi"`, không có nút đổi ngôn ngữ).

### File người dùng tự xoá (không tự xoá theo SAFETY RULES)
- `app/src/GiaPha/I18n/ScriptTranslations.php` (không còn dùng sau Q0)
- `app/src/GiaPha/Rest/LocaleController.php` (không còn dùng sau Q0)
- `resources/scripts/giapha/src/components/LanguageSwitcher.tsx` (không còn dùng sau Q0)
- `resources/scripts/giapha/src/pages/PlaceholderPage.tsx` (tồn dư từ GP-01)
- `theme/languages/en_US.po`, `theme/languages/en_US.mo`, `theme/languages/laca-en_US-giapha.json` (tệp dịch tiếng Anh không còn dùng sau Q0)
- `dist/styles/critical-journal.css`, `dist/styles/critical-page-hero.css` (Critical CSS cũ của starter trước GP-02)

### FINAL Checklist
- [x] Q0: WordPress core tiếng Việt (`vi`), app `/gia-pha/*` chỉ tiếng Việt, không còn `LanguageSwitcher`/`updateLocale`, `sync-i18n.mjs` chỉ còn 2 bước, child `resources/scripts/sw.js` loại trừ `/gia-pha/*`, `config.json` trỏ `http://giaphahagia.local`.
- [x] Q1: Trang `Laca Theme` (`app-theme-options.php`) 7 tab đầy đủ nhãn tiếng Việt; 2 font tự host (`Be Vietnam Pro`, `Noto Serif`) preload đúng 2 file woff2; đủ template, SCSS (không hex ngoài `_variables.scss`, không dấu vết JEA), JS (Esc + focus trap), shortcode `[giapha_thong_ke]` và `[giapha_link_dang_ky]`.
- [x] Q2: Lệnh WP-CLI `wp giapha demo seed|status|remove --yes` hoàn chỉnh; kiểm thử trọn vòng `seed → status → refused seed2 → remove --yes (khôi phục sạch 100%) → re-seed` pass hoàn toàn; kết thúc ở trạng thái ĐÃ SEED.
- [x] Q3: Critical CSS sinh từ `giaphahagia.local` (không dính `lixroastery`); toàn bộ lệnh mục 8 pass; đủ 34 ảnh chụp Chrome headless ở 1440px và 390px với 0 lỗi console/HTTP/overflow/a11y.
- [x] Ràng buộc an toàn: chỉ sửa trong `lacadev-client-child`, parent `lacadev-client` không đổi, không xoá file, không cài thêm package, không commit/push, không để dev server chạy nền.

### Lượt 1 — U1–U3
- **i18n (`generate-messages.mjs` + `yarn i18n:giapha`):**
  - Thêm 12 khóa tiếng Việt (`siteHome`, `backToSiteHome`, `spouseWifeIndex`, `spouseHusbandIndex`, `spousePartnerIndex`, `unknownMother`, `unknownFather`, `unknownOtherParent`, `mindmapWithSpouse`, `mindmapWithSpouseLabeled`, `viewKinship`, `kinshipShort`) vào `localExtraVi` trong `resources/scripts/giapha/tools/generate-messages.mjs`, sinh ra `src/lib/i18n/messages.ts` qua `@wordpress/i18n` (`__`/`_x`) và cập nhật `theme/languages/laca.pot`.
  - Cập nhật bảng ánh xạ trong `resources/scripts/giapha/UPSTREAM.md` cho toàn bộ file sửa ở U1–U3.
- **U1 — Đường quay về trang chủ site trong `/gia-pha/*`:**
  - `src/app/config.ts`: bổ sung getter `config.homeUrl` (trỏ `getAppConfig().homeUrl`).
  - `src/components/DashboardHeader.tsx`: thêm thẻ `<a href={config.homeUrl}>` (KHÔNG dùng `next/link`) với icon `Home`, `className='vui-btn shrink-0'`, `data-variant='quiet'`, hiện icon + chữ "Trang chủ" từ `sm` trở lên, chỉ hiện icon + `aria-label` trên mobile, kèm vạch ngăn `border-l border-line h-6` trước logo app (logo vẫn giữ link `/dashboard`).
  - `src/components/HeaderMenu.tsx`: thêm `<a href={config.homeUrl}>` "Về trang chủ" (icon `Home`) ngay tại separator cuối, trước mục "Giới thiệu".
  - Xác nhận hai chiều: menu công khai `"Menu chính"` trên `http://giaphahagia.local/` đã có mục `"Gia phả"` → `/gia-pha/` (và nút header `"Vào gia phả"` khi đã đăng nhập).
  - Kiểm định Chrome headless:
    - Desktop 1440px: `Trang chủ` (`href="http://giaphahagia.local/"`), bấm chuyển về đúng `http://giaphahagia.local/` (full reload, 0 lỗi console); menu tài khoản có `Về trang chủ` ngay trước `Giới thiệu`.
    - Mobile 390px: chỉ hiện icon + `aria-label="Trang chủ"`, `overflow=false`.
- **U2 — Tách nhánh riêng cho người có ≥ 2 vợ/chồng (Sơ đồ cây & Mindmap):**
  - `src/utils/treeHelpers.ts`:
    - Thêm hàm thuần `spouseRankFromNote(note)` đọc thứ tự tiếng Việt ("Vợ cả"→1, "Vợ hai"→2, "vợ 3"→3, "Chồng trước"→1, "Vợ sau"→2, "Vợ thứ ba"→3, không khớp→`Infinity`), đặt làm tiêu chí ưu tiên đầu tiên trong `compareSpouses`.
    - Thêm hàm thuần `groupChildrenBySpouse(personId, adj, spouses, options?)`: giữ nguyên 1 nhóm khi `spouses.length < 2`; tách mỗi vợ/chồng thành 1 nhóm (gồm con chung `biological_child`/`adopted_child` và con riêng của vợ/chồng) + nhóm cuối `spouse: null` ("Chưa rõ mẹ"/"Chưa rõ cha") cho con chỉ nối với người chính.
  - `src/components/FamilyNodeCard.tsx`: thêm prop `badgeLabel` hiển thị nhãn thứ tự hôn nhân (`text-xs text-ink-muted`) ngay trên tên trong thẻ vợ/chồng.
  - `src/components/FamilyTreeNodeRenderer.tsx`:
    - 0–1 vợ/chồng: giữ nguyên bố cục thẻ ghép ngang.
    - ≥ 2 vợ/chồng: hàng người chính chỉ hiện thẻ của chính họ + nút thu/mở cả cụm; tầng trung gian bên dưới là `<ul>` các `SpouseBranchNode` (mỗi nhánh có nút thu/mở riêng theo key `${personId}:${spouseId}` hoặc `${personId}:__unknown__`, thẻ placeholder viền đứt không avatar cho nhánh chưa rõ).
    - **Thiết kế `data-level` cho `equalizeNodeHeights`:** gắn `data-level={`${level}.5`}` (vd `"0.5"`, `"2.5"`) cho tầng vợ/chồng trung gian. Lý do: `equalizeNodeHeights` nhóm theo chuỗi `data-level`, nên các thẻ vợ/chồng cùng tầng trung gian tự cân chiều cao với nhau mà không làm kéo giãn hay lệch chiều cao các hàng thế hệ chính (`"0"`, `"1"`, `"2"`...), đồng thời con ở tầng dưới vẫn giữ nguyên `level + 1` nên `computeAutoCollapsed`/`buildNodeChildrenMap` vẫn khớp đúng tầng thế hệ.
  - `src/components/MindmapNode.tsx`: khi `spouses.length >= 2`, nhóm con theo từng vợ/chồng với dòng tiêu đề nhỏ `"Với {tên vợ} ({nhãn})"` (vd `"Với Nguyễn Thị Hiền (Vợ cả)"`, `"Với Trần Thị Lành (Vợ hai)"`, `"Với Đinh Thị Xuân (Vợ trước)"`, `"Với Mai Thị Hạnh (Vợ sau)"`). 0–1 vợ/chồng giữ nguyên; Bong bóng không đổi.
  - Dữ liệu mẫu (`app/src/GiaPha/Demo/data/family.json`): bổ sung `note` cho 4 quan hệ hôn nhân (01–02 `"Vợ cả"`, 01–03 `"Vợ hai"`, 15–19 `"Vợ trước"`, 15–20 `"Vợ sau"`), đã re-seed DB local bằng `wp giapha demo remove --yes && wp giapha demo seed`.
  - Unit tests (`src/utils/treeHelpers.test.ts`): bổ sung 7 test mới cho `spouseRankFromNote`, `compareSpouses` theo rank note, và 5 kịch bản `groupChildrenBySpouse` (2 vợ có con riêng, con chỉ nối người chính → "Chưa rõ mẹ", con riêng của vợ, con nuôi `adopted_child`, lọc ẩn dâu còn ≤ 1 vợ rơi về chế độ cũ).
  - Kiểm định Chrome headless + Xuất PNG:
    - Cây (`?view=tree`): `Hà Văn Tổ` tách 2 nhánh (`💍 Vợ cả Nguyễn Thị Hiền` → `Hà Văn Trưởng`, `Hà Thị Mai`; `💍 Vợ hai Trần Thị Lành` → `Hà Văn Thứ`); `Hà Văn Lộc` (15) tách 2 nhánh (`💍 Vợ trước Đinh Thị Xuân` → `Hà Văn Nam`; `💍 Vợ sau Mai Thị Hạnh` → `Hà Văn Bắc`); người 1 vợ (`Hà Văn Trưởng + Lê Thị Gấm`) giữ nguyên 1 thẻ.
    - Thu/mở riêng nhánh `Trần Thị Lành` hoạt động độc lập (`hidHaVanThu=true`, `keptHaVanTruong=true`).
    - Xuất PNG (`Xuất file` → PNG) thành công với layout mới: `giapha-sodo-2026-12-25.png` (611.210 bytes), lưu tại `u2-tree-export.png`.
- **U3 — Lối vào tra cứu xưng hô & kiểm chứng 5 cặp dữ liệu mẫu:**
  - `src/pages/MemberDetailPage.tsx` và `src/components/modal/MemberDetailModal.tsx`: thêm nút **"Xem cách xưng hô"** (icon `GitMerge`) → `/dashboard/kinship?p1={id}` (dùng `next/link`, tự đóng modal khi bấm).
  - `src/components/BaseToolbar.tsx`: thêm nút **"Xưng hô"** (icon `GitMerge`) cuối nhóm công cụ bên phải cạnh "Hiển thị", "Xuất file" → `/dashboard/kinship`.
  - `src/components/KinshipFinder.tsx`: xử lý deep-link `?p1=`/`?p2=` sạch (khi URL chỉ có `?p1=` thì để trống `p2` thay vì ghép nhầm `localStorage` cũ; đồng bộ khi `searchParams` đổi).
  - Xác nhận luồng 2 lần bấm: bấm thẻ `Hà Quang Minh` trên cây → bấm `"Xem cách xưng hô"` trong modal → chuyển tới `/gia-pha/kinship?p1=de000000-0000-4000-8000-000000000021` với `Thành viên A = Hà Quang Minh (1958)`, `Thành viên B = Chọn thành viên...`.
  - **Kết quả thật `KinshipFinder` cho 5 cặp mẫu (0 sai lệch, không cần sửa `utils/kinship*`):**
    1. Cháu nội đời 4 (`Hà Quang Minh`) ↔ Thủy tổ (`Hà Văn Tổ`): **Cụ ông (ông cố) nội / Chắt** (`Quan hệ Trực hệ — Tổ tiên chung: Hà Văn Tổ`, cách 3 đời).
    2. Con vợ cả (`Hà Văn Trưởng`) ↔ Con vợ hai (`Hà Văn Thứ`): **Em trai / Anh trai** (`Anh chị em ruột — Tổ tiên chung: Hà Văn Tổ`).
    3. Cháu ngoại (`Phạm Văn Đức`) ↔ Ông ngoại (`Hà Văn Tổ`): **Ông ngoại / Cháu** (`Quan hệ Trực hệ — Tổ tiên chung: Hà Văn Tổ`, cách 2 đời).
    4. Con nuôi (`Hà Thị Yến`) ↔ Cha nuôi (`Hà Văn Phúc`): **Bố / Con** (`Quan hệ Trực hệ — Tổ tiên chung: Hà Văn Phúc`, cách 1 đời).
    5. Hai người họ xa đời 5 (`Hà Quang Khánh` ↔ `Hà Minh Tuấn`): **Em họ / Anh họ** (`Anh em họ Nội — Tổ tiên chung: Hà Văn Tổ`, đều cách 4 đời).
- **Output các lệnh kiểm tra bắt buộc (Lượt 1):**
  - `php -l` (Local PHP 8.5): `PHP85_LINT_OK` (0 lỗi).
  - `yarn i18n:giapha`: `[1/2] generate-messages.mjs` (`keys: 1237`, `giaphaPotEntries: 1221`) + `[2/2] Updating theme/languages/laca.pot` — exit 0.
  - `yarn typecheck:giapha`: exit 0 (0 lỗi).
  - `yarn test:giapha`: `Test Suites: 53 passed, 53 total` (bao gồm 7 unit test mới trong `treeHelpers.test.ts`).
  - `yarn lint`: exit 0 (`lint:scripts` 0 error; `lint:styles` 0 error).
  - `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `critical`: `critical-home.css 30.5 KB`, `critical-page.css 26.2 KB`, `critical-single.css 27.2 KB`).
  - Grep chuỗi tiếng Việt ghi cứng trong các file JSX/TSX mới sửa: 0 chuỗi UI (chỉ 1 dòng comment JSDoc trong `FamilyTreeNodeRenderer.tsx`).
  - `git -C ../lacadev-client status --short -- .`: `0` (parent theme không đổi).
- **Ảnh chụp kiểm định Chrome headless (14 ảnh, 0 thất bại, 0 lỗi console, 0 HTTP ≥ 400):**
  Thư mục `/Users/lacadev/.gemini/antigravity/brain/390f6b1c-dae1-4e2b-bf43-f475abc942e3/scratch/u1-u3-screenshots/`:
  - U1: `u1-header-menu-1440.png`
  - U2: `u2-tree-multi-spouse-1440.png`, `u2-tree-multi-spouse-390.png`, `u2-tree-export.png`, `u2-mindmap-multi-spouse-1440.png`, `u2-mindmap-multi-spouse-390.png`
  - U3: `u3-modal-kinship-btn-1440.png`, `u3-kinship-prefilled-p1-1440.png`, `u3-member-detail-kinship-btn-1440.png`, `u3-kinship-pair1-chaunoi-thuyto-1440.png`, `u3-kinship-pair2-voca-vohai-1440.png`, `u3-kinship-pair3-chaungoai-ongngoai-1440.png`, `u3-kinship-pair4-connuoi-chanuoi-1440.png`, `u3-kinship-pair5-hoxa-doi5-1440.png`

### Lượt 2 — V1–V2
- **V1 (`spouseRankFromNote` bỏ `(?:\b|$)` + bổ sung 5 case test):**
  - `resources/scripts/giapha/src/utils/treeHelpers.ts`: đổi regex thành `/^(?:vợ|chồng)\s+(?:thứ\s+)?([^\s,.;:()–—-]+)/u` (không dùng `\b` vốn chỉ hiểu ASCII; lớp ký tự greedy tự dừng ở khoảng trắng / dấu phân cách kể cả khi từ kết thúc bằng chữ tiếng Việt có dấu).
  - `resources/scripts/giapha/src/utils/treeHelpers.test.ts`: bổ sung 5 assertion kiểm tra: `"Vợ cả (đã mất)"` → `1`, `"vợ cả, mất 1950"` → `1`, `"Vợ tư (lẽ)"` → `4`, `"Vợ kế"` → `2`, `"Chồng trước – li hôn"` → `1`.
- **V2 (`app/hooks.php` giữ nguyên thụt lề gốc 4 dấu cách):**
  - Trả lại nguyên trạng các dòng có sẵn của starter (4 dấu cách, không đổi dòng tiêu đề `// CHILD HOOKS — thêm hooks riêng của site bên dưới`), và thống nhất 4 dấu cách cho toàn bộ đoạn hook thêm mới.
  - Tóm tắt `git diff app/hooks.php`:
    ```text
    app/public/wp-content/themes/lacadev-client-child/app/hooks.php | 153 +++++++++++++++++++++
    1 file changed, 153 insertions(+)
    REMOVED_LINES_COUNT=0
    ```
- **Ghi nhận thẩm mỹ (không chặn, đã tiện tay chỉnh gọn):**
  - `FamilyNodeCard.tsx` + `FamilyTreeNodeRenderer.tsx`: thêm prop `ringPlacement?: 'seam' | 'corner'`; thẻ vợ/chồng ở nhánh riêng đặt icon nhẫn vào góc trên phải bên trong thẻ (`top-1.5 right-1.5`) thay vì đè lên viền trái.
- **Kết quả kiểm tra Lượt 2:**
  - `php -l app/hooks.php` (Local PHP 8.5): `No syntax errors detected in app/hooks.php`
  - `yarn test:giapha`: `Test Suites: 53 passed, 53 total | Tests: 908 passed, 908 total` (3.654 s)
  - `yarn typecheck:giapha`: exit 0 (0 lỗi)
  - `yarn lint`: exit 0 (`lint:scripts` 0 error / 160 warnings upstream; `lint:styles` 0 error)
  - `yarn build:giapha`: exit 0 (đã build lại `dist/giapha/app.js` mang bản sửa V1 & `ringPlacement`)

## REVIEW_FEEDBACK

## FINAL_REPORT

**GP-02 — ĐẠT (review lượt 3, 2026-12-25).** Bản có đủ feedback các lượt trước: `/private/tmp/claude-501/s/086752764612/scratchpad/TASK_STATE.gp02-before-done.md` (thư mục tạm).

### Kết quả
- **Q0 — chỉ tiếng Việt:** WP core `vi`, app cố định tiếng Việt, bỏ UI/API đổi ngôn ngữ; câu chữ vẫn qua `__()` domain `laca`. SW riêng của child loại trừ `/gia-pha`. Critical CSS lấy từ `giaphahagia.local`.
- **Q1 — lớp giao diện "Laca Theme":** trang cài đặt Laca Theme (có tab Dòng họ), header/footer/template trang–bài–tìm kiếm–liên hệ, SCSS tông đỏ son/vàng đồng, 2 font tự host, shortcode `[giapha_thong_ke]`, `[giapha_link_dang_ky]`.
- **Q2 — dữ liệu mẫu:** `wp giapha demo seed|status|remove --yes` (gỡ theo manifest, khôi phục option). Họ Hà 6 đời 45 người, 8 trang, 5 bài, 5 sự kiện, 2 menu, 5 tài khoản mẫu. DB local đang ở trạng thái ĐÃ SEED.
- **Q3 — kiểm tra:** ảnh chụp 1440/390, a11y, toàn bộ lệnh build/lint/test.
- **U1:** nút "Trang chủ" trên header app + mục "Về trang chủ" trong menu tài khoản (thẻ `<a>` thoát app).
- **U2:** người ≥ 2 vợ/chồng: mỗi vợ/chồng một nhánh có nhãn ("Vợ cả", "Vợ hai"…), nhánh "Chưa rõ mẹ/cha", thu/mở riêng; Mindmap nhóm con theo vợ; 0–1 vợ giữ nguyên.
- **U3:** nút "Xem cách xưng hô" (modal + trang chi tiết, chọn sẵn người đó) và nút "Xưng hô" trên thanh công cụ cây; 5 cặp mẫu ra đúng danh xưng.
- **V1–V2:** sửa regex `spouseRankFromNote` (kèm test cho ghi chú có chữ phía sau); `app/hooks.php` chỉ còn dòng thêm mới (153+/0−).

### Reviewer tự kiểm (lượt 2 + 3)
`yarn typecheck:giapha` exit 0 · `yarn test:giapha` 908/908 · `yarn lint` 0 lỗi (160 cảnh báo có sẵn từ upstream) · `yarn build` exit 0 (lượt 2; lượt 3 chỉ đổi TSX đã qua `build:giapha`) · `php -l` 60 file sạch · trang công khai 200, `/gia-pha/` chưa đăng nhập → wp-login, `<html lang="vi">`.

### Còn lại / cho người dùng
- **Tự xoá file thừa** (agent không xoá file): danh sách ở EXECUTION_LOG mục "File người dùng tự xoá", cộng 3 file từ GP-01 (2 ảnh `.webp` trong `uploads/giapha-private/avatars/2026/` và `PlaceholderPage.tsx`) nếu chưa xoá.
- **Deploy:** rule nginx chặn `uploads/giapha-private` (xem `archive/GP-01-TASK_STATE.md`). Trước khi lên site thật: `wp giapha demo remove --yes` rồi nhập dữ liệu thật.
- **Không chặn:** `sw.js` so cứng `/gia-pha` (hỏng nếu WP cài thư mục con).
- **Chưa commit:** phần lớn file của child theme chưa được git theo dõi.
