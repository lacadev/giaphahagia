import { __, sprintf } from '@wordpress/i18n'
import { Images, List, Map as MapIcon, MapPin, Navigation } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { directionsUrl, hasCoords } from '@/components/map/geo'
import GraveMap from '@/components/map/GraveMap'
import { getMapConfig, type GraveMarker } from '@/components/map/mapConfig'
import PhotoLightbox from '@/components/media/PhotoLightbox'
import { useUser } from '@/components/UserProvider'
import { useGraveLightbox } from '@/hooks/useGraveLightbox'
import { useSnapshot } from '@/lib/store/SnapshotProvider'

const VIEW_STORAGE_KEY = 'gp_graves_view'
type GravesViewMode = 'map' | 'list'
type CoordFilterMode = 'all' | 'with_coords' | 'missing_coords'

function readStoredView(): GravesViewMode | null {
  if (typeof window === 'undefined') return null
  try {
    const val = window.localStorage.getItem(VIEW_STORAGE_KEY)
    if (val === 'map' || val === 'list') return val
  } catch {
    // ignore storage errors
  }
  return null
}

function writeStoredView(mode: GravesViewMode) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, mode)
  } catch {
    // ignore storage errors
  }
}

export default function GravesPage() {
  const { persons } = useSnapshot()
  const { isAdmin, isEditor, isBranchManager } = useUser()
  const canEdit = isAdmin || isEditor || isBranchManager

  const router = useRouter()
  const searchParams = useSearchParams()
  const focusParam = searchParams.get('mo') || ''

  const { lightboxState, openGraveLightbox, closeGraveLightbox } =
    useGraveLightbox()

  const mapCfg = getMapConfig()

  const deceasedPersons = useMemo(
    () => persons.filter((p) => p.is_deceased),
    [persons]
  )

  const coordsCount = useMemo(
    () => deceasedPersons.filter((p) => hasCoords(p)).length,
    [deceasedPersons]
  )

  const [viewMode, setViewMode] = useState<GravesViewMode>(() => {
    if (focusParam) return 'map'
    const stored = readStoredView()
    if (stored) return stored
    return coordsCount > 0 ? 'map' : 'list'
  })

  // Nếu snapshot tải xong mà chưa có lựa chọn người dùng và không có focusParam, đồng bộ mặc định
  const [userPickedView, setUserPickedView] = useState(
    () => Boolean(focusParam) || readStoredView() !== null
  )

  useEffect(() => {
    if (focusParam) {
      setViewMode('map')
      return
    }
    if (!userPickedView) {
      setViewMode(coordsCount > 0 ? 'map' : 'list')
    }
  }, [focusParam, coordsCount, userPickedView])

  const [placeFilter, setPlaceFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const [coordFilter, setCoordFilter] = useState<CoordFilterMode>('all')

  const handleSelectView = (next: GravesViewMode) => {
    setUserPickedView(true)
    setViewMode(next)
    writeStoredView(next)
  }

  const handleShowMissingCoords = () => {
    setCoordFilter('missing_coords')
    setPlaceFilter('')
    setAreaFilter('')
    handleSelectView('list')
  }

  const handleFocusOnMap = (personId: string) => {
    setUserPickedView(true)
    setViewMode('map')
    writeStoredView('map')
    router.push(`/dashboard/mo-phan?mo=${encodeURIComponent(personId)}`)
  }

  const gravePersons = useMemo(
    () =>
      deceasedPersons.filter(
        (p) =>
          p.burial_place ||
          p.grave_area ||
          p.grave_row ||
          p.grave_number ||
          p.grave_photo_url ||
          (p.grave_photo_count ?? 0) > 0 ||
          hasCoords(p)
      ),
    [deceasedPersons]
  )

  const places = useMemo(
    () =>
      Array.from(
        new Set(
          gravePersons.map((p) => (p.burial_place || '').trim()).filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, 'vi')),
    [gravePersons]
  )

  const areas = useMemo(
    () =>
      Array.from(
        new Set(
          gravePersons
            .filter(
              (p) =>
                !placeFilter || (p.burial_place || '').trim() === placeFilter
            )
            .map((p) => (p.grave_area || '').trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, 'vi')),
    [gravePersons, placeFilter]
  )

  const filteredList = useMemo(() => {
    const base =
      coordFilter === 'missing_coords' ? deceasedPersons : gravePersons
    return base
      .filter((p) => {
        if (coordFilter === 'with_coords' && !hasCoords(p)) return false
        if (coordFilter === 'missing_coords' && hasCoords(p)) return false
        if (placeFilter && (p.burial_place || '').trim() !== placeFilter)
          return false
        if (areaFilter && (p.grave_area || '').trim() !== areaFilter)
          return false
        return true
      })
      .sort((a, b) => {
        const cmpArea = (a.grave_area || '').localeCompare(
          b.grave_area || '',
          'vi'
        )
        if (cmpArea !== 0) return cmpArea
        const cmpRow = (a.grave_row || '').localeCompare(
          b.grave_row || '',
          'vi',
          { numeric: true }
        )
        if (cmpRow !== 0) return cmpRow
        return (a.grave_number || '').localeCompare(
          b.grave_number || '',
          'vi',
          { numeric: true }
        )
      })
  }, [deceasedPersons, gravePersons, placeFilter, areaFilter, coordFilter])

  const mapMarkers = useMemo<GraveMarker[]>(
    () =>
      gravePersons
        .filter((p) => {
          if (!hasCoords(p)) return false
          if (placeFilter && (p.burial_place || '').trim() !== placeFilter)
            return false
          if (areaFilter && (p.grave_area || '').trim() !== areaFilter)
            return false
          return true
        })
        .map((p) => ({
          person: p,
          lat: p.grave_lat as number,
          lng: p.grave_lng as number
        })),
    [gravePersons, placeFilter, areaFilter]
  )

  const hasAnyMapPoint = mapMarkers.length > 0 || Boolean(mapCfg.hall)

  return (
    <main className='mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
      <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
        <div>
          <h1 className='flex items-center gap-2 font-display text-2xl font-bold text-ink'>
            <MapPin className='size-6 text-primary' aria-hidden='true' />
            <span>{__('Mộ phần dòng họ', 'laca')}</span>
          </h1>
          <p className='mt-1 text-sm text-ink-muted'>
            {__(
              'Tra cứu vị trí phần mộ trên bản đồ và mở chỉ đường khi đi tảo mộ.',
              'laca'
            )}
          </p>
        </div>

        {/* Chuyển đổi Bản đồ | Danh sách */}
        <div
          role='group'
          aria-label={__('Kiểu hiển thị mộ phần', 'laca')}
          data-testid='gp-graves-view-toggle'
          className='inline-flex rounded-lg border border-line bg-fill p-1'>
          <button
            type='button'
            aria-pressed={viewMode === 'map'}
            data-testid='gp-view-btn-map'
            onClick={() => handleSelectView('map')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold transition-colors ${
              viewMode === 'map'
                ? 'bg-primary text-snow shadow-xs'
                : 'text-ink hover:bg-raised'
            }`}>
            <MapIcon className='size-4' aria-hidden='true' />
            <span>{__('Bản đồ', 'laca')}</span>
          </button>
          <button
            type='button'
            aria-pressed={viewMode === 'list'}
            data-testid='gp-view-btn-list'
            onClick={() => handleSelectView('list')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold transition-colors ${
              viewMode === 'list'
                ? 'bg-primary text-snow shadow-xs'
                : 'text-ink hover:bg-raised'
            }`}>
            <List className='size-4' aria-hidden='true' />
            <span>{__('Danh sách', 'laca')}</span>
          </button>
        </div>
      </div>

      {/* Thanh đếm + bộ lọc (mobile cuộn ngang 1 hàng) */}
      <div className='mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted'>
          <span data-testid='gp-graves-coord-count'>
            {__('Đã có vị trí:', 'laca')}{' '}
            <strong className='font-semibold text-ink'>
              {sprintf(
                /* translators: 1: số mộ đã có toạ độ, 2: tổng số người đã mất */
                __('%1$d/%2$d mộ', 'laca'),
                coordsCount,
                deceasedPersons.length
              )}
            </strong>
          </span>
          {canEdit && deceasedPersons.length > coordsCount && (
            <button
              type='button'
              onClick={handleShowMissingCoords}
              className='text-sm font-medium text-primary underline-offset-2 hover:underline'>
              {__('Xem các mộ chưa có vị trí', 'laca')}
            </button>
          )}
        </div>

        <div className='flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0'>
          <select
            aria-label={__('Lọc theo nghĩa trang', 'laca')}
            data-testid='gp-graves-filter-place'
            className='vui-input shrink-0'
            value={placeFilter}
            onChange={(e) => {
              setPlaceFilter(e.target.value)
              setAreaFilter('')
            }}>
            <option value=''>{__('Tất cả nghĩa trang', 'laca')}</option>
            {places.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>
          <select
            aria-label={__('Lọc theo khu mộ', 'laca')}
            data-testid='gp-graves-filter-area'
            className='vui-input shrink-0'
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}>
            <option value=''>{__('Tất cả khu', 'laca')}</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          {viewMode === 'list' && (
            <select
              aria-label={__('Lọc theo trạng thái toạ độ', 'laca')}
              data-testid='gp-graves-filter-coords'
              className='vui-input shrink-0'
              value={coordFilter}
              onChange={(e) =>
                setCoordFilter(e.target.value as CoordFilterMode)
              }>
              <option value='all'>{__('Mọi trạng thái vị trí', 'laca')}</option>
              <option value='with_coords'>{__('Đã có vị trí', 'laca')}</option>
              <option value='missing_coords'>
                {__('Chưa có vị trí', 'laca')}
              </option>
            </select>
          )}
        </div>
      </div>

      {viewMode === 'map' ? (
        hasAnyMapPoint ? (
          <GraveMap
            markers={mapMarkers}
            hall={mapCfg.hall}
            focusId={focusParam || undefined}
            onOpenGravePhotos={(p) => void openGraveLightbox(p)}
            height='calc(100dvh - 230px)'
            className='min-h-[60dvh] md:min-h-[420px]'
          />
        ) : (
          <div
            data-testid='gp-graves-map-empty'
            className='vui-card flex flex-col items-center gap-3 p-8 text-center'>
            <MapPin className='size-10 text-primary/70' aria-hidden='true' />
            <h2 className='m-0 font-display text-lg font-bold text-ink'>
              {__('Chưa có mộ nào được đánh dấu vị trí', 'laca')}
            </h2>
            <p className='m-0 max-w-xl text-sm text-ink-muted'>
              {__(
                'Mở trang thành viên đã mất → Sửa → Mộ phần → Lấy vị trí hiện tại khi đứng tại mộ, hoặc dán link Google Maps.',
                'laca'
              )}
            </p>
            {canEdit && deceasedPersons.length > 0 && (
              <button
                type='button'
                onClick={handleShowMissingCoords}
                className='vui-btn mt-1'
                data-variant='primary'
                data-size='sm'>
                {__('Xem các mộ chưa có vị trí', 'laca')}
              </button>
            )}
          </div>
        )
      ) : filteredList.length === 0 ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Chưa có thông tin mộ phần phù hợp bộ lọc.', 'laca')}
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {filteredList.map((p) => {
            const personHasCoords = hasCoords(p)
            const mapsUrl = personHasCoords
              ? directionsUrl(p.grave_lat, p.grave_lng)
              : null
            return (
              <article key={p.id} className='vui-card flex flex-col gap-3 p-4'>
                {p.grave_photo_url && (
                  <button
                    type='button'
                    onClick={() => void openGraveLightbox(p)}
                    aria-label={sprintf(
                      /* translators: %s: họ tên thành viên */
                      __('Xem phóng to ảnh mộ phần của %s', 'laca'),
                      p.full_name
                    )}
                    className='group relative block w-full overflow-hidden rounded-lg bg-fill text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'>
                    <img
                      src={p.grave_photo_url}
                      alt={p.full_name}
                      loading='lazy'
                      className='aspect-[16/10] w-full rounded-lg object-cover transition-transform duration-200 group-hover:scale-[1.02]'
                    />
                    {(p.grave_photo_count ?? 0) > 1 && (
                      <span
                        data-testid='grave-card-extra-badge'
                        className='absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-scrim/75 px-2 py-0.5 text-xs font-semibold text-snow'>
                        <Images className='size-3.5' aria-hidden='true' />
                        {sprintf(
                          /* translators: %d: số ảnh mộ phần bổ sung */
                          __('+%d ảnh', 'laca'),
                          (p.grave_photo_count ?? 1) - 1
                        )}
                      </span>
                    )}
                  </button>
                )}
                <div>
                  <Link
                    href={`/dashboard/members/${p.id}`}
                    className='font-display text-lg font-bold text-ink hover:text-primary'>
                    {p.full_name}
                  </Link>
                  <p className='text-xs text-ink-muted'>
                    {p.generation
                      ? sprintf(
                          /* translators: %d: số đời */
                          __('Đời %d', 'laca'),
                          p.generation
                        )
                      : ''}
                    {p.death_year
                      ? sprintf(
                          /* translators: %d: năm mất */
                          __(' · Mất năm %d', 'laca'),
                          p.death_year
                        )
                      : ''}
                  </p>
                </div>
                <dl className='space-y-1 text-sm'>
                  {p.burial_place && (
                    <div>
                      <dt className='inline text-ink-muted'>
                        {__('Nghĩa trang:', 'laca')}{' '}
                      </dt>
                      <dd className='inline text-ink'>{p.burial_place}</dd>
                    </div>
                  )}
                  {(p.grave_area || p.grave_row || p.grave_number) && (
                    <div>
                      <dt className='inline text-ink-muted'>
                        {__('Vị trí:', 'laca')}{' '}
                      </dt>
                      <dd className='inline font-semibold text-primary'>
                        {[p.grave_area, p.grave_row, p.grave_number]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  )}
                </dl>
                {mapsUrl && (
                  <div className='mt-auto flex flex-wrap gap-2'>
                    <a
                      href={mapsUrl}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='vui-btn flex-1 justify-center'
                      data-variant='primary'
                      data-size='sm'>
                      <Navigation className='size-4' aria-hidden='true' />
                      <span>{__('Chỉ đường', 'laca')}</span>
                    </a>
                    <button
                      type='button'
                      onClick={() => handleFocusOnMap(p.id)}
                      className='vui-btn'
                      data-variant='outline'
                      data-size='sm'>
                      <MapIcon className='size-4' aria-hidden='true' />
                      <span>{__('Trên bản đồ', 'laca')}</span>
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {lightboxState && (
        <PhotoLightbox
          photos={lightboxState.photos}
          title={lightboxState.title}
          onClose={closeGraveLightbox}
        />
      )}
    </main>
  )
}
