import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test
} from '@jest/globals'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import MemberRelationshipsField from '@/components/member/MemberRelationshipsField'
import QuickAddModal from '@/components/quick/QuickAddModal'
import AddRelationshipSection from '@/components/relationship/AddRelationshipSection'
import BulkAddChildrenSection from '@/components/relationship/BulkAddChildrenSection'
import { MemberListContext } from '@/context/memberListViewContext'
import { I18nProvider } from '@/lib/i18n/I18nProvider'
import ContributeMemberPage from '@/pages/ContributeMemberPage'
import type { Person, Relationship } from '@/types'
import {
  createEmptyDraftRow,
  findDraftCoParentError,
  type DraftRelationshipRow
} from '@/utils/memberForm/relationships'
import { executeQuickUndo } from '@/utils/quickEditHelpers'
import { buildAdjacencyLists } from '@/utils/treeHelpers'

// Mock API endpoints so we can assert calls / non-calls strictly
type AsyncMock = (...args: unknown[]) => Promise<unknown>
const mockQuickAddPerson = jest.fn<AsyncMock>()
const mockCreateRelationship = jest.fn<AsyncMock>()
const mockCreateBatch = jest.fn<AsyncMock>()
const mockUpdatePerson = jest.fn<AsyncMock>()
const mockUpdateGenerations = jest.fn<AsyncMock>()
const mockFetchGuestToken = jest.fn<AsyncMock>()
const mockPostGuestSubmission = jest.fn<AsyncMock>()

jest.mock('@/lib/api/endpoints', () => ({
  __esModule: true,
  quickAddPerson: (...args: unknown[]) => mockQuickAddPerson(...args),
  createRelationship: (...args: unknown[]) => mockCreateRelationship(...args),
  createBatch: (...args: unknown[]) => mockCreateBatch(...args),
  updatePerson: (...args: unknown[]) => mockUpdatePerson(...args),
  updateGenerations: (...args: unknown[]) => mockUpdateGenerations(...args),
  fetchGuestToken: (...args: unknown[]) => mockFetchGuestToken(...args),
  postGuestSubmission: (...args: unknown[]) => mockPostGuestSubmission(...args)
}))

let mockSnapshotPersons: Person[] = []
let mockSnapshotRelationships: Relationship[] = []
const mockRefresh = jest.fn<AsyncMock>().mockResolvedValue(undefined)

jest.mock('@/lib/store/SnapshotProvider', () => ({
  __esModule: true,
  useSnapshot: () => ({
    persons: mockSnapshotPersons,
    relationships: mockSnapshotRelationships,
    branches: [],
    personBranches: {},
    loaded: true,
    loading: false,
    error: null,
    refresh: mockRefresh,
    canEditPerson: () => true,
    isBranchFounder: () => false,
    branchOfPerson: () => null
  })
}))

jest.mock('@/shims/next/navigation', () => ({
  __esModule: true,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn(), back: jest.fn() })
}))

