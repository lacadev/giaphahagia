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

import { I18nProvider } from '@/lib/i18n/I18nProvider'
import ModerationPage from '@/pages/ModerationPage'
import type { Person, Relationship } from '@/types'

type AsyncMock = (...args: unknown[]) => Promise<unknown>
const mockFetchSubmissions = jest.fn<AsyncMock>()
const mockFetchPendingGallery = jest.fn<AsyncMock>()
const mockPostApproveSubmission = jest.fn<AsyncMock>()
const mockPostRejectSubmission = jest.fn<AsyncMock>()

jest.mock('@/lib/api/endpoints', () => ({
  __esModule: true,
  fetchSubmissions: (...args: unknown[]) => mockFetchSubmissions(...args),
  fetchPendingGallery: (...args: unknown[]) => mockFetchPendingGallery(...args),
  postApproveSubmission: (...args: unknown[]) =>
    mockPostApproveSubmission(...args),
  postRejectSubmission: (...args: unknown[]) =>
    mockPostRejectSubmission(...args),
  postApproveGalleryAlbum: jest.fn(),
  postRejectGalleryAlbum: jest.fn(),
  postRejectGalleryImage: jest.fn(),
  fetchGalleryCategories: jest.fn(() => Promise.resolve({ categories: [] })),
  updateGalleryCategories: jest.fn()
}))

const DAD_TWO: Person = {
  id: '33333333-3333-4333-8333-333333333333',
  full_name: 'Hà Văn Hải',
  gender: 'male',
  birth_year: 1965,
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
  birth_order: 1,
  generation: 1,
  avatar_url: null,
  other_names: null,
  note: null,
  created_at: '',
  updated_at: ''
}
const WIFE_A: Person = {
  ...DAD_TWO,
  id: '44444444-4444-4444-8444-444444444444',
  full_name: 'Lê Thị Một',
  gender: 'female',
  is_in_law: true
}
const WIFE_B: Person = {
  ...DAD_TWO,
  id: '55555555-5555-4555-8555-555555555555',
  full_name: 'Trần Thị Hai',
  gender: 'female',
  is_in_law: true
}

const RELS: Relationship[] = [
  {
    id: 'r-m1',
    type: 'marriage',
    person_a: DAD_TWO.id,
    person_b: WIFE_A.id,
    status: 'divorced',
    ended_year: 2010,
    note: null,
    created_at: '',
    updated_at: ''
  },
  {
    id: 'r-m2',
    type: 'marriage',
    person_a: DAD_TWO.id,
    person_b: WIFE_B.id,
    status: 'active',
    ended_year: null,
    note: null,
    created_at: '',
    updated_at: ''
  }
]

let mockSnapshotPersons: Person[] = []
let mockSnapshotRels: Relationship[] = []

jest.mock('@/lib/store/SnapshotProvider', () => ({
  __esModule: true,
  useSnapshot: () => ({
    persons: mockSnapshotPersons,
    relationships: mockSnapshotRels,
    refresh: jest.fn(() => Promise.resolve())
  })
}))

jest.mock('@/components/UserProvider', () => ({
  __esModule: true,
  useUser: () => ({
    isAdmin: true,
    isEditor: true,
    isBranchManager: false,
    pendingCounts: { new_person: 1, edit_person: 0, photos: 0, total: 1 },
    refresh: jest.fn(() => Promise.resolve())
  })
}))

function setSelectValue(el: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value'
  )?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('S3: ModerationPage gửi đúng khoá override khi duyệt đề xuất', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    mockSnapshotPersons = [DAD_TWO, WIFE_A, WIFE_B]
    mockSnapshotRels = RELS
    jest.clearAllMocks()
    mockFetchSubmissions.mockResolvedValue({
      items: [
        {
          id: 'sub-99999999-9999-4999-8999-999999999999',
          type: 'new_person',
          status: 'pending',
          target_id: null,
          submitter_name: 'Khách',
          submitter_contact: null,
          submitter_note: null,
          created_at: '2026-12-28T00:00:00Z',
          payload: {
            person: {
              full_name: 'Hà Minh Khôi',
              gender: 'male',
              birth_year: 2005
            },
            relations: [
              {
                relation: 'child',
                related_person_id: DAD_TWO.id,
                related_person_name: DAD_TWO.full_name,
                subtype: 'biological_child'
              }
            ]
          }
        }
      ],
      total: 1,
      page: 1,
      pageCount: 1,
      counts: { new_person: 1, edit_person: 0, photos: 0, total: 1 },
      recaptcha_configured: false,
      private_dir_exposed: false
    })
    mockFetchPendingGallery.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageCount: 1,
      ttl_days: 14,
      categories: []
    })
    mockPostApproveSubmission.mockResolvedValue({ approved: true })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  test('chọn mẹ ở màn duyệt rồi bấm Duyệt gửi khoá override (KHÔNG gửi override_payload)', async () => {
    await act(async () => {
      root.render(
        <I18nProvider initialLocale='vi'>
          <ModerationPage />
        </I18nProvider>
      )
    })

    const motherSelect = container.querySelector(
      '#mod-coparent-sub-99999999-9999-4999-8999-999999999999-0'
    ) as HTMLSelectElement | null
    expect(motherSelect).not.toBeNull()

    await act(async () => {
      setSelectValue(motherSelect!, WIFE_B.id)
    })

    const approveBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Duyệt'
    ) as HTMLButtonElement | undefined
    expect(approveBtn).toBeDefined()

    await act(async () => {
      approveBtn!.click()
    })

    expect(mockPostApproveSubmission).toHaveBeenCalledTimes(1)
    const [calledId, calledBody] = mockPostApproveSubmission.mock.calls[0] as [
      string,
      Record<string, unknown>
    ]
    expect(calledId).toBe('sub-99999999-9999-4999-8999-999999999999')
    expect(calledBody).not.toHaveProperty('override_payload')
    expect(calledBody).toMatchObject({
      force_overwrite: false,
      override: {
        relations: [
          expect.objectContaining({
            relation: 'child',
            related_person_id: DAD_TWO.id,
            child_kind: 'ruot',
            other_parent_id: WIFE_B.id,
            other_parent_unknown: false
          })
        ]
      }
    })
  })
})
