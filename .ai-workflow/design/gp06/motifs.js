// Hoa văn và logo cho wireframe Gia phả họ Hà. Dùng chung cho trang wireframe và lệnh xuất file SVG.
// Mọi hình là SVG thuần, màu lấy từ tham số (mặc định currentColor) để đổi theo token.

const round = (n) => Math.round(n * 100) / 100;
const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))];
};

// Mặt trống đồng: ngôi sao giữa nhiều tia (trống Ngọc Lũ có 14 tia), xen hình chữ V giữa các tia,
// rồi các vành: chấm tròn, vạch răng lược, vòng chim cách điệu (hình thoi nghiêng), vành ngoài.
export function drum({ size = 400, color = "currentColor", rays = 14, rings = 4, opacity = 1, stroke = 1.2 } = {}) {
  const c = 100;
  const parts = [];
  // Sao giữa
  const inner = 9;
  const outer = 34;
  let star = "";
  for (let i = 0; i < rays; i++) {
    const a = (360 / rays) * i;
    const [x1, y1] = polar(c, c, inner, a - 180 / rays);
    const [x2, y2] = polar(c, c, outer, a);
    star += `${i === 0 ? "M" : "L"}${x1},${y1} L${x2},${y2} `;
  }
  parts.push(`<path d="${star}Z" fill="${color}"/>`);
  parts.push(`<circle cx="${c}" cy="${c}" r="${inner - 2.5}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`);
  // Hoạ tiết lông công giữa các tia
  for (let i = 0; i < rays; i++) {
    const a = (360 / rays) * (i + 0.5);
    const [ax, ay] = polar(c, c, 20, a - 6);
    const [bx, by] = polar(c, c, 30, a);
    const [cx2, cy2] = polar(c, c, 20, a + 6);
    parts.push(`<path d="M${ax},${ay} L${bx},${by} L${cx2},${cy2}" fill="none" stroke="${color}" stroke-width="${stroke * 0.8}"/>`);
  }
  let r = 38;
  const ringStyles = ["dots", "ticks", "birds", "ticks", "dots", "circles"];
  for (let k = 0; k < rings; k++) {
    parts.push(`<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`);
    const style = ringStyles[k % ringStyles.length];
    const band = style === "birds" ? 12 : 6;
    const mid = r + band / 2;
    if (style === "dots") {
      const n = Math.round((2 * Math.PI * mid) / 5);
      for (let i = 0; i < n; i++) {
        const [x, y] = polar(c, c, mid, (360 / n) * i);
        parts.push(`<circle cx="${x}" cy="${y}" r="1" fill="${color}"/>`);
      }
    } else if (style === "ticks") {
      const n = Math.round((2 * Math.PI * mid) / 3.2);
      for (let i = 0; i < n; i++) {
        const [x1, y1] = polar(c, c, r + 1, (360 / n) * i);
        const [x2, y2] = polar(c, c, r + band - 1, (360 / n) * i + 2);
        parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${stroke * 0.7}"/>`);
      }
    } else if (style === "circles") {
      const n = Math.round((2 * Math.PI * mid) / 7);
      for (let i = 0; i < n; i++) {
        const [x, y] = polar(c, c, mid, (360 / n) * i);
        parts.push(`<circle cx="${x}" cy="${y}" r="2" fill="none" stroke="${color}" stroke-width="${stroke * 0.7}"/>`);
      }
    } else {
      // Chim Lạc cách điệu: thân thoi dài nghiêng theo chiều bay, mỏ dài
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (360 / n) * i;
        const [hx, hy] = polar(c, c, mid, a + 9);
        const [tx, ty] = polar(c, c, mid, a - 7);
        const [ux, uy] = polar(c, c, mid + 4, a);
        const [dx, dy] = polar(c, c, mid - 3, a);
        const [bx, by] = polar(c, c, mid + 1, a + 15);
        parts.push(`<path d="M${tx},${ty} Q${ux},${uy} ${hx},${hy} L${bx},${by} M${hx},${hy} Q${dx},${dy} ${tx},${ty}" fill="none" stroke="${color}" stroke-width="${stroke * 0.8}" stroke-linejoin="round"/>`);
      }
    }
    r += band;
    parts.push(`<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`);
    r += 2;
  }
  const vb = Math.ceil(r + 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${c - vb} ${c - vb} ${vb * 2} ${vb * 2}" width="${size}" height="${size}" opacity="${opacity}" aria-hidden="true">${parts.join("")}</svg>`;
}

