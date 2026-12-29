import {
  translate,
  type TranslationKey,
  type TranslationValues
} from '@/lib/i18n/messages'
import { MarriageStatus, Person, Relationship } from '@/types'

import { compareBirth } from './compareBirth'
import { isDivorcedOrFormer, spouseRoleLabel } from './spouseLabel'

export interface SpouseData {
  person: Person
  note?: string | null
  status?: MarriageStatus | null
  endedYear?: number | null
  relId?: string
}

export interface SpouseOrderKey {
  person: { birth_year?: number | null }
  note?: string | null
  status?: MarriageStatus | null
  endedYear?: number | null
  createdAt: string
  relId: string
}

interface SpouseEntry extends Omit<SpouseData, 'relId'>, SpouseOrderKey {
  person: Person
}

const VIETNAMESE_ORDINAL_MAP: Record<string, number> = {
  cả: 1,
  nhất: 1,
  đầu: 1,
  trước: 1,
  chính: 1,
  hai: 2,
  nhì: 2,
  kế: 2,
  sau: 2,
  ba: 3,
  tư: 4,
  bốn: 4,
  năm: 5,
  sáu: 6,
  bảy: 7,
  tám: 8,
  chín: 9,
  mười: 10
}

/**
 * Đọc số thứ tự hôn nhân từ ghi chú (vd: "Vợ cả"→1, "Vợ hai"→2, "vợ 3"→3,
 * "Chồng trước"→1, "Vợ sau"→2). Không khớp quy ước thì trả về Infinity.
 */
export function spouseRankFromNote(note?: string | null): number {
  if (!note) return Infinity
  const normalized = note.trim().toLowerCase()
  if (!normalized) return Infinity

  const match = /^(?:vợ|chồng)\s+(?:thứ\s+)?([^\s,.;:()–—-]+)/u.exec(normalized)
  if (!match) return Infinity

  const token = match[1]
  if (/^\d+$/.test(token)) {
    const num = Number(token)
    return Number.isInteger(num) && num >= 1 ? num : Infinity
  }

  return VIETNAMESE_ORDINAL_MAP[token] ?? Infinity
}

const RELATIVE_LATER_SPOUSE_RE =
  /^(?:vợ|chồng)\s+(?:thứ\s+)?(?:kế|sau)(?:[\s,.;:()–—-]|$)/iu

/**
 * Khoá sắp xếp thứ bậc hôn nhân dùng trong `compareSpouses` (GP-14 A1):
 * - Thứ bậc 1 rõ ràng ("Vợ cả", "Vợ đầu", "Chồng trước", "Vợ 1") → 1
 * - Không ghi thứ bậc (rỗng / null / "Vợ" / ghi chú khác) → 1.5 (đứng TRƯỚC "Vợ kế"/"Vợ sau" và "Vợ hai")
 * - Thứ bậc số rõ ràng >= 2 ("Vợ hai", "Vợ ba", "Vợ 2"...) → 2, 3, ...
 * - Thứ bậc tương đối ("Vợ kế", "Vợ sau") → 2000 (luôn xếp SAU người không ghi thứ bậc)
 */
function spouseSortRank(note?: string | null): number {
  if (note && RELATIVE_LATER_SPOUSE_RE.test(note.trim())) {
    return 2000
  }
  const r = spouseRankFromNote(note)
  return r === Infinity ? 1.5 : r
}

/**
 * Spouses in a stable order that does not depend on random ids:
 * 1. Explicit rank ("Vợ cả"=1 < unranked=1.5 < "Vợ hai"=2 < ... < relative "Vợ kế"/"Vợ sau"=2000)
 * 2. Divorced/former spouses before active spouses (when rank ties — GP-16 H0)
 * 3. Marriage `createdAt` ascending (GP-14 A1: earlier marriage first)
 * 4. Spouse's birth year ascending (unknown last)
 * 5. Relationship id (deterministic tie-breaker)
 */
export function compareSpouses(a: SpouseOrderKey, b: SpouseOrderKey): number {
  const ra = spouseSortRank(a.note)
  const rb = spouseSortRank(b.note)
  if (ra !== rb) return ra < rb ? -1 : 1
  const da = isDivorcedOrFormer(a.status) ? 0 : 1
  const db = isDivorcedOrFormer(b.status) ? 0 : 1
  if (da !== db) return da < db ? -1 : 1
  const ca = a.createdAt || '\uffff'
  const cb = b.createdAt || '\uffff'
  if (ca !== cb) return ca < cb ? -1 : 1
  const ya = a.person.birth_year ?? Infinity
  const yb = b.person.birth_year ?? Infinity
  if (ya !== yb) return ya < yb ? -1 : 1
  return a.relId < b.relId ? -1 : a.relId > b.relId ? 1 : 0
}

