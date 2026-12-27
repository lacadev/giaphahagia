import { describe, expect, test } from 'bun:test'

import {
  buildDocumentViewerUrl,
  formatCompactSourceSummary,
  formatPersonSourceLine,
  getDocumentKindLabel,
  getPersonSourceFieldLabel
} from '@/utils/sourceFormat'

describe('sourceFormat', () => {
  test('formats full source line with page and specific field', () => {
    expect(
      formatPersonSourceLine({
        document_title: 'Sổ gia phả Hà Tuấn 1986',
        page_label: '42',
        field: 'death'
      })
    ).toBe('Sổ gia phả Hà Tuấn 1986 · trang 42 · (ngày mất)')
  })

  test('omits field when all and omits page when missing', () => {
    expect(
      formatPersonSourceLine({
        document_title: 'Tờ tấu năm 1920',
        page_label: null,
        field: 'all'
      })
    ).toBe('Tờ tấu năm 1920')
  })

  test('formats compact popup summary for single and multiple sources', () => {
    expect(
      formatCompactSourceSummary({
        document_id: 'doc-1',
        document_title: 'Sổ Hà Tuấn 1986',
        page_label: '42',
        count: 1
      })
    ).toBe('Nguồn: Sổ Hà Tuấn 1986 tr. 42')

    expect(
      formatCompactSourceSummary({
        document_id: 'doc-1',
        document_title: 'Sổ Hà Tuấn 1986',
        page_label: '42',
        count: 3
      })
    ).toBe('Nguồn: Sổ Hà Tuấn 1986 tr. 42 (+2)')
  })

  test('builds shareable viewer URL with encoded page param', () => {
    expect(buildDocumentViewerUrl('doc-123', '42')).toBe(
      '/dashboard/tu-lieu/doc-123?trang=42'
    )
    expect(buildDocumentViewerUrl('doc-123', 'Bìa 1')).toBe(
      '/dashboard/tu-lieu/doc-123?trang=B%C3%ACa%201'
    )
    expect(buildDocumentViewerUrl('doc-123', null)).toBe(
      '/dashboard/tu-lieu/doc-123'
    )
  })

  test('returns Vietnamese labels for document kinds and fields', () => {
    expect(getDocumentKindLabel('gia_pha')).toBe('Sổ gia phả')
    expect(getDocumentKindLabel('sac_phong')).toBe('Sắc phong')
    expect(getPersonSourceFieldLabel('relations')).toBe('Quan hệ')
  })
})
