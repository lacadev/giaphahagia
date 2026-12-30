# STATUS: DONE

ITERATION: 2
TASK: GP-21 — Bản đồ mộ phần & nhà thờ họ (Leaflet/OSM mặc định, tuỳ chọn Google Maps), nút "Chỉ đường", nhập toạ độ dễ hơn

## CURRENT_PLAN

### Yêu cầu người dùng
- Lưu toạ độ mộ, có nút **"Chỉ đường"** mở Google Maps; lúc tảo mộ con cháu ở xa về không phải hỏi đường.
- **Trang chung hiện tất cả mộ trên một bản đồ.** Thu nhỏ bản đồ thì các mộ gần nhau gộp lại; **phóng to thì thấy từng icon vị trí mộ**; **rê chuột vào icon thì hiện đầy đủ thông tin**.
- Có **cả 2 lựa chọn bản đồ**: Leaflet + OpenStreetMap (mặc định, không cần key) và Google Maps (khi quản trị nhập API key). Người dùng đã cho phép cài package (mục 0).

### Hiện trạng (Claude đã kiểm, đừng làm lại)
- DB đã có `gp_persons.grave_lat` / `grave_lng` DECIMAL(10,7). Validator, PersonRepository (`formatForApi`, có ở bản công khai), SubmissionService, AuditLog, DataTransferService, GEDCOM đều đã xử lý → **không đổi schema**.
- Trang danh sách mộ đã có: `resources/scripts/giapha/src/pages/GravesPage.tsx`, route `/dashboard/mo-phan` (Router.tsx:148), link ở HeaderMenu + DashboardHomePage. Lọc theo nơi an táng / khu, mở lightbox ảnh mộ, link Google Maps.
- Form đã có 2 ô Vĩ độ/Kinh độ + nút **"Lấy vị trí hiện tại"** (`components/member/MemberDeathFields.tsx` ~dòng 330–365).
- ⚠️ **Lỗi sẵn có, phải sửa:** parent gửi `Permissions-Policy: geolocation=()` ở frontend (đã xác nhận cả local lẫn production) → nút "Lấy vị trí hiện tại" **không bao giờ chạy được**. Parent có filter `laca_permissions_policy` (`lacadev-client/app/src/Settings/Security/SecurityHeaders.php:152`).
- CSP frontend của parent (cùng file, `send_headers` priority 10): `img-src https:` → tile OSM OK; `script-src`/`connect-src` **không có** `maps.googleapis.com` và **không có filter** cho 2 directive này.
- Local: 33 người đã mất, **0 người có toạ độ**, 0 có `burial_place` → test phải dùng dữ liệu tạm (mục 8).
- Theme options (`theme/setup/theme-options.php`, Carbon Fields) đã có `ancestral_hall_name`, `address` (địa chỉ nhà thờ họ), `hour_working`, `phone_number`. SPA nhận cấu hình qua mảng boot ở `app/src/GiaPha/Frontend/AppAssets.php` ~dòng 136–151.

### 0. Package (người dùng đã đồng ý cài)
Chạy `yarn add leaflet leaflet.markercluster @googlemaps/markerclusterer` và `yarn add -D @types/leaflet @types/leaflet.markercluster`. Giữ thay đổi `package.json` + `yarn.lock` (reviewer commit cùng code). Không cài thêm gì khác (không react-leaflet, không @googlemaps/js-api-loader: tự chèn `<script>`).
- Leaflet + CSS chỉ import trong module bản đồ, **được lazy-load** (GravesPage đã lazy; ô chọn trên bản đồ ở form cũng phải lazy `import()`), không được làm to bundle chính. CSS Leaflet/markercluster phải scope không đè style app (import CSS gốc của thư viện là được, kiểm tra không phá `.vui-*`).

### 1. Cấu hình (theme options + boot config + header)
**`theme/setup/theme-options.php`**, mục Liên hệ, ngay sau field `address`:
- `ancestral_hall_location` (text) — nhãn "Vị trí nhà thờ họ trên bản đồ", help: "Dán toạ độ (VD 16.0544, 108.2022) hoặc link Google Maps dạng dài. Để trống thì không hiện nhà thờ họ trên bản đồ."
- `map_provider` (select): `osm` = "OpenStreetMap (miễn phí, mặc định)", `google` = "Google Maps (cần API key)". Mặc định `osm`.
- `google_maps_api_key` (text), conditional hiện khi `map_provider = google`; help nhắc **giới hạn key theo HTTP referrer `giaphahagia.io.vn/*` trong Google Cloud** và bật Maps JavaScript API.

**Parse toạ độ dùng chung (PHP):** `App\GiaPha\Services\GeoParse::parse(string $input): ?array{lat:float,lng:float}` — nhận các dạng: `lat, lng` / `lat lng`; URL có `@lat,lng`, `?q=lat,lng`, `query=lat,lng`, `ll=lat,lng`, `!3dlat!4dlng`, `destination=lat,lng`. Kiểm phạm vi -90..90 / -180..180, làm tròn 7 số. Không gọi mạng. Có test PHP-CLI.

**`AppAssets.php`** thêm vào boot config:
```php
'map' => [
  'provider'  => $provider === 'google' && $key !== '' ? 'google' : 'osm',
  'googleKey' => $provider === 'google' ? $key : '',   // key Maps JS vốn công khai ở trình duyệt; bảo vệ bằng referrer restriction
  'hall'      => $hallCoords ? [ 'name' => ancestral_hall_name, 'address' => address, 'hours' => hour_working, 'phone' => phone_number, 'lat' => .., 'lng' => .. ] : null,
],
```
Lấy option bằng cách giống `gp-blocks.php:82` (`$getOpt`), sanitize như text.

