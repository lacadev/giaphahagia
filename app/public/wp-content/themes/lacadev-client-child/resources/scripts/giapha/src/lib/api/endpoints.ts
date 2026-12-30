import { apiFetch, apiFetchWithMeta } from '@/lib/api/client'
import { getAppConfig } from '@/lib/config'
import type {
  AccountStatusType,
  AlbumLinkedPerson,
  AuditLogEntry,
  BackupItem,
  BranchItem,
  ChildKind,
  DocumentItem,
  DocumentKind,
  DocumentPageItem,
  DocumentVisibility,
  DvhcNewWardResolved,
  DvhcOldDistrict,
  DvhcOldWardResolved,
  DvhcSyncStatus,
  DvhcUnit,
  MarriageStatus,
  Person,
  PersonAlbumSummary,
  PersonSourceField,
  PersonSourceItem,
  PersonSourceSummary,
  Relationship,
  SubmissionItem,
  UserRole
} from '@/types'

export interface BootstrapUser {
  id: number
  email: string
  display_name: string
  role: UserRole
  caps: string[]
  editable_branch_ids?: string[]
  status: AccountStatusType
  locked_at: string | null
}

export interface FamilySettingsData {
  introduction: string
  kinship_terms: Record<string, string>
  gallery_categories?: string[]
  privacy_hide_living_for_guests?: boolean
  include_divorced_in_death_calendar?: boolean
  generation_start?: number
  gallery_pending_ttl_days?: number
  submission_pending_ttl_days?: number
  audit_retention_days?: number
  rate_limit_submissions_per_hour?: number
  rate_limit_photos_per_day?: number
  life_status_check_from_generation?: number
  longevity_milestones?: number[]
  longevity_senior_age?: number
}

export interface PendingCountsData {
  new_person: number
  edit_person: number
  photos: number
  total: number
}

export interface BootstrapResponse {
  user: BootstrapUser | null
  settings: FamilySettingsData
  data_version: string
  recaptcha_configured?: boolean
  recaptcha_site_key?: string
  pending_counts?: PendingCountsData | null
}

export interface SnapshotResponse {
  persons: Person[]
  relationships: Relationship[]
  branches?: BranchItem[]
  person_branches?: Record<string, string>
  person_sources?: Record<string, PersonSourceSummary>
  person_albums?: Record<string, PersonAlbumSummary>
  version: string
}

export function fetchBootstrap(): Promise<BootstrapResponse> {
  return apiFetch<BootstrapResponse>('bootstrap', { method: 'GET' })
}

export async function fetchSnapshot(etag?: string | null): Promise<{
  notModified: boolean
  etag: string | null
  data?: SnapshotResponse
}> {
  const headers: Record<string, string> = {}
  if (etag) {
    headers['If-None-Match'] = etag
  }

  const res = await apiFetchWithMeta<SnapshotResponse>('snapshot', {
    method: 'GET',
    headers
  })

  const nextEtag = res.headers.get('ETag') || etag || null
  if (res.status === 304) {
    return { notModified: true, etag: nextEtag }
  }
  return { notModified: false, etag: nextEtag, data: res.data }
}

