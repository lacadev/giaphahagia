import { __, sprintf } from '@wordpress/i18n'

import type { Gender } from '@/types'

import { formatTimeWithCanChi } from './canChiHour'
import { vnToday } from './dateHelpers'
import {
  burialPlaceOf,
  deathLunarDate,
  formatSolarDate,
  toRoman,
  type BookEntry,
  type LineageBook,
  type LineageBookPerson
} from './lineageBook'
import { lunarYearName, solarToLunar } from './lunarCalendar'
import { isDivorcedOrFormer } from './spouseLabel'

export type PrintTemplateId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f'
export type PrintColorMode = 'mau' | 'den'

export interface PrintSectionOptions {
  cover: boolean
  preface: boolean
  chart: boolean
  deathCalendar: boolean
  graves: boolean
  nameIndex: boolean
}

export const DEFAULT_PRINT_SECTIONS: PrintSectionOptions = {
  cover: true,
  preface: true,
  chart: true,
  deathCalendar: true,
  graves: true,
  nameIndex: true
}

export interface ChartNode {
  id: string
  ref: string
  name: string
  generation: number | null
  deceased: boolean
  motherHint: string | null
  children: ChartNode[]
}

export interface FamilyGroup {
  key: string
  father: LineageBookPerson | null
  fatherRef: string | null
  mother: LineageBookPerson | null
  motherRef: string | null
  spouseRoleLabel: string | null
  hasMultipleSpouses: boolean
  label: string
  entries: BookEntry[]
}

export interface DeathCalendarItem {
  personId: string
  day: number
  month: number
  leap: boolean
  name: string
  ref: string
  note: string | null
  isInLaw: boolean
}

export interface DeathCalendarMonth {
  month: number
  label: string
  items: DeathCalendarItem[]
}

export interface DeathCalendar {
  months: DeathCalendarMonth[]
  hasDay30: boolean
  hasLeapMonth: boolean
}

export interface GraveItem {
  personId: string
  locationCode: string
  area: string | null
  row: string | null
  number: string | null
  name: string
  ref: string
  note: string
}

export interface GraveGroup {
  area: string
  isOther: boolean
  items: GraveItem[]
}

export interface NameIndexItem {
  personId: string
  givenName: string
  fullName: string
  ref: string
  spouseHint: string | null
}

export interface NameIndexGroup {
  letter: string
  items: NameIndexItem[]
}

export interface CoverMeta {
  minGeneration: number | null
  maxGeneration: number | null
  generationRangeLabel: string | null
  compileYearLabel: string
  branchLabel: string | null
}

function allBookEntries(book: LineageBook): BookEntry[] {
  return [...book.generations.flatMap((g) => g.entries), ...book.unknown]
}

function honorificOf(gender: Gender): string {
  if (gender === 'male') return __('ông', 'laca')
  if (gender === 'female') return __('bà', 'laca')
  return ''
}

function formatSpouseRefNote(
  roleLabel: string,
  primaryGender: Gender,
  primaryRef: string
): string {
  const roleLower = roleLabel.toLowerCase()
  const honorific = honorificOf(primaryGender)
  if (honorific) {
    return sprintf(
      /* translators: 1: vai vợ/chồng (vợ, vợ cả, vợ kế, chồng), 2: ông/bà, 3: số mục (vd XII.3) */
      __('%1$s %2$s %3$s', 'laca'),
      roleLower,
      honorific,
      primaryRef
    )
  }
  /* translators: 1: vai vợ/chồng, 2: số mục */
  return sprintf(__('%1$s %2$s', 'laca'), roleLower, primaryRef)
}

function formatSpouseIndexHint(roleLabel: string, primaryRef: string): string {
  /* translators: 1: vai vợ/chồng (vợ, vợ cả, chồng), 2: số mục (vd XII.3) */
  return sprintf(__('%1$s %2$s', 'laca'), roleLabel.toLowerCase(), primaryRef)
}