**Header (child, file mới `app/src/GiaPha/Security/MapHeaders.php`, đăng ký trong Bootstrap):**
1. `add_filter('laca_permissions_policy', fn($f) => array_merge($f, ['geolocation' => '(self)']))` — mở geolocation cho chính site (chỉ geolocation; micro/camera giữ nguyên).
2. Chỉ khi provider thực tế = google: `add_action('send_headers', ..., 20)` — đọc `headers_list()`, tìm dòng `Content-Security-Policy:`, nếu có thì chèn `https://maps.googleapis.com https://maps.gstatic.com` vào `script-src` và `connect-src`, `https://fonts.gstatic.com` đã có ở `font-src`; gửi lại bằng `header('Content-Security-Policy: ...', true)`. Không có CSP header thì không làm gì. Chỉ sửa chuỗi bằng regex theo tên directive, không dựng lại cả policy. Comment nêu lý do (parent không có filter script-src/connect-src) và ghi vào EXECUTION_LOG để Claude báo người dùng thêm filter ở parent sau.
   Test PHP-CLI: hàm thuần `MapHeaders::augmentCsp(string $csp): string` (đủ directive / thiếu connect-src / đã có host → không lặp).

### 2. Module bản đồ SPA (mới) — `resources/scripts/giapha/src/components/map/`
- `mapConfig.ts`: đọc `window` boot config `map` (kiểu vào `types`).
- `geo.ts` (+ `geo.test.ts`): `parseCoordinateInput(str)` cùng luật với `GeoParse` (TS), `directionsUrl(lat,lng)` = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, `hasCoords(person)`.
- `GraveMap.tsx` — **một component, hai adapter**: props `{ markers: GraveMarker[], hall?: HallMarker|null, focusId?: string, onMarkerOpen?, height }`. Chọn adapter theo `mapConfig.provider`:
  - `leafletAdapter.ts`: tile `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, maxZoom 19, attribution `© OpenStreetMap` (bắt buộc giữ). `L.markerClusterGroup({ showCoverageOnHover:false, spiderfyOnMaxZoom:true, maxClusterRadius:50 })`.
  - `googleAdapter.ts`: chèn `<script src="https://maps.googleapis.com/maps/api/js?key=…&loading=async&callback=…&libraries=marker">` một lần (promise cache), `MarkerClusterer` từ `@googlemaps/markerclusterer`. **Lỗi tải / sai key / timeout 10 s → tự rơi về Leaflet**, và nếu người xem có quyền quản trị thì hiện banner nhỏ "Không tải được Google Maps, đang dùng OpenStreetMap. Kiểm tra API key trong Cài đặt giao diện." (khách không thấy banner).
- Mỗi adapter làm cùng hành vi:
  - **Thu nhỏ:** cụm tròn có số (màu token chính của app, chữ trắng, viền trắng 2px; cỡ theo số lượng 32/40/48 px). Bấm cụm → zoom vào.
  - **Phóng to:** từng icon mộ = pin SVG (nền màu nâu/đất của theme, icon hoa sen trắng bên trong, 32×40, có bóng nhẹ). Nhà thờ họ = pin **khác màu** (đỏ son / màu nhấn), icon mái đình, to hơn (40×48), **không gộp vào cụm**.
  - Lúc đầu `fitBounds` tất cả điểm (padding 40); 1 điểm thì zoom 17; 0 điểm → không vẽ bản đồ (xem mục 3 trạng thái rỗng).
  - **Rê chuột (desktop):** mở thẻ thông tin sau 150 ms; rời icon thì đóng sau 300 ms **trừ khi chuột đi vào thẻ** (để bấm được nút trong thẻ). **Bấm icon** = ghim thẻ mở (đóng bằng × hoặc bấm ra ngoài). **Cảm ứng:** chạm = mở thẻ (không phụ thuộc hover). **Bàn phím:** icon focus được (Tab), Enter/Space mở thẻ, Esc đóng, có `aria-label` = họ tên + "mộ phần".
- `GraveInfoCard.tsx` — nội dung thẻ (render React vào popup; Leaflet dùng `createRoot` vào div popup, nhớ `unmount` khi đóng; Google dùng `InfoWindow` với cùng div):
  - Ảnh đại diện tròn 48px (fallback chữ cái như app đang dùng) · **Họ tên đầy đủ** (đậm) · "Đời thứ N" · năm sinh – năm mất (theo cách trang chi tiết đang định dạng, kèm âm lịch nếu có) · **Ngày giỗ âm lịch** · Nơi an táng + "Khu A · Hàng 3 · Mộ số 12" (bỏ phần trống) · ảnh mộ thumbnail 72px nếu có + "N ảnh".
  - Nút: **"Chỉ đường"** (primary, mở `directionsUrl` tab mới, `rel="noopener"`), "Xem chi tiết" (link `/dashboard/members/{id}`), "Xem ảnh mộ" (khi có ảnh; mở PhotoLightbox giống GravesPage — tái dùng hàm `handleOpenGraveLightbox`, tách ra hook `useGraveLightbox` dùng chung).
  - Thẻ nhà thờ họ: tên, địa chỉ, giờ mở cửa, số điện thoại (`tel:`), nút "Chỉ đường".
  - Rộng tối đa 300px, chữ ≥14px, nút cao ≥40px (người lớn tuổi bấm trên điện thoại).
- Thanh công cụ trên bản đồ (góc phải trên, nút tròn 40px có `aria-label`): **"Vị trí của tôi"** (geolocation → chấm xanh + vòng sai số, không lưu đi đâu; lỗi/từ chối → toast nhẹ), **"Xem tất cả"** (fitBounds lại), **"Toàn màn hình"** (Fullscreen API; không hỗ trợ thì ẩn nút).

### 3. Trang Mộ phần `GravesPage.tsx`
- Đầu trang thêm nút chọn kiểu **"Bản đồ | Danh sách"** (segmented, nhớ lựa chọn trong `localStorage` `gp_graves_view`). **Mặc định Bản đồ** khi có ≥1 mộ có toạ độ, không thì Danh sách.
- Bộ lọc nơi an táng / khu hiện có áp dụng cho **cả hai** kiểu (bản đồ chỉ vẽ mộ khớp lọc, rồi fitBounds lại).
- Dòng đếm: "Đã có vị trí: **12/33** mộ". Người có quyền sửa thấy thêm link "Xem các mộ chưa có vị trí" → chuyển sang Danh sách với lọc "chưa có vị trí" (thêm 1 tuỳ chọn lọc này).
- Bản đồ cao `calc(100dvh - <chiều cao header app>)`, tối thiểu 420px; mobile ≤768px tối thiểu 60dvh, thanh lọc thu gọn thành 1 hàng cuộn ngang.
- Deep link: `/dashboard/mo-phan?mo={personId}` → mở kiểu Bản đồ, zoom 18 vào mộ đó và mở thẻ.
- Trạng thái rỗng (0 mộ có toạ độ): thay bản đồ bằng khối "Chưa có mộ nào được đánh dấu vị trí" + hướng dẫn 1 dòng ("Mở trang thành viên đã mất → Sửa → Mộ phần → Lấy vị trí hiện tại khi đứng tại mộ, hoặc dán link Google Maps"); người có quyền sửa có nút tới danh sách mộ chưa có vị trí. Nhà thờ họ có toạ độ thì vẫn vẽ bản đồ với chỉ nhà thờ họ.
- Trong kiểu Danh sách, nút Google Maps hiện có đổi thành **"Chỉ đường"** dùng `directionsUrl`, thêm nút nhỏ "Trên bản đồ" (deep link).

### 4. Trang chi tiết thành viên
`context/MemberDetailContent.tsx` ~dòng 1013: link hiện tại (`maps/search`) đổi thành nút **"Chỉ đường"** (`directionsUrl`) + link "Xem trên bản đồ dòng họ" → `/dashboard/mo-phan?mo={id}`. Không thêm bản đồ nhỏ vào trang chi tiết.

### 5. Nhập toạ độ dễ hơn — `MemberDeathFields.tsx`
- Nút "Lấy vị trí hiện tại" chạy được nhờ mục 1. Thêm xử lý lỗi rõ ràng (từ chối quyền / không lấy được / trình duyệt không hỗ trợ / trang không phải HTTPS) bằng chữ dưới nút, và hiện độ chính xác ("Sai số khoảng 8 m"); sai số > 50 m thì nhắc "Nên ra đứng sát mộ rồi lấy lại".
- Thêm ô **"Dán link Google Maps hoặc toạ độ"**: khi dán/blur → `parseCoordinateInput` → điền 2 ô Vĩ độ/Kinh độ; không nhận ra → báo "Không đọc được toạ độ. Trên Google Maps: giữ tay vào vị trí mộ → chạm vào dòng số toạ độ để sao chép rồi dán vào đây." **Link rút gọn `maps.app.goo.gl` không giải được ở trình duyệt** → báo đúng câu đó (không gọi server, không tự fetch link).
- Nút **"Chọn trên bản đồ"**: mở khung (modal hiện có của app) chứa `GraveMap` chế độ chọn — bấm vào bản đồ để đặt pin, kéo pin để chỉnh, nút "Dùng vị trí này" / "Huỷ". Mở ở toạ độ đang có, không thì ở nhà thờ họ, không thì fitBounds các mộ khác, không thì Việt Nam (16.0, 107.5, zoom 6). Lazy-load.
- Áp dụng ở mọi nơi đang dùng `MemberDeathFields` (sửa, thêm mới, trang đề xuất của khách nếu có dùng) — không đổi quyền hay luồng duyệt hiện có.

### 6. Quyền & riêng tư
- Bản đồ dùng đúng dữ liệu snapshot hiện có → ai xem được trang Mộ phần (theo `PublicAccess`/CAP_VIEW như hiện nay) thì xem được bản đồ. Không thêm endpoint mới.
- Không gửi dữ liệu người dùng ra ngoài ngoài việc tải tile/script bản đồ. Vị trí "Vị trí của tôi" chỉ dùng tại trình duyệt.

### 7. i18n
Mọi chữ hiển thị qua `__()`/`sprintf` domain `laca` (kể cả aria-label, toast, help text theme options). Chạy `yarn i18n:giapha`, thêm bản dịch en_US vào `theme/languages/en_US.po`, `wp i18n make-mo`. Không ghi cứng chữ trong SVG/HTML popup.

### 8. Kiểm tra bắt buộc (ghi kết quả vào EXECUTION_LOG)
1. `php -l` các file PHP mới/sửa; PHP-CLI test `GeoParse::parse` (≥10 ca: các dạng URL, ngoài phạm vi, rác, short link → null) và `MapHeaders::augmentCsp`.
2. `yarn typecheck:giapha`, `yarn test:giapha` (thêm `geo.test.ts`), `yarn lint` 0 errors, `yarn build` OK. Ghi kích thước chunk GravesPage trước/sau và xác nhận bundle chính không chứa leaflet.
3. Header: `curl -sI http://giaphahagia.local/gia-pha/` → `geolocation=(self)`; đặt tạm provider google + key giả → CSP có `maps.googleapis.com` ở script-src và connect-src; trả option về như cũ sau test.
4. **Dữ liệu tạm:** ghi lại id + giá trị cũ (đều NULL) của 6 người đã mất, đặt toạ độ tạm: 4 mộ trong bán kính 30 m (cùng nghĩa trang), 1 mộ cách 2 km, 1 mộ cách 50 km; đặt `ancestral_hall_location` tạm. **Sau test trả hết về NULL / rỗng** và kiểm lại bằng SQL đếm `grave_lat IS NOT NULL` = 0.
5. Puppeteer (khách chưa đăng nhập nếu public view bật, và tài khoản quản trị), chụp vào `.ai-workflow/design/gp21/`:
   - 1440: mặc định Bản đồ, thu nhỏ thấy cụm "4", phóng to thấy 4 pin riêng; hover pin → thẻ đủ thông tin, chuột đi vào thẻ không bị đóng, bấm "Chỉ đường" mở đúng URL `dir/?api=1&destination=`; pin nhà thờ họ khác màu, thẻ nhà thờ.
   - 390: chạm pin mở thẻ, nút ≥40px, bản đồ không cuộn ngang trang.
   - Deep link `?mo=` mở đúng thẻ; lọc nơi an táng thu hẹp điểm; chuyển Danh sách/Bản đồ nhớ lựa chọn.
   - Provider google + key giả → rơi về OSM, quản trị thấy banner, khách không thấy.
   - Form sửa: dán `https://www.google.com/maps/@16.0544,108.2022,17z` → điền đúng; dán short link → báo đúng câu; "Chọn trên bản đồ" đặt pin → điền ô.
   - Bàn phím: Tab tới pin, Enter mở thẻ, Esc đóng.
