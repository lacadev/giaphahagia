import { useId } from 'react'

export interface PrintMotifSvgProps {
  name: 'hoi-van' | 'trong-dong'
  className?: string
  /**
   * Độ mờ trực tiếp trên fillOpacity/strokeOpacity của SVG (0..1).
   * KHÔNG dùng CSS `opacity` hay SVG `<pattern>` vì Chromium SkPDF sẽ
   * raster hoá chúng thành ảnh bitmap ~900 KB mỗi trang (GP-14 G2).
   */
  alpha?: number
}

const HOI_VAN_COLS = Array.from({ length: 36 }, (_, i) => i * 20)
const HOI_VAN_ROWS = [0, 20, 40]

const TRONG_DONG_GRID = Array.from({ length: 6 }, (_r, r) =>
  Array.from({ length: 6 }, (_c, c) => ({ x: c * 80, y: r * 80 }))
).flat()

/**
 * Hoa văn vector thuần cho bản in PDF (GP-14 G2):
 * Dùng `<g>` + `<use>` trực tiếp (không CSS `mask-image`, không SVG `<pattern>`,
 * không CSS `opacity`) để Chromium SkPDF xuất vector PDF nguyên gốc, giảm kích
 * thước PDF mẫu A/D/E từ ~9 MB xuống < 1 MB mà giữ nguyên hình thức.
 */
export default function PrintMotifSvg({
  name,
  className,
  alpha = 0.35
}: PrintMotifSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const tileId = `gp-pm-tile-${name}-${uid}`
  const clipId = `gp-pm-clip-${name}-${uid}`

  if (name === 'hoi-van') {
    return (
      <svg
        aria-hidden='true'
        focusable='false'
        viewBox='0 0 720 48'
        preserveAspectRatio='xMidYMid slice'
        className={className ? `gp-motif-svg ${className}` : 'gp-motif-svg'}
        style={{ display: 'block', width: '100%', height: '100%' }}>
        <defs>
          <path
            id={tileId}
            fill='none'
            stroke='currentColor'
            strokeWidth='1.4'
            strokeLinecap='square'
            strokeOpacity={alpha}
            d='M0 18.5H20M3 18.5V3H17V15H7V7H13V11H10'
          />
        </defs>
        <g>
          {HOI_VAN_ROWS.map((y) =>
            HOI_VAN_COLS.map((x) => (
              <use key={`${x}-${y}`} href={`#${tileId}`} x={x} y={y} />
            ))
          )}
        </g>
      </svg>
    )
  }

  return (
    <svg
      aria-hidden='true'
      focusable='false'
      viewBox='0 0 480 480'
      preserveAspectRatio='xMidYMid slice'
      className={className ? `gp-motif-svg ${className}` : 'gp-motif-svg'}
      style={{ display: 'block', width: '100%', height: '100%' }}>
      <defs>
        <clipPath id={clipId}>
          <circle cx='240' cy='240' r='239' />
        </clipPath>
        <g id={tileId}>
          <g fill='currentColor' fillOpacity={alpha}>
            <path d='M39.61 36.82L40 27L40.39 36.82M41.02 36.97L45.64 28.29L41.73 37.31M42.24 37.71L50.16 31.89L42.73 38.33M43.01 38.91L52.67 37.11L43.18 39.68M43.18 40.32L52.67 42.89L43.01 41.09M42.73 41.67L50.16 48.11L42.24 42.29M41.73 42.69L45.64 51.71L41.02 43.03M40.39 43.18L40 53L39.61 43.18M38.98 43.03L34.36 51.71L38.27 42.69M37.76 42.29L29.84 48.11L37.27 41.67M36.99 41.09L27.33 42.89L36.82 40.32M36.82 39.68L27.33 37.11L36.99 38.91M37.27 38.33L29.84 31.89L37.76 37.71M38.27 37.31L34.36 28.29L38.98 36.97Z' />
            <circle cx='40' cy='40' r='3.4' />
            <circle cx='61' cy='40' r='0.9' />
            <circle cx='59.97' cy='46.49' r='0.9' />
            <circle cx='56.99' cy='52.34' r='0.9' />
            <circle cx='52.34' cy='56.99' r='0.9' />
            <circle cx='46.49' cy='59.97' r='0.9' />
            <circle cx='40' cy='61' r='0.9' />
            <circle cx='33.51' cy='59.97' r='0.9' />
            <circle cx='27.66' cy='56.99' r='0.9' />
            <circle cx='23.01' cy='52.34' r='0.9' />
            <circle cx='20.03' cy='46.49' r='0.9' />
            <circle cx='19' cy='40' r='0.9' />
            <circle cx='20.03' cy='33.51' r='0.9' />
            <circle cx='23.01' cy='27.66' r='0.9' />
            <circle cx='27.66' cy='23.01' r='0.9' />
            <circle cx='33.51' cy='20.03' r='0.9' />
            <circle cx='40' cy='19' r='0.9' />
            <circle cx='46.49' cy='20.03' r='0.9' />
            <circle cx='52.34' cy='23.01' r='0.9' />
            <circle cx='56.99' cy='27.66' r='0.9' />
            <circle cx='59.97' cy='33.51' r='0.9' />
            <path d='M0 -3L3 0L0 3L-3 0ZM0 77L3 80L0 83L-3 80ZM80 -3L83 0L80 3L77 0ZM80 77L83 80L80 83L77 80Z' />
          </g>
          <g fill='none' stroke='currentColor' strokeOpacity={alpha}>
            <circle cx='40' cy='40' r='16.5' strokeWidth='1.2' />
            <circle cx='40' cy='40' r='25.5' strokeWidth='1.2' />
            <circle
              cx='40'
              cy='40'
              r='29'
              strokeWidth='0.8'
              strokeOpacity={+(alpha * 0.55).toFixed(3)}
            />
          </g>
        </g>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {TRONG_DONG_GRID.map(({ x, y }) => (
          <use key={`${x}-${y}`} href={`#${tileId}`} x={x} y={y} />
        ))}
      </g>
    </svg>
  )
}