const mkPerson = (
  id: string,
  full_name: string,
  gender: Person['gender'],
  over: Partial<Person> = {}
): Person => ({
  id,
  full_name,
  gender,
  birth_year: 1970,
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

const DAD_ONE = mkPerson(
  '11111111-1111-4111-8111-111111111111',
  'Hà Văn Vũ',
  'male'
)
const WIFE_ONE = mkPerson(
  '22222222-2222-4222-8222-222222222222',
  'Ngô Thị Hường',
  'female',
  {
    is_in_law: true
  }
)
const DAD_TWO = mkPerson(
  '33333333-3333-4333-8333-333333333333',
  'Hà Văn Hải',
  'male'
)
const WIFE_A = mkPerson(
  '44444444-4444-4444-8444-444444444444',
  'Lê Thị Một',
  'female',
  {
    is_in_law: true
  }
)
const WIFE_B = mkPerson(
  '55555555-5555-4555-8555-555555555555',
  'Trần Thị Hai',
  'female',
  {
    is_in_law: true
  }
)
const EXISTING_CHILD = mkPerson(
  '66666666-6666-4666-8666-666666666666',
  'Hà Minh Đức',
  'male',
  {
    birth_year: 2000,
    generation: 2
  }
)

const BASE_PERSONS = [
  DAD_ONE,
  WIFE_ONE,
  DAD_TWO,
  WIFE_A,
  WIFE_B,
  EXISTING_CHILD
]
const BASE_RELS = [
  mkRel('r-m1', 'marriage', DAD_ONE.id, WIFE_ONE.id),
  mkRel('r-m2a', 'marriage', DAD_TWO.id, WIFE_A.id, { status: 'divorced' }),
  mkRel('r-m2b', 'marriage', DAD_TWO.id, WIFE_B.id, { status: 'active' })
]

function setInputValue(
  el: HTMLInputElement | HTMLSelectElement,
  value: string
) {
  const proto =
    el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('H2: 5 form thêm con tuân thủ luật H1 (1 vợ tự nối, ≥2 vợ bắt chọn không gọi API)', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    mockSnapshotPersons = BASE_PERSONS
    mockSnapshotRelationships = BASE_RELS
    jest.clearAllMocks()
    mockFetchGuestToken.mockResolvedValue({
      action: 'new_person',
      form_token: 'tok-123',
      recaptcha_configured: false,
      recaptcha_site_key: ''
    })
    mockUpdateGenerations.mockResolvedValue({ updated: 0 })
    mockUpdatePerson.mockResolvedValue(EXISTING_CHILD)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  // ── 1. QuickAddModal ──────────────────────────────────────────────────────
  test('1) QuickAddModal: 1 vợ tự nối; ≥2 vợ bấm Lưu khi chưa chọn báo lỗi & không gọi API', async () => {
    const personsMap = new Map(BASE_PERSONS.map((p) => [p.id, p]))
    const adj = buildAdjacencyLists(BASE_RELS, personsMap)
    const makeCtx = (anchor: Person) =>
      ({
        quickAddModal: { kind: 'child', anchor },
        closeQuickAdd: jest.fn(),
        showUndoToast: jest.fn(),
        focusPersonOnCanvas: jest.fn()
      }) as unknown as React.ContextType<typeof MemberListContext>

    // (a) 1 vợ active → tự nối
    mockQuickAddPerson.mockResolvedValueOnce({
      person: mkPerson('new-1', 'Hà Duy Cường', 'male'),
      relationships: [],
      relationship_ids: []
    })
    await act(async () => {
      root.render(
        <MemberListContext.Provider value={makeCtx(DAD_ONE)}>
          <QuickAddModal adj={adj} />
        </MemberListContext.Provider>
      )
    })
    const autoBox = document.body.querySelector(
      '[data-testid="qa-coparent-auto"]'
    )
    expect(autoBox?.textContent).toContain('Mẹ: bà Ngô Thị Hường (tự động)')
    const checkbox = document.body.querySelector(
      '[data-testid="qa-single-spouse-checkbox"]'
    ) as HTMLInputElement | null
    expect(checkbox?.checked).toBe(true)

    const nameInput = document.body.querySelector(
      '#qa-fullname'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(nameInput, 'Hà Duy Cường')
    })
    const submitBtn = document.body.querySelector(
      '[data-testid="quick-add-modal"] button[type="submit"]'
    ) as HTMLButtonElement
    await act(async () => {
      submitBtn.click()
    })
    expect(mockQuickAddPerson).toHaveBeenCalledTimes(1)
    expect(mockQuickAddPerson.mock.calls[0][0]).toMatchObject({
      relation: {
        kind: 'child',
        anchor_id: DAD_ONE.id,
        child_kind: 'ruot',
        other_parent_id: WIFE_ONE.id
      }
    })

    // (b) ≥2 vợ chưa chọn → báo lỗi, không gọi API, giữ nguyên tên đã nhập
    mockQuickAddPerson.mockClear()
    await act(async () => {
      root.render(
        <MemberListContext.Provider value={makeCtx(DAD_TWO)}>
          <QuickAddModal adj={adj} />
        </MemberListContext.Provider>
      )
    })
    const nameInput2 = document.body.querySelector(
      '#qa-fullname'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(nameInput2, 'Hà Văn Dũng')
    })
    const submitBtn2 = document.body.querySelector(
      '[data-testid="quick-add-modal"] button[type="submit"]'
    ) as HTMLButtonElement
    await act(async () => {
      submitBtn2.click()
    })
    expect(mockQuickAddPerson).not.toHaveBeenCalled()
    expect(
      document.body.querySelector('[data-testid="qa-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')
    expect(nameInput2.value).toBe('Hà Văn Dũng')
  })

  // ── 2. MemberRelationshipsField + findDraftCoParentError ──────────────────
  test('2) MemberRelationshipsField: 1 vợ tự nối; ≥2 vợ chưa chọn báo lỗi & chặn submit', async () => {
    const row1: DraftRelationshipRow = {
      ...createEmptyDraftRow('r1'),
      role: 'child_of',
      targetId: DAD_ONE.id,
      coParentSelection: WIFE_ONE.id,
      coParentIds: [WIFE_ONE.id]
    }
    expect(findDraftCoParentError([row1], BASE_PERSONS, BASE_RELS)).toBeNull()

    await act(async () => {
      root.render(
        <I18nProvider>
          <MemberRelationshipsField
            gender='male'
            persons={BASE_PERSONS}
            relationships={BASE_RELS}
            rows={[row1]}
            onRowsChange={jest.fn()}
            showCoParentErrors={true}
          />
        </I18nProvider>
      )
    })
    expect(
      container.querySelector('[data-testid="member-rel-r1-coparent-auto"]')
        ?.textContent
    ).toContain('Mẹ: bà Ngô Thị Hường (tự động)')

    // ≥2 vợ chưa chọn → báo lỗi
    const row2: DraftRelationshipRow = {
      ...createEmptyDraftRow('r2'),
      role: 'child_of',
      targetId: DAD_TWO.id,
      coParentSelection: ''
    }
    const err = findDraftCoParentError([row2], BASE_PERSONS, BASE_RELS)
    expect(err).not.toBeNull()
    expect(err?.rowId).toBe('r2')

    await act(async () => {
      root.render(
        <I18nProvider>
          <MemberRelationshipsField
            gender='male'
            persons={BASE_PERSONS}
            relationships={BASE_RELS}
            rows={[row2]}
            onRowsChange={jest.fn()}
            showCoParentErrors={true}
          />
        </I18nProvider>
      )
    })
    expect(
      container.querySelector('[data-testid="member-rel-r2-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')
  })

  // ── 3. AddRelationshipSection ─────────────────────────────────────────────
  test('3) AddRelationshipSection: hướng con — 1 vợ tự nối; ≥2 vợ chưa chọn báo lỗi & không gọi API', async () => {
    mockCreateRelationship.mockResolvedValue({
      id: 'rel-new',
      type: 'biological_child',
      person_a: DAD_ONE.id,
      person_b: EXISTING_CHILD.id,
      created_at: '',
      updated_at: ''
    })

    // (a) 1 vợ
    await act(async () => {
      root.render(
        <I18nProvider>
          <AddRelationshipSection
            person={DAD_ONE}
            open={true}
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })
    const dirSel = container.querySelector(
      '#rel-direction'
    ) as HTMLSelectElement
    await act(async () => {
      setInputValue(dirSel, 'child')
    })
    const searchInput = container.querySelector(
      '#rel-search'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(searchInput, 'Hà Minh Đức')
    })
    const firstOpt = container.querySelector('[role="option"]') as HTMLLIElement
    await act(async () => {
      firstOpt.click()
    })
    const saveBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })
    expect(mockCreateRelationship).toHaveBeenCalledTimes(1)
    expect(mockCreateRelationship.mock.calls[0][0]).toMatchObject({
      type: 'biological_child',
      person_a: DAD_ONE.id,
      person_b: EXISTING_CHILD.id,
      other_parent_id: WIFE_ONE.id
    })

    // (b) ≥2 vợ chưa chọn mẹ
    mockCreateRelationship.mockClear()
    await act(async () => {
      root.render(
        <I18nProvider>
          <AddRelationshipSection
            key={DAD_TWO.id}
            person={DAD_TWO}
            open={true}
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })
    const dirSel2 = container.querySelector(
      '#rel-direction'
    ) as HTMLSelectElement
    await act(async () => {
      setInputValue(dirSel2, 'child')
    })
    const searchInput2 = container.querySelector(
      '#rel-search'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(searchInput2, 'Hà Minh Đức')
    })
    const firstOpt2 = container.querySelector(
      '[role="option"]'
    ) as HTMLLIElement
    await act(async () => {
      firstOpt2.click()
    })
    const saveBtn2 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn2.click()
    })
    expect(mockCreateRelationship).not.toHaveBeenCalled()
    expect(
      container.querySelector('[data-testid="add-rel-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')
  })

  // ── 4. BulkAddChildrenSection ─────────────────────────────────────────────
  test('4) BulkAddChildrenSection: 1 vợ tự nối 2 cha mẹ; ≥2 vợ chưa chọn báo lỗi & không gọi API', async () => {
    mockCreateBatch.mockResolvedValue({
      persons: [mkPerson('b1', 'Hà Văn Bé', 'male')],
      relationships: []
    })

    // (a) 1 vợ
    await act(async () => {
      root.render(
        <I18nProvider>
          <BulkAddChildrenSection
            person={DAD_ONE}
            spouseOptions={[]}
            open={true}
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })
    const childInput = container.querySelector(
      'input[id^="child-name-"]'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(childInput, 'Hà Văn Bé')
    })
    const saveBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })
    expect(mockCreateBatch).toHaveBeenCalledTimes(1)
    const batchArg = mockCreateBatch.mock.calls[0][0] as {
      relationships: Array<{ person_a: string }>
    }
    expect(batchArg.relationships.map((r) => r.person_a)).toEqual([
      DAD_ONE.id,
      WIFE_ONE.id
    ])

    // (b) ≥2 vợ chưa chọn mẹ
    mockCreateBatch.mockClear()
    await act(async () => {
      root.render(
        <I18nProvider>
          <BulkAddChildrenSection
            person={DAD_TWO}
            spouseOptions={[]}
            open={true}
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })
    const childInput2 = container.querySelector(
      'input[id^="child-name-"]'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(childInput2, 'Hà Văn Bé Hai')
    })
    const saveBtn2 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn2.click()
    })
    expect(mockCreateBatch).not.toHaveBeenCalled()
    expect(
      container.querySelector('[data-testid="bulk-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')
    expect(childInput2.value).toBe('Hà Văn Bé Hai')
  })

  // ── 5. ContributeMemberPage ───────────────────────────────────────────────
  test('5) ContributeMemberPage: 1 vợ tự nối; ≥2 vợ chưa chọn báo lỗi & không gọi API', async () => {
    mockPostGuestSubmission.mockResolvedValue({
      id: 'sub-1',
      status: 'pending',
      code: 'ABC12345',
      created_at: ''
    })

    await act(async () => {
      root.render(<ContributeMemberPage />)
    })

    // Thêm 1 dòng quan hệ "Là con của"
    const addRelBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Thêm quan hệ')
    ) as HTMLButtonElement
    await act(async () => {
      addRelBtn.click()
    })

    // Chọn cha có ≥2 vợ (DAD_TWO) nhưng chưa chọn mẹ
    const selects = container.querySelectorAll('select')
    const relPersonSelect = Array.from(selects).find((s) =>
      Array.from(s.options).some((o) => o.value === DAD_TWO.id)
    ) as HTMLSelectElement
    await act(async () => {
      setInputValue(relPersonSelect, DAD_TWO.id)
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      )
    })
    expect(mockPostGuestSubmission).not.toHaveBeenCalled()
    expect(
      container.querySelector('[data-testid="contrib-rel-0-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')

    // Đổi sang cha 1 vợ active (DAD_ONE) → hiện tự động và gửi được kèm other_parent_id
    await act(async () => {
      setInputValue(relPersonSelect, DAD_ONE.id)
    })
    expect(
      container.querySelector('[data-testid="contrib-rel-0-coparent-auto"]')
        ?.textContent
    ).toContain('Mẹ: bà Ngô Thị Hường (tự động)')

    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      )
    })
    expect(mockPostGuestSubmission).toHaveBeenCalledTimes(1)
    expect(mockPostGuestSubmission.mock.calls[0][0]).toMatchObject({
      type: 'new_person',
      relations: [
        {
          relation: 'child',
          related_person_id: DAD_ONE.id,
          child_kind: 'ruot',
          other_parent_id: WIFE_ONE.id
        }
      ]
    })
  })

  // ── 6. F2: AddRelationshipSection hướng 'parent' (thêm Cha/Mẹ từ trang người con) ──
  test('6) F2 AddRelationshipSection hướng parent: 1 vợ tự nối; ≥2 vợ chưa chọn báo lỗi & không gọi API', async () => {
    mockCreateRelationship.mockResolvedValue({
      id: 'rel-parent-1',
      type: 'biological_child',
      person_a: DAD_ONE.id,
      person_b: EXISTING_CHILD.id,
      note: null,
      created_at: ''
    })

    // (a) Người con chưa có cha/mẹ → chọn cha 1 vợ active (DAD_ONE) → tự động nối mẹ
    await act(async () => {
      root.render(
        <I18nProvider initialLocale='vi'>
          <AddRelationshipSection
            key='parent-1wife'
            person={EXISTING_CHILD}
            open
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })

    // Hướng mặc định là 'parent'
    const dirSelect = container.querySelector(
      '#rel-direction'
    ) as HTMLSelectElement
    expect(dirSelect.value).toBe('parent')

    const searchInput = container.querySelector(
      '#rel-search'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(searchInput, 'Hà Văn Vũ')
    })
    const dadOneOpt = Array.from(
      container.querySelectorAll('li[role="option"]')
    ).find((li) => li.textContent?.includes('Hà Văn Vũ')) as HTMLLIElement
    await act(async () => {
      dadOneOpt.click()
    })

    expect(
      container.querySelector('[data-testid="add-rel-parent-coparent-auto"]')
        ?.textContent
    ).toContain('Mẹ: bà Ngô Thị Hường (tự động)')

    const saveBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })
    expect(mockCreateRelationship).toHaveBeenCalledTimes(1)
    expect(mockCreateRelationship.mock.calls[0][0]).toMatchObject({
      type: 'biological_child',
      person_a: DAD_ONE.id,
      person_b: EXISTING_CHILD.id,
      child_kind: 'ruot',
      other_parent_id: WIFE_ONE.id
    })

    // (b) Người con chưa có cha/mẹ → chọn cha 2 vợ (DAD_TWO) → bấm Lưu khi chưa chọn mẹ báo lỗi & không gọi API
    mockCreateRelationship.mockClear()
    await act(async () => {
      root.render(
        <I18nProvider initialLocale='vi'>
          <AddRelationshipSection
            key='parent-2wives'
            person={EXISTING_CHILD}
            open
            onClose={jest.fn()}
            onSaved={jest.fn()}
          />
        </I18nProvider>
      )
    })

    const searchInput2 = container.querySelector(
      '#rel-search'
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(searchInput2, 'Hà Văn Hải')
    })
    const dadTwoOpt = Array.from(
      container.querySelectorAll('li[role="option"]')
    ).find((li) => li.textContent?.includes('Hà Văn Hải')) as HTMLLIElement
    await act(async () => {
      dadTwoOpt.click()
    })

    const saveBtn2 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.getAttribute('data-variant') === 'primary'
    ) as HTMLButtonElement
    await act(async () => {
      saveBtn2.click()
    })
    expect(mockCreateRelationship).not.toHaveBeenCalled()
    expect(
      container.querySelector('[data-testid="add-rel-parent-coparent-error"]')
        ?.textContent
    ).toContain('Vui lòng chọn mẹ')

    // Chọn mẹ WIFE_B rồi bấm Lưu → gọi API kèm other_parent_id
    const coParentSelect = container.querySelector(
      '[data-testid="add-rel-parent-coparent"]'
    ) as HTMLSelectElement
    await act(async () => {
      setInputValue(coParentSelect, WIFE_B.id)
    })
    await act(async () => {
      saveBtn2.click()
    })
    expect(mockCreateRelationship).toHaveBeenCalledTimes(1)
    expect(mockCreateRelationship.mock.calls[0][0]).toMatchObject({
      type: 'biological_child',
      person_a: DAD_TWO.id,
      person_b: EXISTING_CHILD.id,
      child_kind: 'ruot',
      other_parent_id: WIFE_B.id
    })
  })

  // ── 7. F2: Hệ thống Hoàn tác khôi phục quan hệ bị xoá gửi skip_co_parent_rule ──
  test('7) F2 executeQuickUndo restore_deleted_relationship truyền skip_co_parent_rule=true', async () => {
    const createRelSpy = jest.fn<AsyncMock>()
    createRelSpy.mockResolvedValue({ id: 'restored-1' })

    await executeQuickUndo(
      {
        type: 'restore_deleted_relationship',
        relationship: {
          type: 'biological_child',
          person_a: DAD_TWO.id,
          person_b: EXISTING_CHILD.id,
          note: null
        }
      },
      {
        deletePerson: jest.fn<AsyncMock>(),
        updatePerson: jest.fn<AsyncMock>(),
        createRelationship: createRelSpy
      }
    )

    expect(createRelSpy).toHaveBeenCalledWith({
      type: 'biological_child',
      person_a: DAD_TWO.id,
      person_b: EXISTING_CHILD.id,
      note: null,
      skip_co_parent_rule: true
    })
  })
})
