'use client'

import { __ } from '@wordpress/i18n'
import { BookMarked, ExternalLink, Plus, Trash2, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import {
  createPersonSource,
  deletePersonSource,
  fetchDocument,
  fetchDocuments,
  fetchPersonSources
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type {
  DocumentItem,
  DocumentPageItem,
  PersonSourceField,
  PersonSourceItem
} from '@/types'
import {
  buildDocumentViewerUrl,
  formatPersonSourceLine,
  getPersonSourceFieldLabel,
  PERSON_SOURCE_FIELDS
} from '@/utils/sourceFormat'

interface PersonSourcesSectionProps {
  personId: string
  canEdit: boolean
}

export default function PersonSourcesSection({
  personId,
  canEdit
}: PersonSourcesSectionProps) {
  const { refresh } = useSnapshot()
  const [sources, setSources] = useState<PersonSourceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [adding, setAdding] = useState(false)
  const [docs, setDocs] = useState<DocumentItem[]>([])
  const [docsLoaded, setDocsLoaded] = useState(false)
  const [selectedDocId, setSelectedDocId] = useState('')
  const [pages, setPages] = useState<DocumentPageItem[]>([])
  const [loadingPages, setLoadingPages] = useState(false)
  const [selectedPageId, setSelectedPageId] = useState('')
  const [field, setField] = useState<PersonSourceField>('all')
  const [quote, setQuote] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadSources = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchPersonSources(personId)
      setSources(res.items ?? [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải nguồn tư liệu.', 'laca')
      )
    } finally {
      setLoading(false)
    }
  }, [personId])

  useEffect(() => {
    void loadSources()
  }, [loadSources])

  const openAddForm = async () => {
    setAdding(true)
    if (!docsLoaded) {
      try {
        const res = await fetchDocuments()
        const list = res.items ?? []
        setDocs(list)
        setDocsLoaded(true)
        if (list.length > 0 && !selectedDocId) {
          setSelectedDocId(list[0].id)
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : __('Không thể tải danh sách tư liệu.', 'laca')
        )
      }
    }
  }

  useEffect(() => {
    if (!adding || !selectedDocId) {
      setPages([])
      setSelectedPageId('')
      return
    }
    let cancelled = false
    setLoadingPages(true)
    fetchDocument(selectedDocId)
      .then((doc) => {
        if (cancelled) return
        const list = doc.pages ?? []
        setPages(list)
        setSelectedPageId(list[0]?.id ?? '')
      })
      .catch(() => {
        if (!cancelled) {
          setPages([])
          setSelectedPageId('')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPages(false)
      })
    return () => {
      cancelled = true
    }
  }, [adding, selectedDocId])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDocId || saving) return
    setSaving(true)
    setError(null)
    try {
      await createPersonSource({
        person_id: personId,
        document_id: selectedDocId,
        page_id: selectedPageId || null,
        field,
        quote: quote.trim() || null
      })
      setQuote('')
      setField('all')
      setAdding(false)
      await loadSources()
      await refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu nguồn tư liệu.', 'laca')
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (sourceId: string) => {
    if (deletingId) return
    setDeletingId(sourceId)
    setError(null)
    try {
      await deletePersonSource(sourceId)
      setSources((prev) => prev.filter((item) => item.id !== sourceId))
      await refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể xoá nguồn tư liệu.', 'laca')
      )
    } finally {
      setDeletingId(null)
    }
  }

  if (!loading && sources.length === 0 && !canEdit) {
    return null
  }

  return (
    <section
      className='vui-card p-5'
      aria-labelledby={`person-sources-heading-${personId}`}
      data-testid='person-sources-section'>
      <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
        <h3
          id={`person-sources-heading-${personId}`}
          className='flex items-center gap-2 font-display text-base font-semibold text-ink'>
          <BookMarked className='size-4 text-primary' aria-hidden='true' />
          <span>{__('Nguồn tư liệu', 'laca')}</span>
        </h3>
        {canEdit && !adding && (
          <button
            type='button'
            onClick={() => void openAddForm()}
            className='vui-btn min-h-11 text-sm'
            data-variant='secondary'
            data-size='sm'>
            <Plus className='size-4' aria-hidden='true' />
            <span>{__('Thêm nguồn', 'laca')}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role='alert'
          className='mb-3 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
          {error}
        </div>
      )}

      {loading ? (
        <p className='text-sm text-ink-muted'>
          {__('Đang tải nguồn tư liệu…', 'laca')}
        </p>
      ) : sources.length === 0 ? (
        <p className='text-sm text-ink-muted'>
          {__(
            'Chưa có nguồn tư liệu nào được ghi nhận cho thành viên này.',
            'laca'
          )}
        </p>
      ) : (
        <ul className='space-y-2.5'>
          {sources.map((src) => {
            const href = buildDocumentViewerUrl(src.document_id, src.page_label)
            return (
              <li
                key={src.id}
                className='flex items-start justify-between gap-3 rounded-lg border border-line bg-canvas px-3.5 py-2.5'>
                <div className='min-w-0 flex-1'>
                  <Link
                    href={href}
                    className='inline-flex items-center gap-1.5 text-[15px] font-medium text-primary hover:underline'>
                    <span>{formatPersonSourceLine(src)}</span>
                    <ExternalLink
                      className='size-3.5 shrink-0'
                      aria-hidden='true'
                    />
                  </Link>
                  {src.quote && (
                    <p className='mt-1 text-sm text-ink-muted italic'>
                      “{src.quote}”
                    </p>
                  )}
                </div>
                {canEdit && (
                  <button
                    type='button'
                    onClick={() => void handleDelete(src.id)}
                    disabled={deletingId === src.id}
                    aria-label={__('Xoá nguồn tư liệu', 'laca')}
                    className='vui-btn min-h-11 min-w-11 shrink-0 text-danger'
                    data-variant='quiet'
                    data-size='sm'
                    data-icon>
                    <Trash2 className='size-4' aria-hidden='true' />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {canEdit && adding && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className='mt-4 space-y-3 rounded-lg border border-line-strong bg-canvas p-4'>
          <div className='flex items-center justify-between'>
            <p className='text-sm font-semibold text-ink'>
              {__('Gắn nguồn tư liệu mới', 'laca')}
            </p>
            <button
              type='button'
              onClick={() => setAdding(false)}
              aria-label={__('Đóng', 'laca')}
              className='vui-btn min-h-10 min-w-10'
              data-variant='quiet'
              data-icon>
              <X className='size-4' aria-hidden='true' />
            </button>
          </div>

          {docs.length === 0 ? (
            <p className='text-sm text-ink-muted'>
              {__('Chưa có tài liệu nào trong mục Tư liệu gốc.', 'laca')}{' '}
              <Link
                href='/dashboard/tu-lieu'
                className='text-primary underline'>
                {__('Mở trang Tư liệu gốc', 'laca')}
              </Link>
            </p>
          ) : (
            <>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Tài liệu', 'laca')}
                  </span>
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    required
                    className='vui-input min-h-11 w-full text-[15px]'>
                    {docs.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Trang', 'laca')}
                  </span>
                  <select
                    value={selectedPageId}
                    onChange={(e) => setSelectedPageId(e.target.value)}
                    disabled={loadingPages}
                    className='vui-input min-h-11 w-full text-[15px]'>
                    <option value=''>
                      {loadingPages
                        ? __('Đang tải trang…', 'laca')
                        : __('Toàn bộ tài liệu (không chọn trang)', 'laca')}
                    </option>
                    {pages.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        {__('Trang', 'laca')} {pg.page_label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Mục thông tin', 'laca')}
                  </span>
                  <select
                    value={field}
                    onChange={(e) =>
                      setField(e.target.value as PersonSourceField)
                    }
                    className='vui-input min-h-11 w-full text-[15px]'>
                    {PERSON_SOURCE_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {getPersonSourceFieldLabel(f)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Trích dẫn / ghi chú ngắn (tuỳ chọn)', 'laca')}
                </span>
                <input
                  type='text'
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder={__(
                    'Ví dụ: Ghi rõ ngày giỗ 14 tháng 9 âm lịch',
                    'laca'
                  )}
                  className='vui-input min-h-11 w-full text-[15px]'
                />
              </label>

              <div className='flex justify-end gap-2'>
                <button
                  type='button'
                  onClick={() => setAdding(false)}
                  className='vui-btn min-h-11'
                  data-variant='secondary'>
                  {__('Huỷ', 'laca')}
                </button>
                <button
                  type='submit'
                  disabled={saving || !selectedDocId}
                  className='vui-btn min-h-11'
                  data-variant='primary'>
                  {saving
                    ? __('Đang lưu…', 'laca')
                    : __('Lưu nguồn tư liệu', 'laca')}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  )
}
