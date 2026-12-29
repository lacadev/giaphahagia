import { describe, expect, test } from 'bun:test'

import type { Person, Relationship } from '@/types'
import {
  getMessages,
  interpolate,
  type TranslationKey,
  type TranslationValues
} from '@/lib/i18n/messages'
import { buildLineageBook } from '@/utils/lineageBook'
import { buildFamilyGroups } from '@/utils/printBook'
import { buildAdjacencyLists, compareSpouses } from '@/utils/treeHelpers'
import { spouseRoleLabel } from '@/utils/spouseLabel'
import { buildRelationshipData } from '@/utils/relationshipFetch'
import { buildQuickAddPayload } from '@/utils/quickEditHelpers'
import { sortPersonsByGeneration } from '@/utils/memberSorting'
import { computeKinship } from '@/utils/kinshipHelpers'
import { describeKinship } from '@/utils/kinshipText'
import {
  formatBirthOrderHint,
  formatHouseholdRankLabel,
  isOnlyChildPerson
} from '@/utils/kinship/householdRank'
import {
  computeNextDeathAnniversary,
  formatFamilyRelationSummary
} from '@/utils/memberTableFormat'
import { computeEvents, filterVisibleEvents } from '@/utils/eventHelpers'
import { getEventYearsInfo } from '@/utils/eventCardLabels'
import { runDataChecks } from '@/utils/dataChecks'
import { computeFamilyStats } from '@/utils/familyStats'
import { computeCompleteness, getIssueGroupTitle } from '@/utils/completeness'
import { groupPossibleDuplicates } from '@/utils/duplicatePeople'
import { formatTimeWithCanChi } from '@/utils/canChiHour'

const t = (key: TranslationKey, vars?: TranslationValues): string => {
  const all = getMessages() as Record<string, string>
  const raw = all[key] ?? key
  return vars ? interpolate(raw, vars) : raw
}

function makePerson(
  id: string,
  full_name: string,
  overrides: Partial<Person> = {}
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
    created_at: '2020-01-01T00:00:00Z',
    updated_at: '2020-01-01T00:00:00Z',
    ...overrides
  }
}

function makeRel(
  id: string,
  type: Relationship['type'],
  person_a: string,
  person_b: string,
  overrides: Partial<Relationship> = {}
): Relationship {
  return {
    id,
    type,
    person_a,
    person_b,
    note: null,
    created_at: '2020-01-01T00:00:00Z',
    updated_at: '2020-01-01T00:00:00Z',
    ...overrides
  }
}