6. Không còn `console.log`/code debug; không đụng parent theme, plugins, uploads.

Xong thì ghi `## EXECUTION_LOG` (file đã sửa, kết quả từng mục, id dữ liệu tạm và xác nhận đã dọn), đổi dòng đầu thành `# STATUS: READY_FOR_REVIEW`, dừng lại. **Không commit** (reviewer commit + push sau khi DONE).

## EXECUTION_LOG

### 1. Package đã cài (được duyệt ở mục 0)
- `dependencies`: `leaflet@1.9.4`, `leaflet.markercluster@2.0.0`, `@googlemaps/markerclusterer@2.6.2`
- `devDependencies`: `@types/leaflet@1.9.23`, `@types/leaflet.markercluster@1.5.6`
- Đã giữ nguyên `package.json` và `yarn.lock` trong `lacadev-client-child`. Không cài thêm gói nào khác.

### 2. Danh sách file mới & đã sửa (chỉ trong `lacadev-client-child`)
- **PHP:**
  - `theme/setup/theme-options.php`: thêm 3 field ngay sau `address` ở tab Liên hệ (`ancestral_hall_location`, `map_provider` mặc định `osm`, `google_maps_api_key` conditional theo `map_provider = google`).
  - `app/src/GiaPha/Services/GeoParse.php` (mới): `GeoParse::parse(string $input): ?array` phân tích toạ độ (`lat, lng`, `lat lng`, `!3d!4d`, `q=`, `query=`, `ll=`, `destination=`, `@lat,lng`), từ chối link rút gọn & ngoài phạm vi, làm tròn 7 số, không gọi mạng.
  - `app/src/GiaPha/Security/MapHeaders.php` (mới): lọc `laca_permissions_policy` → `geolocation=(self)` (giữ nguyên micro/camera); khi provider thực tế là Google Maps mới chạy `send_headers` priority 20 sửa directive `script-src` và `connect-src` trong CSP để bổ sung `https://maps.googleapis.com https://maps.gstatic.com`. *(Ghi chú đề xuất parent theme: `lacadev-client/app/src/Settings/Security/SecurityHeaders.php` hiện chưa có filter cho `script-src` và `connect-src`; nên báo người dùng bổ sung 2 filter này ở parent sau để child không phải đọc/ghi đè qua `headers_list()`.)*
  - `app/src/GiaPha/Frontend/AppAssets.php`: bổ sung khối `map` (`provider`, `googleKey`, `hall`) vào `getConfig()`.
  - `app/src/GiaPha/Bootstrap.php`: đăng ký `MapHeaders::register()`.
