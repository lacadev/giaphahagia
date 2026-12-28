import { describe, expect, test } from 'bun:test'

import { OUT_OF_WEDLOCK_NOTE, type Person } from '@/types'
import {
  buildChildRelationPayload,
  CO_PARENT_UNKNOWN,
  resolveCoParentRule,
  type CoParentSpouseInput
} from '@/utils/relationships/coParent'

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

const maleAnchor = mkPerson('a-male', 'Hà Văn Vũ', 'male')
const femaleAnchor = mkPerson('a-female', 'Hà Thị Lan', 'female')
const otherAnchor = mkPerson('a-other', 'Hà Thanh', 'other')

const wife1 = mkPerson('w1', 'Ngô Thị Hường', 'female', { is_in_law: true })
const wife2 = mkPerson('w2', 'Trần Thị Mai', 'female', { is_in_law: true })
const husband1 = mkPerson('h1', 'Lê Văn Minh', 'male', { is_in_law: true })
const outsider = mkPerson('out1', 'Phạm Thị Ngoài', 'female')

const spActive = (p: Person, note?: string | null): CoParentSpouseInput => ({
  person: p,
  note: note ?? null,
  status: 'active'
})
const spDivorced = (p: Person): CoParentSpouseInput => ({
  person: p,
  status: 'divorced'
})
const spWidowed = (p: Person): CoParentSpouseInput => ({
  person: p,
  status: 'widowed'
})

