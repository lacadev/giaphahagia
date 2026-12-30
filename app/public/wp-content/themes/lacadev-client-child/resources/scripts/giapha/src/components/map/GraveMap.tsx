import { __ } from '@wordpress/i18n'
import {
  AlertTriangle,
  Crosshair,
  LocateFixed,
  Maximize2,
  Minimize2
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

import { GraveInfoCard, HallInfoCard } from '@/components/map/GraveInfoCard'
import {
  getMapConfig,
  type GraveMarker,
  type HallMarker,
  type MapAdapterHandle
} from '@/components/map/mapConfig'
import '@/components/map/mapStyles.css'
import { useUser } from '@/components/UserProvider'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Person } from '@/types'

export interface GraveMapProps {
  markers: GraveMarker[]
  hall?: HallMarker | null
  focusId?: string
  onMarkerOpen?: (id: string) => void
  onOpenGravePhotos?: (person: Person) => void
  height?: string
  mode?: 'view' | 'picker'
  initialPick?: { lat: number; lng: number } | null
  onPick?: (lat: number, lng: number) => void
  className?: string
}

export default function GraveMap({
  markers,
  hall,
  focusId,
  onMarkerOpen,
  onOpenGravePhotos,
  height = 'min(68dvh, 640px)',
  mode = 'view',
  initialPick = null,
  onPick,
  className = ''
}: GraveMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const adapterRef = useRef<MapAdapterHandle | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const router = useRouter()
  const { t } = useI18n()
  const { isAdmin } = useUser()

  const mapCfg = getMapConfig()
  const resolvedHall = hall === undefined ? mapCfg.hall : hall

  const [useOsmFallback, setUseOsmFallback] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  const [isNarrowMap, setIsNarrowMap] = useState(false)

  const supportsFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)

  const onMarkerOpenRef = useRef(onMarkerOpen)
  onMarkerOpenRef.current = onMarkerOpen
  const onOpenGravePhotosRef = useRef(onOpenGravePhotos)
  onOpenGravePhotosRef.current = onOpenGravePhotos
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const tRef = useRef(t)
  tRef.current = t

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null)
    }, 4500)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const updateWidth = () => {
      setIsNarrowMap(host.clientWidth > 0 && host.clientWidth < 640)
    }
    updateWidth()
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateWidth)
      ro.observe(host)
      return () => ro.disconnect()
    }
    window.addEventListener('resize', updateWidth)
    return () => window.removeEventListener('resize', updateWidth)
  }, [])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === hostRef.current)
      window.setTimeout(() => {
        adapterRef.current?.invalidateSize()
      }, 150)
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const renderGraveCard = useCallback(
    (container: HTMLElement, person: Person, onClose: () => void) => {
      const root = createRoot(container)
      flushSync(() => {
        root.render(
          <GraveInfoCard
            person={person}
            lat={person.grave_lat as number}
            lng={person.grave_lng as number}
            t={tRef.current}
            onClose={onClose}
            onViewDetail={(id) => {
              onClose()
              router.push(`/dashboard/members/${id}`)
            }}
            onOpenPhotos={(p) => {
              onOpenGravePhotosRef.current?.(p)
            }}
          />
        )
      })
      return () => {
        window.setTimeout(() => root.unmount(), 0)
      }
    },
    [router]
  )

  const renderHallCard = useCallback(
    (container: HTMLElement, hallItem: HallMarker, onClose: () => void) => {
      const root = createRoot(container)
      flushSync(() => {
        root.render(<HallInfoCard hall={hallItem} onClose={onClose} />)
      })
      return () => {
        window.setTimeout(() => root.unmount(), 0)
      }
    },
    []
  )

  const activeProvider =
    mapCfg.provider === 'google' && mapCfg.googleKey && !useOsmFallback
      ? 'google'
      : 'osm'

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return

    let cancelled = false
    let localHandle: MapAdapterHandle | null = null

    const mount = async () => {
      const adapterOpts = {
        container: el,
        markers,
        hall: resolvedHall,
        focusId,
        mode,
        initialPick,
        onPick: (lat: number, lng: number) => onPickRef.current?.(lat, lng),
        onMarkerOpen: (id: string) => onMarkerOpenRef.current?.(id),
        onCardVisibilityChange: (open: boolean) => {
          if (!cancelled) {
            setCardOpen(open)
          }
        },
        renderGraveCard,
        renderHallCard,
        googleKey: mapCfg.googleKey,
        onFallbackToOsm: () => {
          if (!cancelled) {
            setUseOsmFallback(true)
          }
        }
      }

      if (activeProvider === 'google') {
        try {
          const { createGoogleAdapter } = await import(
            '@/components/map/googleAdapter'
          )
          if (cancelled) return
          localHandle = await createGoogleAdapter(adapterOpts)
          if (cancelled) {
            localHandle.destroy()
            return
          }
          adapterRef.current = localHandle
          return
        } catch {
          if (!cancelled) {
            setUseOsmFallback(true)
          }
          return
        }
      }

      const { createLeafletAdapter } = await import(
        '@/components/map/leafletAdapter'
      )
      if (cancelled) return
      localHandle = createLeafletAdapter(adapterOpts)
      adapterRef.current = localHandle
    }

    void mount()

    return () => {
      cancelled = true
      setCardOpen(false)
      if (localHandle) {
        localHandle.destroy()
      }
      if (adapterRef.current === localHandle) {
        adapterRef.current = null
      }
    }
  }, [
    activeProvider,
    markers,
    resolvedHall,
    focusId,
    mode,
    initialPick,
    mapCfg.googleKey,
    renderGraveCard,
    renderHallCard
  ])

  const handleMyLocation = () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      showToast(
        __(
          'Định vị GPS chỉ hoạt động trên trang bảo mật HTTPS (hoặc localhost).',
          'laca'
        )
      )
      return
    }
    if (!navigator.geolocation) {
      showToast(__('Trình duyệt không hỗ trợ định vị GPS.', 'laca'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        adapterRef.current?.showUserLocation(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy
        )
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          showToast(
            __(
              'Bạn đã từ chối quyền truy cập vị trí. Hãy bật lại trong cài đặt trình duyệt.',
              'laca'
            )
          )
        } else {
          showToast(
            __('Không lấy được vị trí hiện tại. Vui lòng thử lại.', 'laca')
          )
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const handleToggleFullscreen = async () => {
    const host = hostRef.current
    if (!host || !supportsFullscreen) return
    try {
      if (document.fullscreenElement === host) {
        await document.exitFullscreen()
      } else {
        await host.requestFullscreen()
      }
    } catch {
      // ignore fullscreen errors
    }
  }

  return (
    <div
      ref={hostRef}
      data-testid='gp-grave-map'
      data-map-provider={activeProvider}
      className={`gp-map-host${cardOpen ? ' is-card-open' : ''}${
        isNarrowMap ? ' is-narrow' : ''
      } ${className}`}
      style={{ height }}>
      {useOsmFallback && isAdmin && (
        <div
          role='status'
          data-testid='gp-map-fallback-banner'
          className='absolute top-3 left-14 right-16 z-[450] flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-xs font-medium text-amber-950 shadow-sm'>
          <AlertTriangle className='size-4 shrink-0' aria-hidden='true' />
          <span>
            {__(
              'Không tải được Google Maps, đang dùng OpenStreetMap. Kiểm tra API key trong Cài đặt giao diện.',
              'laca'
            )}
          </span>
        </div>
      )}

      <div ref={canvasRef} className='gp-map-canvas' />

      {/* Thanh công cụ góc phải trên */}
      <div className='gp-map-toolbar absolute top-3 right-3 z-[450] flex flex-col gap-2'>
        <button
          type='button'
          onClick={handleMyLocation}
          aria-label={__('Vị trí của tôi', 'laca')}
          title={__('Vị trí của tôi', 'laca')}
          className='inline-flex size-10 items-center justify-center rounded-full border border-line bg-raised/95 text-ink shadow-md transition-colors hover:bg-fill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'>
          <LocateFixed className='size-5' aria-hidden='true' />
        </button>
        {mode === 'view' && (
          <button
            type='button'
            onClick={() => adapterRef.current?.fitAll()}
            aria-label={__('Xem tất cả', 'laca')}
            title={__('Xem tất cả', 'laca')}
            className='inline-flex size-10 items-center justify-center rounded-full border border-line bg-raised/95 text-ink shadow-md transition-colors hover:bg-fill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'>
            <Crosshair className='size-5' aria-hidden='true' />
          </button>
        )}
        {supportsFullscreen && (
          <button
            type='button'
            onClick={() => void handleToggleFullscreen()}
            aria-label={
              isFullscreen
                ? __('Thoát toàn màn hình', 'laca')
                : __('Toàn màn hình', 'laca')
            }
            title={
              isFullscreen
                ? __('Thoát toàn màn hình', 'laca')
                : __('Toàn màn hình', 'laca')
            }
            className='inline-flex size-10 items-center justify-center rounded-full border border-line bg-raised/95 text-ink shadow-md transition-colors hover:bg-fill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'>
            {isFullscreen ? (
              <Minimize2 className='size-5' aria-hidden='true' />
            ) : (
              <Maximize2 className='size-5' aria-hidden='true' />
            )}
          </button>
        )}
      </div>

      {toastMsg && (
        <div
          role='status'
          aria-live='polite'
          className='absolute bottom-4 left-1/2 z-[450] max-w-[90%] -translate-x-1/2 rounded-lg bg-ink/90 px-3.5 py-2 text-center text-xs font-medium text-snow shadow-lg'>
          {toastMsg}
        </div>
      )}
    </div>
  )
}
