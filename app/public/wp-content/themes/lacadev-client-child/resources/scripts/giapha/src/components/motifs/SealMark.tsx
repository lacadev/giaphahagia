'use client'

interface SealMarkProps {
  size?: number
  red?: string
  gold?: string
  paper?: string
  className?: string
}

const CJK_FONT =
  "'Noto Serif CJK SC','Noto Serif SC','Songti SC','STSong','SimSun',serif"

/**
 * Logo A — Ấn triện 何家 (34px trong DashboardHeader).
 */
export default function SealMark({
  size = 34,
  red = '#8a1c1c',
  gold = '#b07d2b',
  paper = '#fbf7ef',
  className
}: SealMarkProps) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 64 64'
      width={size}
      height={size}
      aria-hidden='true'
      focusable='false'
      className={className}>
      <rect x={1} y={1} width={62} height={62} rx={9} fill={red} />
      <rect
        x={5.5}
        y={5.5}
        width={53}
        height={53}
        rx={5}
        fill='none'
        stroke={gold}
        strokeWidth={1.6}
      />
      <text
        x={32}
        y={29}
        textAnchor='middle'
        fontFamily={CJK_FONT}
        fontSize={22}
        fontWeight={700}
        fill={paper}>
        何
      </text>
      <text
        x={32}
        y={52}
        textAnchor='middle'
        fontFamily={CJK_FONT}
        fontSize={22}
        fontWeight={700}
        fill={paper}>
        家
      </text>
    </svg>
  )
}