export function fetchPerson(id: string): Promise<Person> {
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}`, {
    method: 'GET'
  })
}

export function createPerson(
  payload: Record<string, unknown>
): Promise<Person> {
  return apiFetch<Person>('persons', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export type QuickAddRelationKind = 'child' | 'spouse' | 'parent' | 'sibling'

export interface QuickAddPayload {
  person: Record<string, unknown>
  relation: {
    kind: QuickAddRelationKind
    anchor_id: string
    other_parent_id?: string | null
    other_parent_unknown?: boolean
    marry_existing_parent_id?: string | null
    child_kind?: ChildKind
    spouse_order?: string | null
    status?: MarriageStatus
    ended_year?: number | null
  }
}

export interface QuickAddResponse {
  person: Person
  relationships: Relationship[]
  relationship_ids: string[]
  co_parent_skipped?: boolean
}

export function quickAddPerson(
  payload: QuickAddPayload
): Promise<QuickAddResponse> {
  return apiFetch<QuickAddResponse>('persons/quick-add', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updatePerson(
  id: string,
  payload: Record<string, unknown>
): Promise<Person> {
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export interface PersonRestoreBundle {
  person: Record<string, unknown>
  relationships: Array<Record<string, unknown>>
  person_sources: Array<Record<string, unknown>>
  album_ids: string[]
  gallery_item_ids: string[]
  private?: Record<string, unknown> | null
}

export interface DeletePersonResponse {
  deleted: boolean
  id: string
  restore?: PersonRestoreBundle
}

export function deletePerson(
  id: string,
  requireUnlinked = false
): Promise<DeletePersonResponse> {
  const qs = requireUnlinked ? '?require_unlinked=true' : ''
  return apiFetch<DeletePersonResponse>(
    `persons/${encodeURIComponent(id)}${qs}`,
    { method: 'DELETE' }
  )
}

export function restorePerson(bundle: PersonRestoreBundle): Promise<{
  restored: boolean
  person: Person
  relationships_restored: number
}> {
  return apiFetch<{
    restored: boolean
    person: Person
    relationships_restored: number
  }>('persons/restore', {
    method: 'POST',
    body: JSON.stringify(bundle)
  })
}

export interface ReorderChildrenItem {
  id: string
  birth_order: number | null
}

export interface ReorderChildrenResponse {
  updated: number
  items: ReorderChildrenItem[]
  previous: ReorderChildrenItem[]
}

export function reorderChildren(payload: {
  ordered_ids?: string[]
  items?: ReorderChildrenItem[]
}): Promise<ReorderChildrenResponse> {
  return apiFetch<ReorderChildrenResponse>('persons/reorder-children', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export interface ReplaceRelationshipPayload {
  old_id: string
  type: Relationship['type']
  person_a: string
  person_b: string
  note?: string | null
  status?: MarriageStatus
  ended_year?: number | null
}

export interface ReplaceRelationshipResponse {
  deleted_id: string
  old_relationship: Relationship
  relationship: Relationship
}

export function replaceRelationship(
  payload: ReplaceRelationshipPayload
): Promise<ReplaceRelationshipResponse> {
  return apiFetch<ReplaceRelationshipResponse>('relationships/replace', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export interface BulkLinkParentItem {
  parent_id: string
  child_id: string
  type?: 'biological_child' | 'adopted_child'
}

export interface BulkLinkParentResponse {
  created_count: number
  skipped_count: number
  created_ids: string[]
  relationships: Relationship[]
}

export function bulkLinkParent(
  items: BulkLinkParentItem[]
): Promise<BulkLinkParentResponse> {
  return apiFetch<BulkLinkParentResponse>('relationships/bulk-link-parent', {
    method: 'POST',
    body: JSON.stringify({ items })
  })
}

export function createRelationship(payload: Record<string, unknown>): Promise<
  Relationship & {
    created_relationships?: Relationship[]
    co_parent_skipped?: boolean
  }
> {
  return apiFetch<
    Relationship & {
      created_relationships?: Relationship[]
      co_parent_skipped?: boolean
    }
  >('relationships', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function createBatch(payload: {
  persons?: Array<Record<string, unknown>>
  relationships?: Array<Record<string, unknown>>
}): Promise<{
  persons: Person[]
  relationships: Relationship[]
  co_parent_skipped?: boolean
}> {
  return apiFetch<{
    persons: Person[]
    relationships: Relationship[]
    co_parent_skipped?: boolean
  }>('relationships/batch', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updateRelationship(
  id: string,
  payload: Record<string, unknown>
): Promise<Relationship> {
  return apiFetch<Relationship>(`relationships/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteRelationship(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `relationships/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export function uploadPersonAvatar(id: string, file: File): Promise<Person> {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}/avatar`, {
    method: 'POST',
    body: formData
  })
}

