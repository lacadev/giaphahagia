import { describe, expect, test } from 'bun:test'

import type { Person, Relationship } from '@/types'
import { compactCardLifeLabel } from '@/utils/memberSearch'

import {
  buildContributeHref,
  buildDeceasedTogglePayload,
  buildLineageBreadcrumbs,
  buildOptionalDeathDetailsPayload,
  buildQuickAddPayload,
  captureDeceasedSnapshot,
  executeQuickUndo,
  pickDefaultOtherParentId,
  suggestChildNamePrefix,
  suggestNextBirthOrder,
  suggestNextSpouseOrder
} from './quickEditHelpers'

function makePerson(
  id: string,
  full_name: string,
  extra: Partial<Person> = {}
): Person {
  return {
    id,
    full_name,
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
    generation: null,
    other_names: null,
    avatar_url: null,
    note: null,
    created_at: '',
    updated_at: '',
    ...extra
  }
}

describe('quickEditHelpers', () => {
  test('suggests "Hà " prefix for children of Hà surname parents', () => {
    expect(suggestChildNamePrefix({ full_name: 'Hà Văn Hợi' })).toBe('Hà ')
    expect(suggestChildNamePrefix({ full_name: 'Hà Hòa' })).toBe('Hà ')
    expect(suggestChildNamePrefix({ full_name: 'Nguyễn Thị Bảy' })).toBe('')
  })

  test('suggests next birth order and spouse order', () => {
    expect(suggestNextBirthOrder([])).toBe(1)
    expect(
      suggestNextBirthOrder([{ birth_order: 1 }, { birth_order: 7 }])
    ).toBe(8)
    expect(suggestNextSpouseOrder(0, 'female')).toBe('Vợ cả')
    expect(suggestNextSpouseOrder(1, 'female')).toBe('Vợ kế')
    expect(suggestNextSpouseOrder(0, 'male')).toBe('Chồng')
  })

  test('picks default other_parent_id correctly for 0, 1, and 2 spouses', () => {
    const s1 = { person: { id: 'wife-1' } }
    const s2 = { person: { id: 'wife-2' } }

    expect(pickDefaultOtherParentId([])).toBe('')
    expect(pickDefaultOtherParentId([s1])).toBe('wife-1')
    // >= 2 spouses without branch context -> empty so user actively chooses
    expect(pickDefaultOtherParentId([s1, s2])).toBe('')
    // >= 2 spouses WITH branch context -> defaults to that spouse
    expect(pickDefaultOtherParentId([s1, s2], 'wife-2')).toBe('wife-2')
  })

  test('builds quick-add payload for child with mother, spouse, parent, and sibling', () => {
    const childPayload = buildQuickAddPayload('child', 'hoi-id', {
      fullName: '  Hà Văn Thử  ',
      gender: 'male',
      birthOrder: 8,
      birthYear: 1965,
      isDeceased: false,
      isInLaw: false,
      otherParentId: 'bay-id',
      spouseOrder: ''
    })
    expect(childPayload).toEqual({
      person: {
        full_name: 'Hà Văn Thử',
        gender: 'male',
        is_deceased: false,
        is_in_law: false,
        birth_order: 8,
        birth_year: 1965
      },
      relation: {
        kind: 'child',
        anchor_id: 'hoi-id',
        other_parent_id: 'bay-id'
      }
    })

    const spousePayload = buildQuickAddPayload('spouse', 'hoi-id', {
      fullName: 'Trần Thị Ba',
      gender: 'female',
      birthOrder: '',
      birthYear: '',
      isDeceased: false,
      isInLaw: true,
      otherParentId: '',
      spouseOrder: 'Vợ kế'
    })
    expect(spousePayload).toEqual({
      person: {
        full_name: 'Trần Thị Ba',
        gender: 'female',
        is_deceased: false,
        is_in_law: true
      },
      relation: {
        kind: 'spouse',
        anchor_id: 'hoi-id',
        spouse_order: 'Vợ kế'
      }
    })
  })

  test('executes undo for delete_created and restore_deceased', async () => {
    const calls: Array<{ fn: string; args: unknown[] }> = []
    const api = {
      deletePerson: async (id: string) => {
        calls.push({ fn: 'deletePerson', args: [id] })
      },
      updatePerson: async (id: string, payload: Record<string, unknown>) => {
        calls.push({ fn: 'updatePerson', args: [id, payload] })
      }
    }

    await executeQuickUndo(
      { type: 'delete_created', personId: 'new-1', fullName: 'Hà Văn Mới' },
      api
    )
    expect(calls[0]).toEqual({ fn: 'deletePerson', args: ['new-1'] })

    const prev = {
      is_deceased: false,
      death_year: null,
      death_month: null,
      death_day: null,
      death_lunar_year: null,
      death_lunar_month: null,
      death_lunar_day: null,
      death_time: null
    }
    await executeQuickUndo(
      {
        type: 'restore_deceased',
        personId: 'p-1',
        fullName: 'Hà Văn A',
        previous: prev
      },
      api
    )
    expect(calls[1]).toEqual({ fn: 'updatePerson', args: ['p-1', prev] })
  })

  test('builds contribute URLs for guests', () => {
    expect(buildContributeHref({ relatedId: 'p1', kind: 'child' })).toBe(
      '/dashboard/dong-gop?related=p1&kind=child'
    )
    expect(buildContributeHref({ editId: 'p1', deceased: true })).toBe(
      '/dashboard/dong-gop?edit=p1&deceased=1'
    )
    expect(buildContributeHref({ editId: 'p1' })).toBe(
      '/dashboard/dong-gop?edit=p1'
    )
  })

  test('builds lineage breadcrumbs from root ancestor down to person', () => {
    const tang = makePerson('p1', 'Hà Văn Tăng')
    const hanh = makePerson('p2', 'Hà Văn Hanh')
    const khai = makePerson('p3', 'Đoàn Thị Khái', {
      gender: 'female',
      is_in_law: true
    })
    const hoi = makePerson('p9', 'Hà Văn Hợi')
    const map = new Map([tang, hanh, khai, hoi].map((p) => [p.id, p]))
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
        person_a: 'p2',
        person_b: 'p9',
        created_at: '',
        updated_at: ''
      },
      {
        id: 'r3',
        type: 'biological_child',
        person_a: 'p3',
        person_b: 'p9',
        created_at: '',
        updated_at: ''
      }
    ]
    const crumbs = buildLineageBreadcrumbs('p9', map, rels)
    expect(crumbs.map((p) => p.full_name)).toEqual([
      'Hà Văn Tăng',
      'Hà Văn Hanh',
      'Hà Văn Hợi'
    ])
  })

  test('R1: compactCardLifeLabel omits "Đã mất" text when dates are missing, keeps years', () => {
    expect(compactCardLifeLabel({ is_deceased: true })).toBeNull()
    expect(compactCardLifeLabel({ is_deceased: false })).toBeNull()
    expect(
      compactCardLifeLabel({
        birth_year: 1934,
        death_year: 2014,
        is_deceased: true
      })
    ).toBe('1934 – 2014')
    expect(compactCardLifeLabel({ birth_year: 1934, is_deceased: true })).toBe(
      '1934 – ?'
    )
    expect(compactCardLifeLabel({ birth_year: 1950, is_deceased: false })).toBe(
      '1950'
    )
    expect(compactCardLifeLabel({ death_year: 2014, is_deceased: true })).toBe(
      '? – 2014'
    )
  })

  test('R2: quick deceased toggle + optional solar date -> auto lunar + undo', async () => {
    const alive = makePerson('p10', 'Hà Văn Sống', { is_deceased: false })
    const prev = captureDeceasedSnapshot(alive)
    expect(prev).toEqual({
      is_deceased: false,
      death_year: null,
      death_month: null,
      death_day: null,
      death_lunar_year: null,
      death_lunar_month: null,
      death_lunar_day: null,
      death_time: null
    })

    expect(buildDeceasedTogglePayload(true)).toEqual({ is_deceased: true })
    expect(buildDeceasedTogglePayload(false)).toEqual({ is_deceased: false })

    const details = buildOptionalDeathDetailsPayload('2020-06-15', '14:30')
    expect(details).toEqual({
      is_deceased: true,
      death_year: 2020,
      death_month: 6,
      death_day: 15,
      death_lunar_year: 2020,
      death_lunar_month: 4,
      death_lunar_day: 24,
      death_time: '14:30'
    })

    const savedCalls: Array<{ id: string; payload: Record<string, unknown> }> =
      []
    await executeQuickUndo(
      {
        type: 'restore_deceased',
        personId: alive.id,
        fullName: alive.full_name,
        previous: prev
      },
      {
        deletePerson: async () => {},
        updatePerson: async (id, payload) => {
          savedCalls.push({ id, payload })
        }
      }
    )
    expect(savedCalls).toEqual([{ id: 'p10', payload: prev }])
  })
})
