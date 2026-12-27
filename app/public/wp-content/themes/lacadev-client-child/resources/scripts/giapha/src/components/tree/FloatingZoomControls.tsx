'use client'

import { __ } from '@wordpress/i18n'
import { Maximize2, Minus, Plus } from 'lucide-react'

import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'

interface FloatingZoomControlsProps {
  scale: number
  minScale?: number
  maxScale?: number
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
}

/**
 * Bộ nút phóng to / thu nhỏ / vừa màn hình cỡ lớn, cố định góc dưới phải (GP-10 E.4).
 */
export default function FloatingZoomControls({
  scale,
  minScale = 0.3,
  maxScale = 2,
  onZoomIn,
  onZoomOut,
  onFit
}: FloatingZoomControlsProps) {
  return (
    <div
      {...EXPORT_IGNORE_PROPS}
      data-testid='floating-zoom-controls'
      role='group'
      aria-label={__('Điều khiển thu phóng sơ đồ', 'laca')}
      className='fixed right-2.5 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-1 rounded-full border border-line-strong bg-raised/95 p-1 shadow-lg backdrop-blur-sm md:right-6 md:bottom-6 md:gap-1.5 md:p-1.5 print:hidden'>
      <button
        type='button'
        onClick={onZoomOut}
        disabled={scale <= minScale}
        aria-label={__('Thu nhỏ sơ đồ', 'laca')}
        title={__('Thu nhỏ', 'laca')}
        className='vui-btn min-h-10 min-w-10 rounded-full md:min-h-11 md:min-w-11'
        data-variant='secondary'
        data-icon>
        <Minus className='size-4 md:size-5' aria-hidden='true' />
      </button>

      <span
        aria-live='polite'
        className='hidden min-w-12 text-center text-sm font-semibold text-ink tabular-nums md:inline-block'>
        {Math.round(scale * 100)}%
      </span>

      <button
        type='button'
        onClick={onZoomIn}
        disabled={scale >= maxScale}
        aria-label={__('Phóng to sơ đồ', 'laca')}
        title={__('Phóng to', 'laca')}
        className='vui-btn min-h-10 min-w-10 rounded-full md:min-h-11 md:min-w-11'
        data-variant='secondary'
        data-icon>
        <Plus className='size-4 md:size-5' aria-hidden='true' />
      </button>

      <button
        type='button'
        onClick={onFit}
        aria-label={__('Vừa màn hình', 'laca')}
        title={__('Vừa màn hình', 'laca')}
        className='vui-btn min-h-10 min-w-10 rounded-full px-2.5 text-sm md:min-h-11 md:px-3.5'
        data-variant='primary'>
        <Maximize2 className='size-4 shrink-0' aria-hidden='true' />
        <span className='hidden md:inline'>{__('Vừa màn hình', 'laca')}</span>
      </button>
    </div>
  )
}
