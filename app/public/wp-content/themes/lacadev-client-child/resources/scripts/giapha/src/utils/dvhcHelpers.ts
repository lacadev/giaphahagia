import { __, sprintf } from '@wordpress/i18n'

import type {
  DvhcNewWardResolved,
  DvhcOldWardResolved,
  DvhcUnit
} from '@/types'

/**
 * Chuẩn hoá tiếng Việt không dấu để tìm nhanh đơn vị hành chính
 * (ví dụ: "hoa vang" khớp "Huyện Hòa Vang", "da nang" khớp "Thành phố Đà Nẵng").
 */
export function normalizeVietnameseSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function filterDvhcUnits<T extends DvhcUnit>(
  items: T[],
  query: string
): T[] {
  const needle = normalizeVietnameseSearch(query)
  if (!needle) return items

  const starts: T[] = []
  const wordStarts: T[] = []
  const contains: T[] = []

  for (const item of items) {
    const norm = normalizeVietnameseSearch(item.n)
    if (norm.startsWith(needle)) {
      starts.push(item)
    } else if (norm.includes(` ${needle}`)) {
      wordStarts.push(item)
    } else if (norm.includes(needle) || item.c === needle) {
      contains.push(item)
    }
  }

  return [...starts, ...wordStarts, ...contains]
}

export type OldWardResolution =
  | { kind: 'auto'; target: DvhcNewWardResolved; commonProvinceCode: string }
  | {
      kind: 'split'
      targets: DvhcNewWardResolved[]
      commonProvinceCode: string
    }
  | { kind: 'none'; commonProvinceCode: '' }

/**
 * Xác định kết quả chuyển đổi từ 1 xã cũ sang xã mới (GP-11 F / R2):
 * - 1 xã mới: tự điền ngay (`auto`) và đặt tỉnh mới tương ứng.
 * - >= 2 xã mới (xã bị tách): hiện danh sách để người dùng chọn đúng (`split`);
 *   nếu mọi xã mới ứng viên cùng thuộc 1 tỉnh (vd cùng Hà Nội) thì đặt `commonProvinceCode`
 *   về tỉnh đó, ngược lại trả '' để không giữ nhầm tỉnh cũ của lần chọn trước.
 * - 0 xã mới: không tự điền (`none`, `commonProvinceCode = ''`).
 */
export function resolveOldWardTargets(
  targets?: DvhcNewWardResolved[] | null
): OldWardResolution {
  if (!targets || targets.length === 0) {
    return { kind: 'none', commonProvinceCode: '' }
  }
  if (targets.length === 1) {
    return {
      kind: 'auto',
      target: targets[0],
      commonProvinceCode: targets[0].province_code
    }
  }
  const uniqueProvinces = new Set(targets.map((t) => t.province_code))
  const commonProvinceCode =
    uniqueProvinces.size === 1 ? targets[0].province_code : ''
  return { kind: 'split', targets, commonProvinceCode }
}

/**
 * Ghép chuỗi `current_residence` chuẩn để tương thích tìm kiếm / xuất file cũ:
 * - Có địa chỉ mới: "Thôn 3, Xã Duy Xuyên, Thành phố Đà Nẵng"
 * - Có thêm địa chỉ cũ: nối "(trước đây: Xã Duy Trinh, Huyện Duy Xuyên, Tỉnh Quảng Nam)"
 * - Chỉ có địa chỉ cũ: "Thôn 3, Xã Duy Trinh, Huyện Duy Xuyên, Tỉnh Quảng Nam"
 */
export function composeResidenceText(params: {
  street?: string | null
  newWard?: Pick<DvhcNewWardResolved, 'ward_name' | 'province_name'> | null
  oldWard?: Pick<
    DvhcOldWardResolved,
    'ward_name' | 'district_name' | 'province_name'
  > | null
}): string {
  const street = (params.street ?? '').trim()
  const newParts = params.newWard
    ? [street, params.newWard.ward_name, params.newWard.province_name].filter(
        Boolean
      )
    : []
  const oldAdmin = params.oldWard
    ? [
        params.oldWard.ward_name,
        params.oldWard.district_name,
        params.oldWard.province_name
      ]
        .filter(Boolean)
        .join(', ')
    : ''

  if (newParts.length > 0) {
    const base = newParts.join(', ')
    if (oldAdmin) {
      return sprintf(
        /* translators: 1: new address, 2: previous pre-2025 address */
        __('%1$s (trước đây: %2$s)', 'laca'),
        base,
        oldAdmin
      )
    }
    return base
  }

  if (oldAdmin) {
    return [street, oldAdmin].filter(Boolean).join(', ')
  }

  return street
}