describe('GP-14 — Section A: Spouse ordering, in-law labels, quick add, list sort', () => {
  test('A1: relative-later note ("Vợ kế") sorts AFTER unranked wife regardless of created_at', () => {
    const husband = makePerson('h', 'Ông A', { gender: 'male' })
    const wife1 = makePerson('w1', 'Bà Một', { gender: 'female' })
    const wife2 = makePerson('w2', 'Bà Hai', { gender: 'female' })
    const rels: Relationship[] = [
      makeRel('r2', 'marriage', 'h', 'w2', {
        note: 'Vợ kế',
        created_at: '2021-01-01T00:00:00Z'
      }),
      makeRel('r1', 'marriage', 'h', 'w1', {
        note: null,
        created_at: '2020-01-01T00:00:00Z'
      })
    ]
    const pm = new Map([husband, wife1, wife2].map((p) => [p.id, p]))
    const adj = buildAdjacencyLists(rels, pm)
    const spouses = adj.spousesByPersonId.get('h') ?? []
    expect(spouses.map((s) => s.person.full_name)).toEqual(['Bà Một', 'Bà Hai'])
    expect(
      spouses.map((s, idx) =>
        spouseRoleLabel({
          note: s.note,
          spouseGender: s.person.gender,
          spouseCount: spouses.length,
          orderIndex: idx
        })
      )
    ).toEqual(['Vợ cả', 'Vợ kế'])
  })

  test('A1: explicit rank order (1, 2, 3) and relative-later for 3 wives', () => {
    const w1 = makePerson('w1', 'Vợ 1', { gender: 'female' })
    const w2 = makePerson('w2', 'Vợ 2', { gender: 'female' })
    const w3 = makePerson('w3', 'Vợ 3', { gender: 'female' })
    const list = [
      {
        person: w3,
        note: 'Vợ kế',
        createdAt: '2020-01-01T00:00:00Z',
        relId: 'r3'
      },
      {
        person: w2,
        note: 'Vợ hai',
        createdAt: '2020-01-02T00:00:00Z',
        relId: 'r2'
      },
      { person: w1, note: null, createdAt: '2020-01-03T00:00:00Z', relId: 'r1' }
    ]
    list.sort(compareSpouses)
    expect(list.map((s) => s.person.id)).toEqual(['w1', 'w2', 'w3'])
  })

  test('A4: child_in_law strips pure rank note for 1-spouse child, keeps rank for 2-spouse child', () => {
    const dad = makePerson('dad', 'Ông A', { gender: 'male' })
    const s1 = makePerson('s1', 'Con Một', { gender: 'male' })
    const s1w = makePerson('s1w', 'Dâu Một', {
      gender: 'female',
      is_in_law: true
    })
    const s2 = makePerson('s2', 'Con Hai', { gender: 'male' })
    const s2w1 = makePerson('s2w1', 'Dâu Hai Cả', {
      gender: 'female',
      is_in_law: true
    })
    const s2w2 = makePerson('s2w2', 'Dâu Hai Kế', {
      gender: 'female',
      is_in_law: true
    })
    const rels: Relationship[] = [
      makeRel('c1', 'biological_child', 'dad', 's1'),
      makeRel('c2', 'biological_child', 'dad', 's2'),
      makeRel('m1', 'marriage', 's1', 's1w', { note: 'Vợ cả' }),
      makeRel('m2', 'marriage', 's2', 's2w1', {
        note: null,
        created_at: '2020-01-01T00:00:00Z'
      }),
      makeRel('m3', 'marriage', 's2', 's2w2', {
        note: 'Vợ kế',
        created_at: '2021-01-01T00:00:00Z'
      })
    ]
    const data = buildRelationshipData(
      [dad, s1, s1w, s2, s2w1, s2w2],
      rels,
      'dad',
      t
    )
    const inLaws = data.relationships.filter(
      (r) => r.direction === 'child_in_law'
    )
    const map = new Map(inLaws.map((i) => [i.targetPerson.id, i.note]))
    expect(map.get('s1w')).toBe('Con dâu (vợ của Con Một)')
    expect(map.get('s2w1')).toBe('Con dâu (vợ của Con Hai) - Vợ cả')
    expect(map.get('s2w2')).toBe('Con dâu (vợ của Con Hai) - Vợ kế')
  })

  test('A6 & A8: buildQuickAddPayload includes marry_existing_parent_id and sibling other_parent_unknown', () => {
    const parentPayload = buildQuickAddPayload('parent', 'anchor-1', {
      fullName: 'Bà Mẹ',
      gender: 'female',
      birthOrder: '',
      birthYear: 1960,
      isDeceased: false,
      isInLaw: false,
      otherParentId: '',
      spouseOrder: '',
      marryExistingParentId: 'dad-1'
    })
    expect(parentPayload.relation.marry_existing_parent_id).toBe('dad-1')

    const sibPayload = buildQuickAddPayload('sibling', 'anchor-1', {
      fullName: 'Em Trai',
      gender: 'male',
      birthOrder: '',
      birthYear: 1990,
      isDeceased: false,
      isInLaw: false,
      otherParentId: '',
      spouseOrder: '',
      otherParentUnknown: true
    })
    expect(sibPayload.relation.other_parent_unknown).toBe(true)
  })

  test('A9: sortPersonsByGeneration orders two wives of same husband via compareSpouses', () => {
    const husband = makePerson('h', 'Ông H', {
      gender: 'male',
      generation: 2,
      birth_order: 1
    })
    const wifeLate = makePerson('w2', 'Nguyễn Thị Bảy', {
      gender: 'female',
      generation: 2,
      is_in_law: true
    })
    const wifeFirst = makePerson('w1', 'Nguyễn Thị Tiến', {
      gender: 'female',
      generation: 2,
      is_in_law: true
    })
    const rels: Relationship[] = [
      makeRel('m1', 'marriage', 'h', 'w1', {
        note: null,
        created_at: '2020-01-01T00:00:00Z'
      }),
      makeRel('m2', 'marriage', 'h', 'w2', {
        note: 'Vợ kế',
        created_at: '2021-01-01T00:00:00Z'
      })
    ]
    const pm = new Map([husband, wifeLate, wifeFirst].map((p) => [p.id, p]))
    const spousesOf = new Map<string, string[]>([
      ['h', ['w2', 'w1']],
      ['w1', ['h']],
      ['w2', ['h']]
    ])
    const sorted = sortPersonsByGeneration(
      [husband, wifeLate, wifeFirst],
      'generation_asc',
      pm,
      new Map(),
      spousesOf,
      rels
    )
    expect(sorted.map((p) => p.full_name)).toEqual([
      'Ông H',
      'Nguyễn Thị Tiến',
      'Nguyễn Thị Bảy'
    ])
  })
})