- **SPA (React/TS):**
  - `resources/scripts/giapha/src/lib/config.ts`: thêm kiểu `MapBootConfig`, `HallMapConfig`, `MapProvider`.
  - `resources/scripts/giapha/src/hooks/useGraveLightbox.ts` (mới): tách logic mở `PhotoLightbox` ảnh mộ dùng chung giữa `GravesPage` và `GraveInfoCard`.
  - `resources/scripts/giapha/src/components/map/geo.ts` & `geo.test.ts` (mới): `parseCoordinateInput`, `directionsUrl`, `hasCoords` kèm unit test.
  - `resources/scripts/giapha/src/components/map/mapConfig.ts`, `mapIcons.ts`, `mapStyles.css` (mới): boot config, icon SVG pin mộ (nâu/đất + hoa sen trắng 32×40), pin nhà thờ họ (đỏ son viền vàng + mái đình 40×48), cụm tròn 32/40/48 px, CSS scoped trong `.gp-map-host`.
  - `resources/scripts/giapha/src/components/map/GraveInfoCard.tsx` (mới): `GraveInfoCard` (avatar 48px, họ tên, đời, năm sinh–mất, ngày giỗ âm lịch, nơi an táng/khu/hàng/số mộ, thumbnail ảnh mộ 72px, nút Chỉ đường / Xem chi tiết / Xem ảnh mộ cao ≥40px) và `HallInfoCard`.
  - `resources/scripts/giapha/src/components/map/leafletAdapter.ts` (mới): Leaflet/OSM + `MarkerClusterGroup` (nhà thờ không gộp vào cụm), hover 150ms mở / 300ms đóng (giữ mở khi rê vào thẻ), chạm cảm ứng (`touchend` + `preventDefault` tránh synthetic click 300ms), bàn phím Tab/Enter/Space/Esc (capture phase để không gom spiderfy ở lần Esc đầu), `focusPerson`, `fitAll`, `showUserLocation`, chế độ `picker`.
  - `resources/scripts/giapha/src/components/map/googleAdapter.ts` (mới): nạp Google Maps JS bằng `<script>` cache 1 lần + `MarkerClusterer`, tự rơi về Leaflet khi lỗi tải / `gm_authFailure` / timeout 10s.
  - `resources/scripts/giapha/src/components/map/GraveMap.tsx` (mới): component thống nhất 2 adapter (dynamic `import()`), banner lỗi Google Maps chỉ hiện cho quản trị, thanh công cụ góc phải trên (`Vị trí của tôi`, `Xem tất cả`, `Toàn màn hình`).
  - `resources/scripts/giapha/src/components/map/MapPickerModal.tsx` (mới): modal chọn/kéo pin trên bản đồ, lazy-load từ `MemberDeathFields`.
  - `resources/scripts/giapha/src/pages/GravesPage.tsx`: nút segmented `Bản đồ | Danh sách` lưu `localStorage` (`gp_graves_view`), mặc định Bản đồ khi có ≥1 mộ có toạ độ, đếm `Đã có vị trí: X/Y mộ`, link "Xem các mộ chưa có vị trí" cho người có quyền sửa, bộ lọc nghĩa trang/khu áp dụng cho cả 2 chế độ, deep-link `?mo=`, trạng thái rỗng, nút `Chỉ đường` + `Trên bản đồ` ở danh sách.
  - `resources/scripts/giapha/src/context/MemberDetailContent.tsx`: đổi link `maps/search` sang nút `Chỉ đường` (`directionsUrl`) + thêm nút `Xem trên bản đồ dòng họ` (`/dashboard/mo-phan?mo={id}`).
  - `resources/scripts/giapha/src/components/member/MemberDeathFields.tsx`: xử lý lỗi chi tiết & sai số GPS cho "Lấy vị trí hiện tại" (cảnh báo khi >50m), thêm ô "Dán link Google Maps hoặc toạ độ" (báo đúng hướng dẫn với link rút gọn/rác), nút "Chọn trên bản đồ" mở `MapPickerModal` (lazy).
