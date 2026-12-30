/**
 * Biểu tượng SVG cho bản đồ mộ phần và nhà thờ họ (GP-21).
 * Không chứa chữ hiển thị cứng để đảm bảo i18n.
 */

export function createGravePinSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" fill="none" aria-hidden="true">
  <defs>
    <filter id="gp-pin-sh" x="-20%" y="-10%" width="140%" height="135%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#2a1a10" flood-opacity="0.32"/>
    </filter>
  </defs>
  <path filter="url(#gp-pin-sh)" d="M16 2C8.82 2 3 7.82 3 15c0 9.1 10.6 19.6 12.2 21.1a1.2 1.2 0 0 0 1.6 0C18.4 34.6 29 24.1 29 15 29 7.82 23.18 2 16 2Z" fill="#7c4a2d" stroke="#fffdf8" stroke-width="2"/>
  <path d="M16 9.5c1.5 2 2.2 4 2.2 5.6 0 1.7-1 2.9-2.2 2.9s-2.2-1.2-2.2-2.9c0-1.6.7-3.6 2.2-5.6Z" fill="#fffdf8"/>
  <path d="M13.5 16.5c-2-.4-3.7-1.6-4.5-3.2 1.8-.3 3.6.3 4.8 1.5M18.5 16.5c2-.4 3.7-1.6 4.5-3.2-1.8-.3-3.6.3-4.8 1.5" stroke="#fffdf8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M11 19.2c1.5.7 3.2 1 5 1s3.5-.3 5-1" stroke="#fffdf8" stroke-width="1.5" stroke-linecap="round"/>
</svg>`
}

export function createHallPinSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48" fill="none" aria-hidden="true">
  <defs>
    <filter id="gp-hall-sh" x="-20%" y="-10%" width="140%" height="135%">
      <feDropShadow dx="0" dy="2.5" stdDeviation="2.5" flood-color="#2a0d0d" flood-opacity="0.38"/>
    </filter>
  </defs>
  <path filter="url(#gp-hall-sh)" d="M20 2C11.16 2 4 9.16 4 18c0 11.4 13.4 24.4 15.15 26.1a1.25 1.25 0 0 0 1.7 0C22.6 42.4 36 29.4 36 18 36 9.16 28.84 2 20 2Z" fill="#8a1c1c" stroke="#f3d285" stroke-width="2.2"/>
  <path d="M11 17.5 20 11l9 6.5" stroke="#fffaf0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13 17.5h14v7.5H13v-7.5Z" fill="#fffaf0" fill-opacity="0.2" stroke="#fffaf0" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M18 25v-4.2h4V25" stroke="#f3d285" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`
}

export function createPickerPinSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="44" viewBox="0 0 36 44" fill="none" aria-hidden="true">
  <path d="M18 2C10.27 2 4 8.27 4 16c0 10.2 11.8 21.8 13.2 23.2a1.15 1.15 0 0 0 1.6 0C20.2 37.8 32 26.2 32 16 32 8.27 25.73 2 18 2Z" fill="#8a1c1c" stroke="#fffdf8" stroke-width="2.2"/>
  <circle cx="18" cy="16" r="5" fill="#fffdf8"/>
</svg>`
}

export function getClusterSize(count: number): number {
  if (count >= 100) return 48
  if (count >= 10) return 40
  return 32
}

export function createClusterHtml(count: number): string {
  const size = getClusterSize(count)
  return `<span class="gp-map-cluster" style="width:${size}px;height:${size}px;line-height:${
    size - 4
  }px">${count}</span>`
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}
