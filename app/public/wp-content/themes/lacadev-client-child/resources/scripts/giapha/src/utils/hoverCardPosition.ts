export interface RectLike {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface SizeLike {
  width: number
  height: number
}

export type HoverCardPlacement = 'right' | 'left' | 'bottom' | 'top'

export interface HoverCardPosition {
  top: number
  left: number
  placement: HoverCardPlacement
}

export interface HoverCardPositionOptions {
  margin?: number
  bottomMargin?: number
  gap?: number
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(val, min), max)
}

/**
 * Tính toạ độ `position: fixed` cho popup xem nhanh từ `getBoundingClientRect()` của thẻ.
 * Thứ tự ưu tiên: bên phải → bên trái → phía dưới (hoặc phía trên nếu dưới thiếu chỗ).
 * Luôn kẹp trong viewport với lề `margin` (mặc định 8px) và `bottomMargin` (mặc định = margin).
 */
export function computeHoverCardPosition(
  anchorRect: RectLike,
  cardSize: SizeLike,
  viewport: SizeLike,
  options: HoverCardPositionOptions = {}
): HoverCardPosition {
  const margin = options.margin ?? 8
  const bottomMargin = options.bottomMargin ?? margin
  const gap = options.gap ?? 10

  const maxTop = Math.max(
    margin,
    viewport.height - cardSize.height - bottomMargin
  )

  // 1. Ưu tiên bên phải thẻ
  const rightLeft = anchorRect.right + gap
  if (rightLeft + cardSize.width <= viewport.width - margin) {
    return {
      placement: 'right',
      left: rightLeft,
      top: clamp(anchorRect.top, margin, maxTop)
    }
  }

  // 2. Thiếu chỗ bên phải -> thử bên trái
  const leftLeft = anchorRect.left - gap - cardSize.width
  if (leftLeft >= margin) {
    return {
      placement: 'left',
      left: leftLeft,
      top: clamp(anchorRect.top, margin, maxTop)
    }
  }

  // 3. Hẹp cả hai bên -> đặt phía dưới (hoặc phía trên nếu dưới tràn mà trên đủ chỗ)
  const maxLeft = Math.max(margin, viewport.width - cardSize.width - margin)
  const centeredLeft = clamp(
    anchorRect.left + anchorRect.width / 2 - cardSize.width / 2,
    margin,
    maxLeft
  )
  const belowTop = anchorRect.bottom + gap
  const aboveTop = anchorRect.top - gap - cardSize.height

  if (
    belowTop + cardSize.height <= viewport.height - bottomMargin ||
    aboveTop < margin
  ) {
    return {
      placement: 'bottom',
      left: centeredLeft,
      top: clamp(belowTop, margin, maxTop)
    }
  }

  return {
    placement: 'top',
    left: centeredLeft,
    top: clamp(aboveTop, margin, maxTop)
  }
}
