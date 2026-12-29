import { __, sprintf } from '@wordpress/i18n'

import { Gender, MarriageStatus, OUT_OF_WEDLOCK_NOTE } from '@/types'

import { compareBirth } from './compareBirth'
import {
  formatHouseholdRankLabel,
  isOnlyChildPerson
} from './kinship/householdRank'
import { solarToLunar } from './lunarCalendar'
import {
  isDivorcedOrFormer,
  noteSuggestsDivorce,
  spouseRoleLabel
} from './spouseLabel'
import { compareSpouses } from './treeHelpers'

/**
 * "Phả ký": the whole tree as a printable book, grouped by generation
 * (Dashboard → Lineage → Family book). Everything here is pure: the page in
 * `app/dashboard/lineage/book` loads the rows and renders what these helpers
 * return.
 */

/**
 * The person columns the book reads (see BOOK_PERSON_COLUMNS).
 * TUYỆT ĐỐI không thêm các trường riêng tư (phone_number, occupation,
 * current_residence, email, address) vào kiểu này.
 */
export interface LineageBookPerson {
  id: string
  full_name: string
  gender: Gender
  birth_year: number | null
  birth_month: number | null
  birth_day: number | null
  birth_time?: string | null
  death_year: number | null
  death_month: number | null
  death_day: number | null
  death_time?: string | null
  death_lunar_year: number | null
  death_lunar_month: number | null
  death_lunar_day: number | null
  is_deceased: boolean
  is_in_law: boolean
  birth_order: number | null
  generation: number | null
  other_names: string | null
  note: string | null
  /** Missing on databases not upgraded yet. */
  burial_place?: string | null
  grave_area?: string | null
  grave_row?: string | null
  grave_number?: string | null
}

export interface BookRelationshipRow {
  id: string
  type: string
  person_a: string
  person_b: string
  note?: string | null
  status?: MarriageStatus | null
  ended_year?: number | null
  created_at?: string | null
}

export type ParentLabel = 'father' | 'mother' | 'parent'
export type SpouseLabel = 'wife' | 'husband' | 'spouse'

export interface BookChildRef {
  person: LineageBookPerson
  ref: string | null
  adopted: boolean
  outOfWedlock?: boolean
}

export interface BookSpouseChildrenGroup {
  spouse: LineageBookPerson | null
  roleLabel: string
  children: BookChildRef[]
  /** Nhóm con ngoài giá thú (xếp riêng theo H4). */
  outOfWedlock?: boolean
}

export interface BookEntry {
  person: LineageBookPerson
  /** 1-based position inside its own section. */
  ordinal: number
  /** Số mục dạng "XII.3" hoặc "?.3" khi chưa rõ đời. */
  ref: string
  /** Nhãn thứ bậc con trong nhà ("Thứ Hai (con đầu)", "Thứ Ba"…), null nếu không có. */
  orderLabel: string | null
  parents: Array<{ person: LineageBookPerson; label: ParentLabel }>
  spouses: Array<{
    person: LineageBookPerson
    label: SpouseLabel
    roleLabel: string
    inLaw: boolean
    status?: MarriageStatus | null
  }>
  children: Array<{
    person: LineageBookPerson
    adopted: boolean
    outOfWedlock?: boolean
  }>
  /** Danh sách vợ/chồng (kèm nhóm không rõ cha/mẹ còn lại nếu có) và các con theo từng nhóm. */
  childrenBySpouse: BookSpouseChildrenGroup[]
  deathLunar: {
    day: number
    month: number
    year: number | null
    leap: boolean
  } | null
  /** "An táng tại …": only for a deceased member with a burial place. */
  burialPlace: string | null
}

export interface BookGeneration {
  generation: number
  entries: BookEntry[]
}

export interface LineageBook {
  generations: BookGeneration[]
  /** Members without a generation: the section at the end of the book. */
  unknown: BookEntry[]
  /** Most common first name token, or null when there is no clear one. */
  surname: string | null
}

