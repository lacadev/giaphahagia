export type Gender = 'male' | 'female' | 'other'
export type RelationshipType = 'marriage' | 'biological_child' | 'adopted_child'
export type MarriageStatus = 'active' | 'widowed' | 'divorced' | 'former'
export type ChildKind = 'ruot' | 'nuoi' | 'roi'
/** Mã máy lưu ở cột note của quan hệ cha/mẹ→con cho con ngoài giá thú (không dịch). */
export const OUT_OF_WEDLOCK_NOTE = 'ngoai_gia_thu' as const
export type UserRole = 'admin' | 'editor' | 'member'
export type AccountStatusType = 'pending' | 'active' | 'locked'
export type GalleryStatus = 'pending' | 'approved' | 'rejected'
export type SubmissionType = 'new_person' | 'edit_person' | 'photos'
export type SubmissionStatus = 'pending' | 'approved' | 'rejected'

export interface Profile {
  id: string
  role: UserRole
  is_active: boolean
  status?: AccountStatusType
  locked_at?: string | null
  created_at: string
  updated_at: string
}

export interface AdminUserData {
  id: string
  email: string
  role: UserRole
  is_active: boolean
  created_at: string
}

export interface Person {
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
  avatar_url: string | null
  note: string | null
  created_at: string
  updated_at: string

  // Private fields (optional, as they might not be returned for members)
  phone_number?: string | null
  occupation?: string | null
  current_residence?: string | null
  residence_street?: string | null
  residence_old_ward_code?: string | null
  residence_new_ward_code?: string | null

  // Lunar Date
  death_lunar_year: number | null
  death_lunar_month: number | null
  death_lunar_day: number | null

  // New fields
  is_deceased: boolean
  status_confirmed?: boolean
  is_in_law: boolean
  birth_order: number | null
  generation: number | null
  other_names: string | null
  /** Where the member is buried; missing on databases not upgraded yet. */
  burial_place?: string | null
  grave_area?: string | null
  grave_row?: string | null
  grave_number?: string | null
  grave_lat?: number | null
  grave_lng?: number | null
  grave_photo_url?: string | null
  grave_photo_count?: number
}

export interface Relationship {
  id: string
  type: RelationshipType
  person_a: string // UUID
  person_b: string // UUID
  note?: string | null
  status?: MarriageStatus | null
  ended_year?: number | null
  created_at: string
  updated_at: string
}

// Helper types for UI
export interface PersonWithDetails extends Person {
  spouses?: Person[]
  children?: Person[]
  parents?: Person[]
}

export interface GalleryItem {
  id: string
  title: string
  description: string | null
  image_url: string
  thumb_url?: string
  event_date: string | null
  taken_at?: string | null
  status?: GalleryStatus
  category?: string | null
  width?: number | null
  height?: number | null
  bytes?: number | null
  submitter_name?: string | null
  submitter_contact?: string | null
  submission_id?: string | null
  approved_at?: string | null
  created_at: string
  created_by: string | null
  storage_path?: string
  image_error?: boolean
  person_ids?: string[]
}

export interface AuditLogEntry {
  id: number
  entity_type: string
  entity_id: string
  action: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  user_id: number | null
  user_name: string | null
  source: string
  created_at: string
}

export interface SubmissionItem {
  id: string
  type: SubmissionType
  target_id: string | null
  target_name?: string | null
  payload: Record<string, unknown>
  status: SubmissionStatus
  submitter_user_id: number | null
  submitter_name: string
  submitter_contact: string | null
  submitter_note: string | null
  captcha_score: number | null
  review_note: string | null
  reviewed_by: number | null
  reviewed_by_name?: string | null
  reviewed_at: string | null
  created_at: string
  gallery_items?: GalleryItem[]
}

export interface BackupItem {
  filename: string
  size: number
  created_at: string
}

// === GP-11 Types: Branches, Documents & Sources ===

export interface BranchManagerUser {
  id: number
  display_name: string
  email: string
}

export interface BranchItem {
  id: string
  name: string
  founder_person_id: string
  parent_branch_id: string | null
  description: string | null
  sort_order: number
  member_count?: number
  managers?: BranchManagerUser[]
  created_at?: string | null
  updated_at?: string | null
}

export type DocumentKind =
  | 'gia_pha'
  | 'to_tau'
  | 'sac_phong'
  | 'van_bia'
  | 'khac'

export type DocumentVisibility = 'public' | 'members'

export type PersonSourceField =
  | 'all'
  | 'name'
  | 'birth'
  | 'death'
  | 'relations'
  | 'note'

export interface DocumentPagePerson {
  source_id: string
  person_id: string
  full_name: string
  generation: number | null
  gender: Gender
  field: PersonSourceField
  quote: string | null
}

export interface DocumentPageItem {
  id: string
  document_id: string
  page_label: string
  sort_order: number
  image_url: string | null
  thumb_url: string | null
  width: number | null
  height: number | null
  transcript: string | null
  persons: DocumentPagePerson[]
  created_at?: string | null
  updated_at?: string | null
}

export interface DocumentItem {
  id: string
  title: string
  kind: DocumentKind
  author: string | null
  date_text: string | null
  description: string | null
  visibility: DocumentVisibility
  cover_page_id: string | null
  cover_url: string | null
  page_count: number
  sort_order: number
  pages?: DocumentPageItem[]
  created_at?: string | null
  updated_at?: string | null
}

export interface PersonSourceItem {
  id: string
  person_id: string
  document_id: string
  document_title: string
  document_kind: DocumentKind
  document_date_text: string | null
  document_visibility: DocumentVisibility
  page_id: string | null
  page_label: string | null
  field: PersonSourceField
  quote: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface PersonSourceSummary {
  document_id: string
  document_title: string
  page_label: string | null
  count: number
}

export interface AlbumLinkedPerson {
  id: string
  full_name: string
  generation: number | null
}

export interface PersonAlbumItem {
  id: string
  title: string
  event_date: string | null
  image_count: number
  cover_thumb_url: string | null
}

export interface PersonAlbumSummary {
  count: number
  albums: PersonAlbumItem[]
}

// === GP-11 F Types: DVHC (Đơn vị hành chính cũ/mới) ===

export interface DvhcUnit {
  c: string
  n: string
}

export interface DvhcOldDistrict {
  c: string
  n: string
  w: DvhcUnit[]
}

export interface DvhcNewWardResolved {
  province_code: string
  province_name: string
  ward_code: string
  ward_name: string
  legacies?: DvhcOldWardResolved[]
}

export interface DvhcOldWardResolved {
  province_code: string
  province_name: string
  district_code: string
  district_name: string
  ward_code: string
  ward_name: string
  targets?: DvhcNewWardResolved[]
}

export interface DvhcSyncStatus {
  active_source: 'synced' | 'bundled'
  source_label: string
  converter_source: string
  updated_at: string
  new_provinces: number
  new_wards: number
  old_provinces: number
  old_districts: number
  old_wards: number
  last_checked_at: string | null
  last_success_at: string | null
  last_error_at: string | null
  last_error: string | null
}
