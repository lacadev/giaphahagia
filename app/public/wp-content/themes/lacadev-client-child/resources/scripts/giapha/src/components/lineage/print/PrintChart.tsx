import { __, sprintf } from '@wordpress/i18n'
import type { CSSProperties } from 'react'

import { toRoman } from '@/utils/lineageBook'
import type { ChartNode } from '@/utils/printBook'

import LotusIcon from './LotusIcon'

export interface PrintChartProps {
  forest: ChartNode[]
  generations: number[]
  branchLabel: string | null
}

const MAX_COLS = 5

interface ChartWindow {
  gens: number[]
  roots: ChartNode[]
}

function collectNodesAtGeneration(
  nodes: ChartNode[],
  targetGen: number,
  out: ChartNode[]
): void {
  for (const node of nodes) {
    if (node.generation === targetGen && node.children.length > 0) {
      out.push(node)
    } else if (node.children.length > 0) {
      collectNodesAtGeneration(node.children, targetGen, out)
    }
  }
}

function buildChartWindows(
  forest: ChartNode[],
  generations: number[]
): ChartWindow[] {
  if (forest.length === 0) return []
  if (generations.length === 0) {
    return [{ gens: [], roots: forest }]
  }
  if (generations.length <= MAX_COLS) {
    return [{ gens: generations, roots: forest }]
  }

  const windows: ChartWindow[] = []
  let startIdx = 0
  while (startIdx < generations.length) {
    const slice = generations.slice(startIdx, startIdx + MAX_COLS)
    if (startIdx === 0) {
      windows.push({ gens: slice, roots: forest })
    } else {
      const overlapGen = slice[0]
      const overlapRoots: ChartNode[] = []
      collectNodesAtGeneration(forest, overlapGen, overlapRoots)
      if (overlapRoots.length > 0) {
        windows.push({ gens: slice, roots: overlapRoots })
      }
    }
    if (startIdx + MAX_COLS >= generations.length) break
    // Bảng sau bắt đầu từ đời thứ 5 của bảng trước để nối mạch dễ tra cứu.
    startIdx += MAX_COLS - 1
  }
  return windows
}

function ChartBranch({
  node,
  maxDepth,
  depth
}: {
  node: ChartNode
  maxDepth: number
  depth: number
}) {
  const showChildren = depth < maxDepth && node.children.length > 0
  return (
    <li>
      <span className='gp-ref'>{node.ref}</span>
      {node.name}
      {node.deceased && <LotusIcon />}
      {node.motherHint && <em> · {node.motherHint}</em>}
      {showChildren && (
        <ul>
          {node.children.map((child) => (
            <ChartBranch
              key={child.id}
              node={child}
              maxDepth={maxDepth}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

export default function PrintChart({
  forest,
  generations,
  branchLabel
}: PrintChartProps) {
  if (forest.length === 0) return null

  const windows = buildChartWindows(forest, generations)
  const minGen = generations.length > 0 ? generations[0] : null
  const maxGen =
    generations.length > 0 ? generations[generations.length - 1] : null

  let subtitle: string
  if (minGen != null && maxGen != null && minGen !== maxGen) {
    subtitle = branchLabel
      ? sprintf(
          /* translators: 1: tên chi, 2: đời đầu La Mã, 3: đời cuối La Mã */
          __(
            '%1$s · từ đời %2$s đến đời %3$s. Số trước tên là số mục trong phần phả ký.',
            'laca'
          ),
          branchLabel,
          toRoman(minGen),
          toRoman(maxGen)
        )
      : sprintf(
          /* translators: 1: đời đầu La Mã, 2: đời cuối La Mã */
          __(
            'Từ đời %1$s đến đời %2$s. Số trước tên là số mục trong phần phả ký.',
            'laca'
          ),
          toRoman(minGen),
          toRoman(maxGen)
        )
  } else {
    subtitle = __('Số trước tên là số mục trong phần phả ký.', 'laca')
  }

  return (
    <section
      className='gp-sheet gp-sheet--chart'
      aria-label={__('Phả đồ', 'laca')}>
      <h1 className='gp-page-title'>{__('Phả đồ', 'laca')}</h1>
      <div className='gp-rule' aria-hidden='true'>
        <i />
      </div>
      <p className='gp-muted' style={{ textAlign: 'center', fontSize: '10pt' }}>
        {subtitle}
      </p>

      {windows.map((win, winIdx) => {
        const colCount = Math.max(1, Math.min(MAX_COLS, win.gens.length || 1))
        const treeStyle = {
          '--cols': colCount
        } as CSSProperties

        return (
          <div key={winIdx} className='gp-tree-wrap'>
            <table className='gp-tree-table'>
              {win.gens.length > 0 && (
                <thead>
                  <tr>
                    {win.gens.map((g) => (
                      <th
                        key={g}
                        style={{ width: `${(100 / colCount).toFixed(2)}%` }}>
                        {sprintf(
                          /* translators: %s: số đời dạng La Mã */
                          __('Đời %s', 'laca'),
                          toRoman(g)
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                <tr>
                  <td colSpan={colCount}>
                    <div className='gp-tree' style={treeStyle}>
                      <ul>
                        {win.roots.map((root) => (
                          <ChartBranch
                            key={root.id}
                            node={root}
                            maxDepth={colCount}
                            depth={1}
                          />
                        ))}
                      </ul>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )
      })}

      <p className='gp-tree-note'>
        <LotusIcon />{' '}
        {__(
          'đã mất. Phả đồ dài nhiều trang tự động lặp lại hàng tên đời ở đầu mỗi trang.',
          'laca'
        )}
      </p>
    </section>
  )
}