export interface BuildLineageBookOptions {
  /**
   * Khi bật (dùng cho bản in sách), dâu/rể có vợ/chồng trong họ sẽ không tạo
   * mục đánh số riêng mà hiển thị trong mục của người phối ngẫu.
   */
  excludeInLawsAsEntries?: boolean
}

const ROMAN_PAIRS: ReadonlyArray<readonly [number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
]

/** Đổi số nguyên dương sang chữ số La Mã (1 → "I", 12 → "XII", 99 → "XCIX"). */
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n <= 0) return String(n)
  let rem = n
  let out = ''
  for (const [val, sym] of ROMAN_PAIRS) {
    while (rem >= val) {
      out += sym
      rem -= val
    }
  }
  return out
}

/** Số mục trong sách gia phả: "XII.3", hoặc "?.3" nếu chưa rõ đời. */
export function bookRef(generation: number | null, ordinal: number): string {
  if (generation != null && Number.isInteger(generation) && generation >= 1) {
    return `${toRoman(generation)}.${ordinal}`
  }
  return `?.${ordinal}`
}

/**
 * Lọc chỉ giữ các trường được phép của LineageBookPerson để đảm bảo không
 * mang theo thông tin riêng tư (SĐT, nghề nghiệp, nơi ở, email) vào sách in.
 */
export function pickBookPerson(person: LineageBookPerson): LineageBookPerson {
  return {
    id: person.id,
    full_name: person.full_name,
    gender: person.gender,
    birth_year: person.birth_year ?? null,
    birth_month: person.birth_month ?? null,
    birth_day: person.birth_day ?? null,
    birth_time: person.birth_time ?? null,
    death_year: person.death_year ?? null,
    death_month: person.death_month ?? null,
    death_day: person.death_day ?? null,
    death_time: person.death_time ?? null,
    death_lunar_year: person.death_lunar_year ?? null,
    death_lunar_month: person.death_lunar_month ?? null,
    death_lunar_day: person.death_lunar_day ?? null,
    is_deceased: Boolean(person.is_deceased),
    is_in_law: Boolean(person.is_in_law),
    birth_order: person.birth_order ?? null,
    generation: person.generation ?? null,
    other_names: person.other_names ?? null,
    note: person.note ?? null,
    burial_place: person.burial_place ?? null,
    grave_area: person.grave_area ?? null,
    grave_row: person.grave_row ?? null,
    grave_number: person.grave_number ?? null
  }
}

const parentLabel = (gender: Gender): ParentLabel =>
  gender === 'male' ? 'father' : gender === 'female' ? 'mother' : 'parent'

const spouseLabel = (gender: Gender): SpouseLabel =>
  gender === 'female' ? 'wife' : gender === 'male' ? 'husband' : 'spouse'

/** Siblings: birth order first, then birth date, then the name, then the id. */
const byBirth = compareBirth

/**
 * Whether the stored lunar death date is in a leap month: read off the solar
 * date, and only when both give the same lunar day and month (the database
 * does not store the flag).
 */
export function isStoredLunarLeap(
  person: Pick<
    LineageBookPerson,
    | 'death_year'
    | 'death_month'
    | 'death_day'
    | 'death_lunar_month'
    | 'death_lunar_day'
  >
): boolean {
  if (!person.death_year || !person.death_month || !person.death_day)
    return false
  const solar = solarToLunar(
    person.death_year,
    person.death_month,
    person.death_day
  )
  return (
    solar?.leap === true &&
    solar.month === person.death_lunar_month &&
    solar.day === person.death_lunar_day
  )
}

/**
 * The lunar death date shown in the book: the stored death_lunar_* wins;
 * otherwise it is derived from a complete solar death date (year, month and
 * day). A year alone gives null, so no day is made up. The leap flag is derived
 * from the solar date and only kept when its lunar day and month match the
 * stored ones (the database does not store it), like the events list.
 */