/**
 * Xây dựng rừng cây phả đồ chỉ gồm người trong họ (không gồm dâu/rể).
 * Gốc là người đời nhỏ nhất không có cha mẹ trong phạm vi sách.
 * `motherHint` ("con bà X") chỉ có khi người cha/mẹ gốc có từ 2 vợ/chồng trở lên.
 */
export function buildChartForest(book: LineageBook): ChartNode[] {
  const bloodEntries = allBookEntries(book).filter((e) => !e.person.is_in_law)
  if (bloodEntries.length === 0) return []

  const byId = new Map(bloodEntries.map((e) => [e.person.id, e]))

  const roots = bloodEntries.filter(
    (entry) => !entry.parents.some((p) => byId.has(p.person.id))
  )

  const visited = new Set<string>()

  const buildNode = (
    entry: BookEntry,
    motherHint: string | null
  ): ChartNode => {
    visited.add(entry.person.id)
    const hasMultiSpouses = entry.spouses.length >= 2

    const spouseByChildId = new Map<string, LineageBookPerson | null>()
    if (hasMultiSpouses) {
      for (const grp of entry.childrenBySpouse) {
        for (const c of grp.children) {
          spouseByChildId.set(c.person.id, grp.spouse)
        }
      }
    }

    const childNodes: ChartNode[] = []
    for (const child of entry.children) {
      const childEntry = byId.get(child.person.id)
      if (!childEntry || visited.has(childEntry.person.id)) continue
      let hint: string | null = null
      if (hasMultiSpouses) {
        const sp = spouseByChildId.get(childEntry.person.id) ?? null
        if (sp) {
          if (sp.gender === 'female') {
            /* translators: %s: họ tên người mẹ */
            hint = sprintf(__('con bà %s', 'laca'), sp.full_name)
          } else if (sp.gender === 'male') {
            /* translators: %s: họ tên người cha */
            hint = sprintf(__('con ông %s', 'laca'), sp.full_name)
          } else {
            /* translators: %s: họ tên người cha/mẹ */
            hint = sprintf(__('con của %s', 'laca'), sp.full_name)
          }
        }
      }
      childNodes.push(buildNode(childEntry, hint))
    }

    return {
      id: entry.person.id,
      ref: entry.ref,
      name: entry.person.full_name,
      generation: entry.person.generation,
      deceased: entry.person.is_deceased,
      motherHint,
      children: childNodes
    }
  }

  const forest: ChartNode[] = []
  for (const root of roots) {
    if (!visited.has(root.person.id)) {
      forest.push(buildNode(root, null))
    }
  }

  // Đề phòng chu trình dữ liệu khiến một số thành viên chưa được duyệt.
  for (const entry of bloodEntries) {
    if (!visited.has(entry.person.id)) {
      forest.push(buildNode(entry, null))
    }
  }

  return forest
}

/**
 * Nhóm người cùng đời G theo cặp (cha, mẹ) cho mẫu F (và hỗ trợ B).
 * Xếp theo thứ tự cha/mẹ chính ở đời trước, rồi theo thứ tự vợ/chồng.
 * Người không có cha mẹ trong phạm vi sách đứng nhóm cuối.
 */
