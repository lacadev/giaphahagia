import { describe, expect, test } from 'bun:test'

import { OUT_OF_WEDLOCK_NOTE, type Person, type Relationship } from '@/types'
import { computeCompleteness } from '@/utils/completeness'
import {
  computeEvents,
  getExcludedDivorcedInLawIds
} from '@/utils/eventHelpers'
import { computeKinship } from '@/utils/kinship/resolve'
import { buildLineageBook } from '@/utils/lineageBook'
import { buildDeathCalendar } from '@/utils/printBook'
import {
  effectiveMarriageStatus,
  formatMarriageStatusBadge,
  noteMentionsDivorce,
  noteSuggestsDivorce,
  spouseRoleLabel,
  stripDivorceFromNote
} from '@/utils/spouseLabel'
import { compareSpouses } from '@/utils/treeHelpers'

const mkPerson = (
  id: string,
  full_name: string,
  gender: Person['gender'],
  over: Partial<Person> = {}
): Person => ({
  id,
  full_name,
  gender,
  birth_year: null,
  birth_month: null,
  birth_day: null,
  death_year: null,
  death_month: null,
  death_day: null,
  avatar_url: null,
  note: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  death_lunar_year: null,
  death_lunar_month: null,
  death_lunar_day: null,
  is_deceased: false,
  is_in_law: false,
  birth_order: null,
  generation: 1,
  other_names: null,
  ...over
})

const mkRel = (
  id: string,
  type: Relationship['type'],
  person_a: string,
  person_b: string,
  over: Partial<Relationship> = {}
): Relationship => ({
  id,
  type,
  person_a,
  person_b,
  note: null,
  status: type === 'marriage' ? 'active' : null,
  ended_year: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...over
})

describe('H0: nhãn vợ trước / vợ sau và tình trạng hôn nhân', () => {
  test('1 vợ đã ly hôn hoặc former → "Vợ trước"; chồng tương tự "Chồng trước"', () => {
    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0,
        status: 'divorced',
        hasDivorcedSpouse: true
      })
    ).toBe('Vợ trước')

    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0,
        status: 'former',
        hasDivorcedSpouse: true
      })
    ).toBe('Vợ trước')

    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'male',
        spouseCount: 1,
        orderIndex: 0,
        status: 'former',
        hasDivorcedSpouse: true
      })
    ).toBe('Chồng trước')
  })

  test('có vợ đã ly hôn và vợ sau → "Vợ trước" / "Vợ sau" (KHÔNG gọi "Vợ cả / Vợ kế")', () => {
    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 0,
        status: 'divorced',
        hasDivorcedSpouse: true
      })
    ).toBe('Vợ trước')

    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 1,
        status: 'active',
        hasDivorcedSpouse: true
      })
    ).toBe('Vợ sau')
  })

  test('2 vợ cùng active (không ly hôn) → giữ "Vợ cả" / "Vợ kế"', () => {
    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 0,
        status: 'active',
        hasDivorcedSpouse: false
      })
    ).toBe('Vợ cả')

    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 1,
        status: 'active',
        hasDivorcedSpouse: false
      })
    ).toBe('Vợ kế')
  })

  test('ghi chú thứ bậc nhập tay luôn thắng', () => {
    expect(
      spouseRoleLabel({
        note: 'Vợ hai',
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 0,
        status: 'divorced',
        hasDivorcedSpouse: true
      })
    ).toBe('Vợ hai')
  })

  test('khách không thấy chữ "Đã ly hôn" và năm ly hôn; thành viên thấy đủ', () => {
    expect(formatMarriageStatusBadge('divorced', 2015, true)).toBeNull()
    expect(formatMarriageStatusBadge('former', 2015, true)).toBeNull()
    expect(formatMarriageStatusBadge('divorced', 2015, false)).toBe(
      'Đã ly hôn (2015)'
    )
    expect(formatMarriageStatusBadge('divorced', null, false)).toBe('Đã ly hôn')
    expect(formatMarriageStatusBadge('widowed', 2020, false)).toBe('Goá (2020)')
  })

  test('widowed tự suy ra khi vợ/chồng đã mất và người neo còn sống', () => {
    expect(effectiveMarriageStatus('active', true, false)).toBe('widowed')
    expect(effectiveMarriageStatus('active', true, true)).toBe('active')
    expect(effectiveMarriageStatus('widowed', false, false)).toBe('widowed')
    expect(effectiveMarriageStatus('divorced', false, false)).toBe('divorced')
  })
})