export interface AdjacencyLists {
  spousesByPersonId: Map<string, SpouseData[]>
  childrenByPersonId: Map<string, Person[]>
  parentsByPersonId: Map<string, Person[]>
}

export interface TreeFilterOptions {
  hideDaughtersInLaw: boolean
  hideSonsInLaw: boolean
  hideDaughters: boolean
  hideSons: boolean
  hideMales: boolean
  hideFemales: boolean
}

/**
 * Xây dựng danh sách kề (adjacency lists) cho vợ/chồng và con cái từ dữ liệu thô.
 * Giúp tối ưu truy vấn từ O(N) xuống O(1).
 */
export function buildAdjacencyLists(
  relationships: Relationship[],
  personsMap: Map<string, Person>
): AdjacencyLists {
  const spouses = new Map<string, SpouseEntry[]>()
  const children = new Map<string, Person[]>()
  const parents = new Map<string, Person[]>()

  relationships.forEach((r) => {
    if (r.type === 'marriage') {
      if (!spouses.has(r.person_a)) spouses.set(r.person_a, [])
      if (!spouses.has(r.person_b)) spouses.set(r.person_b, [])

      const meta = {
        note: r.note,
        status: r.status ?? 'active',
        endedYear: r.ended_year ?? null,
        createdAt: r.created_at ?? '',
        relId: r.id
      }
      const pB = personsMap.get(r.person_b)
      if (pB) spouses.get(r.person_a)?.push({ person: pB, ...meta })

      const pA = personsMap.get(r.person_a)
      if (pA) spouses.get(r.person_b)?.push({ person: pA, ...meta })
    } else if (r.type === 'biological_child' || r.type === 'adopted_child') {
      if (!children.has(r.person_a)) children.set(r.person_a, [])
      const child = personsMap.get(r.person_b)
      if (child) children.get(r.person_a)?.push(child)

      const parent = personsMap.get(r.person_a)
      if (parent && child) {
        if (!parents.has(r.person_b)) parents.set(r.person_b, [])
        const pList = parents.get(r.person_b)!
        if (!pList.some((p) => p.id === parent.id)) {
          pList.push(parent)
        }
      }
    }
  })

  // Sắp xếp con cái theo thứ tự sinh hoặc năm sinh
  children.forEach((childArray) => {
    childArray.sort(compareBirth)
  })

  // Cha trước mẹ để hiển thị nhất quán "Cha – Mẹ"
  parents.forEach((parentList) => {
    parentList.sort((a, b) => {
      if (a.gender === b.gender) return 0
      if (a.gender === 'male') return -1
      if (b.gender === 'male') return 1
      return 0
    })
  })

  const spousesByPersonId = new Map<string, SpouseData[]>()
  spouses.forEach((list, id) => {
    list.sort(compareSpouses)
    spousesByPersonId.set(
      id,
      list.map(({ person, note, status, endedYear, relId }) => ({
        person,
        note,
        status,
        endedYear,
        relId
      }))
    )
  })

  return {
    spousesByPersonId,
    childrenByPersonId: children,
    parentsByPersonId: parents
  }
}

/**
 * Children shown under a tree node: the person's own children plus the
 * children linked only to one of the given spouses (the spouse is drawn as a
 * card inside the node, so their children would otherwise never be reached).
 * Deduplicated by id; sorted by birth order, then birth year.
 */
export function getNodeChildren(
  personId: string,
  adj: AdjacencyLists,
  spouses: SpouseData[]
): Person[] {
  const own = adj.childrenByPersonId.get(personId) || []
  const seen = new Set(own.map((c) => c.id))
  const extra: Person[] = []
  spouses.forEach((s) => {
    ;(adj.childrenByPersonId.get(s.person.id) || []).forEach((c) => {
      if (seen.has(c.id) || c.id === personId) return
      seen.add(c.id)
      extra.push(c)
    })
  })
  if (extra.length === 0) return own
  return [...own, ...extra].sort(compareBirth)
}

export interface SpouseBranchGroup {
  spouse: SpouseData | null
  label: string | null
  children: Person[]
}

export interface GroupChildrenBySpouseOptions {
  allowedChildren?: ReadonlySet<string>
  personGender?: Person['gender']
  t?: (key: TranslationKey, values?: TranslationValues) => string
}

const defaultTranslate = (
  key: TranslationKey,
  values?: TranslationValues
): string => translate('vi', key, values)

