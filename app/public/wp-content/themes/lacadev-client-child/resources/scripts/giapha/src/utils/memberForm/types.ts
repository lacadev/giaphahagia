import type { TranslationKey, TranslationValues } from '@/lib/i18n/messages'
import type { Person, Relationship } from '@/types'
import type { ResolvedDraftRelationship } from '@/utils/memberForm/relationships'
import type {
  DeathDateValues,
  MemberFormFields
} from '@/utils/memberFormHelpers'

export interface SaveMemberOptions {
  persons: Person[]
  relationships: Relationship[]
  t: (key: TranslationKey, values?: TranslationValues) => string
  isEditing: boolean
  initialData?: Person
  fields: MemberFormFields
  draftRelationships?: ResolvedDraftRelationship[]
  deathValues: {
    day: number | ''
    month: number | ''
    year: number | ''
    lunarDay: number | ''
    lunarMonth: number | ''
    lunarYear: number | ''
  }
  avatarUrl: string
  avatarFile: File | null
  removeExistingAvatar: boolean
  gravePhotoFile?: File | null
  gravePhotoFiles?: File[]
  removeGravePhoto?: boolean
  isAdmin: boolean
  privateLoaded?: boolean
  privateFields: {
    phoneNumber: string
    occupation: string
    currentResidence: string
    residenceStreet?: string
    residenceOldWardCode?: string
    residenceNewWardCode?: string
  }
}

export interface SaveMemberResult {
  personId: string | undefined
  generationUpdateError: string | null
  warnings: string[]
  createdPerson?: Person
  savedUpdatedAt?: string
}

export interface MemberSaveWarning {
  message: string
  personId: string
}

export interface MemberFormSubmitContext {
  persons: Person[]
  relationships: Relationship[]
  router: { push: (url: string) => void; refresh: () => void }
  t: (key: TranslationKey, values?: TranslationValues) => string
  isEditing: boolean
  initialData?: Person
  fields: MemberFormFields
  draftRelationships?: ResolvedDraftRelationship[]
  death: {
    currentValues: DeathDateValues
    deathYear: number | ''
    deathMonth: number | ''
    deathDay: number | ''
    deathLunarYear: number | ''
    deathLunarMonth: number | ''
    deathLunarDay: number | ''
  }
  birthYear: number | ''
  birthMonth: number | ''
  birthDay: number | ''
  isDeceased: boolean
  isInLaw: boolean
  birthOrder: number | ''
  otherNames: string
  note: string
  avatarUrl: string
  avatarFile: File | null
  removeExistingAvatar: boolean
  gravePhotoFile?: File | null
  gravePhotoFiles?: File[]
  removeGravePhoto?: boolean
  isAdmin: boolean
  privateLoaded?: boolean
  privateFields: {
    phoneNumber: string
    occupation: string
    currentResidence: string
    residenceStreet?: string
    residenceOldWardCode?: string
    residenceNewWardCode?: string
  }
  setLoading: (value: boolean) => void
  setError: (value: string | null) => void
  setWarning: (value: MemberSaveWarning | null) => void
  setConfirmation: (value: string | null) => void
  confirmed?: boolean
  onSuccess?: (personId: string) => void
  setChanged?: (value: boolean) => void
  onCreated?: (person: Person) => void
  onUpdated?: (updatedAt: string) => void
}