describe('H1: resolveCoParentRule — đủ 9 ô của bảng + tình huống đặc biệt', () => {
  // Ô (1,1): Con ruột × 0 vợ/chồng → none
  test('Con ruột + 0 vợ/chồng → mode none', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [],
      childKind: 'ruot'
    })
    expect(r.mode).toBe('none')
    expect(r.options).toEqual([])
    expect(r.defaultValue).toBe('')
    expect(r.error).toBeUndefined()
  })

  // Ô (1,2): Con ruột × 1 vợ đang chung sống → auto + dòng tự động + nút "Không phải con bà X"
  test('Con ruột + 1 vợ active → mode auto với autoBanner và nút Không phải con bà X', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'ruot'
    })
    expect(r.mode).toBe('auto')
    expect(r.defaultValue).toBe('w1')
    expect(r.autoBanner).toBe('Mẹ: bà Ngô Thị Hường (tự động)')
    expect(r.notThisSpouseLabel).toBe('Không phải con bà Ngô Thị Hường')
    expect(r.error).toBeUndefined()

    const payload = buildChildRelationPayload('ruot', r, r.defaultValue)
    expect(payload).toEqual({
      child_kind: 'ruot',
      type: 'biological_child',
      note: null,
      other_parent_id: 'w1',
      other_parent_unknown: false
    })
  })

  // Ô (1,2b): 1 vợ đã ly hôn hoặc goá → required (KHÔNG auto)
  test('Con ruột + 1 vợ đã ly hôn → mode required, chưa chọn thì báo lỗi', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spDivorced(wife1)],
      childKind: 'ruot',
      selectedValue: ''
    })
    expect(r.mode).toBe('required')
    expect(r.defaultValue).toBe('')
    expect(r.error).toBeDefined()
    expect(r.options.map((o) => o.value)).toEqual(['w1', CO_PARENT_UNKNOWN])

    const rChosen = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spDivorced(wife1)],
      childKind: 'ruot',
      selectedValue: 'w1'
    })
    expect(rChosen.error).toBeUndefined()
  })

  test('Con ruột + 1 vợ đã goá (chọn tay hoặc tự suy do vợ đã mất trong khi chồng còn sống) → mode required', () => {
    const rExplicit = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spWidowed(wife1)],
      childKind: 'ruot',
      selectedValue: ''
    })
    expect(rExplicit.mode).toBe('required')
    expect(rExplicit.error).toBeDefined()

    const deceasedWife = mkPerson('w-dead', 'Lê Thị Đã Mất', 'female', {
      is_deceased: true
    })
    const rInferred = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(deceasedWife)],
      childKind: 'ruot',
      selectedValue: ''
    })
    expect(rInferred.mode).toBe('required')
    expect(rInferred.error).toBeDefined()
  })

  // Ô (1,3): Con ruột × ≥2 vợ → required, vợ đang chung sống xếp đầu + "Chưa rõ con bà nào"
  test('Con ruột + ≥2 vợ (gồm vợ trước đã ly hôn và vợ sau active) → required, vợ active xếp đầu', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spDivorced(wife1), spActive(wife2)],
      childKind: 'ruot',
      selectedValue: ''
    })
    expect(r.mode).toBe('required')
    expect(r.defaultValue).toBe('')
    expect(r.error).toBe('Vui lòng chọn mẹ của người con.')
    // Vợ active (w2) xếp đầu, vợ trước (w1) xếp sau, cuối là Chưa rõ con bà nào
    expect(r.options.map((o) => o.value)).toEqual([
      'w2',
      'w1',
      CO_PARENT_UNKNOWN
    ])
    expect(r.options[2].label).toBe('Chưa rõ con bà nào')
  })

  // Ô (2,1): Con nuôi × 0 vợ → required ("Chỉ ông này nhận nuôi")
  test('Con nuôi + 0 vợ → required với "Chỉ ông này nhận nuôi"', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [],
      childKind: 'nuoi',
      selectedValue: ''
    })
    expect(r.mode).toBe('required')
    expect(r.error).toBeDefined()
    expect(r.options).toHaveLength(1)
    expect(r.options[0]).toMatchObject({
      value: CO_PARENT_UNKNOWN,
      label: 'Chỉ ông này nhận nuôi'
    })

    const ok = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [],
      childKind: 'nuoi',
      selectedValue: CO_PARENT_UNKNOWN
    })
    expect(ok.error).toBeUndefined()
    expect(buildChildRelationPayload('nuoi', ok, CO_PARENT_UNKNOWN)).toEqual({
      child_kind: 'nuoi',
      type: 'adopted_child',
      note: null,
      other_parent_id: null,
      other_parent_unknown: true
    })
  })

  // Ô (2,2): Con nuôi × 1 vợ → required ("Cả hai cùng nhận nuôi" hoặc "Chỉ ông này nhận nuôi")
  test('Con nuôi + 1 vợ → required gồm Cả hai cùng nhận nuôi và Chỉ ông này', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'nuoi',
      selectedValue: ''
    })
    expect(r.mode).toBe('required')
    expect(r.error).toBeDefined()
    expect(r.options.map((o) => o.value)).toEqual(['w1', CO_PARENT_UNKNOWN])
    expect(r.options[0].label).toContain('Cả hai cùng nhận nuôi')
    expect(r.options[1].label).toBe('Chỉ ông này nhận nuôi')

    const payload = buildChildRelationPayload('nuoi', r, 'w1')
    expect(payload).toEqual({
      child_kind: 'nuoi',
      type: 'adopted_child',
      note: null,
      other_parent_id: 'w1',
      other_parent_unknown: false
    })
  })

  // Ô (2,3): Con nuôi × ≥2 vợ → required
  test('Con nuôi + ≥2 vợ → required chọn vợ nào cùng nhận nuôi hoặc Chỉ ông này', () => {
    const r = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1), spActive(wife2)],
      childKind: 'nuoi',
      selectedValue: ''
    })
    expect(r.mode).toBe('required')
    expect(r.options.map((o) => o.value)).toEqual([
      'w1',
      'w2',
      CO_PARENT_UNKNOWN
    ])
  })

  // Ô (3,1 / 3,2 / 3,3): Con rơi × 0 / 1 / ≥2 vợ → required, KHÔNG đưa vợ chính thức vào gợi ý
  test('Con rơi (0, 1, ≥2 vợ) → required, loại vợ chính thức khỏi gợi ý, chặn nếu chọn vợ chính thức', () => {
    const allPersons = [maleAnchor, wife1, wife2, outsider]

    for (const spList of [
      [],
      [spActive(wife1)],
      [spActive(wife1), spActive(wife2)]
    ]) {
      const r = resolveCoParentRule({
        anchor: maleAnchor,
        spouses: spList,
        childKind: 'roi',
        selectedValue: '',
        allPersons
      })
      expect(r.mode).toBe('required')
      expect(r.error).toBeDefined()
      const optionIds = r.options.map((o) => o.value)
      expect(optionIds).toContain(CO_PARENT_UNKNOWN)
      expect(optionIds).toContain('out1')
      for (const sp of spList) {
        expect(optionIds).not.toContain(sp.person.id)
      }
    }

    // Chọn vợ chính thức cho con rơi → báo lỗi
    const errOfficial = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'roi',
      selectedValue: 'w1',
      allPersons
    })
    expect(errOfficial.error).toContain('vợ hoặc chồng chính thức')

    // Chọn người ngoài hoặc Chưa rõ → hợp lệ và gắn mã máy ngoai_gia_thu
    const okOutsider = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'roi',
      selectedValue: 'out1',
      allPersons
    })
    expect(okOutsider.error).toBeUndefined()
    expect(buildChildRelationPayload('roi', okOutsider, 'out1')).toEqual({
      child_kind: 'roi',
      type: 'biological_child',
      note: OUT_OF_WEDLOCK_NOTE,
      other_parent_id: 'out1',
      other_parent_unknown: false
    })
  })

  // Đổi giới người neo: nam → Mẹ, nữ → Cha, khác → Cha/mẹ còn lại
  test('nhãn đổi theo giới tính người neo (nam → Mẹ, nữ → Cha, khác → Cha/mẹ còn lại)', () => {
    const rFemale = resolveCoParentRule({
      anchor: femaleAnchor,
      spouses: [spActive(husband1)],
      childKind: 'ruot'
    })
    expect(rFemale.coParentRoleLabel).toBe('Cha')
    expect(rFemale.autoBanner).toBe('Cha: ông Lê Văn Minh (tự động)')
    expect(rFemale.notThisSpouseLabel).toBe('Không phải con ông Lê Văn Minh')

    const rFemale2 = resolveCoParentRule({
      anchor: femaleAnchor,
      spouses: [
        spDivorced(husband1),
        spActive(mkPerson('h2', 'Trần Văn Hai', 'male'))
      ],
      childKind: 'ruot',
      selectedValue: ''
    })
    expect(rFemale2.error).toBe('Vui lòng chọn cha của người con.')
    expect(rFemale2.options[2].label).toBe('Chưa rõ con ông nào')

    const rFemaleNuoi = resolveCoParentRule({
      anchor: femaleAnchor,
      spouses: [],
      childKind: 'nuoi'
    })
    expect(rFemaleNuoi.options[0].label).toBe('Chỉ bà này nhận nuôi')

    const rOther = resolveCoParentRule({
      anchor: otherAnchor,
      spouses: [],
      childKind: 'roi'
    })
    expect(rOther.coParentRoleLabel).toBe('Cha/mẹ còn lại')
    expect(rOther.options[0].label).toBe('Chưa rõ mẹ/cha')
  })

  // Luồng bấm "Không phải con bà X": đổi sang con rơi và loại bà X khỏi gợi ý
  test('luồng "Không phải con bà X" chuyển sang con rơi và loại vợ chính thức', () => {
    const step1 = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'ruot'
    })
    expect(step1.mode).toBe('auto')
    expect(step1.notThisSpouseLabel).toBe('Không phải con bà Ngô Thị Hường')

    const step2 = resolveCoParentRule({
      anchor: maleAnchor,
      spouses: [spActive(wife1)],
      childKind: 'roi',
      selectedValue: '',
      allPersons: [maleAnchor, wife1, outsider]
    })
    expect(step2.mode).toBe('required')
    expect(step2.options.map((o) => o.value)).not.toContain('w1')
    expect(step2.options.map((o) => o.value)).toContain(CO_PARENT_UNKNOWN)
    expect(step2.options.map((o) => o.value)).toContain('out1')
  })
})