export function deathLunarDate(
  person: LineageBookPerson
): BookEntry['deathLunar'] {
  if (!person.is_deceased) return null
  const solar =
    person.death_year && person.death_month && person.death_day
      ? solarToLunar(person.death_year, person.death_month, person.death_day)
      : null
  if (person.death_lunar_month != null && person.death_lunar_day != null) {
    return {
      day: person.death_lunar_day,
      month: person.death_lunar_month,
      year: person.death_lunar_year,
      leap: isStoredLunarLeap(person)
    }
  }
  if (solar) return { ...solar, leap: solar.leap === true }
  return null
}

/** The burial place shown in the book, trimmed; null for the living. */
export function burialPlaceOf(person: LineageBookPerson): string | null {
  if (!person.is_deceased) return null
  return person.burial_place?.trim() || null
}

/**
 * The most common first token of the blood members' names (in-laws skipped,
 * NFC-normalised), used as the book title. A tie goes to the surname of the
 * earliest generation; a single bearer or an unresolved tie gives null (the
 * page falls back to a plain title).
 */
export function mostCommonSurname(persons: LineageBookPerson[]): string | null {
  const counts = new Map<string, number>()
  const surnameOf = (person: LineageBookPerson) =>
    person.full_name.normalize('NFC').trim().split(/\s+/)[0] || null
  const blood = persons.filter((person) => !person.is_in_law)
  for (const person of blood) {
    const first = surnameOf(person)
    if (!first) continue
    counts.set(first, (counts.get(first) ?? 0) + 1)
  }
  let bestCount = 0
  for (const count of counts.values()) bestCount = Math.max(bestCount, count)
  if (bestCount < 2) return null
  const leaders = [...counts].filter(([, c]) => c === bestCount).map(([n]) => n)
  if (leaders.length === 1) return leaders[0]
  // Tie: the surnames in the earliest generation that has any of them win;
  // still tied (or no generation known) → the first by name.
  let candidates = leaders
  const ranked = blood
    .filter((person) => person.generation != null)
    .sort((a, b) => (a.generation as number) - (b.generation as number))
  for (const person of ranked) {
    const first = surnameOf(person)
    if (first && leaders.includes(first)) {
      const sameGen = ranked.filter((p) => p.generation === person.generation)
      candidates = leaders.filter((n) =>
        sameGen.some((p) => surnameOf(p) === n)
      )
      break
    }
  }
  return [...candidates].sort((a, b) => a.localeCompare(b, 'vi'))[0]
}

function unknownCoParentLabel(gender: Gender): string {
  if (gender === 'male') return __('Chưa rõ mẹ', 'laca')
  if (gender === 'female') return __('Chưa rõ cha', 'laca')
  return __('Chưa rõ cha/mẹ còn lại', 'laca')
}

function outOfWedlockUnknownLabel(gender: Gender): string {
  if (gender === 'male') return __('Con ngoài giá thú, chưa rõ mẹ', 'laca')
  if (gender === 'female') return __('Con ngoài giá thú, chưa rõ cha', 'laca')
  return __('Con ngoài giá thú, chưa rõ cha/mẹ', 'laca')
}

function outOfWedlockWithCoParentLabel(coParent: LineageBookPerson): string {
  if (coParent.gender === 'female') {
    return sprintf(
      /* translators: %s: họ tên người mẹ */
      __('Con với bà %s', 'laca'),
      coParent.full_name
    )
  }
  if (coParent.gender === 'male') {
    return sprintf(
      /* translators: %s: họ tên người cha */
      __('Con với ông %s', 'laca'),
      coParent.full_name
    )
  }
  return sprintf(
    /* translators: %s: họ tên người cha/mẹ còn lại */
    __('Con với %s', 'laca'),
    coParent.full_name
  )
}