export function deletePersonAvatar(id: string): Promise<Person> {
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}/avatar`, {
    method: 'DELETE'
  })
}

export function updateGenerations(
  updates: Array<{
    id: string
    generation?: number | null
    birth_order?: number | null
    is_in_law?: boolean
  }>
): Promise<{ updated: number }> {
  return apiFetch<{ updated: number }>('persons/generations', {
    method: 'POST',
    body: JSON.stringify({ updates })
  })
}

export function updateFamilyIntroduction(
  introduction: string
): Promise<{ introduction: string }> {
  return apiFetch<{ introduction: string }>('settings/introduction', {
    method: 'PUT',
    body: JSON.stringify({ introduction })
  })
}

export function updateFamilyKinshipTerms(
  kinshipTerms: Record<string, string>
): Promise<{ kinship_terms: Record<string, string> }> {
  return apiFetch<{ kinship_terms: Record<string, string> }>(
    'settings/kinship-terms',
    {
      method: 'PUT',
      body: JSON.stringify({ kinship_terms: kinshipTerms })
    }
  )
}

export interface CustomEventApiRecord {
  id: string
  name: string
  content: string | null
  event_date: string
  location: string | null
  recurrence: 'none' | 'yearly_solar' | 'yearly_lunar'
  created_by: string | null
  created_at?: string | null
  updated_at?: string | null
}

export function fetchEvents(): Promise<{ events: CustomEventApiRecord[] }> {
  return apiFetch<{ events: CustomEventApiRecord[] }>('events', {
    method: 'GET'
  })
}

export function createEvent(
  payload: Record<string, unknown>
): Promise<CustomEventApiRecord> {
  return apiFetch<CustomEventApiRecord>('events', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updateEvent(
  id: string,
  payload: Record<string, unknown>
): Promise<CustomEventApiRecord> {
  return apiFetch<CustomEventApiRecord>(`events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteEvent(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `events/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export interface AdminUserApiRecord {
  id: string
  email: string
  display_name?: string
  role: UserRole
  is_active: boolean
  status?: AccountStatusType
  locked_at?: string | null
  created_at: string
}

export function fetchUsers(): Promise<{ users: AdminUserApiRecord[] }> {
  return apiFetch<{ users: AdminUserApiRecord[] }>('users', { method: 'GET' })
}

export function createUser(payload: {
  email: string
  password: string
  role: UserRole
  is_active: boolean
}): Promise<AdminUserApiRecord> {
  return apiFetch<AdminUserApiRecord>('users', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updateUser(
  id: string,
  payload: { role?: UserRole; is_active?: boolean; status?: AccountStatusType }
): Promise<AdminUserApiRecord> {
  return apiFetch<AdminUserApiRecord>(`users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteUserApi(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `users/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export interface GalleryApiItem {
  id: string
  album_id?: string | null
  sort_order?: number
  title: string
  description: string | null
  image_url: string
  thumb_url?: string
  storage_path?: string
  event_date: string | null
  taken_at?: string | null
  category?: string | null
  width?: number | null
  height?: number | null
  bytes?: number | null
  created_by?: string | null
  created_at: string
  person_ids: string[]
}

export interface GalleryAlbumApiItem {
  id: string
  title: string
  description: string | null
  category: string | null
  event_date: string | null
  cover_id: string | null
  person_ids?: string[]
  persons?: AlbumLinkedPerson[]
  image_count: number
  view_count?: number
  images: GalleryApiItem[]
  created_at: string
  updated_at?: string
  status?: string
  submitter_name?: string | null
  submitter_contact?: string | null
  days_left?: number
}

export interface GalleryPageResponse {
  items: GalleryAlbumApiItem[]
  page: number
  pageCount: number
  total: number
  categories?: string[]
  years?: number[]
}

export function fetchGalleryAlbum(id: string): Promise<GalleryAlbumApiItem> {
  return apiFetch<GalleryAlbumApiItem>(
    `gallery/albums/${encodeURIComponent(id)}`,
    { method: 'GET' }
  )
}

export function updateGalleryAlbumApi(
  id: string,
  payload: {
    title?: string
    description?: string | null
    category?: string | null
    event_date?: string | null
    cover_id?: string | null
    person_ids?: string[]
  }
): Promise<GalleryAlbumApiItem> {
  return apiFetch<GalleryAlbumApiItem>(
    `gallery/albums/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }
  )
}

