import { describe, expect, test } from 'bun:test'

import {
  formatBirthOrderHint,
  formatHouseholdRankLabel,
  householdRankName,
  splitRankSuffix
} from './householdRank'
import { computeKinship } from './resolve'
import type { PersonNode, RelEdge } from './types'

function person(
  id: string,
  gender: PersonNode['gender'],
  extra: Partial<PersonNode> = {}
): PersonNode {
  return {
    id,
    full_name: id,
    gender,
    birth_year: null,
    birth_order: null,
    generation: null,
    is_in_law: false,
    ...extra
  }
}

const child = (parent: string, kid: string): RelEdge => ({
  type: 'biological_child',
  person_a: parent,
  person_b: kid
})
const marriage = (a: string, b: string): RelEdge => ({
  type: 'marriage',
  person_a: a,
  person_b: b
})

describe('householdRankName & formatHouseholdRankLabel', () => {
  test('maps birth_order 1..19 to Central Vietnamese rank names', () => {
    expect(householdRankName(1)).toBe('Hai')
    expect(householdRankName(2)).toBe('Ba')
    expect(householdRankName(3)).toBe('Bốn')
    expect(householdRankName(4)).toBe('Năm')
    expect(householdRankName(9)).toBe('Mười')
    expect(householdRankName(10)).toBe('Mười Một')
    expect(householdRankName(11)).toBe('Mười Hai')
    expect(householdRankName(14)).toBe('Mười Lăm')
    expect(householdRankName(19)).toBe('Hai Mươi')
  })

  test('returns null for missing, <= 0, non-integer, or > 19', () => {
    expect(householdRankName(null)).toBeNull()
    expect(householdRankName(undefined)).toBeNull()
    expect(householdRankName(0)).toBeNull()
    expect(householdRankName(-1)).toBeNull()
    expect(householdRankName(2.5)).toBeNull()
    expect(householdRankName(20)).toBeNull()
  })

  test('formats household rank display labels and form hints', () => {
    expect(formatHouseholdRankLabel(1)).toBe('Thứ Hai (con đầu)')
    expect(formatHouseholdRankLabel(2)).toBe('Thứ Ba')
    expect(formatHouseholdRankLabel(3)).toBe('Thứ Bốn')
    expect(formatHouseholdRankLabel(20)).toBe('Con thứ 20')
    expect(formatHouseholdRankLabel(null)).toBeNull()

    expect(formatBirthOrderHint(1)).toBe('→ gọi là Hai (con đầu)')
    expect(formatBirthOrderHint(2)).toBe('→ gọi là Ba')
    expect(formatBirthOrderHint(3)).toBe('→ gọi là Bốn')
    expect(formatBirthOrderHint('')).toBeNull()
    expect(formatBirthOrderHint(20)).toBe('→ con thứ 20')
  })

  test('splitRankSuffix matches compound ranks before shorter ones', () => {
    expect(splitRankSuffix('Chú Mười Hai')).toEqual({
      base: 'Chú',
      rank: 'Mười Hai'
    })
    expect(splitRankSuffix('Bác Hai')).toEqual({ base: 'Bác', rank: 'Hai' })
    expect(splitRankSuffix('Bác/Chú')).toEqual({ base: 'Bác/Chú', rank: null })
  })
})