/**
 * Bản in để ở nhà thờ họ (công khai): KHÔNG in chữ "ly hôn" / "ly dị".
 * Nếu ghi chú hôn nhân nhập tay có chữ ly hôn/ly dị thì đổi về "Vợ trước"/"Chồng trước".
 */
function sanitizePublicBookSpouseNote(
  note: string | null | undefined,
  status: MarriageStatus | null | undefined
): { note: string | null; status: MarriageStatus | null | undefined } {
  if (note && noteSuggestsDivorce(note)) {
    return { note: null, status: 'former' }
  }
  return { note: note ?? null, status }
}

/**
 * Groups the members into generations ordered by their parents, then builds
 * each member's entry (parents, spouses, children in birth order). Members
 * without a generation go into `unknown`. Members of one generation come
 * after their parents' order in the previous generation; members with no
 * parent in the tree come last, by birth date then name.
 */
export function buildLineageBook(
  rawPersons: LineageBookPerson[],
  relationships: BookRelationshipRow[],
  options: BuildLineageBookOptions = {}
): LineageBook {
  const persons = rawPersons.map(pickBookPerson)
  const byId = new Map(persons.map((p) => [p.id, p]))
  const parentRows = new Map<
    string,
    Array<{ id: string; adopted: boolean; outOfWedlock: boolean }>
  >()
  const childRows = new Map<
    string,
    Array<{ id: string; adopted: boolean; outOfWedlock: boolean }>
  >()
  const spouseRows = new Map<
    string,
    Array<{
      id: string
      note?: string | null
      status?: MarriageStatus | null
      createdAt: string
      relId: string
    }>
  >()
  for (const r of relationships) {
    if (r.type === 'biological_child' || r.type === 'adopted_child') {
      const adopted = r.type === 'adopted_child'
      const outOfWedlock =
        !adopted && (r.note?.trim() ?? '') === OUT_OF_WEDLOCK_NOTE
      const list = parentRows.get(r.person_b) ?? []
      list.push({ id: r.person_a, adopted, outOfWedlock })
      parentRows.set(r.person_b, list)
      const kids = childRows.get(r.person_a) ?? []
      kids.push({ id: r.person_b, adopted, outOfWedlock })
      childRows.set(r.person_a, kids)
    } else if (r.type === 'marriage') {
      const sanitized = sanitizePublicBookSpouseNote(r.note, r.status)
      for (const [a, b] of [
        [r.person_a, r.person_b],
        [r.person_b, r.person_a]
      ]) {
        const list = spouseRows.get(a) ?? []
        if (!list.some((row) => row.id === b))
          list.push({
            id: b,
            note: sanitized.note,
            status: sanitized.status ?? 'active',
            createdAt: r.created_at ?? '',
            relId: r.id
          })
        spouseRows.set(a, list)
      }
    }
  }

  const hasBloodSpouse = (id: string): boolean =>
    (spouseRows.get(id) ?? []).some((row) => {
      const sp = byId.get(row.id)
      return Boolean(sp && !sp.is_in_law)
    })

  const entryPersons = options.excludeInLawsAsEntries
    ? persons.filter((p) => !p.is_in_law || !hasBloodSpouse(p.id))
    : persons

  const withGeneration = entryPersons.filter((p) => p.generation != null)
  const generationsNumbers = [
    ...new Set(withGeneration.map((p) => p.generation as number))
  ].sort((a, b) => a - b)

  const orderedByGen: Array<{
    generation: number
    members: LineageBookPerson[]
  }> = []
  const previousOrder = new Map<string, number>()
  const refById = new Map<string, string>()

  for (const generation of generationsNumbers) {
    const members = withGeneration.filter((p) => p.generation === generation)
    const ordered = members
      .map((person) => {
        const parents = (parentRows.get(person.id) ?? [])
          .map((row) => byId.get(row.id))
          .filter((p): p is LineageBookPerson => Boolean(p))
        const orders = parents
          .map((p) => previousOrder.get(p.id))
          .filter((n): n is number => n != null)
        return {
          person,
          parentOrder: orders.length ? Math.min(...orders) : Infinity
        }
      })
      .sort(
        (a, b) => a.parentOrder - b.parentOrder || byBirth(a.person, b.person)
      )
      .map((x) => x.person)
    ordered.forEach((person, i) => {
      previousOrder.set(person.id, i)
      refById.set(person.id, bookRef(generation, i + 1))
    })
    orderedByGen.push({ generation, members: ordered })
  }

  const orderedUnknown = entryPersons
    .filter((p) => p.generation == null)
    .sort(byBirth)
  orderedUnknown.forEach((person, i) => {
    refById.set(person.id, bookRef(null, i + 1))
  })

  const entryFor = (person: LineageBookPerson, ordinal: number): BookEntry => {
    const spouses = (() => {
      const sorted = (spouseRows.get(person.id) ?? [])
        .map((row) => ({ ...row, person: byId.get(row.id) }))
        .filter((x): x is typeof x & { person: LineageBookPerson } =>
          Boolean(x.person)
        )
        .sort(compareSpouses)
      const hasDivorcedSpouse = sorted.some((row) =>
        isDivorcedOrFormer(row.status)
      )
      return sorted.map(({ person: p, note, status }, idx) => ({
        person: p,
        label: spouseLabel(p.gender),
        roleLabel: spouseRoleLabel({
          note,
          spouseGender: p.gender,
          spouseCount: sorted.length,
          orderIndex: idx,
          status,
          hasDivorcedSpouse
        }),
        inLaw: p.is_in_law,
        status: status ?? 'active'
      }))
    })()

    const children = (childRows.get(person.id) ?? [])
      .map((row) => ({ row, child: byId.get(row.id) }))
      .filter(
        (
          x
        ): x is {
          row: { id: string; adopted: boolean; outOfWedlock: boolean }
          child: LineageBookPerson
        } => Boolean(x.child)
      )
      .sort((a, b) => byBirth(a.child, b.child))
      .map((x) => ({
        person: x.child,
        adopted: x.row.adopted,
        outOfWedlock: x.row.outOfWedlock
      }))

    const groupsBySpouseId = new Map<string, BookSpouseChildrenGroup>()
    const orderedGroups: BookSpouseChildrenGroup[] = []
    for (const sp of spouses) {
      const grp: BookSpouseChildrenGroup = {
        spouse: sp.person,
        roleLabel: sp.roleLabel,
        children: []
      }
      groupsBySpouseId.set(sp.person.id, grp)
      orderedGroups.push(grp)
    }

    const extraCoParentGroups = new Map<string, BookSpouseChildrenGroup>()
    const outOfWedlockGroups = new Map<string, BookSpouseChildrenGroup>()
    const outOfWedlockUnknownGroup: BookSpouseChildrenGroup = {
      spouse: null,
      roleLabel: outOfWedlockUnknownLabel(person.gender),
      children: [],
      outOfWedlock: true
    }
    const unknownGroup: BookSpouseChildrenGroup = {
      spouse: null,
      roleLabel: unknownCoParentLabel(person.gender),
      children: []
    }

    for (const childItem of children) {
      const childRef: BookChildRef = {
        person: childItem.person,
        ref: refById.get(childItem.person.id) ?? null,
        adopted: childItem.adopted,
        outOfWedlock: childItem.outOfWedlock
      }
      const otherParents = (parentRows.get(childItem.person.id) ?? [])
        .map((row) => byId.get(row.id))
        .filter((p): p is LineageBookPerson => Boolean(p && p.id !== person.id))

      if (childItem.outOfWedlock) {
        if (otherParents.length > 0) {
          const coParent = otherParents[0]
          let grp = outOfWedlockGroups.get(coParent.id)
          if (!grp) {
            grp = {
              spouse: coParent,
              roleLabel: outOfWedlockWithCoParentLabel(coParent),
              children: [],
              outOfWedlock: true
            }
            outOfWedlockGroups.set(coParent.id, grp)
          }
          grp.children.push(childRef)
        } else {
          outOfWedlockUnknownGroup.children.push(childRef)
        }
        continue
      }

      const matchedSpouse = otherParents.find((p) => groupsBySpouseId.has(p.id))
      if (matchedSpouse) {
        groupsBySpouseId.get(matchedSpouse.id)!.children.push(childRef)
      } else if (otherParents.length > 0) {
        const coParent = otherParents[0]
        let grp = extraCoParentGroups.get(coParent.id)
        if (!grp) {
          grp = {
            spouse: coParent,
            roleLabel: spouseRoleLabel({
              spouseGender: coParent.gender,
              spouseCount: 1,
              orderIndex: 0
            }),
            children: []
          }
          extraCoParentGroups.set(coParent.id, grp)
        }
        grp.children.push(childRef)
      } else if (
        spouses.length === 1 &&
        !isDivorcedOrFormer(spouses[0].status)
      ) {
        // Khi người này chỉ có đúng 1 vợ/chồng (không phải đã ly hôn) thì con không ghi
        // cha/mẹ còn lại được gán vào vợ/chồng duy nhất đó (khớp logic GP-12/14).
        groupsBySpouseId.get(spouses[0].person.id)!.children.push(childRef)
      } else {
        unknownGroup.children.push(childRef)
      }
    }

    const childrenBySpouse: BookSpouseChildrenGroup[] = [
      ...orderedGroups,
      ...extraCoParentGroups.values(),
      ...outOfWedlockGroups.values()
    ]
    if (outOfWedlockUnknownGroup.children.length > 0) {
      childrenBySpouse.push(outOfWedlockUnknownGroup)
    }
    if (unknownGroup.children.length > 0) {
      childrenBySpouse.push(unknownGroup)
    }
    for (const grp of childrenBySpouse) {
      grp.children.sort((a, b) => byBirth(a.person, b.person))
    }

    return {
      person,
      ordinal,
      ref: refById.get(person.id) ?? bookRef(person.generation, ordinal),
      orderLabel: formatHouseholdRankLabel(person.birth_order, {
        isOnlyChild: isOnlyChildPerson(person.id, relationships)
      }),
      parents: (parentRows.get(person.id) ?? [])
        .map((row) => byId.get(row.id))
        .filter((p): p is LineageBookPerson => Boolean(p))
        .sort(
          (a, b) =>
            (a.gender === 'male' ? 0 : a.gender === 'female' ? 1 : 2) -
              (b.gender === 'male' ? 0 : b.gender === 'female' ? 1 : 2) ||
            a.id.localeCompare(b.id)
        )
        .map((p) => ({ person: p, label: parentLabel(p.gender) })),
      spouses,
      children,
      childrenBySpouse,
      deathLunar: deathLunarDate(person),
      burialPlace: burialPlaceOf(person)
    }
  }

  const generations: BookGeneration[] = orderedByGen.map(
    ({ generation, members }) => ({
      generation,
      entries: members.map((person, i) => entryFor(person, i + 1))
    })
  )

  const unknown = orderedUnknown.map((person, i) => entryFor(person, i + 1))

  return {
    generations,
    unknown,
    surname: mostCommonSurname(persons)
  }
}

/** "1890", "15/3" or "15/3/1890" — null when even the year is missing. */
export function formatSolarDate(
  year: number | null,
  month: number | null,
  day: number | null
): string | null {
  if (year == null) return null
  if (month == null || day == null) return `${year}`
  return `${day}/${month}/${year}`
}

/**
 * Columns the book page reads from `persons`: the whole row, so that a
 * database without the burial_place column yet still prints the book.
 */
export const BOOK_PERSON_COLUMNS = '*'
