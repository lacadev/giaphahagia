'use client'

import { useMemo } from 'react'

interface DrumMotifProps {
  size?: number
  color?: string
  rays?: number
  rings?: number
  opacity?: number
  stroke?: number
  className?: string
}

const round = (n: number) => Math.round(n * 100) / 100

function polar(
  cx: number,
  cy: number,
  r: number,
  deg: number
): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180
  return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))]
}

/**
 * Mặt trống đồng Ngọc Lũ — port chính xác hình học từ design/gp06/motifs.js.
 */
export default function DrumMotif({
  size = 380,
  color = 'currentColor',
  rays = 14,
  rings = 3,
  opacity = 1,
  stroke = 1.2,
  className
}: DrumMotifProps) {
  const geom = useMemo(() => {
    const c = 100
    const inner = 9
    const outer = 34
    let star = ''
    for (let i = 0; i < rays; i++) {
      const a = (360 / rays) * i
      const [x1, y1] = polar(c, c, inner, a - 180 / rays)
      const [x2, y2] = polar(c, c, outer, a)
      star += `${i === 0 ? 'M' : 'L'}${x1},${y1} L${x2},${y2} `
    }
    const starPath = `${star}Z`

    const peacocks: string[] = []
    for (let i = 0; i < rays; i++) {
      const a = (360 / rays) * (i + 0.5)
      const [ax, ay] = polar(c, c, 20, a - 6)
      const [bx, by] = polar(c, c, 30, a)
      const [cx2, cy2] = polar(c, c, 20, a + 6)
      peacocks.push(`M${ax},${ay} L${bx},${by} L${cx2},${cy2}`)
    }

    const ringRadii: number[] = []
    const dots: Array<[number, number]> = []
    const ticks: Array<[number, number, number, number]> = []
    const smallCircles: Array<[number, number]> = []
    const birds: string[] = []

    let r = 38
    const ringStyles = [
      'dots',
      'ticks',
      'birds',
      'ticks',
      'dots',
      'circles'
    ] as const
    for (let k = 0; k < rings; k++) {
      ringRadii.push(r)
      const style = ringStyles[k % ringStyles.length]
      const band = style === 'birds' ? 12 : 6
      const mid = r + band / 2
      if (style === 'dots') {
        const n = Math.round((2 * Math.PI * mid) / 5)
        for (let i = 0; i < n; i++) {
          dots.push(polar(c, c, mid, (360 / n) * i))
        }
      } else if (style === 'ticks') {
        const n = Math.round((2 * Math.PI * mid) / 3.2)
        for (let i = 0; i < n; i++) {
          const [x1, y1] = polar(c, c, r + 1, (360 / n) * i)
          const [x2, y2] = polar(c, c, r + band - 1, (360 / n) * i + 2)
          ticks.push([x1, y1, x2, y2])
        }
      } else if (style === 'circles') {
        const n = Math.round((2 * Math.PI * mid) / 7)
        for (let i = 0; i < n; i++) {
          smallCircles.push(polar(c, c, mid, (360 / n) * i))
        }
      } else {
        const n = 10
        for (let i = 0; i < n; i++) {
          const a = (360 / n) * i
          const [hx, hy] = polar(c, c, mid, a + 9)
          const [tx, ty] = polar(c, c, mid, a - 7)
          const [ux, uy] = polar(c, c, mid + 4, a)
          const [dx, dy] = polar(c, c, mid - 3, a)
          const [bx, by] = polar(c, c, mid + 1, a + 15)
          birds.push(
            `M${tx},${ty} Q${ux},${uy} ${hx},${hy} L${bx},${by} M${hx},${hy} Q${dx},${dy} ${tx},${ty}`
          )
        }
      }
      r += band
      ringRadii.push(r)
      r += 2
    }

    const vb = Math.ceil(r + 2)
    return {
      c,
      inner,
      starPath,
      peacocks,
      ringRadii,
      dots,
      ticks,
      smallCircles,
      birds,
      viewBox: `${c - vb} ${c - vb} ${vb * 2} ${vb * 2}`
    }
  }, [rays, rings])

  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={geom.viewBox}
      width={size}
      height={size}
      opacity={opacity}
      aria-hidden='true'
      focusable='false'
      className={className}>
      <path d={geom.starPath} fill={color} />
      <circle
        cx={geom.c}
        cy={geom.c}
        r={geom.inner - 2.5}
        fill='none'
        stroke={color}
        strokeWidth={stroke}
      />
      {geom.peacocks.map((d, idx) => (
        <path
          key={`p-${idx}`}
          d={d}
          fill='none'
          stroke={color}
          strokeWidth={stroke * 0.8}
        />
      ))}
      {geom.ringRadii.map((rr, idx) => (
        <circle
          key={`r-${idx}`}
          cx={geom.c}
          cy={geom.c}
          r={rr}
          fill='none'
          stroke={color}
          strokeWidth={stroke}
        />
      ))}
      {geom.dots.map(([x, y], idx) => (
        <circle key={`d-${idx}`} cx={x} cy={y} r={1} fill={color} />
      ))}
      {geom.ticks.map(([x1, y1, x2, y2], idx) => (
        <line
          key={`t-${idx}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={color}
          strokeWidth={stroke * 0.7}
        />
      ))}
      {geom.smallCircles.map(([x, y], idx) => (
        <circle
          key={`c-${idx}`}
          cx={x}
          cy={y}
          r={2}
          fill='none'
          stroke={color}
          strokeWidth={stroke * 0.7}
        />
      ))}
      {geom.birds.map((d, idx) => (
        <path
          key={`b-${idx}`}
          d={d}
          fill='none'
          stroke={color}
          strokeWidth={stroke * 0.8}
          strokeLinejoin='round'
        />
      ))}
    </svg>
  )
}