export function buildFamilyGroups(
  generationEntries: BookEntry[],
  book: LineageBook,
  options?: { branchRootId?: string | null }
): FamilyGroup[] {
  const bloodGenEntries = generationEntries.filter((e) => !e.person.is_in_law)
  if (bloodGenEntries.length === 0) return []

  const allEntries = allBookEntries(book)
  const entryById = new Map<string, BookEntry>()
  const bookOrder = new Map<string, number>()
  allEntries.forEach((e, idx) => {
    entryById.set(e.person.id, e)
    bookOrder.set(e.person.id, idx)
  })

  // GP-14 G1: Xác định đời nhỏ nhất trong sách (đời đầu) và người gốc chi (khi in theo chi)
  let minGenInBook: number | null = null
  for (const g of book.generations) {
    if (
      g.generation != null &&
      (minGenInBook === null || g.generation < minGenInBook)
    ) {
      minGenInBook = g.generation
    }
  }
  const branchRootId = options?.branchRootId ?? null

  interface GroupBucket {
    group: FamilyGroup
    primaryOrder: number
    spouseOrder: number
  }

  const buckets = new Map<string, GroupBucket>()

  const pushUnparentedEntry = (entry: BookEntry) => {
    let key = '__unknown__'
    let label = __('Chưa rõ cha mẹ trong sách', 'laca')
    let primaryOrder = Infinity

    if (branchRootId && entry.person.id === branchRootId) {
      key = '__branch_root__'
      label = __('Trưởng chi', 'laca')
      primaryOrder = -2
    } else if (
      minGenInBook !== null &&
      entry.person.generation === minGenInBook
    ) {
      key = '__first_gen__'
      label = __('Đời đầu trong sách', 'laca')
      primaryOrder = -1
    }

    let b = buckets.get(key)
    if (!b) {
      b = {
        group: {
          key,
          father: null,
          fatherRef: null,
          mother: null,
          motherRef: null,
          spouseRoleLabel: null,
          hasMultipleSpouses: false,
          label,
          entries: []
        },
        primaryOrder,
        spouseOrder: Infinity
      }
      buckets.set(key, b)
    }
    b.group.entries.push(entry)
  }

  for (const entry of bloodGenEntries) {
    let father =
      entry.parents.find((p) => p.person.gender === 'male')?.person ?? null
    let mother =
      entry.parents.find((p) => p.person.gender === 'female')?.person ?? null
    const otherParent =
      entry.parents.find((p) => p.person.gender === 'other')?.person ?? null

    if (!father && !mother && otherParent) {
      father = otherParent
    }

    const fatherEntry = father ? entryById.get(father.id) ?? null : null
    const motherEntry = mother ? entryById.get(mother.id) ?? null : null

    // Nếu chỉ ghi 1 cha/mẹ và người đó có đúng 1 vợ/chồng thì suy ra cha/mẹ còn lại.
    if (father && !mother && fatherEntry && fatherEntry.spouses.length === 1) {
      mother = fatherEntry.spouses[0].person
    } else if (
      mother &&
      !father &&
      motherEntry &&
      motherEntry.spouses.length === 1
    ) {
      father = motherEntry.spouses[0].person
    }

    const resolvedFatherEntry = father ? entryById.get(father.id) ?? null : null
    const resolvedMotherEntry = mother ? entryById.get(mother.id) ?? null : null

    const hasParentInBook =
      Boolean(resolvedFatherEntry && !resolvedFatherEntry.person.is_in_law) ||
      Boolean(resolvedMotherEntry && !resolvedMotherEntry.person.is_in_law)

    if ((!father && !mother) || !hasParentInBook) {
      pushUnparentedEntry(entry)
      continue
    }

    const primaryEntry =
      resolvedFatherEntry && !resolvedFatherEntry.person.is_in_law
        ? resolvedFatherEntry
        : resolvedMotherEntry!
    const primaryIsFather = primaryEntry === resolvedFatherEntry
    const secondary = primaryIsFather ? mother : father
    const spouseIdx = secondary
      ? primaryEntry.spouses.findIndex((s) => s.person.id === secondary.id)
      : -1
    const spouseInfo = spouseIdx >= 0 ? primaryEntry.spouses[spouseIdx] : null
    const hasMultipleSpouses = primaryEntry.spouses.length >= 2

    const key = `${father?.id ?? ''}|${mother?.id ?? ''}`
    let b = buckets.get(key)
    if (!b) {
      const fatherRef =
        resolvedFatherEntry && !resolvedFatherEntry.person.is_in_law
          ? resolvedFatherEntry.ref
          : null
      const motherRef =
        resolvedMotherEntry && !resolvedMotherEntry.person.is_in_law
          ? resolvedMotherEntry.ref
          : null

      const fatherPart = father
        ? fatherRef
          ? sprintf(
              /* translators: 1: họ tên cha, 2: số mục */
              __('ông %1$s (%2$s)', 'laca'),
              father.full_name,
              fatherRef
            )
          : sprintf(
              /* translators: %s: họ tên cha */
              __('ông %s', 'laca'),
              father.full_name
            )
        : null

      let motherPart: string | null = null
      if (mother) {
        if (primaryIsFather && hasMultipleSpouses && spouseInfo) {
          motherPart = sprintf(
            /* translators: 1: vai vợ (vợ cả / vợ kế), 2: họ tên mẹ */
            __('%1$s %2$s', 'laca'),
            spouseInfo.roleLabel.toLowerCase(),
            mother.full_name
          )
        } else if (motherRef) {
          motherPart = sprintf(
            /* translators: 1: họ tên mẹ, 2: số mục */
            __('bà %1$s (%2$s)', 'laca'),
            mother.full_name,
            motherRef
          )
        } else {
          motherPart = sprintf(
            /* translators: %s: họ tên mẹ */
            __('bà %s', 'laca'),
            mother.full_name
          )
        }
      }

      let label: string
      if (fatherPart && motherPart) {
        label = sprintf(
          /* translators: 1: cha, 2: mẹ */
          __('Con của %1$s và %2$s', 'laca'),
          fatherPart,
          motherPart
        )
      } else {
        label = sprintf(
          /* translators: %s: cha hoặc mẹ */
          __('Con của %s', 'laca'),
          fatherPart || motherPart || ''
        )
      }

      b = {
        group: {
          key,
          father,
          fatherRef,
          mother,
          motherRef,
          spouseRoleLabel: spouseInfo?.roleLabel ?? null,
          hasMultipleSpouses,
          label,
          entries: []
        },
        primaryOrder: bookOrder.get(primaryEntry.person.id) ?? Infinity,
        spouseOrder: spouseIdx >= 0 ? spouseIdx : Infinity
      }
      buckets.set(key, b)
    }

    b.group.entries.push(entry)
  }

  return [...buckets.values()]
    .sort(
      (a, b) =>
        a.primaryOrder - b.primaryOrder ||
        a.spouseOrder - b.spouseOrder ||
        a.group.key.localeCompare(b.group.key)
    )
    .map((b) => b.group)
}

