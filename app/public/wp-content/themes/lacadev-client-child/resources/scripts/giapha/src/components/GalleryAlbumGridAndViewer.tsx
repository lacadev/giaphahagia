'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Grid2x2,
  Images,
  Trash2,
  Users,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

import AlbumPersonsPicker from '@/components/AlbumPersonsPicker'
import {
  deleteGalleryAlbumApi,
  fetchGalleryAlbum,
  type GalleryAlbumApiItem,
  updateGalleryAlbumApi
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { formatViewCount, trackView } from '@/utils/viewTracking'

interface Props {
  albums: GalleryAlbumApiItem[]
  isAdmin: boolean
  onAlbumDeleted: (albumId: string) => void
  onAlbumUpdated?: (album: GalleryAlbumApiItem) => void
}

type ViewerMode = 'grid' | 'slide'

export default function GalleryAlbumGridAndViewer({
  albums,
  isAdmin,
  onAlbumDeleted,
  onAlbumUpdated
}: Props) {
  const { persons: allPersons, relationships, refresh } = useSnapshot()
  const [activeAlbum, setActiveAlbum] = useState<GalleryAlbumApiItem | null>(
    null
  )
  const [viewerMode, setViewerMode] = useState<ViewerMode>('grid')
  const [slideIndex, setSlideIndex] = useState(0)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingPersonsAlbum, setEditingPersonsAlbum] =
    useState<GalleryAlbumApiItem | null>(null)
  const [draftPersonIds, setDraftPersonIds] = useState<string[]>([])
  const [savingPersons, setSavingPersons] = useState(false)
  const [savePersonsError, setSavePersonsError] = useState<string | null>(null)
  const [updatedMap, setUpdatedMap] = useState<
    Record<string, GalleryAlbumApiItem>
  >({})
  const containerRef = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const touchStartX = useRef(0)

  const syncUrl = useCallback(
    (albumId: string | null, mode: ViewerMode, idx: number, push: boolean) => {
      if (typeof window === 'undefined') return
      const url = new URL(window.location.href)
      if (!albumId) {
        url.searchParams.delete('album')
        url.searchParams.delete('anh')
      } else {
        url.searchParams.set('album', albumId)
        if (mode === 'slide') {
          url.searchParams.set('anh', String(idx + 1))
        } else {
          url.searchParams.delete('anh')
        }
      }
      const next = url.pathname + url.search + url.hash
      if (push) {
        window.history.pushState({ gpAlbum: albumId }, '', next)
      } else {
        window.history.replaceState({ gpAlbum: albumId }, '', next)
      }
    },
    []
  )

  const openAlbum = useCallback(
    async (
      albumId: string,
      mode: ViewerMode = 'grid',
      index = 0,
      pushHistory = true
    ) => {
      triggerRef.current =
        ((containerRef.current?.ownerDocument.activeElement ??
          null) as HTMLElement | null) || null
      const list = albums.map((a) => updatedMap[a.id] ?? a)
      let found = list.find((a) => a.id === albumId) ?? null
      if (!found) {
        try {
          found = await fetchGalleryAlbum(albumId)
        } catch {
          found = null
        }
      }
      if (!found) return
      setActiveAlbum(found)
      setViewerMode(mode)
      setSlideIndex(
        Math.max(0, Math.min(index, Math.max(0, found.images.length - 1)))
      )
      syncUrl(found.id, mode, index, pushHistory)

      const openedId = found.id
      void trackView('album', openedId).then((res) => {
        if (!res) return
        setActiveAlbum((cur) =>
          cur && cur.id === openedId ? { ...cur, view_count: res.total } : cur
        )
        setUpdatedMap((prev) => {
          const base = prev[openedId] ?? found
          return base
            ? { ...prev, [openedId]: { ...base, view_count: res.total } }
            : prev
        })
      })
    },
    [albums, updatedMap, syncUrl]
  )

  const closeAlbum = useCallback(
    (fromPopstate = false) => {
      setActiveAlbum(null)
      if (!fromPopstate) {
        syncUrl(null, 'grid', 0, false)
      }
      const el = triggerRef.current
      triggerRef.current = null
      if (el && typeof el.focus === 'function') {
        setTimeout(() => el.focus(), 0)
      }
    },
    [syncUrl]
  )

  const stepSlide = useCallback(
    (delta: number) => {
      if (!activeAlbum || activeAlbum.images.length < 2) return
      setSlideIndex((prev) => {
        const next =
          (prev + delta + activeAlbum.images.length) % activeAlbum.images.length
        syncUrl(activeAlbum.id, 'slide', next, false)
        return next
      })
    },
    [activeAlbum, syncUrl]
  )

  // Open from initial URL ?album=<id>&anh=<k> and handle browser Back
  useEffect(() => {
    const checkUrl = () => {
      const sp = new URLSearchParams(window.location.search)
      const aid = sp.get('album')
      if (!aid) {
        setActiveAlbum(null)
        return
      }
      const anh = parseInt(sp.get('anh') || '0', 10)
      void openAlbum(
        aid,
        anh > 0 ? 'slide' : 'grid',
        Math.max(0, anh - 1),
        false
      )
    }
    checkUrl()
    window.addEventListener('popstate', checkUrl)
    return () => window.removeEventListener('popstate', checkUrl)
  }, [openAlbum])

  // Lock background scroll + focus dialog + preload next image + keyboard navigation
  useEffect(() => {
    if (!activeAlbum) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus()

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        closeAlbum(false)
      } else if (ev.key === 'ArrowLeft' && viewerMode === 'slide') {
        ev.preventDefault()
        stepSlide(-1)
      } else if (ev.key === 'ArrowRight' && viewerMode === 'slide') {
        ev.preventDefault()
        stepSlide(1)
      } else if (ev.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const activeEl = dialogRef.current.ownerDocument.activeElement
        if (ev.shiftKey && activeEl === first) {
          ev.preventDefault()
          last.focus()
        } else if (!ev.shiftKey && activeEl === last) {
          ev.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [activeAlbum, viewerMode, closeAlbum, stepSlide])

  // Preload next photo in slideshow mode
  useEffect(() => {
    if (
      !activeAlbum ||
      viewerMode !== 'slide' ||
      activeAlbum.images.length < 2
    ) {
      return
    }
    const nextImg =
      activeAlbum.images[(slideIndex + 1) % activeAlbum.images.length]
    if (nextImg?.image_url) {
      const img = new window.Image()
      img.src = nextImg.image_url
    }
  }, [activeAlbum, viewerMode, slideIndex])

  const handleDeleteAlbum = async (albumId: string) => {
    if (
      !window.confirm(
        __(
          'Xoá toàn bộ album và mọi ảnh bên trong? Thao tác không thể hoàn tác.',
          'laca'
        )
      )
    ) {
      return
    }
    setDeletingId(albumId)
    try {
      await deleteGalleryAlbumApi(albumId)
      if (activeAlbum?.id === albumId) {
        closeAlbum(false)
      }
      onAlbumDeleted(albumId)
    } finally {
      setDeletingId(null)
    }
  }

  const openEditPersons = (album: GalleryAlbumApiItem) => {
    setEditingPersonsAlbum(album)
    setDraftPersonIds(
      Array.isArray(album.person_ids)
        ? album.person_ids
        : (album.persons ?? []).map((p) => p.id)
    )
    setSavePersonsError(null)
  }

  const handleSaveAlbumPersons = async () => {
    if (!editingPersonsAlbum || savingPersons) return
    setSavingPersons(true)
    setSavePersonsError(null)
    try {
      const fresh = await updateGalleryAlbumApi(editingPersonsAlbum.id, {
        person_ids: draftPersonIds
      })
      setUpdatedMap((prev) => ({ ...prev, [fresh.id]: fresh }))
      if (activeAlbum?.id === fresh.id) {
        setActiveAlbum(fresh)
      }
      onAlbumUpdated?.(fresh)
      await refresh()
      setEditingPersonsAlbum(null)
    } catch (err) {
      setSavePersonsError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu người liên quan của album.', 'laca')
      )
    } finally {
      setSavingPersons(false)
    }
  }

  const resolvedAlbums = albums.map((a) => updatedMap[a.id] ?? a)

  const currentPhoto =
    activeAlbum && activeAlbum.images.length > 0
      ? activeAlbum.images[Math.min(slideIndex, activeAlbum.images.length - 1)]
      : null

  return (
    <div ref={containerRef}>
      <div className='grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'>
        {resolvedAlbums.map((album) => {
          const shown = album.images.slice(0, 4)
          const count = album.image_count || album.images.length
          const extra = Math.max(0, count - 4)
          const collageClass =
            shown.length <= 1
              ? 'grid-cols-1 grid-rows-1'
              : shown.length === 2
              ? 'grid-cols-2 grid-rows-1'
              : shown.length === 3
              ? 'grid-cols-[1.35fr_1fr] grid-rows-2'
              : 'grid-cols-2 grid-rows-2'

          const viewCount = Math.max(
            0,
            Math.floor(Number(album.view_count ?? 0))
          )
          const meta = [
            album.category || '',
            album.event_date || '',
            sprintf(
              /* translators: %d: số lượng ảnh */
              __('%d ảnh', 'laca'),
              count
            )
          ]
            .filter(Boolean)
            .join(' · ')

          return (
            <article
              key={album.id}
              className='vui-card flex flex-col overflow-hidden'>
              <div
                className={`relative grid aspect-square w-full gap-0.5 bg-line ${collageClass}`}>
                {shown.length > 0 && (
                  <span
                    data-testid='spa-album-card-views'
                    className='pointer-events-none absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-black/72 px-2 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-[4px]'>
                    <Eye className='size-3.5 shrink-0' aria-hidden='true' />
                    <span aria-hidden='true'>
                      {viewCount.toLocaleString('vi-VN')}
                    </span>
                    <span className='sr-only'>
                      {formatViewCount(viewCount)}
                    </span>
                  </span>
                )}
                {shown.map((img, tIdx) => {
                  const isMore = tIdx === 3 && extra > 0
                  const spanLeft = shown.length === 3 && tIdx === 0
                  return (
                    <button
                      key={img.id}
                      type='button'
                      onClick={() =>
                        void openAlbum(album.id, 'slide', tIdx, true)
                      }
                      className={`group relative h-full w-full overflow-hidden bg-fill ${
                        spanLeft ? 'row-span-2' : ''
                      }`}
                      aria-label={sprintf(
                        /* translators: 1: tiêu đề album, 2: thứ tự ảnh */
                        __('%1$s — ảnh %2$d', 'laca'),
                        album.title,
                        tIdx + 1
                      )}>
                      <img
                        src={img.thumb_url || img.image_url}
                        alt={img.title || album.title}
                        loading='lazy'
                        decoding='async'
                        className='h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                      />
                      {isMore && (
                        <span
                          aria-hidden='true'
                          className='absolute inset-0 flex items-center justify-center bg-black/72 font-display text-3xl font-bold text-white'>
                          +{extra}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className='flex flex-1 flex-col gap-1.5 p-3.5'>
                <button
                  type='button'
                  onClick={() => void openAlbum(album.id, 'grid', 0, true)}
                  className='text-left font-display text-base font-bold text-ink hover:text-primary'>
                  {album.title}
                </button>
                <div className='mt-auto flex items-center justify-between gap-2 pt-1'>
                  <span className='text-xs text-ink-muted'>{meta}</span>
                  <div className='flex items-center gap-1.5'>
                    <button
                      type='button'
                      onClick={() => void openAlbum(album.id, 'grid', 0, true)}
                      className='vui-btn'
                      data-variant='secondary'
                      data-size='sm'>
                      <Grid2x2 className='size-3.5' aria-hidden='true' />
                      <span>{__('Lưới', 'laca')}</span>
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type='button'
                          onClick={() => openEditPersons(album)}
                          className='vui-btn'
                          data-variant='quiet'
                          data-size='sm'
                          data-icon
                          aria-label={__('Người liên quan', 'laca')}
                          title={__('Gắn người liên quan', 'laca')}>
                          <Users className='size-4' aria-hidden='true' />
                        </button>
                        <button
                          type='button'
                          disabled={deletingId === album.id}
                          onClick={() => void handleDeleteAlbum(album.id)}
                          className='vui-btn'
                          data-variant='quiet'
                          data-size='sm'
                          data-icon
                          aria-label={__('Xoá album', 'laca')}
                          title={__('Xoá album', 'laca')}>
                          <Trash2
                            className='size-4 text-danger'
                            aria-hidden='true'
                          />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Trình xem album toàn màn hình (Lưới & Trình chiếu) */}
      {activeAlbum && (
        <div
          ref={dialogRef}
          role='dialog'
          aria-modal='true'
          aria-labelledby='gp-spa-av-title'
          className='fixed inset-0 z-50 flex flex-col bg-[#120d0a]/96 text-[#f6efe4]'
          onTouchStart={(ev) => {
            touchStartX.current = ev.changedTouches?.[0]?.clientX || 0
          }}
          onTouchEnd={(ev) => {
            if (viewerMode !== 'slide') return
            const dx =
              (ev.changedTouches?.[0]?.clientX || 0) - touchStartX.current
            if (Math.abs(dx) > 45) {
              stepSlide(dx > 0 ? -1 : 1)
            }
          }}>
          <div className='flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-black/50 px-4 py-3 sm:px-6'>
            <div className='min-w-0'>
              <h2
                id='gp-spa-av-title'
                className='truncate font-display text-lg font-bold text-[#fffaf0]'>
                {activeAlbum.title}
              </h2>
              <p className='flex flex-wrap items-center gap-x-1.5 text-xs text-[#d6c8b2]'>
                <span>
                  {[
                    activeAlbum.category || '',
                    activeAlbum.event_date || '',
                    sprintf(
                      /* translators: %d: số lượng ảnh */
                      __('%d ảnh', 'laca'),
                      activeAlbum.images.length
                    )
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span aria-hidden='true'>·</span>
                <span
                  data-testid='spa-album-viewer-views'
                  className='inline-flex items-center gap-1 tabular-nums'>
                  <Eye className='size-3.5 shrink-0' aria-hidden='true' />
                  <span aria-hidden='true'>
                    {Math.max(
                      0,
                      Math.floor(Number(activeAlbum.view_count ?? 0))
                    ).toLocaleString('vi-VN')}
                  </span>
                  <span className='sr-only'>
                    {formatViewCount(activeAlbum.view_count ?? 0)}
                  </span>
                </span>
              </p>
              {activeAlbum.persons && activeAlbum.persons.length > 0 && (
                <div
                  data-testid='spa-album-viewer-persons'
                  className='mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[#e2d8ca]'>
                  <span className='font-medium text-[#d6c8b2]'>
                    {__('Người liên quan:', 'laca')}
                  </span>
                  {activeAlbum.persons.map((p) => (
                    <Link
                      key={p.id}
                      href={`/dashboard/members/${p.id}`}
                      onClick={() => closeAlbum(false)}
                      className='rounded-full bg-white/15 px-2.5 py-0.5 font-medium text-[#fffaf0] transition-colors hover:bg-white/25'>
                      {p.full_name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className='flex items-center gap-2'>
              <div
                role='group'
                aria-label={__('Chế độ xem album', 'laca')}
                className='inline-flex rounded-full bg-white/10 p-0.5'>
                <button
                  type='button'
                  aria-pressed={viewerMode === 'grid'}
                  onClick={() => {
                    setViewerMode('grid')
                    syncUrl(activeAlbum.id, 'grid', slideIndex, false)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    viewerMode === 'grid'
                      ? 'bg-[#8a1c1c] text-white'
                      : 'text-[#e8dccb]'
                  }`}>
                  <Grid2x2 className='size-3.5' aria-hidden='true' />
                  {__('Lưới', 'laca')}
                </button>
                <button
                  type='button'
                  aria-pressed={viewerMode === 'slide'}
                  onClick={() => {
                    setViewerMode('slide')
                    syncUrl(activeAlbum.id, 'slide', slideIndex, false)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    viewerMode === 'slide'
                      ? 'bg-[#8a1c1c] text-white'
                      : 'text-[#e8dccb]'
                  }`}>
                  <Images className='size-3.5' aria-hidden='true' />
                  {__('Trình chiếu', 'laca')}
                </button>
              </div>
              <button
                ref={closeBtnRef}
                type='button'
                onClick={() => closeAlbum(false)}
                aria-label={__('Đóng', 'laca')}
                className='flex size-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white hover:bg-white/20'>
                <X className='size-5' aria-hidden='true' />
              </button>
            </div>
          </div>

          <div className='flex-1 overflow-y-auto'>
            {viewerMode === 'grid' ? (
              <div className='mx-auto max-w-6xl p-4 sm:p-6'>
                <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'>
                  {activeAlbum.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type='button'
                      onClick={() => {
                        setSlideIndex(idx)
                        setViewerMode('slide')
                        syncUrl(activeAlbum.id, 'slide', idx, false)
                      }}
                      className='group relative aspect-square overflow-hidden rounded-lg border border-white/15 bg-black hover:border-[#d9b26a]'>
                      <img
                        src={img.thumb_url || img.image_url}
                        alt={img.title || activeAlbum.title}
                        loading='lazy'
                        className='h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                      />
                      <span className='absolute right-1.5 bottom-1.5 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white'>
                        {idx + 1}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className='relative flex min-h-full flex-col items-center justify-between px-4 py-4 sm:px-14'>
                {activeAlbum.images.length > 1 && (
                  <>
                    <button
                      type='button'
                      onClick={() => stepSlide(-1)}
                      aria-label={__('Ảnh trước', 'laca')}
                      className='absolute top-[42%] left-3 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white hover:bg-black/80'>
                      <ChevronLeft className='size-6' aria-hidden='true' />
                    </button>
                    <button
                      type='button'
                      onClick={() => stepSlide(1)}
                      aria-label={__('Ảnh tiếp theo', 'laca')}
                      className='absolute top-[42%] right-3 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white hover:bg-black/80'>
                      <ChevronRight className='size-6' aria-hidden='true' />
                    </button>
                  </>
                )}

                {currentPhoto && (
                  <figure className='my-auto flex max-w-5xl flex-col items-center gap-2.5'>
                    <img
                      src={currentPhoto.image_url}
                      srcSet={
                        currentPhoto.thumb_url &&
                        currentPhoto.thumb_url !== currentPhoto.image_url &&
                        currentPhoto.width
                          ? `${currentPhoto.thumb_url} 480w, ${currentPhoto.image_url} ${currentPhoto.width}w`
                          : undefined
                      }
                      sizes='92vw'
                      alt={currentPhoto.title || activeAlbum.title}
                      className='max-h-[62vh] max-w-full rounded-lg bg-black object-contain'
                    />
                    <figcaption className='max-w-2xl text-center'>
                      <strong className='block font-display text-base text-[#fffaf0]'>
                        {currentPhoto.title || activeAlbum.title}
                      </strong>
                      <span className='mt-0.5 inline-block text-xs font-semibold text-[#d9b26a]'>
                        {slideIndex + 1} / {activeAlbum.images.length}
                      </span>
                      {(currentPhoto.description ||
                        activeAlbum.description) && (
                        <p className='mt-1 text-sm text-[#e2d8ca]'>
                          {currentPhoto.description || activeAlbum.description}
                        </p>
                      )}
                    </figcaption>
                  </figure>
                )}

                <div className='mt-3 flex max-w-full gap-2 overflow-x-auto pb-1'>
                  {activeAlbum.images.map((im, sIdx) => (
                    <button
                      key={im.id}
                      type='button'
                      onClick={() => {
                        setSlideIndex(sIdx)
                        syncUrl(activeAlbum.id, 'slide', sIdx, false)
                      }}
                      aria-label={`${sIdx + 1} / ${activeAlbum.images.length}`}
                      className={`size-14 shrink-0 overflow-hidden rounded-md border-2 ${
                        sIdx === slideIndex
                          ? 'border-[#d9b26a] opacity-100'
                          : 'border-transparent opacity-60 hover:opacity-90'
                      }`}>
                      <img
                        src={im.thumb_url || im.image_url}
                        alt=''
                        loading='lazy'
                        className='h-full w-full object-cover'
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {editingPersonsAlbum && (
        <div className='fixed inset-0 z-60 flex items-center justify-center p-4'>
          <button
            type='button'
            tabIndex={-1}
            aria-label={__('Đóng', 'laca')}
            onClick={() => !savingPersons && setEditingPersonsAlbum(null)}
            className='fixed inset-0 cursor-default border-0 bg-black/50'
          />
          <div
            role='dialog'
            aria-modal='true'
            aria-labelledby='gp-album-persons-title'
            data-testid='spa-album-persons-modal'
            className='vui-card relative z-10 w-full max-w-lg bg-raised p-5 shadow-2xl'>
            <div className='mb-3 flex items-center justify-between gap-2'>
              <h3
                id='gp-album-persons-title'
                className='font-display text-base font-bold text-ink'>
                {sprintf(
                  /* translators: %s: tên album */
                  __('Người liên quan — %s', 'laca'),
                  editingPersonsAlbum.title
                )}
              </h3>
              <button
                type='button'
                disabled={savingPersons}
                onClick={() => setEditingPersonsAlbum(null)}
                aria-label={__('Đóng', 'laca')}
                className='vui-btn'
                data-variant='quiet'
                data-size='sm'
                data-icon>
                <X className='size-4' aria-hidden='true' />
              </button>
            </div>

            <AlbumPersonsPicker
              persons={allPersons}
              relationships={relationships}
              selectedIds={draftPersonIds}
              onChange={setDraftPersonIds}
              label={__('Người liên quan', 'laca')}
            />

            {savePersonsError && (
              <p
                role='alert'
                className='mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger'>
                {savePersonsError}
              </p>
            )}

            <div className='mt-4 flex justify-end gap-2 border-t border-line pt-3'>
              <button
                type='button'
                disabled={savingPersons}
                onClick={() => setEditingPersonsAlbum(null)}
                className='vui-btn'
                data-variant='secondary'>
                {__('Huỷ', 'laca')}
              </button>
              <button
                type='button'
                disabled={savingPersons}
                onClick={() => void handleSaveAlbumPersons()}
                className='vui-btn'
                data-variant='primary'>
                {savingPersons
                  ? __('Đang lưu…', 'laca')
                  : __('Lưu người liên quan', 'laca')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
