import { __, sprintf } from '@wordpress/i18n'

/**
 * Bảng tên thứ trong nhà theo cách gọi miền Trung (GP-10 G):
 * birth_order = 1 → "Hai", 2 → "Ba", 3 → "Bốn", …, 19 → "Hai Mươi".
 * Đặt trong hàm để mọi chuỗi đi qua gettext `__()`.
 */
function rankNamesTable(): readonly string[] {
  return [
    __('Hai', 'laca'),
    __('Ba', 'laca'),
    __('Bốn', 'laca'),
    __('Năm', 'laca'),
    __('Sáu', 'laca'),
    __('Bảy', 'laca'),
    __('Tám', 'laca'),
    __('Chín', 'laca'),
    __('Mười', 'laca'),
    __('Mười Một', 'laca'),
    __('Mười Hai', 'laca'),
    __('Mười Ba', 'laca'),
    __('Mười Bốn', 'laca'),
    __('Mười Lăm', 'laca'),
    __('Mười Sáu', 'laca'),
    __('Mười Bảy', 'laca'),
    __('Mười Tám', 'laca'),
    __('Mười Chín', 'laca'),
    __('Hai Mươi', 'laca')
  ]
}

/**
 * Tên thứ trong nhà = birth_order + 1 đọc bằng chữ (1 → "Hai", 2 → "Ba", …, 19 → "Hai Mươi").
 * Thiếu birth_order, < 1, > 19 hoặc không phải số nguyên thì trả null (không gắn số).
 */
export function householdRankName(
  birthOrder: number | null | undefined
): string | null {
  if (
    birthOrder == null ||
    !Number.isInteger(birthOrder) ||
    birthOrder < 1 ||
    birthOrder > 19
  ) {
    return null
  }
  return rankNamesTable()[birthOrder - 1] ?? null
}

/**
 * Nhãn hiển thị thứ tự con trong nhà:
 *  - 1 → "Thứ Hai (con đầu)"
 *  - 2..19 → "Thứ Ba", "Thứ Bốn", …
 *  - > 19 → "Con thứ N"
 */
export function formatHouseholdRankLabel(
  birthOrder: number | null | undefined
): string | null {
  if (birthOrder == null || !Number.isInteger(birthOrder) || birthOrder < 1) {
    return null
  }
  if (birthOrder === 1) {
    return __('Thứ Hai (con đầu)', 'laca')
  }
  const rank = householdRankName(birthOrder)
  if (rank) {
    /* translators: %s: tên thứ trong nhà (Ba, Bốn, Năm…) */
    return sprintf(__('Thứ %s', 'laca'), rank)
  }
  /* translators: %d: số thứ tự con */
  return sprintf(__('Con thứ %d', 'laca'), birthOrder)
}

/**
 * Gợi ý gọn cho ô nhập số thứ tự con: "→ gọi là Hai (con đầu)" / "→ gọi là Ba".
 */
export function formatBirthOrderHint(
  birthOrder: number | '' | null | undefined
): string | null {
  if (birthOrder === '' || birthOrder == null) return null
  const rank = householdRankName(Number(birthOrder))
  if (!rank) return null
  if (Number(birthOrder) === 1) {
    /* translators: %s: tên thứ con đầu (Hai) */
    return sprintf(__('→ gọi là %s (con đầu)', 'laca'), rank)
  }
  /* translators: %s: tên thứ trong nhà (Ba, Bốn, Năm…) */
  return sprintf(__('→ gọi là %s', 'laca'), rank)
}

/**
 * Tách phần thứ tự miền Trung ở cuối danh xưng (vd "Chú Ba" → { base: "Chú", rank: "Ba" }).
 * Duyệt từ chuỗi dài đến ngắn để "Mười Hai" khớp trước "Hai".
 */
export function splitRankSuffix(term: string): {
  base: string
  rank: string | null
} {
  const candidates = [...rankNamesTable()].sort((a, b) => b.length - a.length)
  for (const rank of candidates) {
    const suffix = ` ${rank}`
    if (term.endsWith(suffix) && term.length > suffix.length) {
      return {
        base: term.slice(0, -suffix.length),
        rank
      }
    }
  }
  return { base: term, rank: null }
}