- **i18n:** `theme/languages/laca.pot`, `theme/languages/en_US.po`, `theme/languages/en_US.mo` (+ output `yarn i18n:giapha`).

### 3. Kết quả PHP lint & PHP-CLI tests
```text
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Services/GeoParse.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Security/MapHeaders.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Frontend/AppAssets.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Bootstrap.php
No syntax errors detected in app/public/wp-content/themes/lacadev-client-child/theme/setup/theme-options.php

GeoParse: 15/15 passed
MapHeaders::augmentCsp: 4/4 passed
```

### 4. Typecheck, Unit Test, Lint, Build & Kích thước Bundle
- `yarn i18n:giapha`: pass (`keys: 1341`, `giaphaPotEntries: 2430`, `messages.ts` không đổi). `wp i18n make-mo`: `Success: Created 1 file.`
- `yarn typecheck:giapha`: exit 0 (`Done in 6.54s.`).
- `yarn test:giapha`: `Test Suites: 78 passed, 78 total | Tests: 1062 passed, 1062 total` (gồm `components/map/geo.test.ts`).
- `yarn lint`: exit 0 (0 errors).
- `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `build:critical`).
- **Kích thước bundle trước → sau:**
  - `dist/giapha/app.js`: **518K → 519K** (`grep -ci leaflet` = **0**).
  - `dist/giapha/app.css`: **371K → 372K** (`grep -ci leaflet-pane` = **0**).
  - `GravesPage` chunk: **12K** (`chunks/595.7fdc5d98.js`) → **45K** (`chunks/621.af269fbf.js`).
  - Lazy Leaflet chunk (chỉ tải khi mở bản đồ): `chunks/982.ef6d4dfc.js` (**182K**) + `461.css` (**15K**).
- Kiểm tra `console.*` trong các file mới/sửa: `NO_CONSOLE_LOG`.

### 5. Kiểm tra HTTP Header (`curl -sI http://giaphahagia.local/gia-pha/`)
- **Mặc định (OSM):**
  - `Permissions-Policy: geolocation=(self), microphone=(), camera=()`
  - `Content-Security-Policy`: không chứa `maps.googleapis.com`.
- **Đặt tạm `_map_provider=google` + `_google_maps_api_key=FAKE_KEY_GP21_HEADER_TEST`:**
  - `Permissions-Policy: geolocation=(self), microphone=(), camera=()`
  - `Content-Security-Policy`: `script-src ... blob: https://maps.googleapis.com https://maps.gstatic.com; ... connect-src ... ws: wss: https://maps.googleapis.com https://maps.gstatic.com;`