export function deleteGalleryAlbumApi(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `gallery/albums/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export function fetchGallery(params?: {
  page?: number
  perPage?: number
  member?: string | null
  category?: string | null
  year?: number | null
  month?: number | null
}): Promise<GalleryPageResponse> {
  const qs = new URLSearchParams()
  if (params?.page && params.page > 1) qs.set('page', String(params.page))
  if (params?.perPage) qs.set('per_page', String(params.perPage))
  if (params?.member) qs.set('member', params.member)
  if (params?.category) qs.set('category', params.category)
  if (params?.year) qs.set('year', String(params.year))
  if (params?.month) qs.set('month', String(params.month))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch<GalleryPageResponse>(`gallery${suffix}`, { method: 'GET' })
}

export function uploadGalleryItem(payload: {
  file: File
  title: string
  description?: string | null
  event_date?: string | null
  person_ids?: string[]
}): Promise<GalleryApiItem> {
  const fd = new FormData()
  fd.append('file', payload.file)
  fd.append('title', payload.title)
  if (payload.description) fd.append('description', payload.description)
  if (payload.event_date) fd.append('event_date', payload.event_date)
  if (payload.person_ids && payload.person_ids.length > 0) {
    fd.append('person_ids', JSON.stringify(payload.person_ids))
  }
  return apiFetch<GalleryApiItem>('gallery', {
    method: 'POST',
    body: fd
  })
}

export function updateGalleryItem(
  id: string,
  payload: {
    title?: string
    description?: string | null
    event_date?: string | null
    person_ids?: string[]
  }
): Promise<GalleryApiItem> {
  return apiFetch<GalleryApiItem>(`gallery/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteGalleryItemApi(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `gallery/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export function fetchExportData(
  rootId?: string
): Promise<Record<string, unknown>> {
  const qs = rootId ? `?root_id=${encodeURIComponent(rootId)}` : ''
  return apiFetch<Record<string, unknown>>(`data/export${qs}`, {
    method: 'GET'
  })
}

export function postRestoreBackup(payload: Record<string, unknown>): Promise<{
  success: boolean
  imported: {
    persons: number
    relationships: number
    person_details_private: number
    custom_events: number
  }
}> {
  return apiFetch('data/restore', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function postAppendImport(payload: Record<string, unknown>): Promise<{
  success: boolean
  imported: {
    persons: number
    relationships: number
    person_details_private: number
    custom_events: number
  }
}> {
  return apiFetch('data/append', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export interface MergePreviewApiResponse {
  keep: Person
  drop: Person
  private_keep: {
    phone_number: string | null
    occupation: string | null
    current_residence: string | null
  } | null
  private_drop: {
    phone_number: string | null
    occupation: string | null
    current_residence: string | null
  } | null
  relationships: Array<{
    id: string
    type: string
    person_a: string
    person_b: string
  }>
  lineage: Array<{
    person_a: string
    person_b: string
    type: 'biological_child' | 'adopted_child'
  }>
}

export function fetchMergePreviewData(
  keepId: string,
  dropId: string
): Promise<MergePreviewApiResponse> {
  const qs = new URLSearchParams({ keep: keepId, drop: dropId }).toString()
  return apiFetch<MergePreviewApiResponse>(`data/merge-preview?${qs}`, {
    method: 'GET'
  })
}

export function postMergePersons(
  keepId: string,
  dropId: string
): Promise<{
  summary: {
    relationships_moved: number
    relationships_dropped: number
    details_fields_filled: number
    person_fields_filled: number
  }
}> {
  return apiFetch('data/merge', {
    method: 'POST',
    body: JSON.stringify({ keep_id: keepId, drop_id: dropId })
  })
}

export function postLunarRecompute(
  updates: Array<{
    id: string
    death_lunar_year: number
    death_lunar_month: number
    death_lunar_day: number
    expected_solar_year?: number
    expected_solar_month?: number
    expected_solar_day?: number
    expected_lunar_year?: number
    expected_lunar_month?: number
    expected_lunar_day?: number
  }>
): Promise<{ updated: number; skipped: number; failed: number }> {
  return apiFetch('persons/lunar', {
    method: 'POST',
    body: JSON.stringify({ updates })
  })
}

// === GP-08 API ENDPOINTS ===

export function updateSettingsOptions(
  patch: Partial<FamilySettingsData>
): Promise<FamilySettingsData> {
  return apiFetch<FamilySettingsData>('settings/options', {
    method: 'PUT',
    body: JSON.stringify(patch)
  })
}

export function uploadPersonGravePhoto(
  id: string,
  file: File
): Promise<Person> {
  const fd = new FormData()
  fd.append('file', file)
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}/grave-photo`, {
    method: 'POST',
    body: fd
  })
}

