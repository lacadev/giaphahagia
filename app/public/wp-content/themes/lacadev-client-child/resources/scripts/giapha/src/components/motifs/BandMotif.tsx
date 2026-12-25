'use client'

import { useMemo } from 'react'

interface BandMotifProps {
  width?: number
  height?: number
  color?: string
  className?: string
}

/**
 * Dải răng lược phân khu — port chính xác từ design/gp06/motifs.js.
 */
export default function BandMotif({
  width = 600,
  height = 14,
  color = 'currentColor',
  className
}: BandMotifProps) {
  const ticks = useMemo(() => {
    const n = Math.floor(width / 8)
    const list: number[] = []
    for (let i = 0; i < n; i++) {
      list.push(i * 8 + 2)
    }
    return list
  }, [width])

  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={`0 0 ${width} ${height}`}
      width='100%'
      height={height}
      preserveAspectRatio='none'
      aria-hidden='true'
      focusable='false'
      className={className}>
      <line x1={0} y1={0.5} x2={width} y2={0.5} stroke={color} />
      {ticks.map((x) => (
        <line
          key={x}
          x1={x}
          y1={3}
          x2={x + 3}
          y2={height - 3}
          stroke={color}
          strokeWidth={1}
        />
      ))}
      <line
        x1={0}
        y1={height - 0.5}
        x2={width}
        y2={height - 0.5}
        stroke={color}
      />
    </svg>
  )
}
