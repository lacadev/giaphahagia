import { describe, expect, it } from 'bun:test'

import type { Person, Relationship } from '@/types'
import type { Translate } from '@/utils/dateHelpers'
import {
  computeNextDeathAnniversary,
  formatFamilyRelationSummary,
  formatFamilyRoleBadge,
  formatLifeSpan,
  getPersonInitial
} from '@/utils/memberTableFormat'

const VI: Record<string, string> = {
  tableChildOf: 'Con {parents}',
  tableSpouseWifeOf: 'Vợ {name}',
  tableSpouseHusbandOf: 'Chồng {name}',
  tableSpousePartnerOf: 'Vợ/chồng {name}',
  tableSpouseRankedOf: '{rank} {name}',
  tableUnlinked: 'Chưa nối',
  tableUnknownBirthYear: 'Chưa rõ năm sinh',
  inLawFemale: 'Dâu',
  inLawMale: 'Rể',
  inLawOther: 'Dâu/rể',
  firstChild: 'Con trưởng',
  nthChild: 'Con thứ {count}',
  detailAnnivFirst: 'Giỗ đầu (giáp năm)',
  detailAnnivSecond: 'Giỗ hết (đại tường)',
  detailAnnivNth: 'Giỗ lần thứ {n}',
  detailAnnivRegular: 'Giỗ thường'
}

const t: Translate = (key, params) => {
  let out = VI[key] ?? key
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      out = out.replaceAll(`{${k}}`, String(v))
    }
  }
  return out
}

function makePerson(id: string, overrides: Partial<Person> = {}): Person {
  return {
    id,
    full_name: id,
    gender: 'male',
    birth_year: null,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: false,
    is_in_law: false,
    birth_order: null,
    generation: 1,
    other_names: null,
    avatar_url: null,
    note: null,
    burial_place: null,
    created_at: '',
    updated_at: '',
    ...overrides
  }
}

function makeRel(
  id: string,
  person_a: string,
  person_b: string,
  type: Relationship['type'],
  note: string | null = null
): Relationship {
  return {
    id,
    person_a,
    person_b,
    type,
    note,
    created_at: '',
    updated_at: ''
  }
}