function lunarMonthLabels(): readonly string[] {
  return [
    __('Tháng Giêng', 'laca'),
    __('Tháng Hai', 'laca'),
    __('Tháng Ba', 'laca'),
    __('Tháng Tư', 'laca'),
    __('Tháng Năm', 'laca'),
    __('Tháng Sáu', 'laca'),
    __('Tháng Bảy', 'laca'),
    __('Tháng Tám', 'laca'),
    __('Tháng Chín', 'laca'),
    __('Tháng Mười', 'laca'),
    __('Tháng Một (11)', 'laca'),
    __('Tháng Chạp', 'laca')
  ]
}

/**
 * Lịch giỗ 12 tháng âm lịch cho cả người trong họ và dâu/rể đã mất có ngày giỗ.
 * Mặc định không đưa vợ/chồng đã ly hôn vào lịch giỗ chung (trừ khi includeDivorced = true).
 */
export function buildDeathCalendar(
  entries: BookEntry[],
  options?: { includeDivorced?: boolean }
): DeathCalendar {
  const includeDivorced = Boolean(options?.includeDivorced)
  const labels = lunarMonthLabels()
  const months: DeathCalendarMonth[] = labels.map((label, idx) => ({
    month: idx + 1,
    label,
    items: []
  }))

  const seen = new Set<string>()
  let hasDay30 = false
  let hasLeapMonth = false

  const pushPerson = (
    person: LineageBookPerson,
    ref: string,
    note: string | null,
    isInLaw: boolean
  ) => {
    if (seen.has(person.id)) return
    const lunar = deathLunarDate(person)
    if (!lunar || lunar.month < 1 || lunar.month > 12) return
    seen.add(person.id)
    if (lunar.day === 30) hasDay30 = true
    if (lunar.leap) hasLeapMonth = true
    months[lunar.month - 1].items.push({
      personId: person.id,
      day: lunar.day,
      month: lunar.month,
      leap: lunar.leap,
      name: person.full_name,
      ref,
      note,
      isInLaw
    })
  }

  const bloodEntries = entries.filter((e) => !e.person.is_in_law)
  for (const entry of bloodEntries) {
    pushPerson(entry.person, entry.ref, null, false)
    for (const sp of entry.spouses) {
      if (sp.inLaw) {
        if (!includeDivorced && isDivorcedOrFormer(sp.status)) {
          continue
        }
        pushPerson(
          sp.person,
          entry.ref,
          formatSpouseRefNote(sp.roleLabel, entry.person.gender, entry.ref),
          true
        )
      }
    }
  }

  // Phòng trường hợp gọi hàm với mảng chứa cả entry dâu/rể chưa có phối ngẫu trong họ.
  for (const entry of entries) {
    if (entry.person.is_in_law && !seen.has(entry.person.id)) {
      pushPerson(entry.person, entry.ref, null, true)
    }
  }

  for (const m of months) {
    m.items.sort(
      (a, b) =>
        a.day - b.day ||
        Number(a.leap) - Number(b.leap) ||
        a.name.localeCompare(b.name, 'vi')
    )
  }

  return { months, hasDay30, hasLeapMonth }
}