describe('Central Vietnamese kinship — A/B/C family & spouses (GP-10 G)', () => {
  const gp = person('gp', 'male')
  // A (1 - Hai), B (2 - Ba), C (3 - Bốn), D (4 - Năm, female)
  const aMale = person('A', 'male', { birth_order: 1 })
  const bMale = person('B', 'male', { birth_order: 2 })
  const cMale = person('C', 'male', { birth_order: 3 })
  const dFemale = person('D', 'female', { birth_order: 4 })
  // Vợ/chồng của A, B, C, D
  const voA = person('voA', 'female', { is_in_law: true })
  const voB = person('voB', 'female', { is_in_law: true })
  const voC = person('voC', 'female', { is_in_law: true })
  const chongD = person('chongD', 'male', { is_in_law: true })
  // Con của từng người
  const conA = person('conA', 'male')
  const conB = person('conB', 'male')
  const conC = person('conC', 'male')
  const conD = person('conD', 'male')

  // Chị cả nữ để kiểm chồng của Bác gái = Bác Hai (trai)
  const chiHai = person('chiHai', 'female', { birth_order: 1 })
  const chongChiHai = person('chongChiHai', 'male', { is_in_law: true })
  const emTrai = person('emTrai', 'male', { birth_order: 2 })
  const conEmTrai = person('conEmTrai', 'male')

  const people = [
    gp,
    aMale,
    bMale,
    cMale,
    dFemale,
    voA,
    voB,
    voC,
    chongD,
    conA,
    conB,
    conC,
    conD
  ]
  const rels: RelEdge[] = [
    child('gp', 'A'),
    child('gp', 'B'),
    child('gp', 'C'),
    child('gp', 'D'),
    marriage('A', 'voA'),
    marriage('B', 'voB'),
    marriage('C', 'voC'),
    marriage('D', 'chongD'),
    child('A', 'conA'),
    child('B', 'conB'),
    child('C', 'conC'),
    child('D', 'conD')
  ]

  const kin = (x: PersonNode, y: PersonNode) =>
    computeKinship(x, y, people, rels)!

  test('paternal side: A/B/C/D examples', () => {
    expect(kin(conA, bMale).aCallsB).toBe('Chú Ba')
    expect(kin(conA, cMale).aCallsB).toBe('Chú Bốn')
    expect(kin(conA, dFemale).aCallsB).toBe('Cô Năm')
    expect(kin(conA, bMale).bCallsA).toBe('Cháu')

    expect(kin(conB, aMale).aCallsB).toBe('Bác Hai')
    expect(kin(conB, cMale).aCallsB).toBe('Chú Bốn')
    expect(kin(conB, dFemale).aCallsB).toBe('Cô Năm')

    expect(kin(conC, aMale).aCallsB).toBe('Bác Hai')
    expect(kin(conC, bMale).aCallsB).toBe('Bác Ba')
    expect(kin(conC, dFemale).aCallsB).toBe('Cô Năm')
  })

  test('maternal side: Cậu/Dì + rank regardless of older/younger', () => {
    expect(kin(conD, aMale).aCallsB).toBe('Cậu Hai')
    expect(kin(conD, bMale).aCallsB).toBe('Cậu Ba')
    expect(kin(conD, cMale).aCallsB).toBe('Cậu Bốn')

    // Dì lớn hơn mẹ (chị của mẹ) vẫn gọi Dì Hai, không gọi Bác
    const gM = person('gM', 'male')
    const diHai = person('diHai', 'female', { birth_order: 1 })
    const me = person('me', 'female', { birth_order: 2 })
    const diBon = person('diBon', 'female', { birth_order: 3 })
    const chongDiHai = person('chongDiHai', 'male', { is_in_law: true })
    const conMe = person('conMe', 'male')
    const mPeople = [gM, diHai, me, diBon, chongDiHai, conMe]
    const mRels = [
      child('gM', 'diHai'),
      child('gM', 'me'),
      child('gM', 'diBon'),
      marriage('diHai', 'chongDiHai'),
      child('me', 'conMe')
    ]
    expect(computeKinship(conMe, diHai, mPeople, mRels)!.aCallsB).toBe('Dì Hai')
    expect(computeKinship(conMe, diBon, mPeople, mRels)!.aCallsB).toBe('Dì Bốn')
    expect(computeKinship(conMe, chongDiHai, mPeople, mRels)!.aCallsB).toBe(
      'Dượng Hai'
    )
  })

  test('spouses of uncles/aunts inherit the blood relative rank', () => {
    // Vợ Chú Ba → Thím Ba
    expect(kin(conA, voB).aCallsB).toBe('Thím Ba')
    // Chồng Cô Năm → Dượng Năm
    expect(kin(conA, chongD).aCallsB).toBe('Dượng Năm')
    // Vợ Cậu Ba → Mợ Ba
    expect(kin(conD, voB).aCallsB).toBe('Mợ Ba')
    // Vợ Bác Hai → Bác Hai (gái)
    expect(kin(conB, voA).aCallsB).toBe('Bác Hai (gái)')

    // Chồng Bác Hai (bác gái) → Bác Hai (trai)
    const g2 = person('g2', 'male')
    const p2 = [g2, chiHai, chongChiHai, emTrai, conEmTrai]
    const r2 = [
      child('g2', 'chiHai'),
      child('g2', 'emTrai'),
      marriage('chiHai', 'chongChiHai'),
      child('emTrai', 'conEmTrai')
    ]
    expect(computeKinship(conEmTrai, chiHai, p2, r2)!.aCallsB).toBe('Bác Hai')
    expect(computeKinship(conEmTrai, chongChiHai, p2, r2)!.aCallsB).toBe(
      'Bác Hai (trai)'
    )
  })

  test('siblings: Anh Hai / Chị Ba / Em', () => {
    expect(kin(bMale, aMale).aCallsB).toBe('Anh Hai')
    expect(kin(aMale, bMale).aCallsB).toBe('Em')
    expect(kin(cMale, bMale).aCallsB).toBe('Anh Ba')
    expect(kin(dFemale, cMale).aCallsB).toBe('Anh Bốn')
  })

  test('real Hà family checks: con Hà Văn Cầm → Hà Văn Thăng (Bác Hai); con Hà Văn Thăng → Hà Văn Siêu (Chú Ba)', () => {
    const hanh = person('hanh', 'male', { full_name: 'Hà Văn Hanh' })
    const thang = person('thang', 'male', {
      full_name: 'Hà Văn Thăng',
      birth_order: 1
    })
    const sieu = person('sieu', 'male', {
      full_name: 'Hà Văn Siêu',
      birth_order: 2
    })
    const cam = person('cam', 'male', {
      full_name: 'Hà Văn Cầm',
      birth_order: 3
    })
    const hoi = person('hoi', 'male', {
      full_name: 'Hà Văn Hợi',
      birth_order: 5
    })
    const conCam = person('tho', 'male', {
      full_name: 'Hà Văn Thơ',
      birth_order: 1
    })
    const conThang = person('conThang', 'male', {
      full_name: 'Con ông Thăng',
      birth_order: 1
    })
    const list = [hanh, thang, sieu, cam, hoi, conCam, conThang]
    const links = [
      child('hanh', 'thang'),
      child('hanh', 'sieu'),
      child('hanh', 'cam'),
      child('hanh', 'hoi'),
      child('cam', 'tho'),
      child('thang', 'conThang')
    ]

    expect(computeKinship(conCam, thang, list, links)!.aCallsB).toBe('Bác Hai')
    expect(computeKinship(conThang, sieu, list, links)!.aCallsB).toBe('Chú Ba')
    expect(computeKinship(hoi, thang, list, links)!.aCallsB).toBe('Anh Hai')
  })
})
