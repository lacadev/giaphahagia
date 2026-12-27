'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  BookMarked,
  Calendar,
  FileText,
  Lock,
  Plus,
  ScrollText,
  User,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { useUser } from '@/components/UserProvider'
import { createDocument, fetchDocuments } from '@/lib/api/endpoints'
import { useRouter } from '@/shims/next/navigation'
import type { DocumentItem, DocumentKind, DocumentVisibility } from '@/types'
import { DOCUMENT_KINDS, getDocumentKindLabel } from '@/utils/sourceFormat'

export default function DocumentsPage() {
  const { isAdmin } = useUser()
  const router = useRouter()
  const [items, setItems] = useState<DocumentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [kindFilter, setKindFilter] = useState<'all' | DocumentKind>('all')

  // Create modal state
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DocumentKind>('gia_pha')
  const [author, setAuthor] = useState('')
  const [dateText, setDateText] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<DocumentVisibility>('public')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchDocuments()
      setItems(res.items ?? [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải danh sách tư liệu gốc.', 'laca')
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredItems =
    kindFilter === 'all'
      ? items
      : items.filter((item) => item.kind === kindFilter)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || submitting) return
    setSubmitting(true)
    setFormError(null)
    try {
      const created = await createDocument({
        title: title.trim(),
        kind,
        author: author.trim() || null,
        date_text: dateText.trim() || null,
        description: description.trim() || null,
        visibility
      })
      setShowCreate(false)
      setTitle('')
      setAuthor('')
      setDateText('')
      setDescription('')
      router.push(`/dashboard/tu-lieu/${encodeURIComponent(created.id)}`)
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : __('Không thể tạo tài liệu mới.', 'laca')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-8'>
      <header className='mb-6 flex flex-wrap items-start justify-between gap-4'>
        <div>
          <h1 className='flex items-center gap-2.5 font-display text-2xl font-bold text-ink sm:text-3xl'>
            <BookMarked className='size-7 text-primary' aria-hidden='true' />
            <span>{__('Tư liệu gốc', 'laca')}</span>
          </h1>
          <p className='mt-1.5 text-[15px] text-ink-muted'>
            {__(
              'Lưu trữ bản chụp sổ gia phả, tờ tấu, sắc phong và văn bia để đối chiếu nguồn gốc thông tin.',
              'laca'
            )}
          </p>
        </div>

        {isAdmin && (
          <button
            type='button'
            onClick={() => setShowCreate(true)}
            data-testid='create-document-btn'
            className='vui-btn min-h-11'
            data-variant='primary'>
            <Plus className='size-4' aria-hidden='true' />
            <span>{__('Thêm tư liệu mới', 'laca')}</span>
          </button>
        )}
      </header>

      {/* Bộ lọc theo loại tư liệu */}
      <div
        className='mb-6 flex flex-wrap gap-2'
        role='tablist'
        aria-label={__('Lọc theo loại tư liệu', 'laca')}>
        <button
          type='button'
          role='tab'
          aria-selected={kindFilter === 'all'}
          onClick={() => setKindFilter('all')}
          className='vui-btn min-h-11 text-[15px]'
          data-variant={kindFilter === 'all' ? 'primary' : 'secondary'}>
          {sprintf(
            /* translators: %d: total document count */
            __('Tất cả (%d)', 'laca'),
            items.length
          )}
        </button>
        {DOCUMENT_KINDS.map((k) => {
          const count = items.filter((i) => i.kind === k).length
          return (
            <button
              key={k}
              type='button'
              role='tab'
              aria-selected={kindFilter === k}
              onClick={() => setKindFilter(k)}
              className='vui-btn min-h-11 text-[15px]'
              data-variant={kindFilter === k ? 'primary' : 'secondary'}>
              {getDocumentKindLabel(k)} ({count})
            </button>
          )
        })}
      </div>

      {error && (
        <div
          role='alert'
          className='mb-6 rounded-xl border border-danger/30 bg-danger-soft p-4 text-[15px] text-danger'>
          <p>{error}</p>
          <button
            type='button'
            onClick={() => void load()}
            className='vui-btn mt-3 min-h-11'
            data-variant='secondary'>
            {__('Thử lại', 'laca')}
          </button>
        </div>
      )}

      {loading ? (
        <div className='grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className='vui-card h-72 animate-pulse bg-raised/60 p-4'
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className='vui-card flex flex-col items-center justify-center p-10 text-center'>
          <ScrollText
            className='mb-3 size-12 text-ink-muted/60'
            aria-hidden='true'
          />
          <h2 className='font-display text-lg font-semibold text-ink'>
            {__('Chưa có tư liệu gốc nào', 'laca')}
          </h2>
          <p className='mt-1.5 max-w-md text-[15px] text-ink-muted'>
            {isAdmin
              ? __(
                  'Bấm "Thêm tư liệu mới" để tạo mục sổ gia phả, sắc phong hoặc tờ tấu rồi tải ảnh từng trang lên.',
                  'laca'
                )
              : __(
                  'Ban quản trị dòng họ sẽ sớm cập nhật bản chụp sổ gia phả và tư liệu cổ tại đây.',
                  'laca'
                )}
          </p>
        </div>
      ) : (
        <div
          className='grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'
          data-testid='documents-grid'>
          {filteredItems.map((doc) => (
            <Link
              key={doc.id}
              href={`/dashboard/tu-lieu/${encodeURIComponent(doc.id)}`}
              className='group vui-card flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-line-strong'>
              <div className='relative aspect-4/3 w-full overflow-hidden bg-surface'>
                {doc.cover_url ? (
                  <img
                    src={doc.cover_url}
                    alt={doc.title}
                    loading='lazy'
                    className='size-full object-cover transition-transform duration-300 group-hover:scale-105'
                  />
                ) : (
                  <div className='flex size-full flex-col items-center justify-center gap-2 text-ink-muted'>
                    <FileText
                      className='size-10 opacity-50'
                      aria-hidden='true'
                    />
                    <span className='text-sm'>
                      {__('Chưa có ảnh trang', 'laca')}
                    </span>
                  </div>
                )}

                <div className='absolute top-3 left-3 flex flex-wrap gap-1.5'>
                  <span className='rounded-full bg-raised/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-sm'>
                    {getDocumentKindLabel(doc.kind)}
                  </span>
                  {doc.visibility === 'members' && (
                    <span className='inline-flex items-center gap-1 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-semibold text-canvas'>
                      <Lock className='size-3' aria-hidden='true' />
                      {__('Nội bộ', 'laca')}
                    </span>
                  )}
                </div>
              </div>

              <div className='flex flex-1 flex-col p-4'>
                <h2 className='font-display text-lg font-semibold text-ink group-hover:text-primary'>
                  {doc.title}
                </h2>
                {doc.description && (
                  <p className='mt-1.5 line-clamp-2 text-[15px] text-ink-muted'>
                    {doc.description}
                  </p>
                )}
                <div className='mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-4 text-sm text-ink-muted'>
                  {doc.date_text && (
                    <span className='inline-flex items-center gap-1'>
                      <Calendar className='size-3.5' aria-hidden='true' />
                      {doc.date_text}
                    </span>
                  )}
                  {doc.author && (
                    <span className='inline-flex items-center gap-1'>
                      <User className='size-3.5' aria-hidden='true' />
                      {doc.author}
                    </span>
                  )}
                  <span className='ml-auto font-medium text-ink'>
                    {sprintf(
                      /* translators: %d: number of pages in document */
                      __('%d trang', 'laca'),
                      doc.page_count
                    )}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {showCreate && (
        <div
          className='fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4'
          role='dialog'
          aria-modal='true'
          aria-labelledby='create-document-title'>
          <div className='vui-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6'>
            <div className='mb-4 flex items-center justify-between'>
              <h2
                id='create-document-title'
                className='font-display text-xl font-bold text-ink'>
                {__('Thêm tư liệu gốc mới', 'laca')}
              </h2>
              <button
                type='button'
                onClick={() => setShowCreate(false)}
                aria-label={__('Đóng', 'laca')}
                className='vui-btn min-h-11 min-w-11'
                data-variant='quiet'
                data-icon>
                <X className='size-5' aria-hidden='true' />
              </button>
            </div>

            <p className='mb-4 rounded-lg bg-primary-soft px-3.5 py-2.5 text-sm text-ink'>
              {__(
                'Sau khi tạo tài liệu, bạn sẽ tải ảnh từng trang (JPG, PNG hoặc WebP). Không tải file PDF.',
                'laca'
              )}
            </p>

            {formError && (
              <div
                role='alert'
                className='mb-4 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
                {formError}
              </div>
            )}

            <form onSubmit={(e) => void handleCreate(e)} className='space-y-4'>
              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Tên tư liệu *', 'laca')}
                </span>
                <input
                  type='text'
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={__('Ví dụ: Sổ gia phả Hà Tuấn 1986', 'laca')}
                  className='vui-input min-h-11 w-full text-[15px]'
                />
              </label>

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Loại tư liệu', 'laca')}
                  </span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as DocumentKind)}
                    className='vui-input min-h-11 w-full text-[15px]'>
                    {DOCUMENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {getDocumentKindLabel(k)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Quyền xem', 'laca')}
                  </span>
                  <select
                    value={visibility}
                    onChange={(e) =>
                      setVisibility(e.target.value as DocumentVisibility)
                    }
                    className='vui-input min-h-11 w-full text-[15px]'>
                    <option value='public'>
                      {__('Công khai (mọi người xem được)', 'laca')}
                    </option>
                    <option value='members'>
                      {__('Chỉ thành viên đăng nhập', 'laca')}
                    </option>
                  </select>
                </label>
              </div>

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Thời gian lập (tuỳ chọn)', 'laca')}
                  </span>
                  <input
                    type='text'
                    value={dateText}
                    onChange={(e) => setDateText(e.target.value)}
                    placeholder={__('Ví dụ: 22/4/1986', 'laca')}
                    className='vui-input min-h-11 w-full text-[15px]'
                  />
                </label>

                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Người biên soạn (tuỳ chọn)', 'laca')}
                  </span>
                  <input
                    type='text'
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder={__('Ví dụ: Cụ Hà Văn …', 'laca')}
                    className='vui-input min-h-11 w-full text-[15px]'
                  />
                </label>
              </div>

              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Mô tả ngắn (tuỳ chọn)', 'laca')}
                </span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className='vui-input w-full text-[15px]'
                />
              </label>

              <div className='flex justify-end gap-2 pt-2'>
                <button
                  type='button'
                  onClick={() => setShowCreate(false)}
                  className='vui-btn min-h-11'
                  data-variant='secondary'>
                  {__('Huỷ', 'laca')}
                </button>
                <button
                  type='submit'
                  disabled={submitting || !title.trim()}
                  className='vui-btn min-h-11'
                  data-variant='primary'>
                  {submitting
                    ? __('Đang tạo…', 'laca')
                    : __('Tạo & mở tải trang', 'laca')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
