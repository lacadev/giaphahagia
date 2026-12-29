'use client'

import { __, sprintf } from '@wordpress/i18n'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { useModalA11y } from '@/hooks/useModalA11y'

export interface LightboxPhoto {
  id: string
  url: string
  alt?: string
}

export interface PhotoLightboxProps {
  photos: LightboxPhoto[]
  initialIndex?: number
  title: string
  onClose: () => void
}

/**
 * Hộp xem ảnh phóng to tổng quát (dùng cho ảnh mộ phần ở trang chi tiết & trang Mộ phần — GP-17 K4).
 * Hỗ trợ phím Esc, mũi tên trái/phải, vuốt cảm ứng trên điện thoại, đếm "3/7", và focus trap qua useModalA11y.
 */
export default function PhotoLightbox({
  photos,
  initialIndex = 0,
  title,
  onClose
}: PhotoLightboxProps) {
  const titleId = useId()
  const dialogRef = useModalA11y(onClose)
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1)))
  )
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    setIndex((prev) =>
      Math.max(0, Math.min(prev, Math.max(0, photos.length - 1)))
    )
  }, [photos.length])

  const total = photos.length
  const hasPrev = index > 0
  const hasNext = index < total - 1

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  const goNext = useCallback(() => {
    setIndex((i) => Math.min(total - 1, i + 1))
  }, [total])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key === 'ArrowLeft' && hasPrev) {
        e.preventDefault()
        goPrev()
      } else if (e.key === 'ArrowRight' && hasNext) {
        e.preventDefault()
        goNext()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasPrev, hasNext, goPrev, goNext])

  const current = photos[index]
  if (!current) return null

  const navBtn =
    'absolute top-1/2 z-10 -translate-y-1/2 rounded-full bg-scrim/60 p-2.5 text-snow transition-colors hover:bg-scrim/80 disabled:cursor-not-allowed disabled:opacity-30 sm:p-3'

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid='photo-lightbox'
      className='m-0 h-dvh max-h-dvh w-screen max-w-none flex-col bg-scrim/92 p-0 text-snow outline-none backdrop:bg-scrim/85 open:flex'>
      {/* Thanh tiêu đề + số thứ tự + nút đóng */}
      <header className='flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6'>
        <div className='min-w-0'>
          <h2
            id={titleId}
            className='truncate font-display text-sm font-semibold text-snow sm:text-base'>
            {title}
          </h2>
          {total > 1 && (
            <p
              className='text-xs text-snow/80 tabular-nums'
              data-testid='photo-lightbox-counter'>
              {sprintf(
                /* translators: 1: vị trí ảnh hiện tại, 2: tổng số ảnh */
                __('%1$d/%2$d', 'laca'),
                index + 1,
                total
              )}
            </p>
          )}
        </div>
        <button
          type='button'
          onClick={onClose}
          data-autofocus
          aria-label={__('Đóng', 'laca')}
          title={__('Đóng', 'laca')}
          data-testid='photo-lightbox-close'
          className='shrink-0 rounded-full bg-scrim/50 p-2 text-snow transition-colors hover:bg-scrim/80'>
          <X className='size-6' aria-hidden='true' />
        </button>
      </header>

      {/* Khung ảnh trung tâm hỗ trợ vuốt trái/phải */}
      <div
        className='relative flex min-h-0 flex-1 items-center justify-center px-3 pb-6 sm:px-14'
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(e) => {
          const startX = touchStartX.current
          touchStartX.current = null
          if (startX === null) return
          const endX = e.changedTouches[0]?.clientX
          if (typeof endX !== 'number') return
          const delta = endX - startX
          if (delta > 40 && hasPrev) {
            goPrev()
          } else if (delta < -40 && hasNext) {
            goNext()
          }
        }}>
        <img
          src={current.url}
          alt={current.alt || title}
          data-testid='photo-lightbox-img'
          className='max-h-[82vh] max-w-full rounded-lg object-contain select-none'
        />

        {total > 1 && (
          <>
            <button
              type='button'
              onClick={goPrev}
              disabled={!hasPrev}
              aria-label={__('Ảnh trước', 'laca')}
              title={__('Ảnh trước', 'laca')}
              data-testid='photo-lightbox-prev'
              className={`${navBtn} left-2 sm:left-4`}>
              <ChevronLeft className='size-6' aria-hidden='true' />
            </button>
            <button
              type='button'
              onClick={goNext}
              disabled={!hasNext}
              aria-label={__('Ảnh sau', 'laca')}
              title={__('Ảnh sau', 'laca')}
              data-testid='photo-lightbox-next'
              className={`${navBtn} right-2 sm:right-4`}>
              <ChevronRight className='size-6' aria-hidden='true' />
            </button>
          </>
        )}
      </div>
    </dialog>
  )
}