export function deletePersonGravePhoto(id: string): Promise<Person> {
  return apiFetch<Person>(`persons/${encodeURIComponent(id)}/grave-photo`, {
    method: 'DELETE'
  })
}

export interface GravePhotoApiItem {
  id: string
  url: string | null
  sort_order: number
  created_at?: string | null
}

export interface GravePhotoMutationResponse {
  photos: GravePhotoApiItem[]
  grave_photo_url: string | null
  grave_photo_count: number
  updated_at?: string | null
  deleted?: boolean
}

export function fetchPersonGravePhotos(
  id: string
): Promise<{ photos: GravePhotoApiItem[]; max: number }> {
  return apiFetch<{ photos: GravePhotoApiItem[]; max: number }>(
    `persons/${encodeURIComponent(id)}/grave-photos`,
    { method: 'GET' }
  )
}

export function uploadPersonGravePhotos(
  id: string,
  files: File[]
): Promise<GravePhotoMutationResponse> {
  const fd = new FormData()
  for (const file of files) {
    fd.append('files[]', file)
  }
  return apiFetch<GravePhotoMutationResponse>(
    `persons/${encodeURIComponent(id)}/grave-photos`,
    {
      method: 'POST',
      body: fd
    }
  )
}

export function deletePersonGravePhotoItem(
  personId: string,
  photoId: string
): Promise<GravePhotoMutationResponse> {
  return apiFetch<GravePhotoMutationResponse>(
    `persons/${encodeURIComponent(personId)}/grave-photos/${encodeURIComponent(
      photoId
    )}`,
    { method: 'DELETE' }
  )
}

export function reorderPersonGravePhotos(
  personId: string,
  ids: string[]
): Promise<GravePhotoMutationResponse> {
  return apiFetch<GravePhotoMutationResponse>(
    `persons/${encodeURIComponent(personId)}/grave-photos/order`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ids })
    }
  )
}

export function fetchAuditLogs(params?: {
  entity_type?: string
  entity_id?: string
  page?: number
  per_page?: number
}): Promise<{
  items: AuditLogEntry[]
  page: number
  pageCount: number
  total: number
}> {
  const qs = new URLSearchParams()
  if (params?.entity_type) qs.set('entity_type', params.entity_type)
  if (params?.entity_id) qs.set('entity_id', params.entity_id)
  if (params?.page) qs.set('page', String(params.page))
  if (params?.per_page) qs.set('per_page', String(params.per_page))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`audit${suffix}`, { method: 'GET' })
}

export function postRestoreAudit(id: number): Promise<{
  restored: boolean
  person: Person
  relationships_restored: number
}> {
  return apiFetch(`audit/${id}/restore`, { method: 'POST' })
}

