# Gutenberg Blocks (Child Theme)

Đặt các block riêng của site trong thư mục bucket theo tên site:

```
block-gutenberg/<site>-blocks-site/block-xxx/
├── block.json
├── index.js
├── edit.js
├── render.php
└── style.scss
```

- Tái sử dụng các helper dùng chung trong `block-gutenberg/utils/` (`inspector-panels.js`, `preview.js`, `google-fonts-vi.js`, `typography.js`, `style.js`, `video.js`) cùng các PHP helper tương ứng trong `app/helpers/`.
- Build tất cả block (parent + child) bằng lệnh:

```bash
yarn build:blocks
```
