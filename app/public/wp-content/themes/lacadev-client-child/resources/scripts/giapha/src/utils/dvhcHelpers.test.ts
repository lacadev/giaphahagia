import { describe, expect, test } from 'bun:test'

import {
  composeResidenceText,
  filterDvhcUnits,
  normalizeVietnameseSearch,
  resolveOldWardTargets
} from '@/utils/dvhcHelpers'

describe('dvhcHelpers', () => {
  test('accent-insensitive search matches "hoa vang" to "Huyện Hòa Vang" and "da nang" to "Thành phố Đà Nẵng"', () => {
    expect(normalizeVietnameseSearch('Thành phố Đà Nẵng')).toBe(
      'thanh pho da nang'
    )
    const items = [
      { c: '490', n: 'Quận Liên Chiểu' },
      { c: '497', n: 'Huyện Hòa Vang' },
      { c: '508', n: 'Huyện Duy Xuyên' }
    ]
    const matched = filterDvhcUnits(items, 'hoa vang')
    expect(matched.map((x) => x.c)).toEqual(['497'])

    const matchedAccented = filterDvhcUnits(items, 'Hòa Vang')
    expect(matchedAccented.map((x) => x.c)).toEqual(['497'])

    const matchedD = filterDvhcUnits(
      [
        { c: '1', n: 'Thành phố Hà Nội' },
        { c: '48', n: 'Thành phố Đà Nẵng' }
      ],
      'da nang'
    )
    expect(matchedD.map((x) => x.c)).toEqual(['48'])
  })

  test('resolveOldWardTargets handles single auto-fill, split commune, and unmapped ward', () => {
    const single = resolveOldWardTargets([
      {
        province_code: '48',
        province_name: 'Thành phố Đà Nẵng',
        ward_code: '20623',
        ward_name: 'Xã Duy Xuyên'
      }
    ])
    expect(single.kind).toBe('auto')
    expect(single.commonProvinceCode).toBe('48')
    if (single.kind === 'auto') {
      expect(single.target.ward_code).toBe('20623')
    }

    const splitSameProvince = resolveOldWardTargets([
      {
        province_code: '1',
        province_name: 'Thành phố Hà Nội',
        ward_code: '25',
        ward_name: 'Phường Giảng Võ'
      },
      {
        province_code: '1',
        province_name: 'Thành phố Hà Nội',
        ward_code: '8',
        ward_name: 'Phường Ngọc Hà'
      }
    ])
    expect(splitSameProvince.kind).toBe('split')
    expect(splitSameProvince.commonProvinceCode).toBe('1')
    if (splitSameProvince.kind === 'split') {
      expect(splitSameProvince.targets).toHaveLength(2)
    }

    // Xã cũ bị tách sang 2 tỉnh mới khác nhau -> commonProvinceCode phải là '' (không giữ tỉnh cũ)
    const splitCrossProvince = resolveOldWardTargets([
      {
        province_code: '1',
        province_name: 'Thành phố Hà Nội',
        ward_code: '100',
        ward_name: 'Xã A'
      },
      {
        province_code: '24',
        province_name: 'Tỉnh Bắc Ninh',
        ward_code: '200',
        ward_name: 'Xã B'
      }
    ])
    expect(splitCrossProvince.kind).toBe('split')
    expect(splitCrossProvince.commonProvinceCode).toBe('')

    expect(resolveOldWardTargets([]).kind).toBe('none')
    expect(resolveOldWardTargets([]).commonProvinceCode).toBe('')
    expect(resolveOldWardTargets(null).kind).toBe('none')
  })

  test('composeResidenceText formats new address with previous old address suffix', () => {
    const full = composeResidenceText({
      street: 'Thôn 3',
      newWard: {
        ward_name: 'Xã Duy Xuyên',
        province_name: 'Thành phố Đà Nẵng'
      },
      oldWard: {
        ward_name: 'Xã Duy Trinh',
        district_name: 'Huyện Duy Xuyên',
        province_name: 'Tỉnh Quảng Nam'
      }
    })
    expect(full).toBe(
      'Thôn 3, Xã Duy Xuyên, Thành phố Đà Nẵng (trước đây: Xã Duy Trinh, Huyện Duy Xuyên, Tỉnh Quảng Nam)'
    )

    const newOnly = composeResidenceText({
      street: '12 Lê Duẩn',
      newWard: {
        ward_name: 'Phường Hải Châu',
        province_name: 'Thành phố Đà Nẵng'
      }
    })
    expect(newOnly).toBe('12 Lê Duẩn, Phường Hải Châu, Thành phố Đà Nẵng')

    const oldOnly = composeResidenceText({
      street: 'Thôn Đông',
      oldWard: {
        ward_name: 'Xã Duy Trinh',
        district_name: 'Huyện Duy Xuyên',
        province_name: 'Tỉnh Quảng Nam'
      }
    })
    expect(oldOnly).toBe(
      'Thôn Đông, Xã Duy Trinh, Huyện Duy Xuyên, Tỉnh Quảng Nam'
    )
  })
})