describe('GP-14 — Section B: Kinship resolution, in-law terms, birth order, ranks', () => {
  test('B1: sole spouse of 1-parent child = Mẹ; 2 wives = Mẹ hoặc mẹ kế (uncertain); 2 parents + new wife = Dì', () => {
    const dad = makePerson('d', 'Bố', { gender: 'male' })
    const w1 = makePerson('w1', 'Vợ 1', { gender: 'female', is_in_law: true })
    const w2 = makePerson('w2', 'Vợ 2', { gender: 'female', is_in_law: true })
    const child = makePerson('c', 'Con', { gender: 'male' })

    const r1 = computeKinship(
      child,
      w1,
      [dad, w1, child],
      [
        makeRel('r1', 'marriage', 'd', 'w1'),
        makeRel('r2', 'biological_child', 'd', 'c')
      ]
    )
    expect(r1?.aCallsB).toBe('Mẹ')
    expect(r1?.bCallsA).toBe('Con')
    expect(r1?.description.kind).toBe('spouseOfAncestor')
    expect(r1?.description.uncertain).toBeFalsy()

    const r2 = computeKinship(
      child,
      w2,
      [dad, w1, w2, child],
      [
        makeRel('r1', 'marriage', 'd', 'w1'),
        makeRel('r2', 'marriage', 'd', 'w2', { note: 'Vợ kế' }),
        makeRel('r3', 'biological_child', 'd', 'c')
      ]
    )
    expect(r2?.aCallsB).toBe('Mẹ hoặc mẹ kế')
    expect(r2?.bCallsA).toBe('Con')
    expect(r2?.description.uncertain).toBe(true)

    const r3 = computeKinship(
      child,
      w2,
      [dad, w1, w2, child],
      [
        makeRel('r1', 'marriage', 'd', 'w1'),
        makeRel('r2', 'marriage', 'd', 'w2', { note: 'Vợ kế' }),
        makeRel('r3', 'biological_child', 'd', 'c'),
        makeRel('r4', 'biological_child', 'w1', 'c')
      ]
    )
    expect(r3?.aCallsB).toBe('Dì')
    expect(r3?.description.kind).toBe('stepParent')
  })

  test('B2: spouse of child calls unlinked sole spouse of parent Mẹ chồng / Mẹ vợ', () => {
    const dad = makePerson('d', 'Bố', { gender: 'male' })
    const mom = makePerson('m', 'Mẹ', { gender: 'female', is_in_law: true })
    const son = makePerson('s', 'Con Trai', { gender: 'male' })
    const sonWife = makePerson('sw', 'Con Dâu', {
      gender: 'female',
      is_in_law: true
    })
    const dau = makePerson('da', 'Con Gái', { gender: 'female' })
    const dauHusb = makePerson('dh', 'Con Rể', {
      gender: 'male',
      is_in_law: true
    })
    const persons = [dad, mom, son, sonWife, dau, dauHusb]
    const rels = [
      makeRel('r1', 'marriage', 'd', 'm'),
      makeRel('r2', 'biological_child', 'd', 's'),
      makeRel('r3', 'marriage', 's', 'sw'),
      makeRel('r4', 'biological_child', 'd', 'da'),
      makeRel('r5', 'marriage', 'da', 'dh')
    ]
    const res1 = computeKinship(sonWife, mom, persons, rels)
    expect(res1?.aCallsB).toBe('Mẹ chồng')
    expect(res1?.bCallsA).toBe('Con dâu')

    const res2 = computeKinship(dauHusb, mom, persons, rels)
    expect(res2?.aCallsB).toBe('Mẹ vợ')
    expect(res2?.bCallsA).toBe('Con rể')
  })

  test('B3: in-law prefix-stripping & collateral elders (Cụ bà Thím)', () => {
    const root = makePerson('r', 'Tổ', { gender: 'male' })
    const b1 = makePerson('b1', 'Em Cụ', { gender: 'male', birth_order: 2 })
    const b1w = makePerson('b1w', 'Vợ Em Cụ', {
      gender: 'female',
      is_in_law: true
    })
    const a1 = makePerson('a1', 'Anh Cụ', { gender: 'male', birth_order: 1 })
    const a2 = makePerson('a2', 'Ông', { gender: 'male' })
    const a3 = makePerson('a3', 'Bố', { gender: 'male' })
    const k = makePerson('k', 'Cháu', { gender: 'male' })
    const persons = [root, b1, b1w, a1, a2, a3, k]
    const rels = [
      makeRel('r1', 'biological_child', 'r', 'a1'),
      makeRel('r2', 'biological_child', 'r', 'b1'),
      makeRel('r3', 'marriage', 'b1', 'b1w'),
      makeRel('r4', 'biological_child', 'a1', 'a2'),
      makeRel('r5', 'biological_child', 'a2', 'a3'),
      makeRel('r6', 'biological_child', 'a3', 'k')
    ]
    const res = computeKinship(k, b1w, persons, rels)
    expect(res?.aCallsB).toBe('Cụ bà Thím')
    expect(res?.aCallsB).not.toContain('Vợ của')
  })

  test('B4: birth_order=1 beats null for siblings', () => {
    const dad = makePerson('d', 'Cha', { gender: 'male' })
    const elder = makePerson('e', 'Con Cả', { gender: 'male', birth_order: 1 })
    const other = makePerson('o', 'Con Khác', {
      gender: 'male',
      birth_order: null
    })
    const res = computeKinship(
      other,
      elder,
      [dad, elder, other],
      [
        makeRel('r1', 'biological_child', 'd', 'e'),
        makeRel('r2', 'biological_child', 'd', 'o')
      ]
    )
    expect(res?.aCallsB).toBe('Anh Hai')
    expect(res?.bCallsA).toBe('Em')
    expect(res?.description.uncertain).toBeFalsy()
  })

  test('B5: half-siblings description distinguishes diffMother vs missingMother, spouses still Chị em dâu', () => {
    const dad = makePerson('d', 'Cha', { gender: 'male' })
    const m1 = makePerson('m1', 'Mẹ 1', { gender: 'female', is_in_law: true })
    const m2 = makePerson('m2', 'Mẹ 2', { gender: 'female', is_in_law: true })
    const c1 = makePerson('c1', 'Anh', { gender: 'male', birth_order: 1 })
    const c2 = makePerson('c2', 'Em', { gender: 'male', birth_order: 2 })
    const w1 = makePerson('w1', 'Vợ Anh', { gender: 'female', is_in_law: true })
    const w2 = makePerson('w2', 'Vợ Em', { gender: 'female', is_in_law: true })
    const persons = [dad, m1, m2, c1, c2, w1, w2]
    const relsDiff = [
      makeRel('r1', 'biological_child', 'd', 'c1'),
      makeRel('r2', 'biological_child', 'm1', 'c1'),
      makeRel('r3', 'biological_child', 'd', 'c2'),
      makeRel('r4', 'biological_child', 'm2', 'c2'),
      makeRel('r5', 'marriage', 'c1', 'w1'),
      makeRel('r6', 'marriage', 'c2', 'w2')
    ]
    const diff = computeKinship(c1, c2, persons, relsDiff)
    expect(diff?.description.kind).toBe('halfSiblings')
    if (diff?.description.kind === 'halfSiblings') {
      expect(diff.description.variant).toBe('diffMother')
    }
    expect(describeKinship(diff!.description, t)).toContain('cùng cha khác mẹ')

    const sistersInLaw = computeKinship(w1, w2, persons, relsDiff)
    expect(sistersInLaw?.aCallsB).toBe('Chị em dâu')
    expect(sistersInLaw?.bCallsA).toBe('Chị em dâu')

    const relsMissing = [
      makeRel('r1', 'biological_child', 'd', 'c1'),
      makeRel('r2', 'biological_child', 'm1', 'c1'),
      makeRel('r3', 'biological_child', 'd', 'c2')
    ]
    const miss = computeKinship(c1, c2, [dad, m1, c1, c2], relsMissing)
    expect(miss?.description.kind).toBe('halfSiblings')
    if (miss?.description.kind === 'halfSiblings') {
      expect(miss.description.variant).toBe('missingMother')
    }
    expect(describeKinship(miss!.description, t)).toContain('chưa rõ mẹ')
  })

  test('B6: direct lineage description omits redundant Tổ tiên chung', () => {
    const text = describeKinship(
      { kind: 'direct', commonAncestor: 'Ông Nội' },
      t
    )
    expect(text).toBe(getMessages().kinshipDescDirect)
    expect(text).not.toContain('Ông Nội')
  })

  test('B7: spouse of elder sibling preserves rank (Chị Hai, Anh Ba)', () => {
    const dad = makePerson('d', 'Cha', { gender: 'male' })
    const bro = makePerson('b', 'Anh Hai', { gender: 'male', birth_order: 1 })
    const broW = makePerson('bw', 'Vợ Anh Hai', {
      gender: 'female',
      is_in_law: true
    })
    const sis = makePerson('s', 'Chị Ba', { gender: 'female', birth_order: 2 })
    const sisH = makePerson('sh', 'Chồng Chị Ba', {
      gender: 'male',
      is_in_law: true
    })
    const me = makePerson('me', 'Út', { gender: 'male', birth_order: 3 })
    const persons = [dad, bro, broW, sis, sisH, me]
    const rels = [
      makeRel('r1', 'biological_child', 'd', 'b'),
      makeRel('r2', 'biological_child', 'd', 's'),
      makeRel('r3', 'biological_child', 'd', 'me'),
      makeRel('r4', 'marriage', 'b', 'bw'),
      makeRel('r5', 'marriage', 's', 'sh')
    ]
    expect(computeKinship(me, broW, persons, rels)?.aCallsB).toBe('Chị Hai')
    expect(computeKinship(me, sisH, persons, rels)?.aCallsB).toBe('Anh Ba')
  })

  test('B8 & B9: formatBirthOrderHint > 19 and Con một for only child', () => {
    expect(formatBirthOrderHint(20)).toBe('→ con thứ 20')
    expect(formatHouseholdRankLabel(1, { isOnlyChild: true })).toBe('Con một')
    expect(
      isOnlyChildPerson('c1', [makeRel('r1', 'biological_child', 'd', 'c1')])
    ).toBe(true)
    expect(
      isOnlyChildPerson('c1', [
        makeRel('r1', 'biological_child', 'd', 'c1'),
        makeRel('r2', 'biological_child', 'd', 'c2')
      ])
    ).toBe(false)
  })
})

