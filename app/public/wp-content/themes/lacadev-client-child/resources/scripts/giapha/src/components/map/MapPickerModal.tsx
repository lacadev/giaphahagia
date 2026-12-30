import { __, sprintf } from '@wordpress/i18n'
import { MapPin, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { hasCoords } from '@/components/map/geo'
import GraveMap from '@/components/map/GraveMap'
import { getMapConfig, type GraveMarker } from '@/components/map/mapConfig'
import { useSnapshot } from '@/lib/store/SnapshotProvider'

export interface MapPickerModalProps {
  initialLat?: number | null
  initialLng?: number | null
  onConfirm: (lat: number, lng: number) => void
  onClose: () => void
}

export default function MapPickerModal({
  initialLat,
  initialLng,
  onConfirm,
  onClose
}: MapPickerModalProps) {
  const { persons } = useSnapshot()
  const mapCfg = getMapConfig()

  const initialPick = useMemo(() => {
    if (
      typeof initialLat === 'number' &&
      typeof initialLng === 'number' &&
      Number.isFinite(initialLat) &&
      Number.isFinite(initialLng)
    ) {
      return { lat: initialLat, lng: initialLng }
    }
    return null
  }, [initialLat, initialLng])

  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(
    initialPick
  )

  const referenceMarkers = useMemo<GraveMarker[]>(
    () =>
      persons
        .filter((p) => p.is_deceased && hasCoords(p))
        .map((p) => ({
          person: p,
          lat: p.grave_lat as number,
          lng: p.grave_lng as number
        })),
    [persons]
  )

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-labelledby='gp-map-picker-title'
      data-testid='gp-map-picker-modal'
      className='fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6'>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng', 'laca')}
        onClick={onClose}
        className='fixed inset-0 bg-black/60'
      />
      <div className='vui-card relative z-10 flex w-full max-w-3xl flex-col overflow-hidden bg-raised shadow-2xl'>
        <div className='flex items-center justify-between gap-3 border-b border-line px-4 py-3'>
          <div>
            <h2
              id='gp-map-picker-title'
              className='m-0 flex items-center gap-2 font-display text-base font-bold text-ink'>
              <MapPin className='size-4 text-primary' aria-hidden='true' />
              <span>{__('Chọn vị trí mộ trên bản đồ', 'laca')}</span>
            </h2>
            <p className='m-0 mt-0.5 text-xs text-ink-muted'>
              {__(
                'Bấm vào bản đồ để đặt ghim vị trí mộ, sau đó có thể kéo ghim để chỉnh chính xác.',
                'laca'
              )}
            </p>
          </div>
          <button
            type='button'
            onClick={onClose}
            aria-label={__('Đóng', 'laca')}
            className='inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-fill hover:text-ink'>
            <X className='size-5' aria-hidden='true' />
          </button>
        </div>

        <div className='p-3 sm:p-4'>
          <GraveMap
            markers={referenceMarkers}
            hall={mapCfg.hall}
            mode='picker'
            initialPick={initialPick}
            onPick={(lat, lng) => setPicked({ lat, lng })}
            height='min(58dvh, 460px)'
            className='min-h-[320px]'
          />
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 border-t border-line bg-fill/60 px-4 py-3'>
          <div
            data-testid='gp-map-picker-coords'
            className='font-mono text-xs text-ink-muted'>
            {picked
              ? sprintf(
                  /* translators: 1: vĩ độ, 2: kinh độ */
                  __('Toạ độ đã chọn: %1$s, %2$s', 'laca'),
                  picked.lat.toFixed(6),
                  picked.lng.toFixed(6)
                )
              : __('Chưa chọn điểm nào trên bản đồ.', 'laca')}
          </div>
          <div className='flex items-center gap-2'>
            <button
              type='button'
              onClick={onClose}
              className='vui-btn'
              data-variant='outline'
              data-size='sm'>
              {__('Huỷ', 'laca')}
            </button>
            <button
              type='button'
              disabled={!picked}
              data-testid='gp-map-picker-confirm'
              onClick={() => {
                if (picked) {
                  onConfirm(picked.lat, picked.lng)
                }
              }}
              className='vui-btn'
              data-variant='primary'
              data-size='sm'>
              {__('Dùng vị trí này', 'laca')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