const naturalCompare = (a: string, b: string): number =>
  a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' })

/**
 * Danh sách mộ phần nhóm theo khu mộ (sắp tự nhiên theo khu/hàng/số).
 * Người chỉ có `burial_place` vào nhóm "Nơi khác". Danh sách rỗng → bỏ phần Mộ phần.
 */
export function buildGraveList(entries: BookEntry[]): GraveGroup[] {
  const seen = new Set<string>()
  const byArea = new Map<string, GraveItem[]>()
  const otherItems: GraveItem[] = []

  const addPerson = (
    person: LineageBookPerson,
    ref: string,
    spouseNote: string | null
  ) => {
    if (seen.has(person.id) || !person.is_deceased) return
    const area = person.grave_area?.trim() || null
    const row = person.grave_row?.trim() || null
    const number = person.grave_number?.trim() || null
    const burial = burialPlaceOf(person)

    if (!area && !burial) return
    seen.add(person.id)

    if (area) {
      const code = [area, row, number].filter(Boolean).join(' · ')
      const noteBits = [burial, spouseNote].filter(Boolean)
      const item: GraveItem = {
        personId: person.id,
        locationCode: code,
        area,
        row,
        number,
        name: person.full_name,
        ref,
        note: noteBits.join(' · ')
      }
      const list = byArea.get(area) ?? []
      list.push(item)
      byArea.set(area, list)
    } else if (burial) {
      const noteBits = [burial, spouseNote].filter(Boolean)
      otherItems.push({
        personId: person.id,
        locationCode: '—',
        area: null,
        row: null,
        number: null,
        name: person.full_name,
        ref,
        note: noteBits.join(' · ')
      })
    }
  }

  const bloodEntries = entries.filter((e) => !e.person.is_in_law)
  for (const entry of bloodEntries) {
    addPerson(entry.person, entry.ref, null)
    for (const sp of entry.spouses) {
      if (sp.inLaw) {
        addPerson(
          sp.person,
          entry.ref,
          formatSpouseRefNote(sp.roleLabel, entry.person.gender, entry.ref)
        )
      }
    }
  }

  for (const entry of entries) {
    if (entry.person.is_in_law && !seen.has(entry.person.id)) {
      addPerson(entry.person, entry.ref, null)
    }
  }

  const sortItems = (items: GraveItem[]) =>
    items.sort(
      (a, b) =>
        naturalCompare(a.area ?? '', b.area ?? '') ||
        naturalCompare(a.row ?? '', b.row ?? '') ||
        naturalCompare(a.number ?? '', b.number ?? '') ||
        a.name.localeCompare(b.name, 'vi')
    )

  const groups: GraveGroup[] = [...byArea.entries()]
    .sort(([a], [b]) => naturalCompare(a, b))
    .map(([area, items]) => ({
      area: /^khu(\s|$)/iu.test(area)
        ? area
        : sprintf(
            /* translators: %s: tên khu mộ */
            __('Khu %s', 'laca'),
            area
          ),
      isOther: false,
      items: sortItems(items)
    }))

  if (otherItems.length > 0) {
    groups.push({
      area: __('Nơi khác', 'laca'),
      isOther: true,
      items: sortItems(otherItems)
    })
  }

  return groups
}

