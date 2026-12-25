/* eslint-disable no-console */
/**
 * Critical CSS Generator
 * Run via: yarn critical
 */
const fs = require('fs');
const path = require('path');

// Allow skipping critical CSS generation in environments where Chromium can't launch
// Usage: SKIP_CRITICAL=1 yarn build
if (process.env.SKIP_CRITICAL === '1') {
    console.log('ℹ️  SKIP_CRITICAL=1, skipping Critical CSS generation.');
    process.exit(0);
}

const configPath = path.resolve(__dirname, '../../config.json');
const fallbackConfigPath = path.resolve(__dirname, '../../config.json.dist');
const config = fs.existsSync(configPath)
    ? require(configPath)
    : (fs.existsSync(fallbackConfigPath) ? require(fallbackConfigPath) : {});

// Get dev URL from config or fallback
const baseUrl = (config.development && config.development.url)
    ? config.development.url.replace(/\/+$/, '')
    : 'http://example.local';

// Danh sách URL trích critical CSS: đọc từ config.json -> critical.urls (vd { "home": "/", "page": "/contact/" }),
// mặc định chỉ trích trang chủ thành critical-home.css + critical.css.
// ?lacadev_no_critical=1: lấy CSS gốc dạng blocking để critical không bỏ sót rule.
const configuredUrls = (config.critical && config.critical.urls && typeof config.critical.urls === 'object')
    ? config.critical.urls
    : { home: '/' };

const sampleUrls = Object.fromEntries(
    Object.entries(configuredUrls).map(([type, target]) => {
        const url = /^https?:\/\//i.test(target)
            ? target
            : `${baseUrl}/${String(target).replace(/^\/+/, '')}`;
        return [type, url];
    })
);

console.log(`Starting Critical CSS generation for ${Object.keys(sampleUrls).length} page type(s)...`);

// Resolve paths
const distPath = path.resolve(__dirname, '../../dist/');

// Dimensions to check
const dimensions = [
    {
        height: 640,
        width: 360, // Mobile
    },
    {
        height: 1024,
        width: 768, // Tablet
    },
    {
        height: 900,
        width: 1200, // Desktop
    },
];

(async () => {
    try {
        const { generate } = await import('critical');
        const puppeteer = require('puppeteer');
        // Prefer system Chrome over old bundled Chromium which times out on macOS 15+
        const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
        const browserLaunchOptions = {
            headless: true,
            timeout: 120000,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors'],
        };
        const penthouseArgs = {
            blockJSRequests: true,
            timeout: 120000,
            pageLoadSkipTimeout: 15000,
            renderWaitTime: 1000,
            forceInclude: [/\.header/, /\.menu-item/],
            puppeteer: {
                getBrowser: () => puppeteer.launch(browserLaunchOptions),
                pageGotoOptions: {
                    waitUntil: 'domcontentloaded',
                    timeout: 60000,
                },
            },
        };
        if (fs.existsSync(systemChrome)) {
            browserLaunchOptions.executablePath = systemChrome;
        }

        const stylesDir = path.join(distPath, 'styles');
        fs.mkdirSync(stylesDir, { recursive: true });

        // Trích @font-face từ child.css (nếu site có khai báo font riêng) và đổi đường dẫn tương đối.
        const themeDirName = path.basename(path.resolve(__dirname, '../..'));
        const fontBaseUrl = `/wp-content/themes/${themeDirName}/dist/fonts/`;
        const childCssPath = path.join(stylesDir, 'child.css');
        const fontFaceCss = fs.existsSync(childCssPath)
            ? (fs.readFileSync(childCssPath, 'utf8').match(/@font-face\{[^}]*\}/g) || [])
                  .join('')
                  .replace(/url\(\.\.\/fonts\//g, `url(${fontBaseUrl}`)
            : '';

        const cookie = process.env.CRITICAL_COOKIE || '';
        const requestHeaders = cookie ? { Cookie: cookie } : {};

        for (const [type, url] of Object.entries(sampleUrls)) {
            try {
                const src = `${url}${url.includes('?') ? '&' : '?'}lacadev_no_critical=1`;
                console.log(`Extracting critical CSS [${type}] from: ${src}`);
                const result = await generate({
                    base: distPath,
                    src,
                    inline: false,
                    extract: false,
                    dimensions,
                    ignore: {
                        atrule: ['@font-face'],
                    },
                    request: { headers: requestHeaders },
                    penthouse: { ...penthouseArgs, customPageHeaders: requestHeaders },
                });
                let css = result && result.css ? result.css : '';
                if (!css) {
                    console.warn(`⚠️ Empty critical CSS for ${type}, skipped.`);
                    continue;
                }

                if (fontFaceCss) {
                    css = fontFaceCss + '\n' + css;
                }

                fs.writeFileSync(path.join(stylesDir, `critical-${type}.css`), css);
                if (type === 'home') {
                    fs.writeFileSync(path.join(stylesDir, 'critical.css'), css);
                }
                console.log(`✅ critical-${type}.css (${(css.length / 1024).toFixed(1)} KB)`);
            } catch (pageErr) {
                console.warn(`⚠️ Warning: could not extract critical CSS for ${url}:`, pageErr.message);
            }
        }
    } catch (err) {
        console.error('❌ Critical CSS Generation Failed:', err);
        // Default to non-fatal so `yarn build` can succeed even if Puppeteer crashes.
        // Set CRITICAL_STRICT=1 to fail the build on error.
        if (process.env.CRITICAL_STRICT === '1') {
            process.exit(1);
        }
        console.log('ℹ️  Continuing build (set CRITICAL_STRICT=1 to fail on critical errors).');
        process.exit(0);
    }
})();