describe('GP-14 — Section C: Events, anniversary year label, deceased checks, lifespan', () => {
  test('C1: computeNextDeathAnniversary flags isThisLunarYear=false when next occurrence is next lunar year', () => {
    const p = makePerson('p1', 'Ông A', {
      is_deceased: true,
      death_year: 2016,
      death_lunar_year: 2016,
      death_lunar_month: 8,
      death_lunar_day: 10
    })
    const info = computeNextDeathAnniversary(p, t, new Date(2026, 11, 28))
    expect(info).not.toBeNull()
    expect(info?.chosenLunarYear).toBe(2027)
    expect(info?.isThisLunarYear).toBe(false)
  })

  test('C2: deceased birthday shows livedYearsOld ("Thọ N tuổi") or null without death year', () => {
    const now = new Date(2026, 11, 28)
    const pWithDeath = makePerson('p1', 'Cụ A', {
      is_deceased: true,
      birth_year: 1920,
      birth_month: 5,
      birth_day: 1,
      death_year: 1995
    })
    const evs = filterVisibleEvents(computeEvents([pWithDeath], [], now), {
      showDeceasedBirthdays: true
    })
    const bday = evs.find((e) => e.type === 'birthday')!
    expect(getEventYearsInfo(bday, true, t)).toBe('Thọ 75 tuổi')

    const pNoDeathYear = makePerson('p2', 'Cụ B', {
      is_deceased: true,
      birth_year: 1920,
      birth_month: 5,
      birth_day: 1
    })
    const evs2 = filterVisibleEvents(computeEvents([pNoDeathYear], [], now), {
      showDeceasedBirthdays: true
    })
    const bday2 = evs2.find((e) => e.type === 'birthday')!
    expect(getEventYearsInfo(bday2, true, t)).toBeNull()
  })

  test('C3 & C4: lunar-only death year satisfies dataChecks and counts in familyStats lifespan', () => {
    const p = makePerson('p1', 'Ông Tiên', {
      is_deceased: true,
      birth_year: 1955,
      death_lunar_year: 2025,
      death_lunar_month: 3,
      death_lunar_day: 4
    })
    const z = makePerson('z', 'Vợ', { gender: 'female', birth_year: 1958 })
    const rels = [makeRel('m', 'marriage', 'p1', 'z')]
    const checks = runDataChecks([p, z], rels, new Date(2026, 11, 28))
    expect(checks.some((c) => c.kind === 'missingDeathYear')).toBe(false)

    const stats = computeFamilyStats([p, z], rels, new Date(2026, 11, 28))
    expect(stats.lifespan.counted).toBe(1)
    expect(stats.lifespan.average).toBe(70)
  })

  test('C5 & C9: death_lunar_* implies deceased even when is_deceased=false; no giỗ in death year', () => {
    const now = new Date(2026, 11, 28)
    const p = makePerson('p1', 'Người Mới Mất', {
      is_deceased: false,
      death_year: 2026,
      death_lunar_month: 12,
      death_lunar_day: 5
    })
    const evs = computeEvents([p], [], now)
    expect(evs.length).toBe(1)
    expect(evs[0].isDeceased).toBe(true)
    expect(evs[0].nextOccurrence.getFullYear()).toBe(2028)
    const card = computeNextDeathAnniversary(p, t, now)
    expect(card?.chosenLunarYear).toBe(2027)
  })
})