- Đã xoá option tạm ngay sau khi kiểm tra.

### 6. Dữ liệu toạ độ tạm & xác nhận đã dọn sạch
- **6 thành viên đã mất dùng tạm (giá trị ban đầu đều `NULL` ở `grave_lat`, `grave_lng`, `burial_place`, `grave_area`, `grave_row`, `grave_number`):**
  1. `aa000000-0000-4000-8000-000000000001` (Hà Văn Tăng) — 16.0544000, 108.2022000 (Nghĩa trang xã Hòa Tiến, Khu A)
  2. `aa000000-0000-4000-8000-000000000002` (Hà Văn Hanh) — 16.0544400, 108.2022500 (~7 m, cùng nghĩa trang)
  3. `aa000000-0000-4000-8000-000000000003` (Đoàn Thị Khái) — 16.0543600, 108.2022600 (~8 m, cùng nghĩa trang)
  4. `aa000000-0000-4000-8000-000000000004` (Hà Văn Thăng) — 16.0544800, 108.2021400 (~11 m, cùng nghĩa trang)
  5. `aa000000-0000-4000-8000-000000000005` (Hà Văn Siêu) — 16.0724000, 108.2022000 (~2 km, Nghĩa trang Hòa Châu)
  6. `aa000000-0000-4000-8000-000000000006` (Hà Văn Cầm) — 15.6050000, 108.4750000 (~50 km, Nghĩa trang Tam Kỳ)
- Tạm đặt `_ancestral_hall_location = 16.0600, 108.2100` cùng thông tin nhà thờ mẫu.
- **SQL xác nhận sau khi dọn sạch:**
```text
RESTORED_GP21
grave_lat_not_null=0
burial_place_not_null=0
ancestral_hall_location=null
map_provider=null
```

### 7. Kết quả Puppeteer E2E (khách + quản trị, exit 0)
```json
{
  "desktop1440": {
    "mapBtnPressed": "true",
    "coordCountText": "Đã có vị trí: 6/33 mộ",
    "clusters": [4],
    "hasClusterOf4": true,
    "hasHallPin": true,
    "hallFill": "#8a1c1c",
    "graveFill": "#7c4a2d",
    "distinctHallColor": true,
    "individualGravePins": 5,
    "hoverOpened": true,
    "hoverDirUrlValid": true,
    "stayedOpenOnCardHover": true,
    "hallCardOpened": true,
    "hallCardDirUrlValid": true,
    "overflowX": false
  },
  "mobile390": {
    "cardOpenedByTap": true,
    "btnCount": 2,
    "minBtnHeight": 40,
    "overflowX": false
  },
  "deepLinkAndFilter": {
    "deepLinkTitle": "Hà Văn Tăng",
    "filteredPinCount": 1,
    "storedAfterList": "list",
    "listActiveAfterReload": "true",
    "storedAfterMap": "map"
  },
  "keyboard": {
    "closedAfterFirstEsc": true,
    "focusedPinLabel": "Hà Văn Thăng — mộ phần",
    "openedByEnter": true,
    "closedByEsc": true
  },
  "googleFallback": {
    "guest": { "providerAttr": "osm", "hasLeaflet": true, "bannerVisible": false },
    "admin": { "providerAttr": "osm", "hasLeaflet": true, "bannerVisible": true, "bannerText": "Không tải được Google Maps, đang dùng OpenStreetMap. Kiểm tra API key trong Cài đặt giao diện." }
  },
  "editForm": {
    "afterLongUrl": { "lat": "16.0544", "lng": "108.2022", "error": "" },
    "shortLinkError": "Không đọc được toạ độ. Trên Google Maps: giữ tay vào vị trí mộ → chạm vào dòng số toạ độ để sao chép rồi dán vào đây.",
    "pickedText": "Toạ độ đã chọn: 16.054784, 108.203133",
    "afterPicker": { "modalClosed": true, "lat": "16.054784", "lng": "108.203133" }
  },
  "consoleErrors": [],
  "pageErrors": []
}
```
- Ảnh chụp lưu tại `.ai-workflow/design/gp21/`:
  - `map-1440-clustered.png`, `map-1440-zoomed.png`, `map-1440-hover-card.png`, `map-1440-hall-card.png`
  - `map-390.png`
  - `map-admin-google-fallback.png`
  - `form-map-picker.png`

