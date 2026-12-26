import { describe, expect, it } from 'bun:test'

import type { Person, Relationship } from '@/types'

import { filterMembersDeep, normalizeVi } from './deepSearch'

function makePerson(partial: Partial<Person> & { id: string }): Person {
  return {
    full_name: 'Hà Văn A',
    gender: 'male',
    birth_year: 1950,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    avatar_url: null,
    note: null,
    created_at: '',
    updated_at: '',
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: false,
    is_in_law: false,
    birth_order: null,
    generation: 1,
    other_names: null,
    ...partial
  }
}

describe('deepSearch', () => {
  const persons: Person[] = [
    makePerson({
      id: 'p1',
      full_name: 'Hà Văn Tổ',
      other_names: 'Cụ Thủy Tổ',
      generation: 1,
      is_deceased: true
    }),
    makePerson({
      id: 'p2',
      full_name: 'Hà Văn Trưởng',
      other_names: 'Ông Cả',
      generation: 2,
      is_deceased: true
    }),
    makePerson({
      id: 'p3',
      full_name: 'Hà Văn Thứ',
      generation: 2,
      is_deceased: false
    }),
    makePerson({
      id: 'p4',
      full_name: 'Hà Minh Đức',
      generation: 3,
      is_deceased: false
    }),
    makePerson({
      id: 'p5',
      full_name: 'Lê Thị Hoa',
      gender: 'female',
      generation: 3,
      is_in_law: true,
      is_deceased: false
    })
  ]

  const rels: Relationship[] = [
    {
      id: 'r1',
      type: 'biological_child',
      person_a: 'p1',
      person_b: 'p2',
      created_at: '',
      updated_at: ''
    },
    {
      id: 'r2',
      type: 'biological_child',
      person_a: 'p1',
      person_b: 'p3',
      created_at: '',
      updated_at: ''
    },
    {
      id: 'r3',
      type: 'biological_child',
      person_a: 'p2',
      person_b: 'p4',
      created_at: '',
      updated_at: ''
    },
    {
      id: 'r4',
      type: 'marriage',
      person_a: 'p4',
      person_b: 'p5',
      created_at: '',
      updated_at: ''
    }
  ]

  it('matches Vietnamese names and other_names without accents including đ->d', () => {
    expect(normalizeVi('Hà Minh Đức')).toBe('ha minh duc')
    expect(
      filterMembersDeep(persons, rels, { query: 'ha van to' }).map((p) => p.id)
    ).toEqual(['p1'])
    expect(
      filterMembersDeep(persons, rels, { query: 'ong ca' }).map((p) => p.id)
    ).toEqual(['p2'])
    expect(
      filterMembersDeep(persons, rels, { query: 'duc' }).map((p) => p.id)
    ).toEqual(['p4'])
  })

  it('filters by branch subtree + generation + in_law + living/deceased', () => {
    const branch2 = filterMembersDeep(persons, rels, {
      branchRootId: 'p2',
      generations: [3]
    })
    expect(branch2.map((p) => p.id)).toEqual(['p4', 'p5'])

    const onlyBlood = filterMembersDeep(persons, rels, {
      branchRootId: 'p2',
      generations: [3],
      inLaw: 'blood'
    })
    expect(onlyBlood.map((p) => p.id)).toEqual(['p4'])
  })
})
