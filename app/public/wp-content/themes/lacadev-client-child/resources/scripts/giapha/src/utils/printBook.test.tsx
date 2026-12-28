import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import PrintBook from '@/components/lineage/print/PrintBook'

import {
  bookRef,
  buildLineageBook,
  toRoman,
  type BookRelationshipRow,
  type LineageBookPerson
} from './lineageBook'
import {
  buildChartForest,
  buildDeathCalendar,
  buildFamilyGroups,
  buildGraveList,
  buildNameIndex,
  DEFAULT_PRINT_SECTIONS,
  escapeCssString,
  type PrintTemplateId
} from './printBook'

const mkPerson = (
  over: Partial<LineageBookPerson> & Record<string, unknown> = {}
): LineageBookPerson =>
  ({
    id: 'p',
    full_name: 'Hà Văn Mẫu',
    gender: 'male',
    birth_year: null,
    birth_month: null,
    birth_day: null,
    birth_time: null,
    death_year: null,
    death_month: null,
    death_day: null,
    death_time: null,
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: false,
    is_in_law: false,
    birth_order: null,
    generation: null,
    other_names: null,
    note: null,
    burial_place: null,
    grave_area: null,
    grave_row: null,
    grave_number: null,
    ...over
  }) as LineageBookPerson

const mkRel = (
  type: string,
  a: string,
  b: string,
  extra: Partial<BookRelationshipRow> = {}
): BookRelationshipRow => ({
  id: `${type}-${a}-${b}`,
  type,
  person_a: a,
  person_b: b,
  ...extra
})

describe('toRoman & bookRef', () => {
  test('converts key integers to Roman numerals', () => {
    expect(toRoman(1)).toBe('I')
    expect(toRoman(4)).toBe('IV')
    expect(toRoman(9)).toBe('IX')
    expect(toRoman(11)).toBe('XI')
    expect(toRoman(14)).toBe('XIV')
    expect(toRoman(16)).toBe('XVI')
    expect(toRoman(40)).toBe('XL')
    expect(toRoman(99)).toBe('XCIX')
  })

  test('formats generation + ordinal and unknown generation', () => {
    expect(bookRef(12, 3)).toBe('XII.3')
    expect(bookRef(1, 1)).toBe('I.1')
    expect(bookRef(null, 3)).toBe('?.3')
  })
})

describe('childrenBySpouse', () => {
  test('1 wife: child without mother link is assigned to that sole wife', () => {
    const father = mkPerson({
      id: 'f',
      full_name: 'Hà Văn Cha',
      generation: 11
    })
    const wife = mkPerson({
      id: 'w',
      full_name: 'Lê Thị Mẹ',
      gender: 'female',
      is_in_law: true,
      generation: 11
    })
    const c1 = mkPerson({
      id: 'c1',
      full_name: 'Hà Văn Con',
      generation: 12,
      birth_order: 1
    })
    const book = buildLineageBook(
      [father, wife, c1],
      [mkRel('marriage', 'f', 'w'), mkRel('biological_child', 'f', 'c1')],
      { excludeInLawsAsEntries: true }
    )
    const entry = book.generations[0].entries[0]
    expect(entry.childrenBySpouse).toHaveLength(1)
    expect(entry.childrenBySpouse[0].spouse?.id).toBe('w')
    expect(entry.childrenBySpouse[0].children).toHaveLength(1)
    expect(entry.childrenBySpouse[0].children[0].person.id).toBe('c1')
    expect(entry.childrenBySpouse[0].children[0].ref).toBe('XII.1')
  })

  test('2 wives + adopted child + child with unknown mother', () => {
    const father = mkPerson({
      id: 'f',
      full_name: 'Hà Văn Thành',
      generation: 12
    })
    const w1 = mkPerson({
      id: 'w1',
      full_name: 'Phan Thị Bé',
      gender: 'female',
      is_in_law: true,
      birth_year: 1903,
      generation: 12
    })
    const w2 = mkPerson({
      id: 'w2',
      full_name: 'Lê Thị Sen',
      gender: 'female',
      is_in_law: true,
      birth_year: 1910,
      generation: 12
    })
    const c1 = mkPerson({
      id: 'c1',
      full_name: 'Hà Văn Đức',
      generation: 13,
      birth_order: 1
    })
    const c2 = mkPerson({
      id: 'c2',
      full_name: 'Hà Văn Nghĩa',
      generation: 13,
      birth_order: 2
    })
    const cAdopted = mkPerson({
      id: 'c3',
      full_name: 'Hà Văn Nuôi',
      generation: 13,
      birth_order: 3
    })
    const cUnknownMom = mkPerson({
      id: 'c4',
      full_name: 'Hà Văn Chưa Rõ',
      generation: 13,
      birth_order: 4
    })

    const book = buildLineageBook(
      [father, w1, w2, c1, c2, cAdopted, cUnknownMom],
      [
        mkRel('marriage', 'f', 'w1', { note: 'Vợ cả' }),
        mkRel('marriage', 'f', 'w2', { note: 'Vợ kế' }),
        mkRel('biological_child', 'f', 'c1'),
        mkRel('biological_child', 'w1', 'c1'),
        mkRel('biological_child', 'f', 'c2'),
        mkRel('biological_child', 'w2', 'c2'),
        mkRel('adopted_child', 'f', 'c3'),
        mkRel('adopted_child', 'w1', 'c3'),
        mkRel('biological_child', 'f', 'c4')
      ],
      { excludeInLawsAsEntries: true }
    )

    const entry = book.generations[0].entries[0]
    expect(entry.childrenBySpouse).toHaveLength(3)
    expect(entry.childrenBySpouse[0].spouse?.id).toBe('w1')
    expect(entry.childrenBySpouse[0].children.map((c) => c.person.id)).toEqual([
      'c1',
      'c3'
    ])
    expect(entry.childrenBySpouse[0].children[1].adopted).toBe(true)

    expect(entry.childrenBySpouse[1].spouse?.id).toBe('w2')
    expect(entry.childrenBySpouse[1].children.map((c) => c.person.id)).toEqual([
      'c2'
    ])

    expect(entry.childrenBySpouse[2].spouse).toBeNull()
    expect(entry.childrenBySpouse[2].roleLabel).toBe('Chưa rõ mẹ')
    expect(entry.childrenBySpouse[2].children.map((c) => c.person.id)).toEqual([
      'c4'
    ])
  })
})