function formatSpouseBranchLabel(
  spouse: SpouseData,
  orderIndex: number,
  spouseCount: number,
  hasDivorcedSpouse: boolean
): string {
  return spouseRoleLabel({
    note: spouse.note,
    spouseGender: spouse.person.gender,
    spouseCount,
    orderIndex,
    status: spouse.status,
    hasDivorcedSpouse
  })
}

function formatUnknownParentLabel(
  personGender: Person['gender'] | undefined,
  spouses: SpouseData[],
  t: (key: TranslationKey, values?: TranslationValues) => string
): string {
  if (personGender === 'male') return t('unknownMother')
  if (personGender === 'female') return t('unknownFather')
  if (
    spouses.length > 0 &&
    spouses.every((s) => s.person.gender === 'female')
  ) {
    return t('unknownMother')
  }
  if (spouses.length > 0 && spouses.every((s) => s.person.gender === 'male')) {
    return t('unknownFather')
  }
  return t('unknownOtherParent')
}

/**
 * Phân nhóm con theo từng vợ/chồng khi người chính có từ 2 vợ/chồng trở lên.
 * - Khi có 0 hoặc 1 vợ/chồng (kể cả sau khi lọc ẩn dâu/rể): trả về chế độ cũ
 *   gồm đúng 1 nhóm duy nhất, không tách nhánh.
 * - Khi có ≥ 2 vợ/chồng: mỗi vợ/chồng là một nhóm (gồm con chung và con riêng
 *   chỉ nối với vợ/chồng đó); con chỉ nối với người chính vào nhóm cuối
 *   (`spouse: null`, nhãn "Chưa rõ mẹ"/"Chưa rõ cha").
 */
export function groupChildrenBySpouse(
  personId: string,
  adj: AdjacencyLists,
  spouses: SpouseData[],
  options: GroupChildrenBySpouseOptions = {}
): SpouseBranchGroup[] {
  const { allowedChildren, personGender, t = defaultTranslate } = options
  const filterAllowed = (list: Person[]) =>
    allowedChildren ? list.filter((c) => allowedChildren.has(c.id)) : list

  if (spouses.length < 2) {
    const all = filterAllowed(getNodeChildren(personId, adj, spouses))
    const soleSpouse = spouses[0] ?? null
    return [
      {
        spouse: soleSpouse,
        label: soleSpouse?.note?.trim() || null,
        children: all
      }
    ]
  }

  const ownChildren = adj.childrenByPersonId.get(personId) || []
  const assignedChildIds = new Set<string>()
  const groups: SpouseBranchGroup[] = []

  spouses.forEach((spouseData, idx) => {
    const spouseChildren =
      adj.childrenByPersonId.get(spouseData.person.id) || []
    const spouseChildIdSet = new Set(spouseChildren.map((c) => c.id))
    const seenInGroup = new Set<string>()
    const groupChildren: Person[] = []

    // Con chung (cả biological_child lẫn adopted_child nối cả hai)
    ownChildren.forEach((c) => {
      if (spouseChildIdSet.has(c.id) && !seenInGroup.has(c.id)) {
        seenInGroup.add(c.id)
        assignedChildIds.add(c.id)
        groupChildren.push(c)
      }
    })

    // Con riêng chỉ nối với vợ/chồng này (không nối với người chính)
    spouseChildren.forEach((c) => {
      if (c.id === personId || seenInGroup.has(c.id)) return
      seenInGroup.add(c.id)
      assignedChildIds.add(c.id)
      groupChildren.push(c)
    })

    const filtered = filterAllowed(groupChildren).sort(compareBirth)
    const hasDivorcedSpouse = spouses.some((s) => isDivorcedOrFormer(s.status))
    groups.push({
      spouse: spouseData,
      label: formatSpouseBranchLabel(
        spouseData,
        idx,
        spouses.length,
        hasDivorcedSpouse
      ),
      children: filtered
    })
  })

  // Con chỉ nối với người chính (không nối với vợ/chồng nào trong danh sách)
  const unknownChildren = filterAllowed(
    ownChildren.filter((c) => !assignedChildIds.has(c.id))
  ).sort(compareBirth)

  if (unknownChildren.length > 0) {
    groups.push({
      spouse: null,
      label: formatUnknownParentLabel(personGender, spouses, t),
      children: unknownChildren
    })
  }

  return groups
}

/** The people on the path from a root down to `personId`, `personId` included. */
export function extendPath(
  path: ReadonlySet<string>,
  personId: string
): ReadonlySet<string> {
  return new Set([...path, personId])
}

/**
 * Children that are not already on the path above them. Cyclic data (A child
 * of B and B child of A) would otherwise nest the same people forever.
 */
export function childrenOffPath(
  children: Person[],
  path: ReadonlySet<string>
): Person[] {
  if (!children.some((c) => path.has(c.id))) return children
  return children.filter((c) => !path.has(c.id))
}