describe('GP-14 — Section D & G1: Completeness, duplicates, honorifics, i18n, print groups', () => {
  test('D1, D2, D3, D4: issue title, placeholder skip, relative gen, floor percent & null empty', () => {
    expect(getIssueGroupTitle('missing_second_parent')).toBe(
      'Chưa nối đủ cha / mẹ'
    )

    const v1 = makePerson('v1', 'Vô danh', { gender: 'other', generation: 13 })
    const v2 = makePerson('v2', 'Vô danh', { gender: 'other', generation: 13 })
    expect(groupPossibleDuplicates([v1, v2], [])).toHaveLength(0)

    const emptyReport = computeCompleteness([], [], { currentLunarYear: 2026 })
    expect(emptyReport.percent).toBeNull()

    const g11 = makePerson('g11', 'Cụ', {
      generation: 11,
      is_deceased: true,
      death_year: 1900,
      birth_year: 1830
    })
    const g13 = makePerson('g13', 'Cháu', {
      generation: 13,
      is_deceased: false,
      status_confirmed: false
    })
    const rep = computeCompleteness([g11, g13], [], { currentLunarYear: 2026 })
    expect(
      rep.issues.some(
        (i) => i.person.id === 'g13' && i.type === 'unconfirmed_life_status'
      )
    ).toBe(true)
  })

  test('D6 & D9: honorific "cụ" relative to generationStart=11 and i18n canChiHour', () => {
    const ancestor = makePerson('a', 'Ông Tổ', {
      gender: 'male',
      generation: 12
    })
    const wife = makePerson('w', 'Bà Tổ', {
      gender: 'female',
      generation: 12,
      is_in_law: true
    })
    const persons = [ancestor, wife]
    const rels = [makeRel('m', 'marriage', 'a', 'w')]
    const spousesOf = new Map<string, string[]>([
      ['a', ['w']],
      ['w', ['a']]
    ])
    const summary = formatFamilyRelationSummary(
      wife,
      new Map(),
      spousesOf,
      new Map(),
      rels,
      new Map(persons.map((p) => [p.id, p])),
      t,
      11
    )
    expect(summary).toContain('cụ Ông Tổ')
    expect(formatTimeWithCanChi('08:30')).toBe('08:30 · giờ Thìn')
  })

  test('G1: buildFamilyGroups distinguishes Đời đầu trong sách, Trưởng chi, and Chưa rõ cha mẹ trong sách', () => {
    const root = makePerson('r', 'Trưởng Chi', {
      gender: 'male',
      generation: 11
    })
    const child = makePerson('c', 'Con', { gender: 'male', generation: 12 })
    const orphan = makePerson('o', 'Người Khuyết Cha Mẹ', {
      gender: 'male',
      generation: 12
    })
    const persons = [root, child, orphan]
    const rels = [makeRel('r1', 'biological_child', 'r', 'c')]
    const book = buildLineageBook(persons, rels)

    const gen11Entries = book.generations.find(
      (ch) => ch.generation === 11
    )!.entries
    const groupsNoBranch = buildFamilyGroups(gen11Entries, book)
    expect(groupsNoBranch[0].key).toBe('__first_gen__')
    expect(groupsNoBranch[0].label).toBe('Đời đầu trong sách')

    const groupsWithBranch = buildFamilyGroups(gen11Entries, book, {
      branchRootId: 'r'
    })
    expect(groupsWithBranch[0].key).toBe('__branch_root__')
    expect(groupsWithBranch[0].label).toBe('Trưởng chi')

    const gen12Entries = book.generations.find(
      (ch) => ch.generation === 12
    )!.entries
    const groups12 = buildFamilyGroups(gen12Entries, book)
    expect(
      groups12.some(
        (g) =>
          g.key === '__unknown__' && g.label === 'Chưa rõ cha mẹ trong sách'
      )
    ).toBe(true)
  })
})