### Lượt 2 — F1–F3
- **Các file đã sửa (chỉ trong `lacadev-client-child`):**
  - `resources/scripts/giapha/src/components/map/mapConfig.ts`: thêm callback `onCardVisibilityChange?: (open: boolean) => void` vào `MapAdapterOptions`.
  - `resources/scripts/giapha/src/components/map/GraveMap.tsx`: theo dõi `cardOpen` và `isNarrowMap` (`ResizeObserver` trên `.gp-map-host` với ngưỡng `< 640px`), gắn class `is-card-open` và `is-narrow` lên `.gp-map-host`, gắn class `gp-map-toolbar` cho thanh công cụ, reset `cardOpen` khi unmount adapter.
  - `resources/scripts/giapha/src/components/map/mapStyles.css`:
    - F1: `.gp-map-host.is-card-open.is-narrow .leaflet-control-zoom, .gp-map-host.is-card-open.is-narrow .gp-map-toolbar { display: none; }` để không đè lên thẻ trên màn hình hẹp; bỏ `width: auto !important` trên `.leaflet-popup-content` để thẻ nhận đúng bề rộng `min(300px, mapWidth - 32px)`.
    - F2: thêm `.gp-map-host .leaflet-popup-content p { margin: 0; }` ghi đè rule `margin: 1.3em 0` của `leaflet.css` vốn gây khoảng trống lớn giữa họ tên và "Đời thứ N".
  - `resources/scripts/giapha/src/components/map/leafletAdapter.ts` & `googleAdapter.ts`: tính `cardWidth = Math.max(220, Math.min(300, container.clientWidth - 32))`, đặt `div.style.width` + `minWidth`/`maxWidth` (Leaflet) và `infoWindow.setOptions({ maxWidth: cardWidth })` + ẩn/hiện `zoomControl` tạm thời khi `clientWidth < 640` (Google), gọi `onCardVisibilityChange(true/false)` khi mở/đóng thẻ (kể cả `closeclick` của Google InfoWindow).
  - `resources/scripts/giapha/src/components/map/GraveInfoCard.tsx`: đặt nút `×` ở `absolute top-2 right-2` trong thẻ `relative w-full max-w-[300px]`, chừa `pr-8` và `space-y-0.5` cho khối tên / Đời / năm sinh–mất ở cả `GraveInfoCard` lẫn `HallInfoCard`.
