import { describe, expect, test } from 'bun:test'

import type { Person, Relationship } from '@/types'
import { buildAdjacencyLists } from '@/utils/treeHelpers'

import { buildPersonQuickInfo } from './personQuickInfo'

function makePerson(
  id: string,
  fullName: string,
  gender: Person['gender'],
  extra: Partial<Person> = {}
): Person {
  return {
    id,
    full_name: fullName,
    gender,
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
    generation: null,
    other_names: null,
    avatar_url: null,
    note: null,
    created_at: '',
    updated_at: '',
    ...extra
  }
}

function rel(
  type: Relationship['type'],
  a: string,
  b: string,
  note: string | null = null
): Relationship {
  return {
    id: `${type}-${a}-${b}`,
    type,
    person_a: a,
    person_b: b,
    note,
    created_at: '',
    updated_at: ''
  }
}

describe('buildPersonQuickInfo', () => {
  const people = [
    makePerson('p1', 'Hà Văn Tổ', 'male', {
      birth_year: 1880,
      death_year: 1950,
      death_month: 4,
      death_day: 26,
      death_lunar_year: 1950,
      death_lunar_month: 3,
      death_lunar_day: 10,
      is_deceased: true,
      generation: 1,
      other_names: 'Cụ Tổ',
      note: 'Thủy tổ họ Hà'
    }),
    makePerson('p2', 'Nguyễn Thị Hiền', 'female', {
      birth_year: 1884,
      death_year: 1960,
      is_deceased: true,
      is_in_law: true,
      generation: 1
    }),
    makePerson('p3', 'Trần Thị Lành', 'female', {
      birth_year: 1890,
      death_year: 1972,
      is_deceased: true,
      is_in_law: true,
      generation: 1
    }),
    makePerson('p4', 'Hà Văn Trưởng', 'male', {
      birth_year: 1905,
      birth_order: 1,
      generation: 2
    }),
    makePerson('p5', 'Hà Văn Thứ', 'male', {
      birth_year: 1912,
      birth_order: 2,
      generation: 2
    }),
    makePerson('p44', 'Hà Văn Đạo', 'male', {
      is_deceased: true,
      generation: 3,
      note: 'Chưa rõ năm sinh'
    }),
    makePerson('p21', 'Hà Quang Minh', 'male', {
      birth_year: 1958,
      birth_month: 5,
      birth_day: 14,
      generation: 4,
      birth_order: 1,
      phone_number: '0900 000 021',
      occupation: 'Kỹ sư xây dựng',
      current_residence: 'Hà Nội'
    })
  ]

  const map = new Map(people.map((p) => [p.id, p]))
  const adj = buildAdjacencyLists(
    [
      rel('marriage', 'p1', 'p2', 'Vợ cả'),
      rel('marriage', 'p1', 'p3', 'Vợ hai'),
      rel('biological_child', 'p1', 'p4'),
      rel('biological_child', 'p2', 'p4'),
      rel('biological_child', 'p1', 'p5'),
      rel('biological_child', 'p3', 'p5')
    ],
    map
  )

  test('person with 2 wives includes ordered spouse labels, lunar death date, and children count', () => {
    const info = buildPersonQuickInfo(map.get('p1')!, adj)
    expect(info.fullName).toBe('Hà Văn Tổ')
    expect(info.otherNames).toBe('Cụ Tổ')
    expect(info.isDeceased).toBe(true)
    expect(info.birthDeathLabel).toContain('1880')
    expect(info.birthDeathLabel).toContain('26/04/1950')
    expect(info.lunarDeathLabel).toContain('Giỗ âm:')
    expect(info.lunarDeathLabel).toContain('10')
    expect(info.generationLabel).toBe('Đời thứ 1')
    expect(info.spouses).toEqual([
      { id: 'p2', name: 'Nguyễn Thị Hiền', label: 'Vợ cả' },
      { id: 'p3', name: 'Trần Thị Lành', label: 'Vợ hai' }
    ])
    expect(info.childrenCount).toBe(2)
    expect(info.privateInfo).toBeNull()
  })

  test('in-law wife includes Dâu badge and shows husband label (not Vợ cả) for single husband', () => {
    const info = buildPersonQuickInfo(map.get('p2')!, adj)
    expect(info.isInLaw).toBe(true)
    expect(info.inLawLabel).toBe('Dâu')
    expect(info.spouses).toEqual([
      { id: 'p1', name: 'Hà Văn Tổ', label: 'Chồng' }
    ])
    expect(info.privateInfo).toBeNull()
  })

  test('person missing birth and death dates hides redundant unknown-unknown line (GP-10 E.2)', () => {
    const info = buildPersonQuickInfo(map.get('p44')!, adj)
    expect(info.isDeceased).toBe(true)
    expect(info.birthDeathLabel).toBeNull()
    expect(info.lunarDeathLabel).toBeNull()
  })

  test('includes parents list in Cha – Mẹ order and Central VN birth order label', () => {
    const info = buildPersonQuickInfo(map.get('p4')!, adj)
    expect(info.parents).toEqual(['Hà Văn Tổ', 'Nguyễn Thị Hiền'])
    expect(info.birthOrderLabel).toBe('Thứ Hai (con đầu)')
    expect(info.privateInfo).toBeNull()
  })

  test('exposes privateInfo only when present on snapshot person (admin)', () => {
    const adminInfo = buildPersonQuickInfo(map.get('p21')!, adj)
    expect(adminInfo.privateInfo).toEqual({
      phoneNumber: '0900 000 021',
      occupation: 'Kỹ sư xây dựng',
      currentResidence: 'Hà Nội'
    })

    const memberSnapshotPerson = {
      ...map.get('p21')!,
      phone_number: undefined,
      occupation: undefined,
      current_residence: undefined
    }
    const memberInfo = buildPersonQuickInfo(memberSnapshotPerson, adj)
    expect(memberInfo.privateInfo).toBeNull()
  })
})
