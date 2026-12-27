'use client'

import { __ } from '@wordpress/i18n'
import { Crosshair, ZoomIn, ZoomOut } from 'lucide-react'

import { useI18n } from '@/lib/i18n/useI18n'

import BaseToolbar, { type BaseToolbarProps } from './BaseToolbar'

interface TreeToolbarProps extends BaseToolbarProps {
  scale: number
  handleZoomIn: () => void
  handleZoomOut: () => void
  handleResetZoom: () => void
  handleCenter: () => void
}

type TreeToolbarControlsProps = Pick<
  TreeToolbarProps,
  | 'scale'
  | 'handleZoomIn'
  | 'handleZoomOut'
  | 'handleResetZoom'
  | 'handleCenter'
>

export function TreeToolbarControls({
  scale,
  handleZoomIn,
  handleZoomOut,
  handleResetZoom,
  handleCenter
}: TreeToolbarControlsProps) {
  const { t } = useI18n()

  return (
    <>
      {/* Zoom Controls */}
      <div className='vui-join'>
        <button
          type='button'
          onClick={handleZoomOut}
          className='vui-btn'
          data-variant='secondary'
          aria-label={t('zoomOut')}
          title={t('zoomOut')}
          disabled={scale <= 0.3}>
          <ZoomOut className='size-4' aria-hidden='true' />
          <span className='hidden md:inline'>{__('Thu nhỏ', 'laca')}</span>
        </button>
        <button
          type='button'
          onClick={handleResetZoom}
          className='vui-btn min-w-16 px-2 tabular-nums'
          data-variant='secondary'
          title={t('resetZoom')}>
          {Math.round(scale * 100)}%
        </button>
        <button
          type='button'
          onClick={handleZoomIn}
          className='vui-btn'
          data-variant='secondary'
          aria-label={t('zoomIn')}
          title={t('zoomIn')}
          disabled={scale >= 2}>
          <ZoomIn className='size-4' aria-hidden='true' />
          <span className='hidden md:inline'>{__('Phóng to', 'laca')}</span>
        </button>
      </div>

      {/* Center Button */}
      <button
        type='button'
        onClick={handleCenter}
        className='vui-btn'
        data-variant='secondary'
        aria-label={t('centerTree')}
        title={t('centerTree')}>
        <Crosshair className='size-4' aria-hidden='true' />
        <span>{__('Về giữa', 'laca')}</span>
      </button>
    </>
  )
}

export default function TreeToolbar({
  scale,
  handleZoomIn,
  handleZoomOut,
  handleResetZoom,
  handleCenter,
  ...baseProps
}: TreeToolbarProps) {
  return (
    <BaseToolbar {...baseProps}>
      <TreeToolbarControls
        scale={scale}
        handleZoomIn={handleZoomIn}
        handleZoomOut={handleZoomOut}
        handleResetZoom={handleResetZoom}
        handleCenter={handleCenter}
      />
    </BaseToolbar>
  )
}