describe('H0: sắp xếp compareSpouses', () => {
  test('khi không có thứ bậc, người đã ly hôn đứng trước người đang chung sống', () => {
    const list = [
      {
        id: 'active',
        person: { birth_year: 1970 },
        note: null,
        status: 'active' as const,
        createdAt: '2026-01-01T00:00:00Z',
        relId: 'r1'
      },
      {
        id: 'divorced',
        person: { birth_year: 1980 },
        note: null,
        status: 'divorced' as const,
        createdAt: '2026-01-02T00:00:00Z',
        relId: 'r2'
      }
    ]
    list.sort(compareSpouses)
    expect(list.map((x) => x.id)).toEqual(['divorced', 'active'])
  })

  test('ghi chú thứ bậc vẫn đứng trước quy tắc ly hôn', () => {
    const list = [
      {
        id: 'r2',
        person: { birth_year: 1975 },
        note: 'Vợ hai',
        status: 'divorced' as const,
        createdAt: '2026-01-01T00:00:00Z',
        relId: 'r2'
      },
      {
        id: 'r1',
        person: { birth_year: 1972 },
        note: 'Vợ cả',
        status: 'active' as const,
        createdAt: '2026-01-02T00:00:00Z',
        relId: 'r1'
      }
    ]
    list.sort(compareSpouses)
    expect(list.map((x) => x.id)).toEqual(['r1', 'r2'])
  })
})

describe('H0: xưng hô Dì / Dượng và anh chị em cùng cha khác mẹ', () => {
  test('con gọi vợ sau của cha là "Dì", chiều ngược lại là "Con"', () => {
    const father = mkPerson('f', 'Hà Văn Nam', 'male', { birth_year: 1965 })
    const mom1 = mkPerson('m1', 'Nguyễn Thị Lan', 'female', {
      birth_year: 1968,
      is_in_law: true
    })
    const mom2 = mkPerson('m2', 'Trần Thị Hoa', 'female', {
      birth_year: 1975,
      is_in_law: true
    })
    const child1 = mkPerson('c1', 'Hà Minh Tuấn', 'male', {
      birth_year: 1990,
      birth_order: 1
    })
    const child2 = mkPerson('c2', 'Hà Minh Tú', 'male', {
      birth_year: 1998,
      birth_order: 2
    })

    const persons = [father, mom1, mom2, child1, child2]
    const rels = [
      mkRel('rm1', 'marriage', 'f', 'm1', { status: 'divorced' }),
      mkRel('rm2', 'marriage', 'f', 'm2', { status: 'active' }),
      mkRel('rc1f', 'biological_child', 'f', 'c1'),
      mkRel('rc1m', 'biological_child', 'm1', 'c1'),
      mkRel('rc2f', 'biological_child', 'f', 'c2'),
      mkRel('rc2m', 'biological_child', 'm2', 'c2')
    ]

    const c1ToMom2 = computeKinship(child1, mom2, persons, rels)
    expect(c1ToMom2?.aCallsB).toBe('Dì')
    expect(c1ToMom2?.bCallsA).toBe('Con')

    const mom2ToC1 = computeKinship(mom2, child1, persons, rels)
    expect(mom2ToC1?.aCallsB).toBe('Con')
    expect(mom2ToC1?.bCallsA).toBe('Dì')

    // Anh chị em cùng cha khác mẹ giữ thứ tự miền Trung (Hai / Ba)
    const c2ToC1 = computeKinship(child2, child1, persons, rels)
    expect(c2ToC1?.aCallsB).toBe('Anh Hai')
    expect(c2ToC1?.bCallsA).toBe('Em')
  })

  test('con gọi chồng sau của mẹ là "Dượng", chiều ngược lại là "Con"', () => {
    const mother = mkPerson('m', 'Hà Thị Mai', 'female', { birth_year: 1970 })
    const dad1 = mkPerson('d1', 'Lê Văn Ba', 'male', {
      birth_year: 1968,
      is_in_law: true
    })
    const dad2 = mkPerson('d2', 'Phạm Văn Tư', 'male', {
      birth_year: 1972,
      is_in_law: true
    })
    const child = mkPerson('c', 'Lê Minh Khôi', 'male', { birth_year: 1995 })

    const persons = [mother, dad1, dad2, child]
    const rels = [
      mkRel('rm1', 'marriage', 'm', 'd1', { status: 'divorced' }),
      mkRel('rm2', 'marriage', 'm', 'd2', { status: 'active' }),
      mkRel('rcm', 'biological_child', 'm', 'c'),
      mkRel('rcd', 'biological_child', 'd1', 'c')
    ]

    const childToDad2 = computeKinship(child, dad2, persons, rels)
    expect(childToDad2?.aCallsB).toBe('Dượng')
    expect(childToDad2?.bCallsA).toBe('Con')
  })
})

