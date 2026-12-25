# La Cà Dev - Client Child (Starter)

Child theme trống (starter) cho theme gốc `lacadev-client`. Dùng làm nền khi khởi tạo dự án mới.

## Bắt đầu dự án mới

1. Copy cả hai thư mục `lacadev-client` (parent) và `lacadev-client-child` (child) sang `wp-content/themes/` của site mới.
2. Mở `theme/style.css` và đổi `Theme Name`, `Description` cho phù hợp với dự án. **Không đổi** `Template` (`lacadev-client/theme`) và `Text Domain` (`laca`).
3. Tạo file cấu hình local và cập nhật `development.url`:
   ```bash
   cp config.json.dist config.json
   ```
4. Cài dependency và build:
   ```bash
   yarn install
   yarn build      # build theme + blocks + critical CSS
   # hoặc khi dev local:
   yarn dev
   ```
5. Vào `wp-admin` → **Appearance → Themes** và kích hoạt child theme.

## Nơi thêm code riêng cho dự án

- **Gutenberg blocks:** `block-gutenberg/<site>-blocks-site/block-xxx/` (dùng lại `block-gutenberg/utils/*`, build bằng `yarn build:blocks`).
- **SCSS:** `resources/styles/theme/` và `@use` trong `resources/styles/child.scss`.
- **JS:** `resources/scripts/theme/` và import trong `resources/scripts/theme/index.js`.
- **Setup PHP (menus, theme options, meta box…):** thêm file trong `theme/setup/` và `require_once` trong `theme/functions.php`.
- **Hooks & filters:** thêm vào `app/hooks.php`.
- **Template override:** đặt trong `theme/` (chỉ thêm file cần ghi đè parent).

## Lưu ý

- Lệnh `yarn build:parent` chỉ dùng khi phát hành phiên bản mới của parent `lacadev-client` trên repo hub, không cần chạy khi phát triển site con.