describe('buildFamilyGroups', () => {
  test('groups generation by (father, mother), orders by father then spouse, puts unknown parents last', () => {
    const f1 = mkPerson({ id: 'f1', full_name: 'Hà Văn Tâm', generation: 12 })
    const m1 = mkPerson({
      id: 'm1',
      full_name: 'Nguyễn Thị Gái',
      gender: 'female',
      is_in_law: true,
      generation: 12
    })
    const f2 = mkPerson({ id: 'f2', full_name: 'Hà Văn Thành', generation: 12 })
    const w1 = mkPerson({
      id: 'w1',
      full_name: 'Phan Thị Bé',
      gender: 'female',
      is_in_law: true,
      birth_year: 1903,
      generation: 12
    })
    const w2 = mkPerson({
      id: 'w2',
      full_name: 'Lê Thị Sen',
      gender: 'female',
      is_in_law: true,
      birth_year: 1910,
      generation: 12
    })
    const c1 = mkPerson({ id: 'c1', full_name: 'Hà Văn Phúc', generation: 13 })
    const c2 = mkPerson({ id: 'c2', full_name: 'Hà Văn Đức', generation: 13 })
    const c3 = mkPerson({ id: 'c3', full_name: 'Hà Văn Nghĩa', generation: 13 })
    const orphan = mkPerson({
      id: 'c4',
      full_name: 'Hà Văn Lạc',
      generation: 13
    })

    const book = buildLineageBook(
      [f1, m1, f2, w1, w2, c1, c2, c3, orphan],
      [
        mkRel('marriage', 'f1', 'm1'),
        mkRel('marriage', 'f2', 'w1', { note: 'Vợ cả' }),
        mkRel('marriage', 'f2', 'w2', { note: 'Vợ kế' }),
        mkRel('biological_child', 'f1', 'c1'),
        mkRel('biological_child', 'f2', 'c2'),
        mkRel('biological_child', 'w1', 'c2'),
        mkRel('biological_child', 'f2', 'c3'),
        mkRel('biological_child', 'w2', 'c3')
      ],
      { excludeInLawsAsEntries: true }
    )

    const gen13 = book.generations.find((g) => g.generation === 13)!
    const groups = buildFamilyGroups(gen13.entries, book)
    expect(groups).toHaveLength(4)
    expect(groups[0].entries.map((e) => e.person.id)).toEqual(['c1'])
    expect(groups[0].label).toContain('Hà Văn Tâm')
    expect(groups[0].label).toContain('Nguyễn Thị Gái')

    expect(groups[1].entries.map((e) => e.person.id)).toEqual(['c2'])
    expect(groups[1].label).toContain('vợ cả Phan Thị Bé')

    expect(groups[2].entries.map((e) => e.person.id)).toEqual(['c3'])
    expect(groups[2].label).toContain('vợ kế Lê Thị Sen')

    expect(groups[3].key).toBe('__unknown__')
    expect(groups[3].label).toBe('Chưa rõ cha mẹ trong sách')
    expect(groups[3].entries.map((e) => e.person.id)).toEqual(['c4'])
  })
})

