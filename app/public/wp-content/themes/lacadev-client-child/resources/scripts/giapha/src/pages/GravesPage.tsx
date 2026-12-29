import { __, sprintf } from '@wordpress/i18n'
import { Images, MapPin, Navigation } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'

import PhotoLightbox, {
  type LightboxPhoto
} from '@/components/media/PhotoLightbox'
import { fetchPersonGravePhotos } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person } from '@/types'

export default function GravesPage() {
  const { persons } = useSnapshot()
  const [placeFilter, setPlaceFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const [lightboxState, setLightboxState] = useState<{
    title: string
    photos: LightboxPhoto[]
  } | null>(null)

  const handleOpenGraveLightbox = async (person: Person) => {
    if (!person.grave_photo_url && (person.grave_photo_count ?? 0) === 0) return
    const title = sprintf(
      /* translators: %s: họ tên thành viên */
      __('%s — Mộ phần', 'laca'),
      person.full_name
    )
    if (person.grave_photo_url) {
      setLightboxState({
        title,
        photos: [
          {
            id: `${person.id}-cover`,
            url: person.grave_photo_url,
            alt: title
          }
        ]
      })
    }
    try {
      const res = await fetchPersonGravePhotos(person.id)
      const list = (res.photos || [])
        .filter((item): item is typeof item & { url: string } =>
          Boolean(item.url)
        )
        .map((item, idx) => ({
          id: item.id,
          url: item.url,
          alt: sprintf(
            /* translators: 1: họ tên thành viên, 2: số thứ tự ảnh mộ */
            __('Ảnh phần mộ %1$s (%2$d)', 'laca'),
            person.full_name,
            idx + 1
          )
        }))
      if (list.length > 0) {
        setLightboxState((prev) => (prev ? { ...prev, photos: list } : null))
      }
    } catch {
      // Giữ ảnh bìa đã mở nếu lỗi mạng
    }
  }

  const gravePersons = useMemo(
    () =>
      persons.filter(
        (p) =>
          p.is_deceased &&
          (p.burial_place ||
            p.grave_area ||
            p.grave_row ||
            p.grave_number ||
            p.grave_photo_url ||
            (p.grave_photo_count ?? 0) > 0 ||
            (p.grave_lat !== null && p.grave_lat !== undefined))
      ),
    [persons]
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

  const filtered = useMemo(() => {
    return gravePersons
      .filter((p) => {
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
  }, [gravePersons, placeFilter, areaFilter])

  return (
    <main className='mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='flex items-center gap-2 font-display text-2xl font-bold text-ink'>
            <MapPin className='size-6 text-primary' aria-hidden='true' />
            <span>{__('Danh sách mộ phần dòng họ', 'laca')}</span>
          </h1>
          <p className='mt-1 text-sm text-ink-muted'>
            {__(
              'Tra cứu khu, hàng, số mộ và mở chỉ đường khi đi tảo mộ trên điện thoại.',
              'laca'
            )}
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <select
            className='vui-input'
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
            className='vui-input'
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}>
            <option value=''>{__('Tất cả khu', 'laca')}</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Chưa có thông tin mộ phần phù hợp bộ lọc.', 'laca')}
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {filtered.map((p) => {
            const hasCoords =
              typeof p.grave_lat === 'number' && typeof p.grave_lng === 'number'
            const mapsUrl = hasCoords
              ? `https://www.google.com/maps/dir/?api=1&destination=${p.grave_lat},${p.grave_lng}`
              : null
            return (
              <article key={p.id} className='vui-card flex flex-col gap-3 p-4'>
                {p.grave_photo_url && (
                  <button
                    type='button'
                    onClick={() => void handleOpenGraveLightbox(p)}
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
                    {p.generation ? `Đời ${p.generation}` : ''}
                    {p.death_year ? ` · Mất năm ${p.death_year}` : ''}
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
                  <a
                    href={mapsUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='vui-btn mt-auto'
                    data-variant='outline'
                    data-size='sm'>
                    <Navigation className='size-4' aria-hidden='true' />
                    <span>{__('Chỉ đường (Google Maps)', 'laca')}</span>
                  </a>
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
          onClose={() => setLightboxState(null)}
        />
      )}
    </main>
  )
}
