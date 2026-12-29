'use client'

import { __, sprintf } from '@wordpress/i18n'
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'

import PhotoLightbox, {
  type LightboxPhoto
} from '@/components/media/PhotoLightbox'
import {
  deletePersonGravePhotoItem,
  fetchPersonGravePhotos,
  reorderPersonGravePhotos,
  uploadPersonGravePhotos
} from '@/lib/api/endpoints'
import { readBlobAsDataUrl } from '@/utils/avatarCrop'
import {
  checkGravePhotoAddLimit,
  MAX_GRAVE_PHOTOS,
  movePhotoInList,
  type GravePhotoItem
} from '@/utils/gravePhotos'
import { resizeGalleryImage } from '@/utils/image'
import { IMAGE_ACCEPT, readImageType } from '@/utils/imageUpload'

export interface QueuedGravePhoto {
  id: string
  file: File
  previewUrl: string
}

export interface GravePhotoManagerProps {
  /** Khi đang sửa thành viên đã có → thao tác trực tiếp qua REST `/grave-photos`. */
  personId?: string
  personName?: string
  /** Khi đang tạo mới thành viên (chưa có personId) → quản lý hàng đợi cục bộ để tải sau khi lưu. */
  queuedPhotos?: QueuedGravePhoto[]
  onQueuedPhotosChange?: (next: QueuedGravePhoto[]) => void
  /** Callback để trang/cha đồng bộ lại snapshot + updated_at sau khi thêm/xoá/đổi thứ tự. */
  onChanged?: (updatedAt?: string | null) => void
}

/**
 * Lưới quản lý tối đa 10 ảnh mộ phần trong form thành viên (GP-17 K4):
 * thêm nhiều ảnh một lần, hiện "x/10", tiến độ tải từng ảnh, xoá có xác nhận,
 * đổi thứ tự bằng nút ↑/↓, bấm ảnh để xem phóng to.
 */