describe('buildDeathCalendar', () => {
  test('handles stored lunar, solar-derived, year-only excluded, day 30, leap month, living excluded, in-law note', () => {
    const pStored = mkPerson({
      id: 'p1',
      full_name: 'Hà Văn Giỗ Sẵn',
      generation: 11,
      is_deceased: true,
      death_lunar_month: 8,
      death_lunar_day: 6
    })
    const pSolar = mkPerson({
      id: 'p2',
      full_name: 'Hà Văn Đổi Dương',
      generation: 12,
      is_deceased: true,
      death_year: 2020,
      death_month: 1,
      death_day: 10
    })
    const pYearOnly = mkPerson({
      id: 'p3',
      full_name: 'Hà Văn Chỉ Năm',
      generation: 12,
      is_deceased: true,
      death_year: 1975
    })
    const pDay30 = mkPerson({
      id: 'p4',
      full_name: 'Hà Thị Ba Mươi',
      gender: 'female',
      generation: 12,
      is_deceased: true,
      death_lunar_month: 12,
      death_lunar_day: 30
    })
    // 5/4/2023 = 15/2 nhuận năm Quý Mão (2023)
    const pLeap = mkPerson({
      id: 'p5',
      full_name: 'Hà Văn Nhuận',
      generation: 12,
      is_deceased: true,
      death_year: 2023,
      death_month: 4,
      death_day: 5,
      death_lunar_year: 2023,
      death_lunar_month: 2,
      death_lunar_day: 15
    })
    const pLiving = mkPerson({
      id: 'p6',
      full_name: 'Hà Văn Sống',
      generation: 13,
      is_deceased: false,
      death_lunar_month: 3,
      death_lunar_day: 10
    })
    const wInLaw = mkPerson({
      id: 'w1',
      full_name: 'Nguyễn Thị Dâu',
      gender: 'female',
      is_in_law: true,
      generation: 11,
      is_deceased: true,
      death_lunar_month: 11,
      death_lunar_day: 22
    })

    const book = buildLineageBook(
      [pStored, pSolar, pYearOnly, pDay30, pLeap, pLiving, wInLaw],
      [mkRel('marriage', 'p1', 'w1')],
      { excludeInLawsAsEntries: true }
    )
    const allEntries = book.generations.flatMap((g) => g.entries)
    const cal = buildDeathCalendar(allEntries)

    expect(cal.months).toHaveLength(12)
    expect(cal.hasDay30).toBe(true)
    expect(cal.hasLeapMonth).toBe(true)

    const allIds = cal.months.flatMap((m) => m.items.map((i) => i.personId))
    expect(allIds).toContain('p1')
    expect(allIds).toContain('p2')
    expect(allIds).toContain('p4')
    expect(allIds).toContain('p5')
    expect(allIds).toContain('w1')
    expect(allIds).not.toContain('p3') // chỉ có năm → không vào
    expect(allIds).not.toContain('p6') // người sống → không vào

    const leapItem = cal.months[1].items.find((i) => i.personId === 'p5')
    expect(leapItem?.leap).toBe(true)
    expect(leapItem?.day).toBe(15)

    const inLawItem = cal.months[10].items.find((i) => i.personId === 'w1')
    expect(inLawItem?.ref).toBe('XI.1')
    expect(inLawItem?.note).toBe('vợ ông XI.1')
  })
})