/** Children per person including the children linked only to a spouse. */
export function buildNodeChildrenMap(
  adj: AdjacencyLists
): Map<string, Person[]> {
  const map = new Map<string, Person[]>()
  const ids = new Set([
    ...adj.childrenByPersonId.keys(),
    ...adj.spousesByPersonId.keys()
  ])
  ids.forEach((id) => {
    const list = getNodeChildren(id, adj, adj.spousesByPersonId.get(id) || [])
    if (list.length > 0) map.set(id, list)
  })
  return map
}

/**
 * Lấy dữ liệu của một node trong cây (vợ chồng, con cái) đã qua bộ lọc.
 */
export function getFilteredTreeData(
  personId: string,
  personsMap: Map<string, Person>,
  adj: AdjacencyLists,
  filters: TreeFilterOptions
) {
  const {
    hideDaughtersInLaw,
    hideSonsInLaw,
    hideDaughters,
    hideSons,
    hideMales,
    hideFemales
  } = filters

  let spousesList = adj.spousesByPersonId.get(personId) || []
  spousesList = spousesList.filter((s) => {
    if (hideDaughtersInLaw && s.person.gender === 'female') return false
    if (hideSonsInLaw && s.person.gender === 'male') return false
    if (hideMales && s.person.gender === 'male') return false
    if (hideFemales && s.person.gender === 'female') return false
    return true
  })

  let childrenList = getNodeChildren(personId, adj, spousesList)
  childrenList = childrenList.filter((c) => {
    if (hideDaughters && c.gender === 'female') return false
    if (hideSons && c.gender === 'male') return false
    if (hideMales && c.gender === 'male') return false
    if (hideFemales && c.gender === 'female') return false
    return true
  })

  const person = personsMap.get(personId)!
  const spouseGroups =
    spousesList.length >= 2
      ? groupChildrenBySpouse(personId, adj, spousesList, {
          allowedChildren: new Set(childrenList.map((c) => c.id)),
          personGender: person?.gender
        })
      : undefined

  return {
    person,
    spouses: spousesList,
    children: childrenList,
    spouseGroups
  }
}

/** Person IDs whose branches start collapsed for the given auto-collapse level. */
export function computeAutoCollapsed(
  roots: { id: string }[],
  childrenByPersonId: Map<string, { id: string }[]>,
  autoCollapseLevel: number
): Set<string> {
  const collapsed = new Set<string>()
  if (autoCollapseLevel <= 0) return collapsed

  const visited = new Set<string>()
  const walk = (personId: string, level: number) => {
    if (visited.has(personId)) return
    visited.add(personId)

    const children = childrenByPersonId.get(personId) ?? []
    if (level >= autoCollapseLevel && children.length > 0) {
      collapsed.add(personId)
    }
    children.forEach((child) => walk(child.id, level + 1))
  }

  roots.forEach((root) => walk(root.id, 0))
  return collapsed
}

/**
 * Normalizes each tree level's node heights so rows align. The resize/zoom
 * wiring lives in the component; this is the pure DOM pass.
 *
 * Runs in three passes over all levels (reset every node, measure every node,
 * then write every max) so the browser lays out once per call instead of once
 * per level: reading `offsetHeight` right after a style write forces a reflow.
 */
export function equalizeNodeHeights(container: HTMLElement) {
  const nodes = container.querySelectorAll('.node-container')
  const levelMap = new Map<string, HTMLElement[]>()

  nodes.forEach((node) => {
    const level = node.getAttribute('data-level')
    const innerFlex = node.firstElementChild as HTMLElement | null
    if (level == null || !innerFlex) return
    const levelNodes = levelMap.get(level)
    if (levelNodes) levelNodes.push(innerFlex)
    else levelMap.set(level, [innerFlex])
  })

  // Pass 1: reset min-height everywhere to get natural heights
  levelMap.forEach((levelNodes) => {
    levelNodes.forEach((el) => {
      el.style.minHeight = '0px'
    })
  })

  // Pass 2: measure every node (one layout for the whole tree)
  const maxHeights = new Map<string, number>()
  levelMap.forEach((levelNodes, level) => {
    let maxHeight = 0
    levelNodes.forEach((el) => {
      maxHeight = Math.max(maxHeight, el.offsetHeight)
    })
    maxHeights.set(level, maxHeight)
  })

  // Pass 3: apply each level's max height
  levelMap.forEach((levelNodes, level) => {
    const maxHeight = maxHeights.get(level) ?? 0
    if (maxHeight <= 0) return
    levelNodes.forEach((el) => {
      el.style.minHeight = `${maxHeight}px`
    })
  })
}
