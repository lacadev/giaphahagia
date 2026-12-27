import { __, sprintf } from '@wordpress/i18n'

import type {
  DocumentKind,
  PersonSourceField,
  PersonSourceItem,
  PersonSourceSummary
} from '@/types'

export const DOCUMENT_KINDS: DocumentKind[] = [
  'gia_pha',
  'to_tau',
  'sac_phong',
  'van_bia',
  'khac'
]

export const PERSON_SOURCE_FIELDS: PersonSourceField[] = [
  'all',
  'name',
  'birth',
  'death',
  'relations',
  'note'
]

export function getDocumentKindLabel(kind: DocumentKind): string {
  switch (kind) {
    case 'gia_pha':
      return __('Sổ gia phả', 'laca')
    case 'to_tau':
      return __('Tờ tấu', 'laca')
    case 'sac_phong':
      return __('Sắc phong', 'laca')
    case 'van_bia':
      return __('Văn bia', 'laca')
    case 'khac':
    default:
      return __('Tư liệu khác', 'laca')
  }
}

export function getPersonSourceFieldLabel(field: PersonSourceField): string {
  switch (field) {
    case 'all':
      return __('Toàn bộ', 'laca')
    case 'name':
      return __('Họ tên', 'laca')
    case 'birth':
      return __('Ngày sinh', 'laca')
    case 'death':
      return __('Ngày mất', 'laca')
    case 'relations':
      return __('Quan hệ', 'laca')
    case 'note':
      return __('Ghi chú', 'laca')
  }
}

export function buildDocumentViewerUrl(
  documentId: string,
  pageLabel?: string | null
): string {
  const base = `/dashboard/tu-lieu/${encodeURIComponent(documentId)}`
  const trimmed = (pageLabel ?? '').trim()
  if (!trimmed) return base
  return `${base}?trang=${encodeURIComponent(trimmed)}`
}

/**
 * Định dạng một dòng nguồn đầy đủ trên trang chi tiết thành viên:
 * ví dụ: "Sổ gia phả Hà Tuấn 1986 · trang 42 · (ngày mất)"
 */
export function formatPersonSourceLine(
  source: Pick<PersonSourceItem, 'document_title' | 'page_label' | 'field'>
): string {
  const parts: string[] = [source.document_title]
  const label = (source.page_label ?? '').trim()
  if (label) {
    parts.push(
      sprintf(
        /* translators: %s: printed page number/label */
        __('trang %s', 'laca'),
        label
      )
    )
  }
  if (source.field && source.field !== 'all') {
    parts.push(`(${getPersonSourceFieldLabel(source.field).toLowerCase()})`)
  }
  return parts.join(' · ')
}

/**
 * Dòng tóm tắt ngắn gọn cho popup xem nhanh trên cây:
 * ví dụ: "Nguồn: Sổ gia phả Hà Tuấn 1986 tr. 42" hoặc kèm "(+2)" nếu nhiều nguồn.
 */
export function formatCompactSourceSummary(
  summary: PersonSourceSummary
): string {
  const label = (summary.page_label ?? '').trim()
  const base = label
    ? sprintf(
        /* translators: 1: document title, 2: page label */
        __('Nguồn: %1$s tr. %2$s', 'laca'),
        summary.document_title,
        label
      )
    : sprintf(
        /* translators: %s: document title */
        __('Nguồn: %s', 'laca'),
        summary.document_title
      )

  if (summary.count > 1) {
    return `${base} (+${summary.count - 1})`
  }
  return base
}