// Hoa sen cách điệu nét mảnh: 5 cánh, đài cong.
export function lotus({ size = 24, color = "currentColor", fill = "none", stroke = 1.6 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" width="${size}" height="${round(size * 40 / 48)}" fill="${fill}" stroke="${color}" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M24 4 C29 11 29 21 24 29 C19 21 19 11 24 4Z"/>
    <path d="M24 29 C20 23 13 18 7 17 C8 24 14 29 24 29Z"/>
    <path d="M24 29 C28 23 35 18 41 17 C40 24 34 29 24 29Z"/>
    <path d="M24 29 C17 27 9 27 3 30 C8 34 16 34 24 29Z"/>
    <path d="M24 29 C31 27 39 27 45 30 C40 34 32 34 24 29Z"/>
    <path d="M12 36 H36"/>
  </svg>`;
}

// Dải hoa văn ngang (vạch răng lược + chấm) dùng chia khu.
export function band({ width = 600, color = "currentColor", height = 14 } = {}) {
  const n = Math.floor(width / 8);
  let p = "";
  for (let i = 0; i < n; i++) {
    const x = i * 8 + 2;
    p += `<line x1="${x}" y1="3" x2="${x + 3}" y2="${height - 3}" stroke="${color}" stroke-width="1"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" y1="0.5" x2="${width}" y2="0.5" stroke="${color}"/>${p}<line x1="0" y1="${height - 0.5}" x2="${width}" y2="${height - 0.5}" stroke="${color}"/></svg>`;
}

// ---------- Logo ----------
const RED = "#8a1c1c";
const GOLD = "#b07d2b";
const INK = "#2a211b";
const CJK = "'Noto Serif CJK SC','Noto Serif SC','Songti SC','STSong','SimSun',serif";
const WORD = "'Quicksand','Be Vietnam Pro',sans-serif";

// A — Ấn triện: ô vuông đỏ, viền trong vàng đồng, chữ 何家 dọc; wordmark "Hà Gia" bên phải.
export function sealMark({ size = 64, red = RED, gold = GOLD, paper = "#fbf7ef" } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="Ấn Hà Gia">
    <rect x="1" y="1" width="62" height="62" rx="9" fill="${red}"/>
    <rect x="5.5" y="5.5" width="53" height="53" rx="5" fill="none" stroke="${gold}" stroke-width="1.6"/>
    <text x="32" y="29" text-anchor="middle" font-family="${CJK}" font-size="22" font-weight="700" fill="${paper}">何</text>
    <text x="32" y="52" text-anchor="middle" font-family="${CJK}" font-size="22" font-weight="700" fill="${paper}">家</text>
  </svg>`;
}

// B — Mặt trời trống đồng trong vòng tròn, chữ "Hà" ở tâm.
export function sunMark({ size = 64, red = RED, gold = GOLD, paper = "#fbf7ef" } = {}) {
  const c = 32;
  let rays = "";
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (360 / n) * i;
    const [x1, y1] = polar(c, c, 13.5, a - 180 / n);
    const [x2, y2] = polar(c, c, 22, a);
    rays += `${i === 0 ? "M" : "L"}${x1},${y1} L${x2},${y2} `;
  }
  let ticks = "";
  for (let i = 0; i < 48; i++) {
    const [x1, y1] = polar(c, c, 25, i * 7.5);
    const [x2, y2] = polar(c, c, 28, i * 7.5 + 2);
    ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${gold}" stroke-width="0.9"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="Biểu tượng Hà Gia">
    <circle cx="32" cy="32" r="31" fill="${red}"/>
    <circle cx="32" cy="32" r="29.5" fill="none" stroke="${gold}" stroke-width="1"/>
    <circle cx="32" cy="32" r="23.6" fill="none" stroke="${gold}" stroke-width="0.9"/>
    ${ticks}
    <path d="${rays}Z" fill="${gold}"/>
    <circle cx="32" cy="32" r="12" fill="${red}" stroke="${gold}" stroke-width="1"/>
    <text x="32" y="36.6" text-anchor="middle" font-family="${WORD}" font-size="12" font-weight="700" fill="${paper}">Hà</text>
  </svg>`;
}

// C — Hoa sen trên mái nhà thờ họ (mái cong vểnh đầu đao), trong khung tròn.
export function lotusMark({ size = 64, red = RED, gold = GOLD, paper = "#fbf7ef" } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="Biểu tượng Hà Gia">
    <circle cx="32" cy="32" r="31" fill="${paper}" stroke="${red}" stroke-width="2"/>
    <circle cx="32" cy="32" r="27.5" fill="none" stroke="${gold}" stroke-width="0.9" stroke-dasharray="1.2 2.2"/>
    <g fill="none" stroke="${red}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
      <path d="M32 11 C35.5 16 35.5 22 32 27 C28.5 22 28.5 16 32 11Z" fill="${red}"/>
      <path d="M32 27 C29 23 24 20 19.5 19.5 C20.5 24 25 27 32 27Z"/>
      <path d="M32 27 C35 23 40 20 44.5 19.5 C43.5 24 39 27 32 27Z"/>
      <path d="M11 37 C17 35.5 22 32.5 25 30.5 H39 C42 32.5 47 35.5 53 37 C49 37.5 46 37 44 36.5 H20 C18 37 15 37.5 11 37Z" fill="${red}"/>
      <path d="M21 36.8 V48 M43 36.8 V48 M17 48.5 H47"/>
      <path d="M27 40 H37 V48 H27Z" stroke="${gold}"/>
    </g>
  </svg>`;
}

export function wordmark({ mark, text = "Hà Gia", sub = "DÒNG HỌ HÀ", color = INK, subColor = GOLD, size = 64 } = {}) {
  const h = size;
  const w = Math.round(size * 3.6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 64" width="${w}" height="${h}" role="img" aria-label="${text}">
    <g>${mark.replace(/<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")}</g>
    <text x="76" y="36" font-family="${WORD}" font-size="30" font-weight="700" fill="${color}" letter-spacing="0.5">${text}</text>
    <text x="77" y="54" font-family="'Be Vietnam Pro',sans-serif" font-size="9.5" font-weight="600" fill="${subColor}" letter-spacing="3.2">${sub}</text>
  </svg>`;
}
