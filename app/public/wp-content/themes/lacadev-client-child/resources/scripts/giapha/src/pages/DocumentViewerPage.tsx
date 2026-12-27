'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  GripVertical,
  ImagePlus,
  Lock,
  Save,
  Star,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PersonSelector from '@/components/PersonSelector'
import FloatingZoomControls from '@/components/tree/FloatingZoomControls'
import { useUser } from '@/components/UserProvider'
import { usePanZoom } from '@/hooks/usePanZoom'
import {
  attachPersonsToDocumentPage,
  deleteDocument,
  deleteDocumentPage,
  deletePersonSource,
  fetchDocument,
  reorderDocumentPages,
  updateDocument,
  updateDocumentPage,
  uploadDocumentPages
} from '@/lib/api/endpoints'
import { getAppConfig } from '@/lib/config'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { useRouter } from '@/shims/next/navigation'
import type {
  DocumentItem,
  DocumentKind,
  DocumentPageItem,
  DocumentVisibility,
  PersonSourceField
} from '@/types'
import {
  DOCUMENT_KINDS,
  getDocumentKindLabel,
  getPersonSourceFieldLabel,
  PERSON_SOURCE_FIELDS
} from '@/utils/sourceFormat'

function readTrangParam(): string {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  return (params.get('trang') ?? '').trim()
}

function updateTrangUrl(docId: string, pageLabel: string) {
  if (typeof window === 'undefined') return
  const basePath = getAppConfig().basePath.replace(/\/+$/, '')
  const url = `${basePath}/tu-lieu/${encodeURIComponent(
    docId
  )}?trang=${encodeURIComponent(pageLabel)}`
  window.history.replaceState(null, '', url)
}

