/**
 * Tiện ích xử lý bộ ảnh mộ phần (tối đa 10 ảnh/người, dải thu nhỏ "+N", đổi thứ tự — GP-17 K4).
 */

export const MAX_GRAVE_PHOTOS = 10
export const GRAVE_STRIP_MAX_THUMBS = 4

export interface GravePhotoItem {
  id: string
  url: string | null
  sort_order: number
  created_at?: string | null
}

export interface GravePhotoLimitCheck {
  ok: boolean
  remaining: number
  acceptedCount: number
  overflowCount: number
}

/**
 * Kiểm tra giới hạn tối đa 10 ảnh mộ phần phía client.
 */
export function checkGravePhotoAddLimit(
  existingCount: number,
  incomingCount: number,
  max = MAX_GRAVE_PHOTOS
): GravePhotoLimitCheck {
  const safeExisting = Math.max(0, Math.floor(existingCount))
  const safeIncoming = Math.max(0, Math.floor(incomingCount))
  const remaining = Math.max(0, max - safeExisting)
  if (safeIncoming <= remaining) {
    return {
      ok: true,
      remaining,
      acceptedCount: safeIncoming,
      overflowCount: 0
    }
  }
  return {
    ok: false,
    remaining,
    acceptedCount: remaining,
    overflowCount: safeIncoming - remaining
  }
}

export interface GraveStripTile<T> {
  item: T
  /** Chỉ số thực tế trong mảng photos gốc (dùng để mở lightbox đúng ảnh). */
  index: number
  /** Số ảnh còn ẩn sau ô này (chỉ > 0 ở ô cuối khi còn nhiều hơn maxThumbs). */
  extraCount: number
}

export interface GravePhotoStrip<T> {
  hero: T | null
  thumbs: GraveStripTile<T>[]
}

/**
 * Tách ảnh đầu tiên làm ảnh lớn (`hero`) và dải ảnh nhỏ bên dưới (tối đa `maxThumbs` = 4 ô,
 * ô cuối gắn `extraCount = +N` khi tổng ảnh còn lại vượt quá 4).
 */
export function buildGravePhotoStrip<T>(
  photos: readonly T[],
  maxThumbs = GRAVE_STRIP_MAX_THUMBS
): GravePhotoStrip<T> {
  if (photos.length === 0) {
    return { hero: null, thumbs: [] }
  }
  const hero = photos[0]
  if (photos.length === 1) {
    return { hero, thumbs: [] }
  }
  const rest = photos.slice(1)
  const cap = Math.max(1, maxThumbs)
  const visible = rest.slice(0, cap)
  const hiddenCount = Math.max(0, rest.length - cap)

  const thumbs: GraveStripTile<T>[] = visible.map((item, idx) => ({
    item,
    index: idx + 1,
    extraCount: idx === visible.length - 1 ? hiddenCount : 0
  }))

  return { hero, thumbs }
}

/**
 * Đổi vị trí 1 ảnh lên hoặc xuống 1 bậc (trả mảng mới bất biến).
 */
export function movePhotoInList<T>(
  items: readonly T[],
  fromIndex: number,
  direction: 'up' | 'down'
): T[] {
  const target = direction === 'up' ? fromIndex - 1 : fromIndex + 1
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    target < 0 ||
    target >= items.length
  ) {
    return [...items]
  }
  const next = [...items]
  const tmp = next[fromIndex]
  next[fromIndex] = next[target]
  next[target] = tmp
  return next
}