export default function GravePhotoManager({
  personId,
  personName = '',
  queuedPhotos = [],
  onQueuedPhotosChange,
  onChanged
}: GravePhotoManagerProps) {
  const inputId = useId()
  const [serverPhotos, setServerPhotos] = useState<GravePhotoItem[]>([])
  const [loadingList, setLoadingList] = useState(Boolean(personId))
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const isEditMode = Boolean(personId)

  useEffect(() => {
    if (!personId) {
      setServerPhotos([])
      setLoadingList(false)
      return
    }
    let cancelled = false
    setLoadingList(true)
    fetchPersonGravePhotos(personId)
      .then((res) => {
        if (!cancelled) {
          setServerPhotos(Array.isArray(res.photos) ? res.photos : [])
        }
      })
      .catch(() => {
        if (!cancelled) setServerPhotos([])
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false)
      })
    return () => {
      cancelled = true
    }
  }, [personId])

  const displayItems: Array<{ id: string; url: string }> = useMemo(() => {
    if (isEditMode) {
      return serverPhotos
        .filter((p): p is GravePhotoItem & { url: string } => Boolean(p.url))
        .map((p) => ({ id: p.id, url: p.url }))
    }
    return queuedPhotos.map((q) => ({ id: q.id, url: q.previewUrl }))
  }, [isEditMode, serverPhotos, queuedPhotos])

  const lightboxPhotos: LightboxPhoto[] = useMemo(
    () =>
      displayItems.map((item, i) => ({
        id: item.id,
        url: item.url,
        alt: sprintf(
          /* translators: %d: số thứ tự ảnh mộ */
          __('Ảnh phần mộ (%d)', 'laca'),
          i + 1
        )
      })),
    [displayItems]
  )

  const count = displayItems.length
  const atLimit = count >= MAX_GRAVE_PHOTOS

  const handleFilesPick = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFiles = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (rawFiles.length === 0) return

    setErrorMsg(null)
    const limit = checkGravePhotoAddLimit(count, rawFiles.length)
    if (!limit.ok) {
      setErrorMsg(
        sprintf(
          /* translators: 1: số ảnh tối đa, 2: số chỗ trống còn lại */
          __(
            'Mỗi người tối đa %1$d ảnh mộ phần (hiện chỉ có thể thêm tối đa %2$d ảnh nữa).',
            'laca'
          ),
          MAX_GRAVE_PHOTOS,
          limit.remaining
        )
      )
      return
    }

    // Kiểm định dạng thực từng tệp bằng magic bytes trước khi nén/tải
    const validFiles: File[] = []
    for (const file of rawFiles) {
      if (file.size > 20 * 1024 * 1024) {
        setErrorMsg(
          __('Có ảnh vượt quá dung lượng cho phép (tối đa 20 MB).', 'laca')
        )
        return
      }
      if (!(await readImageType(file))) {
        setErrorMsg(
          __('Chỉ chấp nhận tệp ảnh hợp lệ (JPG, PNG, WebP, GIF).', 'laca')
        )
        return
      }
      validFiles.push(file)
    }

    if (!isEditMode) {
      if (!onQueuedPhotosChange) return
      setBusy(true)
      try {
        const nextItems: QueuedGravePhoto[] = [...queuedPhotos]
        for (let i = 0; i < validFiles.length; i++) {
          setUploadStatus(
            sprintf(
              /* translators: 1: thứ tự ảnh, 2: tổng số ảnh */
              __('Đang nén ảnh %1$d/%2$d…', 'laca'),
              i + 1,
              validFiles.length
            )
          )
          const compressed = await resizeGalleryImage(validFiles[i])
          const previewUrl = await readBlobAsDataUrl(compressed)
          nextItems.push({
            id: `queued-gp-${Date.now()}-${i}-${Math.random()
              .toString(36)
              .slice(2, 7)}`,
            file: compressed,
            previewUrl
          })
        }
        onQueuedPhotosChange(nextItems)
      } finally {
        setBusy(false)
        setUploadStatus(null)
      }
      return
    }

    setBusy(true)
    try {
      for (let i = 0; i < validFiles.length; i++) {
        setUploadStatus(
          sprintf(
            /* translators: 1: thứ tự ảnh đang tải, 2: tổng số ảnh */
            __('Đang nén và tải ảnh %1$d/%2$d…', 'laca'),
            i + 1,
            validFiles.length
          )
        )
        const compressed = await resizeGalleryImage(validFiles[i])
        const res = await uploadPersonGravePhotos(personId!, [compressed])
        setServerPhotos(res.photos)
        onChanged?.(res.updated_at)
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : __('Tải ảnh mộ phần thất bại. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setBusy(false)
      setUploadStatus(null)
    }
  }

  const handleDelete = async (photoId: string) => {
    if (busy) return
    if (!window.confirm(__('Bạn có chắc muốn xoá ảnh mộ phần này?', 'laca'))) {
      return
    }
    setErrorMsg(null)

    if (!isEditMode) {
      if (!onQueuedPhotosChange) return
      onQueuedPhotosChange(queuedPhotos.filter((q) => q.id !== photoId))
      return
    }

    setBusy(true)
    try {
      const res = await deletePersonGravePhotoItem(personId!, photoId)
      setServerPhotos(res.photos)
      onChanged?.(res.updated_at)
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : __('Không thể xoá ảnh mộ phần.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    if (busy) return
    setErrorMsg(null)

    if (!isEditMode) {
      if (!onQueuedPhotosChange) return
      onQueuedPhotosChange(movePhotoInList(queuedPhotos, index, direction))
      return
    }

    const reordered = movePhotoInList(serverPhotos, index, direction)
    const ids = reordered.map((p) => p.id)
    setServerPhotos(reordered)
    setBusy(true)
    try {
      const res = await reorderPersonGravePhotos(personId!, ids)
      setServerPhotos(res.photos)
      onChanged?.(res.updated_at)
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : __('Không thể đổi thứ tự ảnh mộ phần.', 'laca')
      )
      const fresh = await fetchPersonGravePhotos(personId!).catch(() => null)
      if (fresh) setServerPhotos(fresh.photos)
    } finally {
      setBusy(false)
    }
  }

  const lightboxTitle = personName
    ? sprintf(
        /* translators: %s: họ tên thành viên */
        __('%s — Mộ phần', 'laca'),
        personName
      )
    : __('Ảnh mộ phần', 'laca')

  return (
    <div className='vui-field' data-testid='grave-photo-manager'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <label htmlFor={inputId} className='vui-label'>
          {__('Ảnh phần mộ (tùy chọn)', 'laca')}
        </label>
        <span
          className='text-xs font-medium text-ink-muted tabular-nums'
          data-testid='grave-photo-count'>
          {sprintf(
            /* translators: 1: số ảnh hiện có, 2: số ảnh tối đa */
            __('%1$d/%2$d', 'laca'),
            count,
            MAX_GRAVE_PHOTOS
          )}
        </span>
      </div>

      <div className='flex flex-wrap items-center gap-3'>
        <div className='relative'>
          <input
            id={inputId}
            type='file'
            multiple
            accept={IMAGE_ACCEPT}
            disabled={busy || atLimit}
            onChange={(e) => void handleFilesPick(e)}
            data-testid='grave-photo-input'
            className='absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed'
          />
          <button
            type='button'
            disabled={busy || atLimit}
            className='vui-btn'
            data-variant='secondary'
            data-size='sm'>
            <ImagePlus className='size-4' aria-hidden='true' />
            {__('Thêm ảnh mộ', 'laca')}
          </button>
        </div>

        {uploadStatus && (
          <span
            className='inline-flex items-center gap-2 text-xs text-ink-muted'
            aria-live='polite'>
            <span className='vui-spinner' data-size='sm' aria-hidden='true' />
            {uploadStatus}
          </span>
        )}
      </div>

      {errorMsg && (
        <p
          role='alert'
          className='mt-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger'>
          {errorMsg}
        </p>
      )}

      {loadingList ? (
        <p className='mt-2 text-xs text-ink-muted'>
          {__('Đang tải danh sách ảnh mộ…', 'laca')}
        </p>
      ) : displayItems.length > 0 ? (
        <div className='mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3'>
          {displayItems.map((item, idx) => (
            <div
              key={item.id}
              data-testid='grave-photo-card'
              className='flex flex-col overflow-hidden rounded-lg border border-line bg-raised'>
              <button
                type='button'
                onClick={() => setLightboxIndex(idx)}
                className='relative aspect-[4/3] w-full overflow-hidden bg-fill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'>
                <img
                  src={item.url}
                  alt={sprintf(
                    /* translators: %d: số thứ tự ảnh mộ */
                    __('Ảnh phần mộ %d', 'laca'),
                    idx + 1
                  )}
                  className='h-full w-full object-cover'
                  loading='lazy'
                />
                {idx === 0 && (
                  <span className='absolute top-1.5 left-1.5 rounded bg-scrim/70 px-1.5 py-0.5 text-[11px] font-medium text-snow'>
                    {__('Ảnh chính', 'laca')}
                  </span>
                )}
              </button>
              <div className='flex items-center justify-between gap-1 border-t border-line px-2 py-1.5'>
                <div className='flex items-center gap-1'>
                  <button
                    type='button'
                    onClick={() => void handleMove(idx, 'up')}
                    disabled={busy || idx === 0}
                    aria-label={__('Đưa ảnh lên trước', 'laca')}
                    title={__('Đưa lên trước', 'laca')}
                    className='rounded p-1 text-ink-muted hover:bg-fill hover:text-ink disabled:opacity-35'>
                    <ArrowUp className='size-4' aria-hidden='true' />
                  </button>
                  <button
                    type='button'
                    onClick={() => void handleMove(idx, 'down')}
                    disabled={busy || idx === displayItems.length - 1}
                    aria-label={__('Đưa ảnh xuống sau', 'laca')}
                    title={__('Đưa xuống sau', 'laca')}
                    className='rounded p-1 text-ink-muted hover:bg-fill hover:text-ink disabled:opacity-35'>
                    <ArrowDown className='size-4' aria-hidden='true' />
                  </button>
                </div>
                <button
                  type='button'
                  onClick={() => void handleDelete(item.id)}
                  disabled={busy}
                  aria-label={__('Xoá ảnh mộ phần', 'laca')}
                  title={__('Xoá', 'laca')}
                  className='rounded p-1 text-danger hover:bg-danger-soft disabled:opacity-35'>
                  <Trash2 className='size-4' aria-hidden='true' />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <p className='vui-hint mt-1.5'>
        {sprintf(
          /* translators: %d: số ảnh tối đa */
          __('Tối đa %d ảnh. Ảnh đầu tiên làm ảnh đại diện mộ phần.', 'laca'),
          MAX_GRAVE_PHOTOS
        )}
      </p>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={lightboxPhotos}
          initialIndex={lightboxIndex}
          title={lightboxTitle}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  )
}
