export type Gender = 'male' | 'female' | 'other'
export type RelationshipType = 'marriage' | 'biological_child' | 'adopted_child'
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

  // Lunar Date
  death_lunar_year: number | null
  death_lunar_month: number | null
  death_lunar_day: number | null

  // New fields
  is_deceased: boolean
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
}

export interface Relationship {
  id: string
  type: RelationshipType
  person_a: string // UUID
  person_b: string // UUID
  note?: string | null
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