- **Kiểm tra typecheck, unit test, lint, build:**
  - `yarn typecheck:giapha`: exit 0 (`Done in 7.87s.`).
  - `yarn test:giapha`: `Test Suites: 78 passed, 78 total | Tests: 1062 passed, 1062 total`.
  - `yarn lint`: exit 0 (0 errors).
  - `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `build:critical` — `app.js` 519 KiB, `app.css` 372 KiB, 0 Leaflet trong bundle chính).
- **Kiểm tra F1–F3 bằng Puppeteer (`e2e-gp21-r2.mjs` + hồi quy `e2e-gp21.mjs`, cả hai exit 0):**
  - **Dữ liệu tạm F3 trên người #5 (`aa000000-0000-4000-8000-000000000005` — Hà Văn Siêu):**
    - Giá trị gốc trước test (toàn bộ `NULL`): `avatar_path=NULL`, `birth_year/month/day=NULL`, `death_year/month/day=NULL`, `death_lunar_year/month/day=NULL`, `grave_lat/lng=NULL`, `burial_place/grave_area/grave_row/grave_number=NULL`, `grave_photo_path=NULL`, `gp_grave_photos=0`.
    - Đặt tạm `avatar_path` trỏ ảnh sẵn có trong storage (`gallery/2026/055a2275-c281-4e81-b9cb-72f61b614965-lg8wJ98bYo-thumb.webp`), `15/03/1920 – 22/08/1998`, giỗ âm `01/07/1998`, toạ độ + nơi an táng, và tải 1 ảnh mộ thật qua `POST /wp-json/giapha/v1/persons/{id}/grave-photos` (HTTP `201`, `photoId=9b36a217-30c1-4a12-b657-337ce1b38c34`).
  - **Kết quả kiểm chứng F1–F3:**
```json
{
  "card1440Full": {
    "cardWidth": 300,
    "closeBtnPosition": "absolute",
    "nameToGenGap": 0,
    "nameText": "Hà Văn Siêu",
    "genText": "Đời thứ 13",
    "lifeText": "15/03/1920 – 22/08/1998",
    "hasLunarDeath": true,
    "hasPhotoCountText": true,
    "imgs": [
      { "alt": "Hà Văn Siêu", "w": 48, "h": 48, "naturalWidth": 214 },
      { "alt": "Hà Văn Siêu", "w": 72, "h": 72, "naturalWidth": 624 }
    ],
    "allImgsLoaded": true,
    "btnHeights": { "directions": 40, "detail": 53, "photos": 53 }
  },
  "card390Full": {
    "hostHasCardOpenClass": true,
    "hostHasNarrowClass": true,
    "zoomVisibleWhileOpen": false,
    "toolbarVisibleWhileOpen": false,
    "mapWidth": 358,
    "cardWidth": 300,
    "expectedMaxWidth": 300,
    "pinBelowCard": true,
    "nameToGenGap": 0,
    "minBtnHeight": 40,
    "allImgsLoaded": true,
    "overflowX": false
  },
  "lightboxCheck": {
    "opened": true,
    "imgLoaded": true,
    "imgSrc": "http://giaphahagia.local/wp-json/giapha/v1/media?f=graves/20"
  },
  "mobileControlsReappear": true,
  "deletedPhoto": { "status": 200 },
  "consoleErrors": [],
  "pageErrors": []
}
```
  - Hồi quy `e2e-gp21.mjs`: 15/15 assertions pass (exit 0, 0 lỗi console/pageerror).
  - Ảnh chụp mới/cập nhật trong `.ai-workflow/design/gp21/`: `map-1440-card-full.png`, `map-390-card-full.png`, `map-390.png`, `map-1440-hover-card.png`.
- **SQL & đĩa xác nhận đã dọn sạch hoàn toàn về trạng thái ban đầu:**
```text
RESTORED_GP21_R2
grave_lat_not_null=0
burial_place_not_null=0
grave_photos_count=0
p5_restored={"avatar_path":null,"birth_year":null,"death_year":null,"death_lunar_year":null,"grave_lat":null,"grave_lng":null,"burial_place":null,"grave_photo_path":null}
ancestral_hall_location=null
map_provider=null
=== CHECK GRAVES FILES ===
0
```

### Lượt 3 — F4–F5
- **F4 — File đã sửa:** `app/public/wp-content/themes/lacadev-client-child/resources/scripts/giapha/src/components/map/GraveInfoCard.tsx`
  - Bỏ wrapper ngang `flex-wrap` quanh 2 nút phụ; xếp dọc cả 3 nút (`Chỉ đường`, `Xem chi tiết`, `Xem ảnh mộ`) trực tiếp trong `flex flex-col gap-2`, mỗi nút `w-full min-h-[40px] justify-center whitespace-nowrap`.
  - Đồng nhất 2 nút phụ cùng kiểu `data-variant="secondary"` (có viền giống nhau).
- **Kiểm tra lint & build:**
  - `yarn lint`: exit 0 (0 errors).
  - `yarn build`: exit 0 (`build:theme`, `build:blocks`, `build:giapha`, `build:critical`).
- **Kiểm tra Puppeteer thẻ 1440 + 390 (`e2e-gp21-r2.mjs`, exit 0):**
  - `card1440Full`: `cardWidth: 300`, `btnHeights: { directions: 40, detail: 40, photos: 40 }`, `btnWidths: { directions: 272, detail: 272, photos: 272 }`, `btnVariants: { detail: "secondary", photos: "secondary" }`, `allImgsLoaded: true`, `lightboxCheck: { opened: true, imgLoaded: true }`.
  - `card390Full`: `cardWidth: 300`, `zoomVisibleWhileOpen: false`, `toolbarVisibleWhileOpen: false`, `pinBelowCard: true`, `minBtnHeight: 40`, `overflowX: false`, `mobileControlsReappear: true`.
  - 0 lỗi console/pageerror. Đã chụp lại `.ai-workflow/design/gp21/map-1440-card-full.png` và `map-390-card-full.png`.
- **F5 — Dọn dữ liệu tạm & đúng các dòng audit log theo ID:**
  - 4 dòng audit log cũ cần xoá: `989, 990, 991, 992` (`entity_id = aa000000-0000-4000-8000-000000000005`).
  - 2 dòng audit log mới phát sinh trong lượt test F4 (tải + xoá ảnh mộ tạm `a49c0646-3571-4a67-b272-a3a24ec4fb7c`): `993, 994` (`entity_id = aa000000-0000-4000-8000-000000000005`).
  - Thực thi `DELETE FROM wp_gp_audit_log WHERE id IN (989, 990, 991, 992, 993, 994)` (chỉ theo đúng danh sách ID cụ thể) và trả toàn bộ dữ liệu tạm về `NULL`/gốc.
  - **SQL & đĩa xác nhận sau dọn:**
```text
RESTORED_GP21_R2
grave_lat_not_null=0
burial_place_not_null=0
grave_photos_count=0
p5_restored={"avatar_path":null,"birth_year":null,"death_year":null,"death_lunar_year":null,"grave_lat":null,"grave_lng":null,"burial_place":null,"grave_photo_path":null}
ancestral_hall_location=null
map_provider=null
DELETED_AUDIT_IDS=[989,990,991,992,993,994] rows_affected=6
REMAINING_MATCHING=0
AUDIT_TOTAL_AFTER=578
AUDIT_MAX_ID_AFTER=977
GRAVES_DISK_FILES=0
```

## REVIEW_FEEDBACK

## FINAL_REPORT

GP-21 đạt sau 3 lượt review (Claude).
- Bản đồ mộ phần & nhà thờ họ ở `/dashboard/mo-phan` (Bản đồ | Danh sách, lọc chung, deep link `?mo=`, trạng thái rỗng). Leaflet/OSM mặc định, lazy-load (bundle chính 518K → 519K, 0 leaflet); Google Maps khi có key, lỗi thì tự rơi về OSM, banner chỉ cho quản trị.
- Cụm có số khi thu nhỏ, pin hoa sen khi phóng to, pin nhà thờ họ riêng màu không gộp cụm. Thẻ thông tin mở khi rê chuột/chạm/Enter: ảnh, họ tên, đời, năm sinh–mất, ngày giỗ âm lịch, nơi an táng (khu/hàng/số), ảnh mộ; nút Chỉ đường (Google Maps dir), Xem chi tiết, Xem ảnh mộ xếp dọc 40px. Màn hẹp: ẩn nút bản đồ khi mở thẻ.
- Trang chi tiết: nút "Chỉ đường" + "Xem trên bản đồ dòng họ". Form: dán link Google Maps/toạ độ, chọn trên bản đồ, báo sai số GPS.
- Sửa lỗi sẵn có: Permissions-Policy `geolocation=()` của parent làm nút "Lấy vị trí hiện tại" không chạy → child mở `geolocation=(self)` qua filter `laca_permissions_policy`. CSP: child thêm host Google Maps vào script-src/connect-src (chỉ khi dùng Google) bằng cách gửi lại header ở `send_headers` priority 20 — **nợ kỹ thuật: nên thêm filter cho script-src/connect-src ở parent `SecurityHeaders.php`**.
- Package mới: leaflet, leaflet.markercluster, @googlemaps/markerclusterer (+ types).
- Kiểm tra: GeoParse 15/15, augmentCsp 4/4, 1062 unit test, lint 0 lỗi, build OK, E2E 1440/390/bàn phím/fallback/form. Dữ liệu tạm (toạ độ, ảnh mộ, option, audit log 989–994) đã dọn; Claude tự xác nhận DB: coords=0, grave_photos=0, audit hôm nay=0.