export function fetchGuestToken(action: string): Promise<{
  action: string
  form_token: string
  recaptcha_configured: boolean
  recaptcha_site_key: string
}> {
  return apiFetch(`guest-token?action=${encodeURIComponent(action)}`, {
    method: 'GET'
  })
}

export function postGuestSubmission(
  payload: FormData | Record<string, unknown>
): Promise<{ id: string; status: string; code: string; created_at: string }> {
  if (payload instanceof FormData) {
    return apiFetch('submissions', { method: 'POST', body: payload })
  }
  return apiFetch('submissions', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function fetchSubmissions(params?: {
  status?: string
  type?: string
  page?: number
}): Promise<{
  items: SubmissionItem[]
  page: number
  pageCount: number
  total: number
  counts: PendingCountsData
  recaptcha_configured: boolean
  private_dir_exposed?: boolean
}> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.type) qs.set('type', params.type)
  if (params?.page) qs.set('page', String(params.page))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`submissions${suffix}`, { method: 'GET' })
}

export function postApproveSubmission(
  id: string,
  options?: {
    override?: Record<string, unknown>
    force_overwrite?: boolean
    review_note?: string
  }
): Promise<{ approved: boolean; person?: Person }> {
  return apiFetch(`submissions/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(options ?? {})
  })
}

export function postRejectSubmission(
  id: string,
  reviewNote?: string
): Promise<{ rejected: boolean }> {
  return apiFetch(`submissions/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ review_note: reviewNote ?? '' })
  })
}

export interface PendingAlbumAdditionGroup {
  album: {
    id: string
    title: string
    category: string | null
    event_date: string | null
    cover_url: string
    approved_count: number
  }
  images: Array<
    GalleryApiItem & {
      days_left?: number
      submitter_name?: string | null
      submitter_contact?: string | null
    }
  >
}

export function fetchPendingGallery(page = 1): Promise<{
  items: GalleryAlbumApiItem[]
  additions?: PendingAlbumAdditionGroup[]
  page: number
  pageCount: number
  total: number
  ttl_days: number
  categories: string[]
  private_dir_exposed?: boolean
}> {
  return apiFetch(`gallery/pending?page=${page}`, { method: 'GET' })
}