describe('H0 + H4: lịch giỗ, bản in và kiểm tra dữ liệu', () => {
  test('vợ/chồng đã ly hôn (dâu/rể) không vào lịch giỗ chung khi mặc định tắt', () => {
    const husb = mkPerson('h', 'Hà Văn A', 'male', { generation: 1 })
    const exWife = mkPerson('w1', 'Nguyễn Thị Cũ', 'female', {
      is_in_law: true,
      is_deceased: true,
      death_lunar_day: 15,
      death_lunar_month: 6,
      death_lunar_year: 2020
    })
    const rels = [mkRel('r1', 'marriage', 'h', 'w1', { status: 'divorced' })]
    const excluded = getExcludedDivorcedInLawIds([husb, exWife], rels)
    expect(excluded.has('w1')).toBe(true)

    const evtsOff = computeEvents([husb, exWife], [], new Date(2026, 0, 1), {
      excludedDeathPersonIds: excluded
    })
    expect(
      evtsOff.some((e) => e.personId === 'w1' && e.type === 'death_anniversary')
    ).toBe(false)

    const evtsOn = computeEvents([husb, exWife], [], new Date(2026, 0, 1))
    expect(
      evtsOn.some((e) => e.personId === 'w1' && e.type === 'death_anniversary')
    ).toBe(true)
  })

  test('bản in không in chữ "ly hôn", ghi "Vợ trước", và tách nhóm con ngoài giá thú', () => {
    const father = mkPerson('f', 'Hà Văn Nam', 'male', { generation: 1 })
    const exWife = mkPerson('w1', 'Lê Thị Cũ', 'female', {
      is_in_law: true,
      is_deceased: true,
      death_lunar_day: 10,
      death_lunar_month: 5
    })
    const curWife = mkPerson('w2', 'Trần Thị Mới', 'female', {
      is_in_law: true
    })
    const roiChild = mkPerson('c_roi', 'Hà Văn Ngoài', 'male', {
      generation: 2
    })
    const rels = [
      mkRel('m1', 'marriage', 'f', 'w1', {
        status: 'divorced',
        note: 'Đã ly hôn 2010'
      }),
      mkRel('m2', 'marriage', 'f', 'w2', { status: 'active' }),
      mkRel('rc', 'biological_child', 'f', 'c_roi', {
        note: OUT_OF_WEDLOCK_NOTE
      })
    ]

    const book = buildLineageBook([father, exWife, curWife, roiChild], rels, {
      excludeInLawsAsEntries: true
    })
    const fEntry = book.generations[0].entries[0]
    expect(fEntry.spouses[0].roleLabel).toBe('Vợ trước')
    expect(fEntry.spouses[1].roleLabel).toBe('Vợ sau')
    expect(fEntry.spouses.some((s) => /ly hôn/i.test(s.roleLabel))).toBe(false)

    // Nhóm con ngoài giá thú xếp riêng
    const roiGroup = fEntry.childrenBySpouse.find((g) => g.outOfWedlock)
    expect(roiGroup).toBeDefined()
    expect(roiGroup?.roleLabel).toBe('Con ngoài giá thú, chưa rõ mẹ')
    expect(roiGroup?.children[0].outOfWedlock).toBe(true)

    // Lịch giỗ bản in mặc định loại vợ đã ly hôn
    const cal = buildDeathCalendar(book.generations.flatMap((g) => g.entries))
    const allCalIds = cal.months.flatMap((m) => m.items.map((i) => i.personId))
    expect(allCalIds).not.toContain('w1')
  })

  test('completeness: phát hiện ghi chú ly hôn, tách nhóm nối 1 vợ (H5), và đổi câu cho con nuôi/con rơi (H4)', () => {
    expect(noteSuggestsDivorce('Đã ly hôn năm 2012')).toBe(true)
    expect(noteSuggestsDivorce('Vợ trước')).toBe(true)
    expect(noteSuggestsDivorce('Vợ cả')).toBe(false)

    const dad1 = mkPerson('d1', 'Hà Văn Một', 'male', { generation: 1 })
    const wife1 = mkPerson('w1', 'Ngô Thị Hường', 'female', {
      is_in_law: true,
      generation: 1
    })
    const childSingle = mkPerson('c1', 'Hà Duy An', 'male', { generation: 2 })
    const childRoi = mkPerson('c2', 'Hà Duy Rơi', 'male', { generation: 2 })

    const dad2 = mkPerson('d2', 'Hà Văn Hai', 'male', { generation: 1 })
    const wife2 = mkPerson('w2', 'Phạm Thị Cũ', 'female', {
      is_in_law: true,
      generation: 1
    })

    const report = computeCompleteness(
      [dad1, wife1, childSingle, childRoi, dad2, wife2],
      [
        mkRel('m1', 'marriage', 'd1', 'w1', { status: 'active' }),
        mkRel('rc1', 'biological_child', 'd1', 'c1'),
        mkRel('rc2', 'biological_child', 'd1', 'c2', {
          note: OUT_OF_WEDLOCK_NOTE
        }),
        mkRel('m2', 'marriage', 'd2', 'w2', {
          status: 'active',
          note: 'Đã ly hôn'
        })
      ]
    )

    // H5: Hà Duy An vào nhóm missing_single_spouse_parent
    expect(
      report.issuesByType.missing_single_spouse_parent.map((i) => i.person.id)
    ).toEqual(['c1'])
    // H4: Con rơi chưa rõ mẹ vẫn ở missing_second_parent nhưng câu là "Chưa rõ mẹ" (không ghi "con bà nào")
    expect(
      report.issuesByType.missing_second_parent.map((i) => i.person.id)
    ).toEqual(['c2'])
    expect(report.issuesByType.missing_second_parent[0].description).toBe(
      'Chưa rõ mẹ'
    )
    // H0: Ghi chú "Đã ly hôn" chưa đổi status vào divorce_note_marriage
    expect(report.issuesByType.divorce_note_marriage.length).toBe(1)
    expect(report.issuesByType.divorce_note_marriage[0].marriageRelId).toBe(
      'm2'
    )
  })
})

