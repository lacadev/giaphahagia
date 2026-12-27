import { describe, expect, test } from 'bun:test'

import type { Person, Relationship } from '@/types'

import {
  computeGenerationUpdates,
  predictNewMemberGeneration
} from './syncGenerations'

function makePerson(id: string, extra: Partial<Person> = {}): Person {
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
    generation: null,
    other_names: null,
    ...extra
  }
}

function makeRel(
  id: string,
  type: Relationship['type'],
  person_a: string,
  person_b: string
): Relationship {
  return { id, type, person_a, person_b, created_at: '', updated_at: '' }
}

describe('computeGenerationUpdates', () => {
  test('adding a father above the current root shifts root, spouses, children and grandchildren down by 1', () => {
    const duyAn = makePerson('duy-an', { generation: 1 })
    const vanTo = makePerson('van-to', { generation: 1 })
    const hien = makePerson('hien', {
      gender: 'female',
      is_in_law: true,
      generation: 1
    })
    const lanh = makePerson('lanh', {
      gender: 'female',
      is_in_law: true,
      generation: 1
    })
    const truong = makePerson('truong', { generation: 2 })
    const an = makePerson('an', { generation: 3 })

    const persons = [duyAn, vanTo, hien, lanh, truong, an]
    const rels = [
      makeRel('r0', 'biological_child', 'duy-an', 'van-to'),
      makeRel('r1', 'marriage', 'van-to', 'hien'),
      makeRel('r2', 'marriage', 'van-to', 'lanh'),
      makeRel('r3', 'biological_child', 'van-to', 'truong'),
      makeRel('r4', 'biological_child', 'truong', 'an')
    ]

    const updates = computeGenerationUpdates(persons, rels)
    const byId = new Map(updates.map((u) => [u.id, u.generation]))

    // Duy An stays at 1 so not in diff
    expect(byId.has('duy-an')).toBe(false)
    expect(byId.get('van-to')).toBe(2)
    expect(byId.get('hien')).toBe(2)
    expect(byId.get('lanh')).toBe(2)
    expect(byId.get('truong')).toBe(3)
    expect(byId.get('an')).toBe(4)
    expect(updates).toHaveLength(5)
    // Only id + generation keys (never birth_order or is_in_law)
    for (const u of updates) {
      expect(Object.keys(u).sort()).toEqual(['generation', 'id'])
    }
  })

  test('adding a child to a gen-3 person updates only the new child to gen 4', () => {
    const p1 = makePerson('p1', { generation: 1 })
    const p2 = makePerson('p2', { generation: 2 })
    const p3 = makePerson('p3', { generation: 3 })
    const p4 = makePerson('p4', { generation: null })

    const rels = [
      makeRel('r1', 'biological_child', 'p1', 'p2'),
      makeRel('r2', 'biological_child', 'p2', 'p3'),
      makeRel('r3', 'biological_child', 'p3', 'p4')
    ]

    const updates = computeGenerationUpdates([p1, p2, p3, p4], rels)
    expect(updates).toEqual([{ id: 'p4', generation: 4 }])
  })

  test('removing the father-child link above the root restores original generations', () => {
    const duyAn = makePerson('duy-an', { generation: 1 })
    const vanTo = makePerson('van-to', { generation: 2 })
    const hien = makePerson('hien', {
      gender: 'female',
      is_in_law: true,
      generation: 2
    })
    const truong = makePerson('truong', { generation: 3 })
    const an = makePerson('an', { generation: 4 })

    // r0 (duy-an -> van-to) removed
    const rels = [
      makeRel('r1', 'marriage', 'van-to', 'hien'),
      makeRel('r2', 'biological_child', 'van-to', 'truong'),
      makeRel('r3', 'biological_child', 'truong', 'an')
    ]

    const updates = computeGenerationUpdates(
      [duyAn, vanTo, hien, truong, an],
      rels
    )
    const byId = new Map(updates.map((u) => [u.id, u.generation]))

    expect(byId.has('duy-an')).toBe(false) // still gen 1
    expect(byId.get('van-to')).toBe(1)
    expect(byId.get('hien')).toBe(1)
    expect(byId.get('truong')).toBe(2)
    expect(byId.get('an')).toBe(3)
  })

  test('two disconnected families each start their own root at generation 1', () => {
    const a1 = makePerson('a1', { generation: null })
    const a2 = makePerson('a2', { generation: null })
    const b1 = makePerson('b1', { generation: null })
    const b2 = makePerson('b2', { generation: null })

    const rels = [
      makeRel('ra', 'biological_child', 'a1', 'a2'),
      makeRel('rb', 'biological_child', 'b1', 'b2')
    ]

    const updates = computeGenerationUpdates([a1, a2, b1, b2], rels)
    const byId = new Map(updates.map((u) => [u.id, u.generation]))
    expect(byId.get('a1')).toBe(1)
    expect(byId.get('a2')).toBe(2)
    expect(byId.get('b1')).toBe(1)
    expect(byId.get('b2')).toBe(2)
  })

  test('adopted child computes generation the same as biological child', () => {
    const parent = makePerson('parent', { generation: 1 })
    const adopted = makePerson('adopted', { generation: null })
    const grandChild = makePerson('grand', { generation: null })

    const rels = [
      makeRel('r1', 'adopted_child', 'parent', 'adopted'),
      makeRel('r2', 'biological_child', 'adopted', 'grand')
    ]

    const updates = computeGenerationUpdates(
      [parent, adopted, grandChild],
      rels
    )
    const byId = new Map(updates.map((u) => [u.id, u.generation]))
    expect(byId.get('adopted')).toBe(2)
    expect(byId.get('grand')).toBe(3)
  })

  test('predictNewMemberGeneration previews generation from draft relationships', () => {
    const vanTo = makePerson('van-to', { generation: 1 })
    const truong = makePerson('truong', { generation: 2 })
    const rels = [makeRel('r1', 'biological_child', 'van-to', 'truong')]

    // No relationships -> gen 1
    expect(
      predictNewMemberGeneration(
        { id: '__draft__', gender: 'male', is_in_law: false },
        [],
        [vanTo, truong],
        rels
      )
    ).toBe(1)

    // Father of Văn Tổ -> gen 1
    expect(
      predictNewMemberGeneration(
        { id: '__draft__', gender: 'male', is_in_law: false },
        [
          {
            person_a: '__draft__',
            person_b: 'van-to',
            type: 'biological_child'
          }
        ],
        [vanTo, truong],
        rels
      )
    ).toBe(1)

    // Child of Hà Văn Trưởng (gen 2) -> gen 3
    expect(
      predictNewMemberGeneration(
        { id: '__draft__', gender: 'male', is_in_law: false },
        [
          {
            person_a: 'truong',
            person_b: '__draft__',
            type: 'biological_child'
          }
        ],
        [vanTo, truong],
        rels
      )
    ).toBe(3)
  })

  test('respects custom generationStart (e.g. 11) for root, spouses, descendants and preview', () => {
    const tang = makePerson('tang', { generation: 1 })
    const hanh = makePerson('hanh', { generation: 2 })
    const khai = makePerson('khai', {
      gender: 'female',
      is_in_law: true,
      generation: 2
    })
    const cam = makePerson('cam', { generation: 3 })
    const persons = [tang, hanh, khai, cam]
    const rels = [
      makeRel('r1', 'biological_child', 'tang', 'hanh'),
      makeRel('r2', 'marriage', 'hanh', 'khai'),
      makeRel('r3', 'biological_child', 'hanh', 'cam'),
      makeRel('r4', 'biological_child', 'khai', 'cam')
    ]

    const updates = computeGenerationUpdates(persons, rels, 11)
    const byId = new Map(updates.map((u) => [u.id, u.generation]))
    expect(byId.get('tang')).toBe(11)
    expect(byId.get('hanh')).toBe(12)
    expect(byId.get('khai')).toBe(12)
    expect(byId.get('cam')).toBe(13)

    // Preview disconnected member -> 11; child of cam (13) -> 14
    expect(
      predictNewMemberGeneration(
        { id: '__draft__', gender: 'male', is_in_law: false },
        [],
        persons,
        rels,
        11
      )
    ).toBe(11)
    expect(
      predictNewMemberGeneration(
        { id: '__draft__', gender: 'male', is_in_law: false },
        [
          {
            person_a: 'cam',
            person_b: '__draft__',
            type: 'biological_child'
          }
        ],
        persons,
        rels,
        11
      )
    ).toBe(14)
  })
})