export function postModerateGallery(payload: {
  action: 'approve_album' | 'reject_album' | 'approve' | 'reject'
  album_id?: string
  drop_image_ids?: string[]
  ids?: string[]
  edits?: Record<string, unknown>
}): Promise<{
  approved?: number
  dropped?: number
  rejected?: number
  failed?: string[]
}> {
  return apiFetch('gallery/moderate', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export interface BackupsListResponse {
  items: BackupItem[]
  last_status: {
    ok: boolean
    last_run_at: string | null
    filename: string | null
    size: number
    error: string | null
  }
  stale_warning: boolean
  private_dir_exposed?: boolean
  outside_web_root?: boolean
}

export function fetchBackups(): Promise<BackupsListResponse> {
  return apiFetch<BackupsListResponse>('backups', { method: 'GET' })
}

export function postRunBackup(): Promise<{
  filename: string
  size: number
  created_at: string
  pruned: number
}> {
  return apiFetch('backups/run', { method: 'POST' })
}

export function getBackupDownloadUrl(filename: string): string {
  const base = getAppConfig().restUrl.replace(/\/+$/, '')
  return `${base}/backups/download?file=${encodeURIComponent(
    filename
  )}&_wpnonce=${encodeURIComponent(getAppConfig().nonce)}`
}

export function getGedcomExportUrl(): string {
  const base = getAppConfig().restUrl.replace(/\/+$/, '')
  const nonce = getAppConfig().nonce
  return nonce
    ? `${base}/export/gedcom?_wpnonce=${encodeURIComponent(nonce)}`
    : `${base}/export/gedcom`
}

export function getCalendarIcsUrl(): string {
  const base = getAppConfig().restUrl.replace(/\/+$/, '')
  return `${base}/calendar.ics`
}

export const getIcsFeedUrl = getCalendarIcsUrl

// === GP-11 API ENDPOINTS: Branches, Documents & Sources ===

export function fetchBranches(): Promise<{ items: BranchItem[] }> {
  return apiFetch<{ items: BranchItem[] }>('branches', { method: 'GET' })
}

export function createBranch(payload: {
  name: string
  founder_person_id: string
  parent_branch_id?: string | null
  description?: string | null
  sort_order?: number
}): Promise<BranchItem> {
  return apiFetch<BranchItem>('branches', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updateBranch(
  id: string,
  payload: Partial<{
    name: string
    founder_person_id: string
    parent_branch_id: string | null
    description: string | null
    sort_order: number
  }>
): Promise<BranchItem> {
  return apiFetch<BranchItem>(`branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteBranch(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`branches/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  })
}

export function setBranchManagers(
  branchId: string,
  userIds: number[]
): Promise<{ branch_id: string; user_ids: number[] }> {
  return apiFetch(`branches/${encodeURIComponent(branchId)}/managers`, {
    method: 'PUT',
    body: JSON.stringify({ user_ids: userIds })
  })
}

export function fetchDocuments(): Promise<{ items: DocumentItem[] }> {
  return apiFetch<{ items: DocumentItem[] }>('documents', { method: 'GET' })
}

export function fetchDocument(id: string): Promise<DocumentItem> {
  return apiFetch<DocumentItem>(`documents/${encodeURIComponent(id)}`, {
    method: 'GET'
  })
}

export function createDocument(payload: {
  title: string
  kind: DocumentKind
  author?: string | null
  date_text?: string | null
  description?: string | null
  visibility?: DocumentVisibility
  sort_order?: number
}): Promise<DocumentItem> {
  return apiFetch<DocumentItem>('documents', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updateDocument(
  id: string,
  payload: Partial<{
    title: string
    kind: DocumentKind
    author: string | null
    date_text: string | null
    description: string | null
    visibility: DocumentVisibility
    cover_page_id: string | null
    sort_order: number
  }>
): Promise<DocumentItem> {
  return apiFetch<DocumentItem>(`documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
}

export function deleteDocument(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`documents/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  })
}

export function uploadDocumentPages(
  documentId: string,
  files: File[],
  pageLabels?: string[]
): Promise<{ pages: DocumentPageItem[] }> {
  const fd = new FormData()
  for (const f of files) {
    fd.append('files[]', f)
  }
  if (pageLabels && pageLabels.length > 0) {
    fd.append('page_labels', JSON.stringify(pageLabels))
  }
  return apiFetch<{ pages: DocumentPageItem[] }>(
    `documents/${encodeURIComponent(documentId)}/pages`,
    {
      method: 'POST',
      body: fd
    }
  )
}

export function updateDocumentPage(
  documentId: string,
  pageId: string,
  payload: Partial<{
    page_label: string
    transcript: string | null
    sort_order: number
  }>
): Promise<DocumentPageItem> {
  return apiFetch<DocumentPageItem>(
    `documents/${encodeURIComponent(documentId)}/pages/${encodeURIComponent(
      pageId
    )}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }
  )
}

export function deleteDocumentPage(
  documentId: string,
  pageId: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(
    `documents/${encodeURIComponent(documentId)}/pages/${encodeURIComponent(
      pageId
    )}`,
    {
      method: 'DELETE'
    }
  )
}

export function reorderDocumentPages(
  documentId: string,
  pageIds: string[]
): Promise<{ ok: boolean }> {
  return apiFetch(`documents/${encodeURIComponent(documentId)}/pages/reorder`, {
    method: 'POST',
    body: JSON.stringify({ page_ids: pageIds })
  })
}

export function attachPersonsToDocumentPage(
  documentId: string,
  pageId: string,
  payload: {
    person_ids: string[]
    field?: PersonSourceField
    quote?: string | null
  }
): Promise<{ sources: PersonSourceItem[] }> {
  return apiFetch(
    `documents/${encodeURIComponent(documentId)}/pages/${encodeURIComponent(
      pageId
    )}/persons`,
    {
      method: 'POST',
      body: JSON.stringify(payload)
    }
  )
}

export function fetchPersonSources(
  personId: string
): Promise<{ items: PersonSourceItem[] }> {
  return apiFetch<{ items: PersonSourceItem[] }>(
    `persons/${encodeURIComponent(personId)}/sources`,
    { method: 'GET' }
  )
}

export function createPersonSource(payload: {
  person_id: string
  document_id: string
  page_id?: string | null
  field?: PersonSourceField
  quote?: string | null
}): Promise<PersonSourceItem> {
  return apiFetch<PersonSourceItem>('person-sources', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

export function updatePersonSource(
  id: string,
  payload: Partial<{
    page_id: string | null
    field: PersonSourceField
    quote: string | null
  }>
): Promise<PersonSourceItem> {
  return apiFetch<PersonSourceItem>(
    `person-sources/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }
  )
}

export function deletePersonSource(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`person-sources/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  })
}

// === GP-11 F API ENDPOINTS: DVHC (Admin Only) ===

export function fetchDvhcIndex(): Promise<{
  status: DvhcSyncStatus
  new_provinces: DvhcUnit[]
  old_provinces: DvhcUnit[]
}> {
  return apiFetch('dvhc/index', { method: 'GET' })
}

export function fetchDvhcNewProvince(provinceCode: string): Promise<{
  province: DvhcUnit
  wards: DvhcUnit[]
  legacy_by_new_ward: Record<string, DvhcOldWardResolved[]>
}> {
  return apiFetch(`dvhc/new/${encodeURIComponent(provinceCode)}`, {
    method: 'GET'
  })
}

export function fetchDvhcOldProvince(provinceCode: string): Promise<{
  province: DvhcUnit
  districts: DvhcOldDistrict[]
  targets_by_old_ward: Record<string, DvhcNewWardResolved[]>
}> {
  return apiFetch(`dvhc/old/${encodeURIComponent(provinceCode)}`, {
    method: 'GET'
  })
}

export function resolveDvhcCodes(params: {
  oldCode?: string | null
  newCode?: string | null
}): Promise<{
  old: DvhcOldWardResolved | null
  new: DvhcNewWardResolved | null
}> {
  const qs = new URLSearchParams()
  if (params.oldCode) qs.set('old_code', params.oldCode)
  if (params.newCode) qs.set('new_code', params.newCode)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiFetch(`dvhc/resolve${suffix}`, { method: 'GET' })
}

export function fetchDvhcStatus(): Promise<DvhcSyncStatus> {
  return apiFetch<DvhcSyncStatus>('dvhc/status', { method: 'GET' })
}

export function postDvhcSync(): Promise<{
  ok: boolean
  unchanged: boolean
  status: DvhcSyncStatus
}> {
  return apiFetch('dvhc/sync', { method: 'POST' })
}

// === GP-23: THÔNG BÁO QUẢN TRỊ VIÊN ===

export type AdminNotificationType =
  | 'new_person'
  | 'edit_person'
  | 'photos'
  | 'accounts'
  | 'expiring'

export interface AdminNotificationItem {
  id: string
  type: AdminNotificationType
  actor: string
  action: string
  created_at: string
  url: string
  unread: boolean
}

export interface AdminNotificationCounts {
  new_person: number
  edit_person: number
  photos: number
  accounts: number
  expiring: number
}

export interface AdminNotificationsResponse {
  total: number
  unread: number
  seen_at: string | null
  counts: AdminNotificationCounts
  items: AdminNotificationItem[]
}

export function getNotifications(
  limit = 30
): Promise<AdminNotificationsResponse> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit || 30)))
  return apiFetch<AdminNotificationsResponse>(
    `notifications?limit=${safeLimit}`,
    { method: 'GET' }
  )
}

export function markNotificationsSeen(): Promise<{
  seen_at: string
  unread: number
}> {
  return apiFetch('notifications/seen', { method: 'POST' })
}
