import { describe, expect, test } from 'bun:test'

import type { BranchItem, Person, Relationship } from '@/types'
import {
  COMPLETENESS_WEIGHTS,
  computeCompleteness,
  isSuspectOver105
} from '@/utils/completeness'

function makePerson(overrides: Partial<Person> & { id: string }): Person {
  return {
    full_name: overrides.id,
    gender: 'male',
    birth_year: 1980,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    avatar_url: null,
    note: null,
    is_deceased: false,
    status_confirmed: true,
    is_in_law: false,
    birth_order: 1,
    generation: 14,
    other_names: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeRel(
  type: Relationship['type'],
  person_a: string,
  person_b: string
): Relationship {
  return {
    id: `${type}:${person_a}:${person_b}`,
    type,
    person_a,
    person_b,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  }
}

describe('computeCompleteness', () => {
  test('detects missing second parent (chưa rõ con bà nào) with candidate spouses', () => {
    const father = makePerson({
      id: 'father',
      full_name: 'Hà Văn Hợi',
      generation: 13
    })
    const wife1 = makePerson({
      id: 'wife1',
      full_name: 'Bà Nhất',
      gender: 'female',
      is_in_law: true,
      generation: 13
    })
    const wife2 = makePerson({
      id: 'wife2',
      full_name: 'Bà Nhì',
      gender: 'female',
      is_in_law: true,
      generation: 13
    })
    const child = makePerson({
      id: 'child',
      full_name: 'Hà Văn A',
      generation: 14
    })

    const report = computeCompleteness(
      [father, wife1, wife2, child],
      [
        makeRel('marriage', 'father', 'wife1'),
        makeRel('marriage', 'father', 'wife2'),
        makeRel('biological_child', 'father', 'child')
      ],
      { currentLunarYear: 2026 }
    )

    const missingParent = report.issuesByType.missing_second_parent
    expect(missingParent).toHaveLength(1)
    expect(missingParent[0].person.id).toBe('child')
    expect(missingParent[0].missingParentRole).toBe('mother')
    expect(missingParent[0].candidateSpouses?.map((s) => s.id)).toEqual([
      'wife1',
      'wife2'
    ])
    expect(missingParent[0].description).toContain('Chưa rõ con bà nào')
    expect(missingParent[0].weight).toBe(2)
  })

  test('GP-12 F.2: splits missing_second_parent cleanly for 0, 1, and >=2 spouses', () => {
    // 1 spouse: Hà Văn Vũ -> Ngô Thị Hường -> child Hà Duy An only linked to father
    const vu = makePerson({ id: 'vu', full_name: 'Hà Văn Vũ', generation: 15 })
    const huong = makePerson({
      id: 'huong',
      full_name: 'Ngô Thị Hường',
      gender: 'female',
      is_in_law: true,
      generation: 15
    })
    const an = makePerson({
      id: 'an',
      full_name: 'Hà Duy An',
      generation: 16
    })
    // 0 spouses: parent with child but no recorded spouse -> check 5 only, NOT check 1
    const loneParent = makePerson({
      id: 'lone',
      full_name: 'Hà Văn Đơn',
      generation: 15
    })
    const loneChild = makePerson({
      id: 'loneChild',
      full_name: 'Hà Văn Con Đơn',
      generation: 16
    })

    const report = computeCompleteness(
      [vu, huong, an, loneParent, loneChild],
      [
        makeRel('marriage', 'vu', 'huong'),
        makeRel('biological_child', 'vu', 'an'),
        makeRel('biological_child', 'lone', 'loneChild')
      ],
      { currentLunarYear: 2026 }
    )

    const missingSingle = report.issuesByType.missing_single_spouse_parent
    expect(missingSingle.map((i) => i.person.id)).toEqual(['an'])
    expect(missingSingle[0].description).toBe(
      'Chưa nối với mẹ — có thể là bà Ngô Thị Hường'
    )
    expect(missingSingle[0].candidateSpouses?.map((s) => s.id)).toEqual([
      'huong'
    ])
    expect(missingSingle[0].weight).toBe(2)

    // loneParent is reported under missing_spouse_with_children, NOT loneChild under missing_second_parent
    expect(
      report.issuesByType.missing_spouse_with_children.map((i) => i.person.id)
    ).toEqual(['lone'])
  })

  test('detects all 7 issue types and applies weighted formula accurately', () => {
    // 2 siblings: s1 hoàn thiện; s2 thiếu thứ tự + thiếu năm sinh + chưa xác nhận đời 13
    // deceasedNoDate: đã mất thiếu ngày giỗ + có con nhưng chưa có vợ
    // oldUnconfirmed: sinh 1915, còn sống, chưa xác nhận -> tuổi âm 112 (> 105)
    const parent = makePerson({
      id: 'p1',
      full_name: 'Ông A',
      generation: 12,
      birth_year: 1930,
      is_deceased: true,
      death_lunar_day: null,
      death_lunar_month: null,
      death_day: null,
      death_month: null
    })
    const s1 = makePerson({
      id: 's1',
      full_name: 'Con 1',
      generation: 13,
      birth_year: 1960,
      birth_order: 1,
      status_confirmed: true
    })
    const s2 = makePerson({
      id: 's2',
      full_name: 'Con 2',
      generation: 13,
      birth_year: null,
      birth_order: null,
      status_confirmed: false
    })
    const oldUnconfirmed = makePerson({
      id: 'old1',
      full_name: 'Cụ Nghi Nhầm',
      generation: 12,
      birth_year: 1915,
      is_deceased: false,
      status_confirmed: false
    })

    const report = computeCompleteness(
      [parent, s1, s2, oldUnconfirmed],
      [
        makeRel('biological_child', 'p1', 's1'),
        makeRel('biological_child', 'p1', 's2')
      ],
      {
        lifeStatusCheckFromGeneration: 13,
        currentLunarYear: 2026
      }
    )

    expect(
      report.issuesByType.deceased_missing_death_date.map((i) => i.person.id)
    ).toEqual(['p1'])
    expect(
      report.issuesByType.missing_spouse_with_children.map((i) => i.person.id)
    ).toEqual(['p1'])
    expect(
      report.issuesByType.missing_birth_order.map((i) => i.person.id)
    ).toEqual(['s2'])
    expect(
      report.issuesByType.missing_birth_year.map((i) => i.person.id)
    ).toEqual(['s2'])
    expect(
      report.issuesByType.unconfirmed_life_status.map((i) => i.person.id)
    ).toEqual(['s2'])
    expect(
      report.issuesByType.suspect_over_105.map((i) => i.person.id)
    ).toEqual(['old1'])
    expect(report.suspectOver105Ids.has('old1')).toBe(true)

    // Verify exact weighted percentage formula:
    // p1: deceased_missing_death_date (2 fail), missing_spouse_with_children (1 fail), missing_birth_year (1 pass) -> 1/4
    // s1: suspect_over_105 (1 pass), missing_birth_order (1 pass), unconfirmed_life_status (2 pass), missing_birth_year (1 pass) -> 5/5
    // s2: missing_birth_order (1 fail), unconfirmed_life_status (2 fail), missing_birth_year (1 fail) -> 0/4
    // old1: suspect_over_105 (1 fail), missing_birth_year (1 pass) -> 1/2
    // Total: passed = 7, total = 15 -> round(7 / 15 * 100) = 47%
    expect(COMPLETENESS_WEIGHTS.missing_second_parent).toBe(2)
    expect(COMPLETENESS_WEIGHTS.deceased_missing_death_date).toBe(2)
    expect(COMPLETENESS_WEIGHTS.unconfirmed_life_status).toBe(2)
    expect(report.passedWeight).toBe(7)
    expect(report.totalWeight).toBe(15)
    expect(report.percent).toBe(Math.floor((7 / 15) * 100))
  })

  test('computes per-branch completeness including child branches into parent branch', () => {
    const founder = makePerson({ id: 'f1', generation: 12, birth_year: 1940 })
    const child = makePerson({
      id: 'c1',
      generation: 13,
      birth_year: null,
      status_confirmed: false
    })
    const branches: BranchItem[] = [
      {
        id: 'b_parent',
        name: 'Chi ông Hanh',
        founder_person_id: 'f1',
        parent_branch_id: null,
        description: null,
        sort_order: 0
      },
      {
        id: 'b_child',
        name: 'Nhánh con',
        founder_person_id: 'c1',
        parent_branch_id: 'b_parent',
        description: null,
        sort_order: 1
      }
    ]
    const report = computeCompleteness(
      [founder, child],
      [makeRel('biological_child', 'f1', 'c1')],
      {
        branches,
        personBranches: { f1: 'b_parent', c1: 'b_child' },
        currentLunarYear: 2026
      }
    )

    const parentScore = report.branchScores.find(
      (b) => b.branchId === 'b_parent'
    )
    const childScore = report.branchScores.find((b) => b.branchId === 'b_child')
    expect(parentScore?.memberCount).toBe(2)
    expect(childScore?.memberCount).toBe(1)
    expect(childScore?.percent).toBe(0)
    expect(parentScore?.percent != null && parentScore.percent < 100).toBe(true)
  })

  test('isSuspectOver105 respects status_confirmed and is_deceased', () => {
    const unconfirmed = makePerson({
      id: 'a',
      birth_year: 1910,
      status_confirmed: false,
      is_deceased: false
    })
    const confirmed = makePerson({
      id: 'b',
      birth_year: 1910,
      status_confirmed: true,
      is_deceased: false
    })
    const deceased = makePerson({
      id: 'c',
      birth_year: 1910,
      status_confirmed: false,
      is_deceased: true
    })
    expect(isSuspectOver105(unconfirmed, 2026)).toBe(true)
    expect(isSuspectOver105(confirmed, 2026)).toBe(false)
    expect(isSuspectOver105(deceased, 2026)).toBe(false)
  })
})