/**
 * Lấy chữ cái đầu của tên gọi để nhóm chỉ mục (giữ riêng Đ khỏi D, bỏ dấu thanh).
 */
function indexLetterOf(givenName: string): string {
  const first = givenName.normalize('NFC').trim().charAt(0)
  if (!first) return '#'
  const upper = first.toLocaleUpperCase('vi')
  if (upper === 'Đ') return 'Đ'
  const stripped = upper.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return stripped || upper
}

function givenNameOf(fullName: string): string {
  const normalized = fullName.normalize('NFC').trim()
  if (!normalized) return ''
  if (/^vô\s+danh$/iu.test(normalized)) return normalized
  const parts = normalized.split(/\s+/)
  return parts[parts.length - 1] || normalized
}

/**
 * Chỉ mục tên xếp theo tên gọi (từ cuối của họ tên), hoà theo họ tên đầy đủ.
 * Gồm người trong họ và dâu/rể; KHÔNG in số trang.
 */
export function buildNameIndex(entries: BookEntry[]): NameIndexGroup[] {
  const seen = new Set<string>()
  const items: NameIndexItem[] = []

  const add = (
    person: LineageBookPerson,
    ref: string,
    spouseHint: string | null
  ) => {
    if (seen.has(person.id)) return
    seen.add(person.id)
    const fullName = person.full_name.normalize('NFC').trim()
    items.push({
      personId: person.id,
      givenName: givenNameOf(fullName),
      fullName,
      ref,
      spouseHint
    })
  }

  const bloodEntries = entries.filter((e) => !e.person.is_in_law)
  for (const entry of bloodEntries) {
    add(entry.person, entry.ref, null)
    for (const sp of entry.spouses) {
      if (sp.inLaw) {
        add(
          sp.person,
          entry.ref,
          formatSpouseIndexHint(sp.roleLabel, entry.ref)
        )
      }
    }
  }

  for (const entry of entries) {
    if (entry.person.is_in_law && !seen.has(entry.person.id)) {
      add(entry.person, entry.ref, null)
    }
  }

  items.sort(
    (a, b) =>
      a.givenName.localeCompare(b.givenName, 'vi') ||
      a.fullName.localeCompare(b.fullName, 'vi') ||
      a.ref.localeCompare(b.ref, 'vi')
  )

  const byLetter = new Map<string, NameIndexItem[]>()
  for (const item of items) {
    const letter = indexLetterOf(item.givenName)
    const list = byLetter.get(letter) ?? []
    list.push(item)
    byLetter.set(letter, list)
  }

  return [...byLetter.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'vi'))
    .map(([letter, list]) => ({ letter, items: list }))
}

