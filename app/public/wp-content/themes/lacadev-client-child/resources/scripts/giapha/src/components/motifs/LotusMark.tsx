'use client'

interface LotusMarkProps {
  size?: number
  color?: string
  fill?: string
  stroke?: number
  className?: string
}

/**
 * Hoa sen cách điệu 5 cánh nét mảnh — port chính xác từ design/gp06/motifs.js.
 */
export default function LotusMark({
  size = 24,
  color = 'currentColor',
  fill = 'none',
  stroke = 1.6,
  className
}: LotusMarkProps) {
  const height = Math.round(((size * 40) / 48) * 100) / 100
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 48 40'
      width={size}
      height={height}
      fill={fill}
      stroke={color}
      strokeWidth={stroke}
      strokeLinejoin='round'
      strokeLinecap='round'
      aria-hidden='true'
      focusable='false'
      className={className}>
      <path d='M24 4 C29 11 29 21 24 29 C19 21 19 11 24 4Z' />
      <path d='M24 29 C20 23 13 18 7 17 C8 24 14 29 24 29Z' />
      <path d='M24 29 C28 23 35 18 41 17 C40 24 34 29 24 29Z' />
      <path d='M24 29 C17 27 9 27 3 30 C8 34 16 34 24 29Z' />
      <path d='M24 29 C31 27 39 27 45 30 C40 34 32 34 24 29Z' />
      <path d='M12 36 H36' />
    </svg>
  )
}