export default function DocumentViewerPage({ id }: { id: string }) {
  const { isAdmin } = useUser()
  const { persons, refresh: refreshSnapshot } = useSnapshot()
  const router = useRouter()

  const [doc, setDoc] = useState<DocumentItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [jumpInput, setJumpInput] = useState('')

  // Admin: upload pages
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  // Admin: edit document metadata modal
  const [editingDoc, setEditingDoc] = useState(false)
  const [docTitle, setDocTitle] = useState('')
  const [docKind, setDocKind] = useState<DocumentKind>('gia_pha')
  const [docAuthor, setDocAuthor] = useState('')
  const [docDateText, setDocDateText] = useState('')
  const [docDescription, setDocDescription] = useState('')
  const [docVisibility, setDocVisibility] =
    useState<DocumentVisibility>('public')
  const [savingDoc, setSavingDoc] = useState(false)

  // Admin: edit page label & transcript
  const [editingPage, setEditingPage] = useState(false)
  const [pageLabelInput, setPageLabelInput] = useState('')
  const [transcriptInput, setTranscriptInput] = useState('')
  const [savingPage, setSavingPage] = useState(false)

  // Admin: attach multiple persons to current page
  const [attachingPersons, setAttachingPersons] = useState(false)
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([])
  const [attachField, setAttachField] = useState<PersonSourceField>('all')
  const [attachQuote, setAttachQuote] = useState('')
  const [savingAttach, setSavingAttach] = useState(false)

  // Drag & drop reorder state
  const [dragPageId, setDragPageId] = useState<string | null>(null)

  // Zoom / Pan container
  const viewerRef = useRef<HTMLDivElement>(null)
  const {
    scale,
    isDragging,
    handlers: {
      handleZoomIn,
      handleZoomOut,
      handleResetZoom,
      handlePointerDown,
      handlePointerMove,
      handlePointerUpOrLeave
    }
  } = usePanZoom(viewerRef)

  const pages: DocumentPageItem[] = useMemo(() => doc?.pages ?? [], [doc])
  const currentPage: DocumentPageItem | null = pages[currentIndex] ?? null

  const loadDocument = useCallback(
    async (preservePageId?: string) => {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchDocument(id)
        setDoc(data)
        const list = data.pages ?? []
        if (list.length > 0) {
          let targetIdx = 0
          if (preservePageId) {
            const byId = list.findIndex((p) => p.id === preservePageId)
            if (byId >= 0) targetIdx = byId
          } else {
            const trang = readTrangParam()
            if (trang) {
              const byLabel = list.findIndex(
                (p) => p.page_label.trim().toLowerCase() === trang.toLowerCase()
              )
              if (byLabel >= 0) {
                targetIdx = byLabel
              } else {
                const asNum = Number(trang)
                if (
                  Number.isInteger(asNum) &&
                  asNum >= 1 &&
                  asNum <= list.length
                ) {
                  targetIdx = asNum - 1
                }
              }
            }
          }
          setCurrentIndex(targetIdx)
          setJumpInput(list[targetIdx].page_label)
        } else {
          setCurrentIndex(0)
          setJumpInput('')
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : __('Không thể tải tài liệu này.', 'laca')
        )
      } finally {
        setLoading(false)
      }
    },
    [id]
  )

  useEffect(() => {
    void loadDocument()
  }, [loadDocument])

  const selectPageByIndex = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= pages.length) return
      setCurrentIndex(idx)
      const pg = pages[idx]
      setJumpInput(pg.page_label)
      handleResetZoom()
      if (doc) {
        updateTrangUrl(doc.id, pg.page_label)
      }
    },
    [pages, doc, handleResetZoom]
  )

  // Phím mũi tên ← / → chuyển trang (bỏ qua khi đang nhập liệu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault()
        selectPageByIndex(currentIndex - 1)
      } else if (e.key === 'ArrowRight' && currentIndex < pages.length - 1) {
        e.preventDefault()
        selectPageByIndex(currentIndex + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentIndex, pages.length, selectPageByIndex])

  // Đồng bộ form sửa trang khi đổi trang hiện tại
  useEffect(() => {
    if (currentPage) {
      setPageLabelInput(currentPage.page_label)
      setTranscriptInput(currentPage.transcript ?? '')
    }
    setEditingPage(false)
  }, [currentPage])

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const query = jumpInput.trim().toLowerCase()
    if (!query || pages.length === 0) return
    const byLabel = pages.findIndex(
      (p) => p.page_label.trim().toLowerCase() === query
    )
    if (byLabel >= 0) {
      selectPageByIndex(byLabel)
      return
    }
    const num = Number(query)
    if (Number.isInteger(num) && num >= 1 && num <= pages.length) {
      selectPageByIndex(num - 1)
      return
    }
    setNotice(
      sprintf(
        /* translators: %s: requested page number */
        __('Không tìm thấy trang "%s" trong tài liệu này.', 'laca'),
        jumpInput.trim()
      )
    )
  }

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !doc) return
    const list = Array.from(files)
    const hasPdf = list.some(
      (f) =>
        f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    )
    if (hasPdf) {
      setError(
        __(
          'Không nhận file PDF. Hãy tải ảnh từng trang (JPG, PNG hoặc WebP).',
          'laca'
        )
      )
      return
    }

    setUploading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await uploadDocumentPages(doc.id, list)
      const addedCount = res.pages?.length ?? 0
      setNotice(
        sprintf(
          /* translators: %d: number of uploaded pages */
          __('Đã tải lên %d trang mới.', 'laca'),
          addedCount
        )
      )
      const lastNewId = res.pages?.[res.pages.length - 1]?.id
      await loadDocument(lastNewId)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải ảnh trang lên.', 'laca')
      )
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const openEditDocModal = () => {
    if (!doc) return
    setDocTitle(doc.title)
    setDocKind(doc.kind)
    setDocAuthor(doc.author ?? '')
    setDocDateText(doc.date_text ?? '')
    setDocDescription(doc.description ?? '')
    setDocVisibility(doc.visibility)
    setEditingDoc(true)
  }

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !docTitle.trim() || savingDoc) return
    setSavingDoc(true)
    setError(null)
    try {
      await updateDocument(doc.id, {
        title: docTitle.trim(),
        kind: docKind,
        author: docAuthor.trim() || null,
        date_text: docDateText.trim() || null,
        description: docDescription.trim() || null,
        visibility: docVisibility
      })
      setEditingDoc(false)
      setNotice(__('Đã cập nhật thông tin tài liệu.', 'laca'))
      await loadDocument(currentPage?.id)
      await refreshSnapshot()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật tài liệu.', 'laca')
      )
    } finally {
      setSavingDoc(false)
    }
  }

  const handleDeleteDoc = async () => {
    if (!doc) return
    const ok = window.confirm(
      sprintf(
        /* translators: %s: document title */
        __(
          'Xoá tài liệu "%s"? Toàn bộ ảnh trang và các nguồn tư liệu gắn với tài liệu này cũng sẽ bị xoá.',
          'laca'
        ),
        doc.title
      )
    )
    if (!ok) return
    try {
      await deleteDocument(doc.id)
      await refreshSnapshot()
      router.push('/dashboard/tu-lieu')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể xoá tài liệu.', 'laca')
      )
    }
  }

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !currentPage || savingPage) return
    setSavingPage(true)
    setError(null)
    try {
      const updated = await updateDocumentPage(doc.id, currentPage.id, {
        page_label: pageLabelInput.trim() || currentPage.page_label,
        transcript: transcriptInput.trim() || null
      })
      setEditingPage(false)
      setNotice(__('Đã lưu thông tin trang.', 'laca'))
      updateTrangUrl(doc.id, updated.page_label)
      await loadDocument(currentPage.id)
      await refreshSnapshot()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu thông tin trang.', 'laca')
      )
    } finally {
      setSavingPage(false)
    }
  }

  const handleSetCover = async () => {
    if (!doc || !currentPage) return
    try {
      await updateDocument(doc.id, { cover_page_id: currentPage.id })
      setNotice(__('Đã đặt trang hiện tại làm ảnh bìa.', 'laca'))
      await loadDocument(currentPage.id)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể đặt ảnh bìa.', 'laca')
      )
    }
  }

  const handleDeletePage = async () => {
    if (!doc || !currentPage) return
    const ok = window.confirm(
      sprintf(
        /* translators: %s: page label */
        __(
          'Xoá trang "%s"? Các nguồn tư liệu gắn riêng vào trang này cũng sẽ bị xoá.',
          'laca'
        ),
        currentPage.page_label
      )
    )
    if (!ok) return
    try {
      await deleteDocumentPage(doc.id, currentPage.id)
      setNotice(__('Đã xoá trang.', 'laca'))
      await loadDocument()
      await refreshSnapshot()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : __('Không thể xoá trang.', 'laca')
      )
    }
  }

  const handleReorder = async (orderedIds: string[]) => {
    if (!doc) return
    try {
      await reorderDocumentPages(doc.id, orderedIds)
      await loadDocument(currentPage?.id)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể sắp xếp lại thứ tự trang.', 'laca')
      )
    }
  }

  const moveCurrentPage = (delta: -1 | 1) => {
    const target = currentIndex + delta
    if (target < 0 || target >= pages.length) return
    const ids = pages.map((p) => p.id)
    const [moved] = ids.splice(currentIndex, 1)
    ids.splice(target, 0, moved)
    void handleReorder(ids)
  }

  const handleAttachSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !currentPage || selectedPersonIds.length === 0 || savingAttach)
      return
    setSavingAttach(true)
    setError(null)
    try {
      await attachPersonsToDocumentPage(doc.id, currentPage.id, {
        person_ids: selectedPersonIds,
        field: attachField,
        quote: attachQuote.trim() || null
      })
      setSelectedPersonIds([])
      setAttachQuote('')
      setAttachField('all')
      setAttachingPersons(false)
      setNotice(__('Đã gắn người vào trang này.', 'laca'))
      await loadDocument(currentPage.id)
      await refreshSnapshot()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể gắn người vào trang.', 'laca')
      )
    } finally {
      setSavingAttach(false)
    }
  }

  const handleRemovePersonSource = async (sourceId: string) => {
    if (!currentPage) return
    try {
      await deletePersonSource(sourceId)
      await loadDocument(currentPage.id)
      await refreshSnapshot()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể gỡ liên kết.', 'laca')
      )
    }
  }

  const personById = useMemo(() => {
    const map = new Map(persons.map((p) => [p.id, p]))
    return map
  }, [persons])

  if (loading && !doc) {
    return (
      <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-8'>
        <div className='vui-card p-8 text-center text-[15px] text-ink-muted'>
          {__('Đang tải tư liệu…', 'laca')}
        </div>
      </main>
    )
  }

  if (error && !doc) {
    return (
      <main className='mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-8'>
        <div className='vui-card p-8 text-center'>
          <p className='text-[15px] text-danger'>{error}</p>
          <div className='mt-5 flex justify-center gap-3'>
            <Link
              href='/dashboard/tu-lieu'
              className='vui-btn min-h-11'
              data-variant='secondary'>
              {__('Quay lại Tư liệu gốc', 'laca')}
            </Link>
            <button
              type='button'
              onClick={() => void loadDocument()}
              className='vui-btn min-h-11'
              data-variant='primary'>
              {__('Thử lại', 'laca')}
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (!doc) return null

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 pb-24 sm:p-6 md:pb-8'>
      {/* Header bar */}
      <header className='mb-4 flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0'>
          <Link
            href='/dashboard/tu-lieu'
            className='mb-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline'>
            <ArrowLeft className='size-4' aria-hidden='true' />
            <span>{__('Tư liệu gốc', 'laca')}</span>
          </Link>
          <div className='flex flex-wrap items-center gap-2'>
            <h1 className='font-display text-xl font-bold text-ink sm:text-2xl'>
              {doc.title}
            </h1>
            <span className='rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary'>
              {getDocumentKindLabel(doc.kind)}
            </span>
            {doc.visibility === 'members' && (
              <span className='inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink-muted'>
                <Lock className='size-3' aria-hidden='true' />
                {__('Nội bộ', 'laca')}
              </span>
            )}
          </div>
          {(doc.date_text || doc.author) && (
            <p className='mt-0.5 text-sm text-ink-muted'>
              {[doc.date_text, doc.author].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>

        {isAdmin && (
          <div className='flex flex-wrap items-center gap-2'>
            <input
              ref={fileInputRef}
              type='file'
              accept='image/jpeg,image/png,image/webp'
              multiple
              className='hidden'
              onChange={(e) => void handleUploadFiles(e.target.files)}
            />
            <button
              type='button'
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              data-testid='upload-pages-btn'
              className='vui-btn min-h-11 text-sm'
              data-variant='primary'>
              <ImagePlus className='size-4' aria-hidden='true' />
              <span>
                {uploading
                  ? __('Đang tải trang…', 'laca')
                  : __('Tải thêm trang (JPG/PNG)', 'laca')}
              </span>
            </button>
            <button
              type='button'
              onClick={openEditDocModal}
              className='vui-btn min-h-11 text-sm'
              data-variant='secondary'>
              <Edit3 className='size-4' aria-hidden='true' />
              <span>{__('Sửa tài liệu', 'laca')}</span>
            </button>
          </div>
        )}
      </header>

      {error && (
        <div
          role='alert'
          className='mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger'>
          {error}
        </div>
      )}
      {notice && (
        <div
          role='status'
          className='mb-4 flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success-soft px-4 py-2.5 text-sm text-ink'>
          <span>{notice}</span>
          <button
            type='button'
            onClick={() => setNotice(null)}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn min-h-9 min-w-9'
            data-variant='quiet'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>
      )}

      {pages.length === 0 ? (
        <div className='vui-card flex flex-col items-center justify-center p-10 text-center'>
          <BookOpen
            className='mb-3 size-12 text-ink-muted/60'
            aria-hidden='true'
          />
          <h2 className='font-display text-lg font-semibold text-ink'>
            {__('Tài liệu này chưa có trang ảnh nào', 'laca')}
          </h2>
          <p className='mt-1.5 max-w-md text-[15px] text-ink-muted'>
            {__(
              'Hãy tải ảnh từng trang (JPG, PNG hoặc WebP). Bạn có thể chọn nhiều ảnh cùng lúc.',
              'laca'
            )}
          </p>
          {isAdmin && (
            <button
              type='button'
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className='vui-btn mt-4 min-h-11'
              data-variant='primary'>
              <ImagePlus className='size-4' aria-hidden='true' />
              <span>{__('Chọn ảnh tải lên', 'laca')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_350px]'>
          {/* Cột trái: Thanh chuyển trang + Khung xem phóng to + Dải ảnh nhỏ */}
          <div className='flex min-w-0 flex-col gap-3'>
            {/* Thanh điều hướng trang */}
            <div className='vui-card flex flex-wrap items-center justify-between gap-2 p-2.5'>
              <button
                type='button'
                disabled={currentIndex <= 0}
                onClick={() => selectPageByIndex(currentIndex - 1)}
                data-testid='doc-prev-page'
                className='vui-btn min-h-11 text-[15px]'
                data-variant='secondary'>
                <ChevronLeft className='size-5' aria-hidden='true' />
                <span>{__('Trang trước', 'laca')}</span>
              </button>

              <form
                onSubmit={handleJumpSubmit}
                className='flex items-center gap-2'>
                <label className='flex items-center gap-1.5 text-sm text-ink-muted'>
                  <span>{__('Trang', 'laca')}</span>
                  <input
                    type='text'
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    aria-label={__('Nhảy tới số trang', 'laca')}
                    data-testid='doc-jump-input'
                    className='vui-input min-h-10 w-20 text-center text-[15px] font-semibold'
                  />
                </label>
                <span className='text-sm text-ink-muted tabular-nums'>
                  ({currentIndex + 1}/{pages.length})
                </span>
              </form>

              <button
                type='button'
                disabled={currentIndex >= pages.length - 1}
                onClick={() => selectPageByIndex(currentIndex + 1)}
                data-testid='doc-next-page'
                className='vui-btn min-h-11 text-[15px]'
                data-variant='secondary'>
                <span>{__('Trang sau', 'laca')}</span>
                <ChevronRight className='size-5' aria-hidden='true' />
              </button>
            </div>

            {/* Khung xem ảnh phóng to / kéo bằng usePanZoom */}
            <div
              ref={viewerRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrLeave}
              onPointerLeave={handlePointerUpOrLeave}
              data-testid='doc-page-canvas'
              className={`vui-card relative h-[58vh] min-h-[340px] w-full overflow-auto bg-surface/60 select-none sm:h-[66vh] ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{ touchAction: 'pan-x pan-y' }}>
              {currentPage?.image_url ? (
                <div className='flex min-h-full min-w-full items-center justify-center p-4'>
                  <img
                    src={currentPage.image_url}
                    alt={sprintf(
                      /* translators: 1: document title, 2: page label */
                      __('%1$s — trang %2$s', 'laca'),
                      doc.title,
                      currentPage.page_label
                    )}
                    draggable={false}
                    style={{
                      width: `${Math.round(scale * 100)}%`,
                      maxWidth: scale <= 1 ? '100%' : 'none'
                    }}
                    className='h-auto rounded shadow-md transition-[width] duration-100'
                  />
                </div>
              ) : (
                <div className='flex h-full items-center justify-center text-ink-muted'>
                  {__('Không thể hiển thị ảnh trang này.', 'laca')}
                </div>
              )}
            </div>

            <FloatingZoomControls
              scale={scale}
              minScale={0.5}
              maxScale={3}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onFit={handleResetZoom}
            />

            {/* Dải ảnh nhỏ các trang (kéo thả sắp xếp cho admin) */}
            <div className='vui-card p-3'>
              <div className='mb-2 flex items-center justify-between text-xs text-ink-muted'>
                <span>
                  {sprintf(
                    /* translators: %d: total pages */
                    __('Danh sách %d trang', 'laca'),
                    pages.length
                  )}
                </span>
                {isAdmin && (
                  <span>{__('Kéo thả ảnh nhỏ để đổi thứ tự', 'laca')}</span>
                )}
              </div>
              <div className='flex gap-2.5 overflow-x-auto pb-1'>
                {pages.map((pg, idx) => {
                  const active = idx === currentIndex
                  return (
                    <button
                      key={pg.id}
                      type='button'
                      draggable={isAdmin}
                      onDragStart={() => setDragPageId(pg.id)}
                      onDragOver={(e) => {
                        if (isAdmin) e.preventDefault()
                      }}
                      onDrop={() => {
                        if (!isAdmin || !dragPageId || dragPageId === pg.id)
                          return
                        const ids = pages.map((p) => p.id)
                        const from = ids.indexOf(dragPageId)
                        const to = ids.indexOf(pg.id)
                        if (from >= 0 && to >= 0) {
                          ids.splice(from, 1)
                          ids.splice(to, 0, dragPageId)
                          void handleReorder(ids)
                        }
                        setDragPageId(null)
                      }}
                      onClick={() => selectPageByIndex(idx)}
                      className={`group relative flex w-20 shrink-0 flex-col items-center rounded-lg border p-1 transition ${
                        active
                          ? 'border-primary bg-primary-soft ring-2 ring-primary/30'
                          : 'border-line bg-canvas hover:border-line-strong'
                      }`}>
                      {pg.thumb_url || pg.image_url ? (
                        <img
                          src={pg.thumb_url ?? pg.image_url ?? ''}
                          alt={pg.page_label}
                          loading='lazy'
                          className='h-20 w-full rounded object-cover'
                        />
                      ) : (
                        <div className='flex h-20 w-full items-center justify-center rounded bg-surface text-xs text-ink-muted'>
                          {pg.page_label}
                        </div>
                      )}
                      <span className='mt-1 flex items-center gap-0.5 text-xs font-semibold text-ink'>
                        {isAdmin && (
                          <GripVertical
                            className='size-3 text-ink-muted'
                            aria-hidden='true'
                          />
                        )}
                        {__('Tr.', 'laca')} {pg.page_label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Cột phải (điện thoại: phía dưới): Chép lại + Người được ghi + Công cụ quản trị trang */}
          <aside className='flex flex-col gap-4'>
            {/* Quản trị trang hiện tại */}
            {isAdmin && currentPage && (
              <section className='vui-card p-4'>
                <div className='mb-3 flex items-center justify-between gap-2'>
                  <h2 className='font-display text-base font-semibold text-ink'>
                    {sprintf(
                      /* translators: %s: current page label */
                      __('Quản trị trang %s', 'laca'),
                      currentPage.page_label
                    )}
                  </h2>
                  <div className='flex items-center gap-1'>
                    <button
                      type='button'
                      disabled={currentIndex <= 0}
                      onClick={() => moveCurrentPage(-1)}
                      title={__('Đưa trang lên trước', 'laca')}
                      aria-label={__('Đưa trang lên trước', 'laca')}
                      className='vui-btn min-h-10 min-w-10'
                      data-variant='quiet'
                      data-icon>
                      <ArrowLeft className='size-4' aria-hidden='true' />
                    </button>
                    <button
                      type='button'
                      disabled={currentIndex >= pages.length - 1}
                      onClick={() => moveCurrentPage(1)}
                      title={__('Đưa trang ra sau', 'laca')}
                      aria-label={__('Đưa trang ra sau', 'laca')}
                      className='vui-btn min-h-10 min-w-10'
                      data-variant='quiet'
                      data-icon>
                      <ArrowRight className='size-4' aria-hidden='true' />
                    </button>
                  </div>
                </div>

                {!editingPage ? (
                  <div className='flex flex-wrap gap-2'>
                    <button
                      type='button'
                      onClick={() => setEditingPage(true)}
                      data-testid='edit-page-btn'
                      className='vui-btn min-h-11 flex-1 text-sm'
                      data-variant='secondary'>
                      <Edit3 className='size-4' aria-hidden='true' />
                      <span>{__('Sửa số trang / chép lại', 'laca')}</span>
                    </button>
                    {doc.cover_page_id !== currentPage.id && (
                      <button
                        type='button'
                        onClick={() => void handleSetCover()}
                        className='vui-btn min-h-11 text-sm'
                        data-variant='secondary'
                        title={__('Đặt làm ảnh bìa', 'laca')}>
                        <Star className='size-4' aria-hidden='true' />
                        <span>{__('Đặt bìa', 'laca')}</span>
                      </button>
                    )}
                    <button
                      type='button'
                      onClick={() => void handleDeletePage()}
                      aria-label={__('Xoá trang này', 'laca')}
                      className='vui-btn min-h-11 min-w-11 text-danger'
                      data-variant='quiet'
                      data-icon>
                      <Trash2 className='size-4' aria-hidden='true' />
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleSavePage(e)}
                    className='space-y-3'>
                    <label className='block space-y-1'>
                      <span className='block text-sm font-medium text-ink'>
                        {__('Số trang in trên sổ', 'laca')}
                      </span>
                      <input
                        type='text'
                        required
                        value={pageLabelInput}
                        onChange={(e) => setPageLabelInput(e.target.value)}
                        data-testid='page-label-input'
                        className='vui-input min-h-11 w-full text-[15px]'
                      />
                    </label>
                    <label className='block space-y-1'>
                      <span className='block text-sm font-medium text-ink'>
                        {__('Chép lại nội dung (tuỳ chọn)', 'laca')}
                      </span>
                      <textarea
                        rows={4}
                        value={transcriptInput}
                        onChange={(e) => setTranscriptInput(e.target.value)}
                        placeholder={__(
                          'Gõ lại nội dung chữ Hán/Việt trên trang để dễ tìm đọc…',
                          'laca'
                        )}
                        className='vui-input w-full text-[15px]'
                      />
                    </label>
                    <div className='flex justify-end gap-2'>
                      <button
                        type='button'
                        onClick={() => setEditingPage(false)}
                        className='vui-btn min-h-11'
                        data-variant='secondary'>
                        {__('Huỷ', 'laca')}
                      </button>
                      <button
                        type='submit'
                        disabled={savingPage}
                        className='vui-btn min-h-11'
                        data-variant='primary'>
                        <Save className='size-4' aria-hidden='true' />
                        <span>
                          {savingPage
                            ? __('Đang lưu…', 'laca')
                            : __('Lưu trang', 'laca')}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* Chép lại nội dung */}
            {currentPage?.transcript && (
              <section className='vui-card p-4'>
                <h2 className='mb-2 font-display text-base font-semibold text-ink'>
                  {__('Chép lại nội dung', 'laca')}
                </h2>
                <p className='text-[15px] leading-relaxed whitespace-pre-wrap text-ink'>
                  {currentPage.transcript}
                </p>
              </section>
            )}

            {/* Người được ghi trong trang này */}
            <section
              className='vui-card p-4'
              data-testid='doc-page-persons-panel'>
              <div className='mb-3 flex items-center justify-between gap-2'>
                <h2 className='flex items-center gap-2 font-display text-base font-semibold text-ink'>
                  <Users className='size-4 text-primary' aria-hidden='true' />
                  <span>{__('Người được ghi trong trang này', 'laca')}</span>
                </h2>
                {isAdmin && currentPage && !attachingPersons && (
                  <button
                    type='button'
                    onClick={() => setAttachingPersons(true)}
                    data-testid='attach-persons-btn'
                    className='vui-btn min-h-10 text-sm'
                    data-variant='secondary'
                    data-size='sm'>
                    <UserPlus className='size-4' aria-hidden='true' />
                    <span>{__('Gắn người', 'laca')}</span>
                  </button>
                )}
              </div>

              {currentPage && currentPage.persons.length > 0 ? (
                <ul className='space-y-2'>
                  {currentPage.persons.map((entry) => (
                    <li
                      key={entry.source_id}
                      className='flex items-start justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5'>
                      <div className='min-w-0'>
                        <Link
                          href={`/dashboard/members/${encodeURIComponent(
                            entry.person_id
                          )}`}
                          className='block text-[15px] font-medium text-primary hover:underline'>
                          {entry.full_name}
                        </Link>
                        <div className='mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted'>
                          {entry.generation != null && (
                            <span>
                              {sprintf(
                                /* translators: %d: generation number */
                                __('Đời %d', 'laca'),
                                entry.generation
                              )}
                            </span>
                          )}
                          {entry.field !== 'all' && (
                            <span>
                              · {getPersonSourceFieldLabel(entry.field)}
                            </span>
                          )}
                        </div>
                        {entry.quote && (
                          <p className='mt-1 text-xs text-ink-muted italic'>
                            “{entry.quote}”
                          </p>
                        )}
                      </div>
                      {isAdmin && (
                        <button
                          type='button'
                          onClick={() =>
                            void handleRemovePersonSource(entry.source_id)
                          }
                          aria-label={__('Gỡ khỏi trang này', 'laca')}
                          className='vui-btn min-h-10 min-w-10 shrink-0 text-danger'
                          data-variant='quiet'
                          data-icon>
                          <Trash2 className='size-4' aria-hidden='true' />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='text-sm text-ink-muted'>
                  {__('Chưa gắn thành viên nào vào trang này.', 'laca')}
                </p>
              )}

              {isAdmin && attachingPersons && currentPage && (
                <form
                  onSubmit={(e) => void handleAttachSubmit(e)}
                  className='mt-4 space-y-3 rounded-lg border border-line-strong bg-canvas p-3.5'>
                  <div className='flex items-center justify-between'>
                    <p className='text-sm font-semibold text-ink'>
                      {__('Gắn người vào trang này', 'laca')}
                    </p>
                    <button
                      type='button'
                      onClick={() => setAttachingPersons(false)}
                      aria-label={__('Đóng', 'laca')}
                      className='vui-btn min-h-9 min-w-9'
                      data-variant='quiet'
                      data-icon>
                      <X className='size-4' aria-hidden='true' />
                    </button>
                  </div>

                  <PersonSelector
                    persons={persons}
                    selectedId={null}
                    label={__('Chọn thêm thành viên', 'laca')}
                    placeholder={__('Tìm tên thành viên để thêm…', 'laca')}
                    className='w-full'
                    onSelect={(pid) => {
                      if (pid && !selectedPersonIds.includes(pid)) {
                        setSelectedPersonIds((prev) => [...prev, pid])
                      }
                    }}
                  />

                  {selectedPersonIds.length > 0 && (
                    <div className='flex flex-wrap gap-1.5'>
                      {selectedPersonIds.map((pid) => {
                        const p = personById.get(pid)
                        return (
                          <span
                            key={pid}
                            className='inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary'>
                            <span>{p?.full_name ?? pid}</span>
                            <button
                              type='button'
                              onClick={() =>
                                setSelectedPersonIds((prev) =>
                                  prev.filter((idItem) => idItem !== pid)
                                )
                              }
                              aria-label={__('Bỏ chọn', 'laca')}>
                              <X className='size-3.5' aria-hidden='true' />
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  )}

                  <label className='block space-y-1'>
                    <span className='block text-sm font-medium text-ink'>
                      {__('Mục được dẫn nguồn', 'laca')}
                    </span>
                    <select
                      value={attachField}
                      onChange={(e) =>
                        setAttachField(e.target.value as PersonSourceField)
                      }
                      className='vui-input min-h-11 w-full text-[15px]'>
                      {PERSON_SOURCE_FIELDS.map((f) => (
                        <option key={f} value={f}>
                          {getPersonSourceFieldLabel(f)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className='block space-y-1'>
                    <span className='block text-sm font-medium text-ink'>
                      {__('Trích dẫn ngắn (tuỳ chọn)', 'laca')}
                    </span>
                    <input
                      type='text'
                      value={attachQuote}
                      onChange={(e) => setAttachQuote(e.target.value)}
                      className='vui-input min-h-11 w-full text-[15px]'
                    />
                  </label>

                  <div className='flex justify-end gap-2'>
                    <button
                      type='button'
                      onClick={() => setAttachingPersons(false)}
                      className='vui-btn min-h-11'
                      data-variant='secondary'>
                      {__('Huỷ', 'laca')}
                    </button>
                    <button
                      type='submit'
                      disabled={savingAttach || selectedPersonIds.length === 0}
                      className='vui-btn min-h-11'
                      data-variant='primary'>
                      <Check className='size-4' aria-hidden='true' />
                      <span>
                        {savingAttach
                          ? __('Đang lưu…', 'laca')
                          : sprintf(
                              /* translators: %d: selected person count */
                              __('Gắn %d người', 'laca'),
                              selectedPersonIds.length
                            )}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          </aside>
        </div>
      )}

      {/* Modal sửa thông tin tài liệu */}
      {editingDoc && (
        <div
          className='fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4'
          role='dialog'
          aria-modal='true'
          aria-labelledby='edit-document-title'>
          <div className='vui-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6'>
            <div className='mb-4 flex items-center justify-between'>
              <h2
                id='edit-document-title'
                className='font-display text-xl font-bold text-ink'>
                {__('Sửa thông tin tài liệu', 'laca')}
              </h2>
              <button
                type='button'
                onClick={() => setEditingDoc(false)}
                aria-label={__('Đóng', 'laca')}
                className='vui-btn min-h-11 min-w-11'
                data-variant='quiet'
                data-icon>
                <X className='size-5' aria-hidden='true' />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveDoc(e)} className='space-y-4'>
              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Tên tư liệu *', 'laca')}
                </span>
                <input
                  type='text'
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className='vui-input min-h-11 w-full text-[15px]'
                />
              </label>

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Loại tư liệu', 'laca')}
                  </span>
                  <select
                    value={docKind}
                    onChange={(e) => setDocKind(e.target.value as DocumentKind)}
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
                    value={docVisibility}
                    onChange={(e) =>
                      setDocVisibility(e.target.value as DocumentVisibility)
                    }
                    className='vui-input min-h-11 w-full text-[15px]'>
                    <option value='public'>{__('Công khai', 'laca')}</option>
                    <option value='members'>
                      {__('Chỉ thành viên đăng nhập', 'laca')}
                    </option>
                  </select>
                </label>
              </div>

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Thời gian lập', 'laca')}
                  </span>
                  <input
                    type='text'
                    value={docDateText}
                    onChange={(e) => setDocDateText(e.target.value)}
                    className='vui-input min-h-11 w-full text-[15px]'
                  />
                </label>

                <label className='block space-y-1'>
                  <span className='block text-sm font-medium text-ink'>
                    {__('Người biên soạn', 'laca')}
                  </span>
                  <input
                    type='text'
                    value={docAuthor}
                    onChange={(e) => setDocAuthor(e.target.value)}
                    className='vui-input min-h-11 w-full text-[15px]'
                  />
                </label>
              </div>

              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Mô tả ngắn', 'laca')}
                </span>
                <textarea
                  rows={3}
                  value={docDescription}
                  onChange={(e) => setDocDescription(e.target.value)}
                  className='vui-input w-full text-[15px]'
                />
              </label>

              <div className='flex flex-wrap items-center justify-between gap-3 pt-2'>
                <button
                  type='button'
                  onClick={() => void handleDeleteDoc()}
                  className='vui-btn min-h-11 text-danger'
                  data-variant='quiet'>
                  <Trash2 className='size-4' aria-hidden='true' />
                  <span>{__('Xoá tài liệu', 'laca')}</span>
                </button>
                <div className='flex gap-2'>
                  <button
                    type='button'
                    onClick={() => setEditingDoc(false)}
                    className='vui-btn min-h-11'
                    data-variant='secondary'>
                    {__('Huỷ', 'laca')}
                  </button>
                  <button
                    type='submit'
                    disabled={savingDoc}
                    className='vui-btn min-h-11'
                    data-variant='primary'>
                    {savingDoc
                      ? __('Đang lưu…', 'laca')
                      : __('Lưu thay đổi', 'laca')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
