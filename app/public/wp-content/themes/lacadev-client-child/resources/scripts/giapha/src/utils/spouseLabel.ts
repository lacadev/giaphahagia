import { __, sprintf } from '@wordpress/i18n'

import type { Gender } from '@/types'

/**
 * Các lựa chọn thứ bậc hôn nhân tiêu chuẩn cho dropdown thêm/sửa quan hệ vợ/chồng.
 * Lựa chọn mặc định cho vợ/chồng đầu tiên là chuỗi rỗng ("— Không ghi —").
 */
export const SPOUSE_ORDER_PRESETS = [
  'Vợ cả',
  'Vợ hai',
  'Vợ ba',
  'Vợ kế',
  'Chồng'
] as const

const BARE_ROLE_RE = /^(?:vợ|chồng|vợ\s*\/\s*chồng|vợ\s+chồng)$/u

const PURE_RANK_RE =
  /^(?:vợ|chồng)\s+(?:thứ\s+)?(?:cả|nhất|đầu|chính|hai|nhì|kế|ba|tư|bốn|năm|sáu|bảy|tám|chín|mười|\d+)$/u

/**
 * Kiểm tra xem ghi chú hôn nhân chỉ là tên vai trần ("Vợ", "Chồng", "Vợ/Chồng").
 */
export function isBareRoleSpouseNote(note?: string | null): boolean {
  if (!note) return false
  return BARE_ROLE_RE.test(note.trim().toLowerCase())
}

/**
 * Kiểm tra xem ghi chú hôn nhân CHỈ thuần tuý ghi thứ bậc ("Vợ cả", "Vợ hai",
 * "Vợ kế", "vợ 2", "Vợ thứ 3", "Chồng", "Chồng hai"...).
 *
 * Những ghi chú mang ngữ nghĩa khác ("Chồng trước", "Đã ly hôn", "Vợ sau khi goá",
 * "Vợ cả (đã mất)") trả về `false` để luôn được giữ nguyên văn khi hiển thị.
 */
export function isPureRankSpouseNote(note?: string | null): boolean {
  if (!note) return false
  const normalized = note.trim().toLowerCase()
  if (!normalized) return false
  return BARE_ROLE_RE.test(normalized) || PURE_RANK_RE.test(normalized)
}

export interface SpouseRoleLabelParams {
  note?: string | null
  spouseGender: Gender
  spouseCount: number
  orderIndex: number
}

function defaultRoleWord(spouseGender: Gender): string {
  if (spouseGender === 'female') return __('Vợ', 'laca')
  if (spouseGender === 'male') return __('Chồng', 'laca')
  return __('Vợ/Chồng', 'laca')
}

/**
 * Tính nhãn hiển thị cho vợ/chồng dựa trên số vợ/chồng thực tế của người còn lại:
 * - Nếu `note` không phải ghi chú thứ bậc (vd "Chồng trước", "Đã ly hôn",
 *   "Vợ sau khi goá") → luôn trả nguyên văn `note`.
 * - Nếu chỉ có 1 vợ/chồng (`spouseCount <= 1`): bỏ qua ghi chú thuần thứ bậc
 *   ("Vợ cả", "Vợ kế", "vợ 2", "Chồng"...) và trả "Vợ" / "Chồng" / "Vợ/Chồng".
 * - Nếu có từ 2 vợ/chồng trở lên (`spouseCount >= 2`):
 *   - Giữ ghi chú thứ bậc cụ thể cùng giới (vd "Vợ hai", "Vợ ba", "Vợ cả", "Vợ kế").
 *   - Nếu trống / chỉ ghi "Vợ"/"Chồng" / lệch giới tính: nữ thứ 1 là "Vợ cả",
 *     các người sau là "Vợ kế"; nam là "Chồng 1", "Chồng 2"...
 */
export function spouseRoleLabel({
  note,
  spouseGender,
  spouseCount,
  orderIndex
}: SpouseRoleLabelParams): string {
  const trimmed = note?.trim() ?? ''

  if (trimmed !== '' && !isPureRankSpouseNote(trimmed)) {
    return trimmed
  }

  if (spouseCount <= 1) {
    return defaultRoleWord(spouseGender)
  }

  if (trimmed !== '' && !isBareRoleSpouseNote(trimmed)) {
    const maleWithWifeRank =
      spouseGender === 'male' && /^vợ(?:\s|$)/iu.test(trimmed)
    const femaleWithHusbandRank =
      spouseGender === 'female' && /^chồng(?:\s|$)/iu.test(trimmed)
    if (!maleWithWifeRank && !femaleWithHusbandRank) {
      return trimmed
    }
  }

  if (spouseGender === 'female') {
    return orderIndex === 0 ? __('Vợ cả', 'laca') : __('Vợ kế', 'laca')
  }
  if (spouseGender === 'male') {
    return sprintf(
      /* translators: %d: số thứ tự người chồng */
      __('Chồng %d', 'laca'),
      orderIndex + 1
    )
  }
  return sprintf(
    /* translators: %d: số thứ tự vợ/chồng */
    __('Vợ/Chồng %d', 'laca'),
    orderIndex + 1
  )
}
