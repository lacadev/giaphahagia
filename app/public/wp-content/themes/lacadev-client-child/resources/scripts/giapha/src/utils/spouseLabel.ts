import { __, sprintf } from '@wordpress/i18n'

import type { Gender, MarriageStatus } from '@/types'

/**
 * Kiểm tra tình trạng hôn nhân có phải đã ly hôn (hoặc đã che thành `former` cho khách).
 */
export function isDivorcedOrFormer(
  status?: MarriageStatus | string | null
): boolean {
  return status === 'divorced' || status === 'former'
}

/**
 * Suy ra tình trạng hôn nhân thực tế cho nghiệp vụ giao diện (không tự ghi DB):
 * - Nếu DB đã lưu `divorced` / `former` / `widowed` thì giữ nguyên.
 * - Nếu DB là `active` nhưng vợ/chồng đã mất trong khi người neo còn sống thì tự suy ra `widowed`.
 */
export function effectiveMarriageStatus(
  status?: MarriageStatus | string | null,
  spouseIsDeceased?: boolean,
  anchorIsDeceased?: boolean
): MarriageStatus {
  if (status === 'divorced' || status === 'former' || status === 'widowed') {
    return status
  }
  if (spouseIsDeceased && !anchorIsDeceased) {
    return 'widowed'
  }
  return 'active'
}

/**
 * Nhãn tình trạng hôn nhân phụ (hiện cho thành viên/admin, KHÔNG hiện chữ "Đã ly hôn" hoặc năm cho khách).
 */
export function formatMarriageStatusBadge(
  status: MarriageStatus | string | null | undefined,
  endedYear: number | null | undefined,
  isGuest: boolean
): string | null {
  if (isGuest) {
    return null
  }
  if (status === 'divorced') {
    if (endedYear != null && Number.isInteger(endedYear)) {
      return sprintf(
        /* translators: %d: năm ly hôn */
        __('Đã ly hôn (%d)', 'laca'),
        endedYear
      )
    }
    return __('Đã ly hôn', 'laca')
  }
  if (status === 'widowed') {
    if (endedYear != null && Number.isInteger(endedYear)) {
      return sprintf(
        /* translators: %d: năm goá */
        __('Goá (%d)', 'laca'),
        endedYear
      )
    }
    return __('Goá', 'laca')
  }
  return null
}

const DIVORCE_PHRASE_RE = /(?:ly\s*hôn|ly\s*dị|li\s*hôn|li\s*dị)/iu

/**
 * Kiểm tra ghi chú hôn nhân có chứa chữ ly hôn / ly dị (khớp cùng luật với server).
 */
export function noteMentionsDivorce(note?: string | null): boolean {
  if (!note) return false
  return DIVORCE_PHRASE_RE.test(note)
}

/**
 * Kiểm tra xem ghi chú hôn nhân có nhắc tới ly hôn / vợ trước / chồng trước hay không
 * (dùng cho màn Kiểm tra dữ liệu cũ để đề xuất chuyển sang tình trạng Đã ly hôn).
 */
export function noteSuggestsDivorce(note?: string | null): boolean {
  if (!note) return false
  return /(?:ly\s*hôn|ly\s*dị|li\s*hôn|li\s*dị|vợ\s*trước|chồng\s*trước)/iu.test(
    note
  )
}

/**
 * Bóc phần chữ nhắc ly hôn / ly dị khỏi ghi chú hôn nhân khi chuyển sang tình trạng `divorced`:
 * - Nếu ghi chú chỉ mang nghĩa ly hôn (vd "Đã ly hôn", "Ly dị năm 2015") → trả `null`.
 * - Nếu ghi chú còn thứ bậc / thông tin khác (vd "Vợ cả, đã ly hôn", "Vợ cả (đã ly hôn 2015)") → giữ lại "Vợ cả".
 * - Nếu ghi chú không nhắc ly hôn (vd "Vợ trước", "Vợ cả") → giữ nguyên.
 */
