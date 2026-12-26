/**
 * The internal dependencies.
 */
const utils = require('../lib/utils');
const path = require('path');

// Trỏ trực tiếp source scripts về parent theme
const parentSrc    = path.resolve(__dirname, '../../../../lacadev-client/resources/scripts');
const parentStyles = path.resolve(__dirname, '../../../../lacadev-client/resources/styles');
const childSrc     = path.resolve(__dirname, '../../scripts');

const isParentTarget = process.env.LACA_BUILD_TARGET === 'parent';

const parentEntries = {
  'admin': path.join(parentSrc, 'admin/index.js'),
  'login': path.join(parentSrc, 'login/index.js'),
  'editor': path.join(parentSrc, 'editor/index.js'),
  'laca-seo': [
    path.join(parentSrc, 'admin/laca-seo/index.js'),
    path.join(parentStyles, 'admin/laca-seo/index.scss'),
  ],
  'laca-seo-editor': [
    path.join(parentSrc, 'admin/laca-seo/editor.js'),
    path.join(parentStyles, 'admin/laca-seo/editor.scss'),
  ],
};

const childEntries = {
  'theme': path.join(parentSrc, 'theme/index.js'),
  'admin': path.join(parentSrc, 'admin/index.js'),
  'login': path.join(parentSrc, 'login/index.js'),
  'editor': path.join(parentSrc, 'editor/index.js'),
  // Child theme: SCSS override + custom JS
  // Dùng array entry để webpack bundle cả 2 vào dist/child.js + dist/styles/child.css
  'child': [
    utils.srcStylesPath('child.scss'),
    path.join(childSrc, 'theme/index.js'),
  ],
  // Vá CSS cho form đăng ký / quên mật khẩu / đặt lại mật khẩu trên wp-login.php
  'login-child': utils.srcStylesPath('login-child.scss'),
  // CSS dùng chung trong Gutenberg editor iframe (font, token, nút pill, gp-common)
  'editor-child': utils.srcStylesPath('editor-child.scss'),
  // Laca SEO Admin Bundle (Phase 0 & 1)
  'laca-seo': [
    path.join(parentSrc, 'admin/laca-seo/index.js'),
    path.join(parentStyles, 'admin/laca-seo/index.scss'),
  ],
  // Laca SEO Editor Bundle (Phase 2)
  'laca-seo-editor': [
    path.join(parentSrc, 'admin/laca-seo/editor.js'),
    path.join(parentStyles, 'admin/laca-seo/editor.scss'),
  ],
};

module.exports = isParentTarget ? parentEntries : childEntries;
