import { describe, expect, test } from 'bun:test'

import type { BranchItem, Relationship } from '@/types'
import {
  canUserDeletePerson,
  canUserEditPerson,
  computeBranchMembership,
  getFilteredBranchPersonIds
} from '@/utils/branchHelpers'

function rel(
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

describe('branchHelpers', () => {
  const branches: BranchItem[] = [
    {
      id: 'b_hanh',
      name: 'Chi ông Hà Văn Hanh',
      founder_person_id: 'hanh',
      parent_branch_id: null,
      description: null,
      sort_order: 0
    },
    {
      id: 'b_hoi',
      name: 'Nhánh ông Hợi',
      founder_person_id: 'hoi',
      parent_branch_id: 'b_hanh',
      description: null,
      sort_order: 1
    }
  ]

  const relationships: Relationship[] = [
    rel('biological_child', 'tang', 'hanh'),
    rel('marriage', 'hanh', 'vo_hanh'),
    rel('biological_child', 'hanh', 'hoi'),
    rel('marriage', 'hoi', 'vo_hoi'),
    rel('biological_child', 'hoi', 'con_hoi'),
    rel('biological_child', 'hanh', 'anh_khac')
  ]

  test('assigns nearest founder for nested branches, includes spouses, excludes ancestors outside branch', () => {
    const computed = computeBranchMembership(branches, relationships)

    expect(computed.personToBranch.tang).toBeUndefined()
    expect(computed.personToBranch.hanh).toBe('b_hanh')
    expect(computed.personToBranch.vo_hanh).toBe('b_hanh')
    expect(computed.personToBranch.anh_khac).toBe('b_hanh')

    // Nhánh con thắng cho ông Hợi, vợ ông Hợi và con ông Hợi
    expect(computed.personToBranch.hoi).toBe('b_hoi')
    expect(computed.personToBranch.vo_hoi).toBe('b_hoi')
    expect(computed.personToBranch.con_hoi).toBe('b_hoi')

    // Chi cha vẫn bao gồm cả thành viên của chi con trong branchToMembers
    expect(computed.branchToMembers.b_hanh).toContain('con_hoi')
    expect(computed.branchToMembers.b_hanh).not.toContain('tang')
  })

  test('enforces canUserEditPerson and protects branch founders from deletion', () => {
    const computed = computeBranchMembership(branches, relationships)

    // Trưởng chi b_hanh nhận editableBranchIds gồm cả chi con ['b_hanh', 'b_hoi']
    const editableBranchIds = ['b_hanh', 'b_hoi']

    expect(
      canUserEditPerson({
        isEditor: false,
        editableBranchIds,
        personBranches: computed.personToBranch,
        personId: 'con_hoi'
      })
    ).toBe(true)

    expect(
      canUserEditPerson({
        isEditor: false,
        editableBranchIds,
        personBranches: computed.personToBranch,
        personId: 'tang'
      })
    ).toBe(false)

    // Trưởng chi KHÔNG được xoá người khởi chi (hanh, hoi), nhưng xoá được hậu duệ thường (con_hoi)
    expect(
      canUserDeletePerson({
        isEditor: false,
        editableBranchIds,
        personBranches: computed.personToBranch,
        branches,
        personId: 'hanh'
      })
    ).toBe(false)

    expect(
      canUserDeletePerson({
        isEditor: false,
        editableBranchIds,
        personBranches: computed.personToBranch,
        branches,
        personId: 'con_hoi'
      })
    ).toBe(true)

    // Admin/editor toàn cục luôn xoá được
    expect(
      canUserDeletePerson({
        isEditor: true,
        editableBranchIds: [],
        personBranches: computed.personToBranch,
        branches,
        personId: 'hanh'
      })
    ).toBe(true)
  })

  test('getFilteredBranchPersonIds includes descendant branches', () => {
    const computed = computeBranchMembership(branches, relationships)
    const ids = getFilteredBranchPersonIds(
      'b_hanh',
      branches,
      computed.personToBranch
    )
    expect(ids.has('hanh')).toBe(true)
    expect(ids.has('con_hoi')).toBe(true)
    expect(ids.has('tang')).toBe(false)
  })
})
