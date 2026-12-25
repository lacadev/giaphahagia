import { describe, expect, test } from 'bun:test'

import { computeHoverCardPosition } from './hoverCardPosition'

describe('computeHoverCardPosition', () => {
  const card = { width: 280, height: 240 }

  test('places card on the right when there is enough room', () => {
    const pos = computeHoverCardPosition(
      { top: 200, left: 300, right: 410, bottom: 320, width: 110, height: 120 },
      card,
      { width: 1440, height: 900 }
    )
    expect(pos.placement).toBe('right')
    expect(pos.left).toBe(420)
    expect(pos.top).toBe(200)
  })

  test('falls back to the left when anchor is near the right edge', () => {
    const pos = computeHoverCardPosition(
      {
        top: 200,
        left: 1260,
        right: 1380,
        bottom: 320,
        width: 120,
        height: 120
      },
      card,
      { width: 1440, height: 900 }
    )
    expect(pos.placement).toBe('left')
    expect(pos.left).toBe(1260 - 10 - 280)
    expect(pos.left).toBeGreaterThanOrEqual(8)
    expect(pos.left + card.width).toBeLessThanOrEqual(1440 - 8)
  })

  test('falls back below on narrow 390px viewport and stays within 8px margins', () => {
    const pos = computeHoverCardPosition(
      { top: 140, left: 140, right: 250, bottom: 260, width: 110, height: 120 },
      card,
      { width: 390, height: 844 }
    )
    expect(pos.placement).toBe('bottom')
    expect(pos.left).toBeGreaterThanOrEqual(8)
    expect(pos.left + card.width).toBeLessThanOrEqual(390 - 8)
    expect(pos.top).toBe(270)
    expect(pos.top + card.height).toBeLessThanOrEqual(844 - 8)
  })

  test('clamps vertically inside viewport when anchor is near the bottom edge', () => {
    const pos = computeHoverCardPosition(
      { top: 760, left: 200, right: 320, bottom: 880, width: 120, height: 120 },
      card,
      { width: 1440, height: 900 }
    )
    expect(pos.placement).toBe('right')
    expect(pos.top + card.height).toBeLessThanOrEqual(900 - 8)
    expect(pos.top).toBeGreaterThanOrEqual(8)
  })
})