export function stripDivorceFromNote(note?: string | null): string | null {
  if (!note) return null
  const trimmed = note.trim()
  if (!trimmed) return null
  if (!DIVORCE_PHRASE_RE.test(trimmed)) {
    return trimmed
  }

  let cleaned = trimmed
    // Gỡ cụm trong ngoặc đơn mở đầu bằng ly hôn / đã ly hôn (vd "(đã ly hôn 2015)")
    .replace(/\(\s*(?:đã\s+)?(?:ly|li)\s*(?:hôn|dị)[^)]*\)/giu, ' ')
    // Gỡ cụm ly hôn / ly dị kèm năm tuỳ chọn và dấu ngăn kề nó
    .replace(
      /(?:[,;–—\-/]\s*)?(?:đã\s+)?(?:ly|li)\s*(?:hôn|dị)(?:\s+(?:năm\s+)?\d{4})?(?:\s*[,;–—\-/])?/giu,
      ' '
    )
    .replace(/\s+/gu, ' ')
    .replace(/^[\s,;–—\-/()]+|[\s,;–—\-/()]+$/gu, '')
    .trim()

  // Trường hợp có cụm nối đôi còn dấu phẩy thừa ở giữa (vd "Vợ cả , ")
  cleaned = cleaned.replace(/^[\s,;–—\-/]+|[\s,;–—\-/]+$/gu, '').trim()

  return cleaned === '' ? null : cleaned
}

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
  status?: MarriageStatus | string | null
  hasDivorcedSpouse?: boolean
}

function defaultRoleWord(spouseGender: Gender): string {
  if (spouseGender === 'female') return __('Vợ', 'laca')
  if (spouseGender === 'male') return __('Chồng', 'laca')
  return __('Vợ/Chồng', 'laca')
}

function formerRoleWord(spouseGender: Gender): string {
  if (spouseGender === 'female') return __('Vợ trước', 'laca')
  if (spouseGender === 'male') return __('Chồng trước', 'laca')
  return __('Vợ/Chồng trước', 'laca')
}

function laterRoleWord(spouseGender: Gender): string {
  if (spouseGender === 'female') return __('Vợ sau', 'laca')
  if (spouseGender === 'male') return __('Chồng sau', 'laca')
  return __('Vợ/Chồng sau', 'laca')
}

/**
 * Tính nhãn hiển thị cho vợ/chồng dựa trên số vợ/chồng thực tế và tình trạng hôn nhân:
 * - Nếu `note` không phải ghi chú thứ bậc (vd "Chồng trước", "Vợ sau khi goá") → giữ nguyên văn `note`.
 * - Nếu chỉ có 1 vợ/chồng (`spouseCount <= 1`):
 *   - Nếu đã ly hôn/trước (`divorced` | `former`) → "Vợ trước" / "Chồng trước".
 *   - Ngược lại bỏ qua ghi chú thuần thứ bậc và trả "Vợ" / "Chồng" / "Vợ/Chồng".
 * - Nếu có từ 2 vợ/chồng trở lên (`spouseCount >= 2`):
 *   - Ghi chú thứ bậc nhập tay cùng giới ("Vợ cả", "Vợ hai", "Vợ ba", "Vợ kế") luôn thắng.
 *   - Nếu có vợ/chồng đã ly hôn (`hasDivorcedSpouse` hoặc bản thân `divorced`/`former`):
 *     người đã ly hôn là "Vợ trước"/"Chồng trước", người sau là "Vợ sau"/"Chồng sau"
 *     (KHÔNG gọi "Vợ cả / Vợ kế").
 *   - Nếu không có ly hôn: nữ thứ 1 là "Vợ cả", người sau là "Vợ kế"; nam là "Chồng 1", "Chồng 2"...
 */
export function spouseRoleLabel({
  note,
  spouseGender,
  spouseCount,
  orderIndex,
  status,
  hasDivorcedSpouse
}: SpouseRoleLabelParams): string {
  const trimmed = note?.trim() ?? ''

  if (trimmed !== '' && !isPureRankSpouseNote(trimmed)) {
    return trimmed
  }

  if (spouseCount <= 1) {
    if (isDivorcedOrFormer(status)) {
      return formerRoleWord(spouseGender)
    }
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

  if (hasDivorcedSpouse || isDivorcedOrFormer(status)) {
    return isDivorcedOrFormer(status)
      ? formerRoleWord(spouseGender)
      : laterRoleWord(spouseGender)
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