describe('buildGraveList', () => {
  test('sorts A·2·10 after A·2·9 naturally, groups burial_place-only in Nơi khác, returns [] when empty', () => {
    const p10 = mkPerson({
      id: 'g10',
      full_name: 'Hà Văn Mười',
      generation: 12,
      is_deceased: true,
      grave_area: 'A',
      grave_row: '2',
      grave_number: '10'
    })
    const p9 = mkPerson({
      id: 'g9',
      full_name: 'Hà Văn Chín',
      generation: 12,
      is_deceased: true,
      grave_area: 'A',
      grave_row: '2',
      grave_number: '9'
    })
    const pOther = mkPerson({
      id: 'gOther',
      full_name: 'Hà Văn Xa',
      generation: 12,
      is_deceased: true,
      burial_place: 'Nghĩa trang liệt sĩ huyện'
    })
    const pNone = mkPerson({
      id: 'gNone',
      full_name: 'Hà Văn Trống',
      generation: 12,
      is_deceased: true
    })

    const book = buildLineageBook([p10, p9, pOther, pNone], [], {
      excludeInLawsAsEntries: true
    })
    const groups = buildGraveList(book.generations[0].entries)
    expect(groups).toHaveLength(2)
    expect(groups[0].area).toBe('Khu A')
    expect(groups[0].items.map((i) => i.locationCode)).toEqual([
      'A · 2 · 9',
      'A · 2 · 10'
    ])
    expect(groups[1].isOther).toBe(true)
    expect(groups[1].area).toBe('Nơi khác')
    expect(groups[1].items.map((i) => i.personId)).toEqual(['gOther'])

    const emptyBook = buildLineageBook([pNone], [], {
      excludeInLawsAsEntries: true
    })
    expect(buildGraveList(emptyBook.generations[0].entries)).toEqual([])
  })
})

describe('buildNameIndex', () => {
  test('sorts by Vietnamese given name (last token), keeps Đ distinct from D, includes in-law hint', () => {
    const pDuc = mkPerson({ id: '1', full_name: 'Hà Văn Đức', generation: 12 })
    const pDung = mkPerson({
      id: '2',
      full_name: 'Hà Văn Dũng',
      generation: 12
    })
    const pAn = mkPerson({ id: '3', full_name: 'Hà Thị Ánh', generation: 12 })
    const wGai = mkPerson({
      id: '4',
      full_name: 'Nguyễn Thị Gái',
      gender: 'female',
      is_in_law: true,
      generation: 12
    })

    const book = buildLineageBook(
      [pDuc, pDung, pAn, wGai],
      [mkRel('marriage', '1', '4')],
      { excludeInLawsAsEntries: true }
    )
    const groups = buildNameIndex(book.generations[0].entries)
    expect(groups.map((g) => g.letter)).toEqual(['A', 'D', 'Đ', 'G'])

    const dGroup = groups.find((g) => g.letter === 'D')!
    const ddGroup = groups.find((g) => g.letter === 'Đ')!
    expect(dGroup.items[0].givenName).toBe('Dũng')
    expect(ddGroup.items[0].givenName).toBe('Đức')

    const gGroup = groups.find((g) => g.letter === 'G')!
    expect(gGroup.items[0].spouseHint).toBe(
      `vợ ${book.generations[0].entries.find((e) => e.person.id === '1')!.ref}`
    )
  })
})

describe('buildChartForest', () => {
  test('excludes in-laws and sets motherHint only when father has >= 2 spouses', () => {
    const root = mkPerson({ id: 'r', full_name: 'Hà Văn Tổ', generation: 11 })
    const wRoot = mkPerson({
      id: 'wr',
      full_name: 'Lê Thị Tổ',
      gender: 'female',
      is_in_law: true,
      generation: 11
    })
    const son = mkPerson({ id: 's', full_name: 'Hà Văn HaiVợ', generation: 12 })
    const w1 = mkPerson({
      id: 'w1',
      full_name: 'Phan Thị Bé',
      gender: 'female',
      is_in_law: true,
      birth_year: 1903,
      generation: 12
    })
    const w2 = mkPerson({
      id: 'w2',
      full_name: 'Lê Thị Sen',
      gender: 'female',
      is_in_law: true,
      birth_year: 1910,
      generation: 12
    })
    const gc1 = mkPerson({
      id: 'gc1',
      full_name: 'Hà Văn Cháu 1',
      generation: 13
    })
    const gc2 = mkPerson({
      id: 'gc2',
      full_name: 'Hà Văn Cháu 2',
      generation: 13
    })

    const book = buildLineageBook(
      [root, wRoot, son, w1, w2, gc1, gc2],
      [
        mkRel('marriage', 'r', 'wr'),
        mkRel('biological_child', 'r', 's'),
        mkRel('biological_child', 'wr', 's'),
        mkRel('marriage', 's', 'w1', { note: 'Vợ cả' }),
        mkRel('marriage', 's', 'w2', { note: 'Vợ kế' }),
        mkRel('biological_child', 's', 'gc1'),
        mkRel('biological_child', 'w1', 'gc1'),
        mkRel('biological_child', 's', 'gc2'),
        mkRel('biological_child', 'w2', 'gc2')
      ],
      { excludeInLawsAsEntries: true }
    )

    const forest = buildChartForest(book)
    expect(forest).toHaveLength(1)
    expect(forest[0].id).toBe('r')
    expect(forest[0].children).toHaveLength(1)
    // Root chỉ có 1 vợ → son không có motherHint
    expect(forest[0].children[0].motherHint).toBeNull()
    // Son có 2 vợ → các con có motherHint
    expect(forest[0].children[0].children.map((c) => c.motherHint)).toEqual([
      'con bà Phan Thị Bé',
      'con bà Lê Thị Sen'
    ])
  })
})