/** Thông tin cho trang bìa sách in. */
export function buildCoverMeta(
  book: LineageBook,
  options: {
    branchRoot?: Pick<LineageBookPerson, 'full_name' | 'gender'> | null
    today?: Date
  } = {}
): CoverMeta {
  const gens = book.generations.map((g) => g.generation)
  const minGeneration = gens.length > 0 ? Math.min(...gens) : null
  const maxGeneration = gens.length > 0 ? Math.max(...gens) : null

  let generationRangeLabel: string | null = null
  if (minGeneration != null && maxGeneration != null) {
    generationRangeLabel =
      minGeneration === maxGeneration
        ? sprintf(
            /* translators: %s: số đời dạng La Mã (vd XII) */
            __('Đời thứ %s', 'laca'),
            toRoman(minGeneration)
          )
        : sprintf(
            /* translators: 1: đời đầu La Mã, 2: đời cuối La Mã */
            __('Từ đời thứ %1$s đến đời thứ %2$s', 'laca'),
            toRoman(minGeneration),
            toRoman(maxGeneration)
          )
  }

  const now = options.today ?? vnToday()
  const solarYear = now.getFullYear()
  const lunarToday = solarToLunar(solarYear, now.getMonth() + 1, now.getDate())
  const canChi = lunarYearName(lunarToday?.year ?? solarYear)
  /* translators: 1: tên năm can chi (vd Bính Ngọ), 2: năm dương lịch (vd 2026) */
  const compileYearLabel = sprintf(__('%1$s · %2$d', 'laca'), canChi, solarYear)

  let branchLabel: string | null = null
  if (options.branchRoot) {
    const { full_name: name, gender } = options.branchRoot
    if (gender === 'male') {
      /* translators: %s: họ tên trưởng chi nam */
      branchLabel = sprintf(__('Chi ông %s', 'laca'), name)
    } else if (gender === 'female') {
      /* translators: %s: họ tên trưởng chi nữ */
      branchLabel = sprintf(__('Chi bà %s', 'laca'), name)
    } else {
      /* translators: %s: họ tên trưởng chi */
      branchLabel = sprintf(__('Chi %s', 'laca'), name)
    }
  }

  return {
    minGeneration,
    maxGeneration,
    generationRangeLabel,
    compileYearLabel,
    branchLabel
  }
}

/** Định dạng khoảng năm sinh – mất ngắn gọn (vd "1895 – 1961", "sinh 1970", "1923 – ?"). */
export function formatLifeYears(person: LineageBookPerson): string {
  const b = person.birth_year
  const d = person.death_year ?? person.death_lunar_year
  if (person.is_deceased) {
    if (b != null && d != null) return `${b} – ${d}`
    if (b != null) return `${b} – ?`
    if (d != null) {
      /* translators: %d: năm mất */
      return sprintf(__('mất %d', 'laca'), d)
    }
    return ''
  }
  if (b != null) {
    /* translators: %d: năm sinh */
    return sprintf(__('sinh %d', 'laca'), b)
  }
  return ''
}

/** Định dạng chi tiết ngày/năm sinh kèm giờ địa chi (nếu có). */
export function formatPrintBirthDetail(
  person: LineageBookPerson
): string | null {
  const dateStr = formatSolarDate(
    person.birth_year,
    person.birth_month,
    person.birth_day
  )
  const timeStr = formatTimeWithCanChi(person.birth_time)
  const parts: string[] = []
  if (dateStr) {
    if (
      person.birth_year != null &&
      (!person.birth_month || !person.birth_day)
    ) {
      parts.push(
        sprintf(
          /* translators: 1: tên năm can chi, 2: năm dương */
          __('Năm %1$s %2$d', 'laca'),
          lunarYearName(person.birth_year),
          person.birth_year
        )
      )
    } else {
      parts.push(dateStr)
    }
  }
  if (timeStr) parts.push(timeStr)
  return parts.length > 0 ? parts.join(', ') : null
}