describe('F1: noteMentionsDivorce & stripDivorceFromNote', () => {
  test('nhận diện đúng các biến thể ly hôn / ly dị (không phân biệt hoa thường)', () => {
    expect(noteMentionsDivorce('Đã ly hôn')).toBe(true)
    expect(noteMentionsDivorce('Ly dị năm 2015')).toBe(true)
    expect(noteMentionsDivorce('li hôn')).toBe(true)
    expect(noteMentionsDivorce('Vợ cả, đã LI DỊ')).toBe(true)
    expect(noteMentionsDivorce('Vợ cả')).toBe(false)
    expect(noteMentionsDivorce('Vợ trước')).toBe(false)
    expect(noteMentionsDivorce('Chồng trước')).toBe(false)
    expect(noteMentionsDivorce(null)).toBe(false)
    expect(noteMentionsDivorce('')).toBe(false)
  })

  test('bóc chữ ly hôn khi chuyển trạng thái: trả null nếu chỉ có ly hôn, giữ thứ bậc nếu còn', () => {
    expect(stripDivorceFromNote('Đã ly hôn')).toBeNull()
    expect(stripDivorceFromNote('Ly dị năm 2015')).toBeNull()
    expect(stripDivorceFromNote('li hôn 2018')).toBeNull()
    expect(stripDivorceFromNote('Vợ cả, đã ly hôn')).toBe('Vợ cả')
    expect(stripDivorceFromNote('Vợ cả (đã ly hôn 2015)')).toBe('Vợ cả')
    expect(stripDivorceFromNote('Đã ly hôn - Vợ hai')).toBe('Vợ hai')
    expect(stripDivorceFromNote('Vợ hai; ly dị năm 2010')).toBe('Vợ hai')
    expect(stripDivorceFromNote('Vợ trước')).toBe('Vợ trước')
    expect(stripDivorceFromNote('Vợ cả')).toBe('Vợ cả')
    expect(stripDivorceFromNote(null)).toBeNull()
    expect(stripDivorceFromNote('   ')).toBeNull()
  })
})