describe('escapeCssString', () => {
  test('escapes backslashes, quotes and newlines safely', () => {
    expect(escapeCssString('Họ "Hà" \\ Phả\nKý')).toBe(
      'Họ \\"Hà\\" \\\\ Phả Ký'
    )
  })
})

describe('PrintBook privacy across all 6 templates (A–F)', () => {
  const SECRET_PHONE = '0912345678-SECRET-PHONE'
  const SECRET_JOB = 'Bác sĩ tim mạch SECRET-JOB'
  const SECRET_RESIDENCE = '99 Đường Bí Mật, Phường 7, TP.HCM'
  const SECRET_EMAIL = 'secret.member@example.invalid'
  const SECRET_ADDRESS = 'Địa chỉ riêng tư tuyệt đối 888'

  const persons = [
    mkPerson({
      id: 'p1',
      full_name: 'Hà Văn Tổ',
      generation: 11,
      birth_year: 1920,
      death_year: 1990,
      death_lunar_month: 8,
      death_lunar_day: 6,
      is_deceased: true,
      burial_place: 'Nghĩa trang họ Hà',
      grave_area: 'A',
      grave_row: '1',
      grave_number: '1'
    }),
    mkPerson({
      id: 'p2',
      full_name: 'Hà Văn Sống',
      generation: 12,
      birth_year: 1965,
      birth_month: 5,
      birth_day: 12,
      birth_time: '04:30',
      birth_order: 1,
      is_deceased: false,
      phone_number: SECRET_PHONE,
      occupation: SECRET_JOB,
      current_residence: SECRET_RESIDENCE,
      email: SECRET_EMAIL,
      address: SECRET_ADDRESS
    }),
    mkPerson({
      id: 'w2',
      full_name: 'Trần Thị Vợ',
      gender: 'female',
      is_in_law: true,
      generation: 12,
      birth_year: 1968,
      is_deceased: false,
      phone_number: '0987654321-WIFE-PHONE',
      occupation: 'Kế toán WIFE-JOB',
      current_residence: 'Nơi ở vợ WIFE-RESIDENCE'
    })
  ]

  const rels = [
    mkRel('biological_child', 'p1', 'p2'),
    mkRel('marriage', 'p2', 'w2')
  ]

  const book = buildLineageBook(persons, rels, { excludeInLawsAsEntries: true })
  const templates: PrintTemplateId[] = ['a', 'b', 'c', 'd', 'e', 'f']

  for (const tpl of templates) {
    test(`template ${tpl.toUpperCase()} never leaks private fields`, () => {
      const html = renderToStaticMarkup(
        <PrintBook
          book={book}
          template={tpl}
          colorMode='mau'
          options={DEFAULT_PRINT_SECTIONS}
          introduction='Lời nói đầu thử nghiệm.'
          origin='Làng An Hòa'
          today={new Date(2026, 5, 1)}
        />
      )
      expect(html).toContain('Hà Văn Sống')
      expect(html).not.toContain(SECRET_PHONE)
      expect(html).not.toContain(SECRET_JOB)
      expect(html).not.toContain(SECRET_RESIDENCE)
      expect(html).not.toContain(SECRET_EMAIL)
      expect(html).not.toContain(SECRET_ADDRESS)
      expect(html).not.toContain('0987654321-WIFE-PHONE')
      expect(html).not.toContain('WIFE-JOB')
      expect(html).not.toContain('WIFE-RESIDENCE')
    })
  }
})