describe('memberTableFormat', () => {
  const duyAn = makePerson('duy-an', {
    full_name: 'Hà Duy An',
    gender: 'male',
    birth_year: 1860,
    is_deceased: true,
    generation: 1
  })
  const vanTo = makePerson('van-to', {
    full_name: 'Hà Văn Tổ',
    gender: 'male',
    birth_year: 1880,
    death_year: 1950,
    death_month: 5,
    death_day: 1,
    death_lunar_year: 1950,
    death_lunar_month: 3,
    death_lunar_day: 15,
    is_deceased: true,
    generation: 2,
    birth_order: 1
  })
  const thiHien = makePerson('thi-hien', {
    full_name: 'Nguyễn Thị Hiền',
    gender: 'female',
    birth_year: 1884,
    death_year: 1960,
    is_deceased: true,
    is_in_law: true,
    generation: 2
  })
  const truong = makePerson('truong', {
    full_name: 'Hà Văn Trưởng',
    gender: 'male',
    birth_year: 1905,
    death_year: 1975,
    is_deceased: true,
    generation: 3,
    birth_order: 1
  })
  const mai = makePerson('mai', {
    full_name: 'Hà Thị Mai',
    gender: 'female',
    birth_year: 1908,
    death_year: 1990,
    is_deceased: true,
    generation: 3,
    birth_order: 2
  })
  const kien = makePerson('kien', {
    full_name: 'Phạm Văn Kiên',
    gender: 'male',
    birth_year: 1904,
    death_year: 1970,
    is_deceased: true,
    is_in_law: true,
    generation: 3
  })
  const minh = makePerson('minh', {
    full_name: 'Hà Quang Minh',
    gender: 'male',
    birth_year: 1958,
    generation: 1
  })

  const rels: Relationship[] = [
    makeRel('r1', 'duy-an', 'van-to', 'biological_child'),
    makeRel('r2', 'van-to', 'thi-hien', 'marriage', 'Vợ cả'),
    makeRel('r3', 'van-to', 'truong', 'biological_child'),
    makeRel('r4', 'thi-hien', 'truong', 'biological_child'),
    makeRel('r5', 'van-to', 'mai', 'biological_child'),
    makeRel('r6', 'thi-hien', 'mai', 'biological_child'),
    makeRel('r7', 'mai', 'kien', 'marriage')
  ]

  const personMap = new Map(
    [duyAn, vanTo, thiHien, truong, mai, kien, minh].map((p) => [p.id, p])
  )
  const parentsOf = new Map<string, string[]>([
    ['van-to', ['duy-an']],
    ['truong', ['van-to', 'thi-hien']],
    ['mai', ['van-to', 'thi-hien']]
  ])
  const spousesOf = new Map<string, string[]>([
    ['van-to', ['thi-hien']],
    ['thi-hien', ['van-to']],
    ['mai', ['kien']],
    ['kien', ['mai']]
  ])
  const childrenOf = new Map<string, string[]>([
    ['duy-an', ['van-to']],
    ['van-to', ['truong', 'mai']],
    ['thi-hien', ['truong', 'mai']]
  ])

  it('extracts last-word initial and formats life span', () => {
    expect(getPersonInitial('Hà Văn Tổ')).toBe('T')
    expect(getPersonInitial('Hà Duy An')).toBe('A')
    expect(formatLifeSpan(vanTo, t)).toBe('1880 – 1950')
    expect(formatLifeSpan(duyAn, t)).toBe('1860 – ?')
    expect(formatLifeSpan(minh, t)).toBe('1958')
    expect(formatLifeSpan(makePerson('x'), t)).toBe('Chưa rõ năm sinh')
  })

  it('formats Cha mẹ / vợ chồng column across parents, spouses, root, and unlinked with full names (GP-10 A)', () => {
    expect(
      formatFamilyRelationSummary(
        truong,
        parentsOf,
        spousesOf,
        childrenOf,
        rels,
        personMap,
        t
      )
    ).toBe('Con cụ Hà Văn Tổ & cụ Nguyễn Thị Hiền')

    expect(
      formatFamilyRelationSummary(
        thiHien,
        parentsOf,
        spousesOf,
        childrenOf,
        rels,
        personMap,
        t
      )
    ).toBe('Vợ cụ Hà Văn Tổ')

    expect(
      formatFamilyRelationSummary(
        kien,
        parentsOf,
        spousesOf,
        childrenOf,
        rels,
        personMap,
        t
      )
    ).toBe('Chồng bà Hà Thị Mai')

    expect(
      formatFamilyRelationSummary(
        duyAn,
        parentsOf,
        spousesOf,
        childrenOf,
        rels,
        personMap,
        t
      )
    ).toBe('—')

    expect(
      formatFamilyRelationSummary(
        minh,
        parentsOf,
        spousesOf,
        childrenOf,
        rels,
        personMap,
        t
      )
    ).toBe('Chưa nối')
  })

  it('uses full names for 3-word and 2-word Vietnamese names (GP-10 A)', () => {
    const hanh = makePerson('hanh', {
      full_name: 'Hà Văn Hanh',
      gender: 'male',
      generation: 12
    })
    const khai = makePerson('khai', {
      full_name: 'Đoàn Thị Khái',
      gender: 'female',
      is_in_law: true,
      generation: 12
    })
    const hoi = makePerson('hoi', {
      full_name: 'Hà Văn Hợi',
      gender: 'male',
      generation: 13
    })
    const tien = makePerson('tien', {
      full_name: 'Nguyễn Thị Tiến',
      gender: 'female',
      is_in_law: true,
      generation: 13
    })
    const bay = makePerson('bay', {
      full_name: 'Nguyễn Thị Bảy',
      gender: 'female',
      is_in_law: true,
      generation: 13
    })
    const hoa = makePerson('hoa', {
      full_name: 'Hà Hòa',
      gender: 'male',
      generation: 14
    })
    const hai = makePerson('hai', {
      full_name: 'Hà Công Hải',
      gender: 'male',
      generation: 15
    })
    const pMap = new Map(
      [hanh, khai, hoi, tien, bay, hoa, hai].map((p) => [p.id, p])
    )
    const pOf = new Map<string, string[]>([
      ['hoi', ['hanh', 'khai']],
      ['hai', ['hoa']]
    ])
    const sOf = new Map<string, string[]>([
      ['khai', ['hanh']],
      ['hanh', ['khai']],
      ['tien', ['hoi']],
      ['bay', ['hoi']],
      ['hoi', ['tien', 'bay']]
    ])
    const cOf = new Map<string, string[]>([
      ['hanh', ['hoi']],
      ['khai', ['hoi']],
      ['hoa', ['hai']]
    ])
    const rList: Relationship[] = [
      makeRel('m1', 'hanh', 'khai', 'marriage', 'Vợ cả'),
      makeRel('m2', 'hoi', 'tien', 'marriage', 'Vợ cả'),
      makeRel('m3', 'hoi', 'bay', 'marriage', 'Vợ kế')
    ]

    expect(
      formatFamilyRelationSummary(hoi, pOf, sOf, cOf, rList, pMap, t, 1)
    ).toBe('Con ông Hà Văn Hanh & bà Đoàn Thị Khái')
    expect(
      formatFamilyRelationSummary(khai, pOf, sOf, cOf, rList, pMap, t, 1)
    ).toBe('Vợ ông Hà Văn Hanh')
    expect(
      formatFamilyRelationSummary(tien, pOf, sOf, cOf, rList, pMap, t, 1)
    ).toBe('Vợ cả ông Hà Văn Hợi')
    expect(
      formatFamilyRelationSummary(bay, pOf, sOf, cOf, rList, pMap, t, 1)
    ).toBe('Vợ kế ông Hà Văn Hợi')
    expect(
      formatFamilyRelationSummary(hai, pOf, sOf, cOf, rList, pMap, t, 1)
    ).toBe('Con ông Hà Hòa')
  })

  it('formats Vai trong họ badge using Central Vietnamese household ranks (GP-10 G)', () => {
    expect(formatFamilyRoleBadge(truong, spousesOf, rels, t)).toEqual({
      label: 'Thứ Hai (con đầu)',
      tone: 'gen'
    })
    expect(formatFamilyRoleBadge(mai, spousesOf, rels, t)).toEqual({
      label: 'Thứ Ba',
      tone: 'gen'
    })
    expect(formatFamilyRoleBadge(thiHien, spousesOf, rels, t)).toEqual({
      label: 'Dâu',
      tone: 'inlaw'
    })
    expect(formatFamilyRoleBadge(kien, spousesOf, rels, t)).toEqual({
      label: 'Rể',
      tone: 'inlaw'
    })
    expect(formatFamilyRoleBadge(duyAn, spousesOf, rels, t)).toBeNull()
  })

  it('computes next death anniversary card info for deceased person', () => {
    const info = computeNextDeathAnniversary(vanTo, t, new Date(2026, 11, 26))
    expect(info).not.toBeNull()
    expect(info?.lunarDayMonthShort).toBe('15/3')
    expect(info?.kindLabel).toBe('Giỗ lần thứ 77')
    expect(info?.solarDisplay).toContain('2027')
    expect(info?.daysUntil).toBeGreaterThan(0)
  })
})