/** Định dạng chi tiết ngày mất (dương + âm + giờ) cho người đã mất. */
export function formatPrintDeathDetail(
  person: LineageBookPerson
): string | null {
  if (!person.is_deceased) return null
  const solarStr = formatSolarDate(
    person.death_year,
    person.death_month,
    person.death_day
  )
  const lunar = deathLunarDate(person)
  const timeStr = formatTimeWithCanChi(person.death_time)
  const parts: string[] = []

  if (solarStr) {
    if (
      person.death_year != null &&
      (!person.death_month || !person.death_day)
    ) {
      parts.push(
        sprintf(
          /* translators: 1: tên năm can chi, 2: năm */
          __('Năm %1$s %2$d', 'laca'),
          lunarYearName(person.death_year),
          person.death_year
        )
      )
    } else {
      parts.push(solarStr)
    }
  }

  if (lunar) {
    const leapSuffix = lunar.leap ? ` ${__('nhuận', 'laca')}` : ''
    const lunarCore = lunar.year
      ? sprintf(
          /* translators: 1: ngày âm, 2: tháng âm (kèm nhuận nếu có), 3: năm can chi */
          __('nhằm %1$d/%2$s năm %3$s', 'laca'),
          lunar.day,
          `${lunar.month}${leapSuffix}`,
          lunarYearName(lunar.year)
        )
      : sprintf(
          /* translators: 1: ngày âm, 2: tháng âm (kèm nhuận nếu có) */
          __('nhằm %1$d/%2$s âm lịch', 'laca'),
          lunar.day,
          `${lunar.month}${leapSuffix}`
        )
    parts.push(solarStr ? `(${lunarCore})` : lunarCore)
  }

  if (timeStr) parts.push(timeStr)
  return parts.length > 0 ? parts.join(' ') : null
}

/** Định dạng ngắn ngày giỗ (vd "6/8 âm" hoặc "15/2 nhuận âm"). */
export function formatShortAnniversary(
  person: LineageBookPerson
): string | null {
  const lunar = deathLunarDate(person)
  if (!lunar) return null
  const leapSuffix = lunar.leap ? ` ${__('nhuận', 'laca')}` : ''
  return sprintf(
    /* translators: 1: ngày âm, 2: tháng âm (kèm nhuận nếu có) */
    __('%1$d/%2$s âm', 'laca'),
    lunar.day,
    `${lunar.month}${leapSuffix}`
  )
}

/** Định dạng đầy đủ ngày giỗ (vd "Mùng 6 tháng 8 âm lịch" / "20 tháng 3 âm lịch"). */
export function formatFullAnniversary(
  person: LineageBookPerson
): string | null {
  const lunar = deathLunarDate(person)
  if (!lunar) return null
  const leapSuffix = lunar.leap ? ` ${__('nhuận', 'laca')}` : ''
  const monthText =
    lunar.month === 1
      ? __('Giêng', 'laca')
      : lunar.month === 12
      ? __('Chạp', 'laca')
      : String(lunar.month)
  if (lunar.day <= 10) {
    return sprintf(
      /* translators: 1: ngày âm (1..10), 2: tên/số tháng âm */
      __('Mùng %1$d tháng %2$s âm lịch', 'laca'),
      lunar.day,
      `${monthText}${leapSuffix}`
    )
  }
  return sprintf(
    /* translators: 1: ngày âm (11..30), 2: tên/số tháng âm */
    __('%1$d tháng %2$s âm lịch', 'laca'),
    lunar.day,
    `${monthText}${leapSuffix}`
  )
}

/** Định dạng dòng nơi an táng + khu/hàng/số mộ (chỉ cho người đã mất). */
export function formatPrintBurial(person: LineageBookPerson): string | null {
  if (!person.is_deceased) return null
  const parts = [
    burialPlaceOf(person),
    person.grave_area?.trim()
      ? /^khu(\s|$)/iu.test(person.grave_area.trim())
        ? person.grave_area.trim()
        : sprintf(
            /* translators: %s: tên khu mộ */
            __('khu %s', 'laca'),
            person.grave_area.trim()
          )
      : null,
    person.grave_row?.trim()
      ? /^hàng(\s|$)/iu.test(person.grave_row.trim())
        ? person.grave_row.trim()
        : sprintf(
            /* translators: %s: hàng mộ */
            __('hàng %s', 'laca'),
            person.grave_row.trim()
          )
      : null,
    person.grave_number?.trim()
      ? /^(mộ\s+)?số(\s|$)/iu.test(person.grave_number.trim())
        ? person.grave_number.trim()
        : sprintf(
            /* translators: %s: số mộ */
            __('mộ số %s', 'laca'),
            person.grave_number.trim()
          )
      : null
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : null
}

/** Thoát chuỗi an toàn để nhúng vào CSS `content: "..."` của `@page` margin boxes. */
export function escapeCssString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, ' ')
}
