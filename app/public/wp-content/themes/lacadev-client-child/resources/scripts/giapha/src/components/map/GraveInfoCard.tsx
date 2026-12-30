import { __, sprintf } from '@wordpress/i18n'
import {
  Clock,
  ExternalLink,
  Images,
  MapPin,
  Navigation,
  Phone,
  X
} from 'lucide-react'

import { directionsUrl } from '@/components/map/geo'
import type { HallMarker } from '@/components/map/mapConfig'
import { getAppConfig } from '@/lib/config'
import type { Person } from '@/types'
import { resolveAvatarUrl } from '@/utils/avatar'
import {
  formatDisplayDate,
  formatLunarDate,
  getLunarDateString,
  type Translate
} from '@/utils/dateHelpers'

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts[parts.length - 1].charAt(0).toUpperCase()
}

export interface GraveInfoCardProps {
  person: Person
  lat: number
  lng: number
  t: Translate
  onClose: () => void
  onViewDetail: (personId: string) => void
  onOpenPhotos?: (person: Person) => void
}

export function GraveInfoCard({
  person,
  lat,
  lng,
  t,
  onClose,
  onViewDetail,
  onOpenPhotos
}: GraveInfoCardProps) {
  const avatarUrl = resolveAvatarUrl(person.avatar_url)
  const basePath = getAppConfig().basePath.replace(/\/+$/, '')
  const detailPath = `/dashboard/members/${person.id}`
  const detailHref = `${basePath}${detailPath}`

  const hasBirth = Boolean(
    person.birth_year || person.birth_month || person.birth_day
  )
  const hasDeath = Boolean(
    person.death_year || person.death_month || person.death_day
  )
  const birthStr = hasBirth
    ? formatDisplayDate(
        person.birth_year,
        person.birth_month,
        person.birth_day,
        t
      )
    : null
  const deathStr = hasDeath
    ? formatDisplayDate(
        person.death_year,
        person.death_month,
        person.death_day,
        t
      )
    : null

  const lunarDeathStr =
    person.death_lunar_month || person.death_lunar_year
      ? formatLunarDate(
          {
            day: person.death_lunar_day,
            month: person.death_lunar_month,
            year: person.death_lunar_year
          },
          t
        )
      : getLunarDateString(
          person.death_year,
          person.death_month,
          person.death_day,
          t
        )

  const lifeSpan =
    birthStr || deathStr ? `${birthStr || '?'} – ${deathStr || '?'}` : null

  const plotParts = [
    person.grave_area?.trim(),
    person.grave_row?.trim(),
    person.grave_number?.trim()
  ].filter(Boolean)

  const photoCount = Math.max(
    person.grave_photo_count ?? 0,
    person.grave_photo_url ? 1 : 0
  )

  return (
    <div
      data-testid='gp-grave-info-card'
      className='relative w-full max-w-[300px] p-3.5 text-[14px] leading-snug text-ink'>
      <button
        type='button'
        onClick={onClose}
        aria-label={__('Đóng', 'laca')}
        className='absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-fill hover:text-ink'>
        <X className='size-4' aria-hidden='true' />
      </button>
      <div className='flex items-start gap-3'>
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={person.full_name}
            className='size-12 shrink-0 rounded-full border border-line object-cover'
          />
        ) : (
          <span
            aria-hidden='true'
            className='flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-fill font-display text-base font-bold text-primary'>
            {getInitials(person.full_name)}
          </span>
        )}
        <div className='min-w-0 flex-1 space-y-0.5 pr-8'>
          <h3 className='m-0 font-display text-[15px] font-bold leading-tight text-ink'>
            {person.full_name}
          </h3>
          {person.generation !== null && person.generation !== undefined && (
            <p className='m-0 text-[14px] font-medium leading-snug text-primary'>
              {sprintf(
                /* translators: %d: số đời trong gia phả */
                __('Đời thứ %d', 'laca'),
                person.generation
              )}
            </p>
          )}
          {lifeSpan && (
            <p className='m-0 text-[14px] leading-snug text-ink-muted'>
              {lifeSpan}
            </p>
          )}
        </div>
      </div>

      <div className='mt-2.5 space-y-1.5 border-t border-line pt-2.5 text-[14px]'>
        {lunarDeathStr && (
          <p className='m-0'>
            <span className='font-semibold text-ink'>
              {__('Ngày giỗ:', 'laca')}{' '}
            </span>
            <span className='text-ink'>{lunarDeathStr}</span>
          </p>
        )}
        {(person.burial_place || plotParts.length > 0) && (
          <p className='m-0 flex items-start gap-1.5 text-ink'>
            <MapPin
              className='mt-0.5 size-4 shrink-0 text-primary'
              aria-hidden='true'
            />
            <span>
              {person.burial_place ? (
                <span className='font-medium'>{person.burial_place}</span>
              ) : null}
              {person.burial_place && plotParts.length > 0 ? ' · ' : ''}
              {plotParts.length > 0 ? (
                <span className='text-ink-muted'>{plotParts.join(' · ')}</span>
              ) : null}
            </span>
          </p>
        )}
        {person.grave_photo_url && (
          <div className='flex items-center gap-2.5 pt-1'>
            <button
              type='button'
              onClick={() => onOpenPhotos?.(person)}
              aria-label={sprintf(
                /* translators: %s: họ tên thành viên */
                __('Xem ảnh mộ phần của %s', 'laca'),
                person.full_name
              )}
              className='overflow-hidden rounded-md border border-line bg-fill'>
              <img
                src={person.grave_photo_url}
                alt={person.full_name}
                className='size-[72px] object-cover'
              />
            </button>
            <span className='text-[14px] text-ink-muted'>
              {sprintf(
                /* translators: %d: số lượng ảnh mộ */
                __('%d ảnh', 'laca'),
                photoCount
              )}
            </span>
          </div>
        )}
      </div>

      <div className='mt-3 flex flex-col gap-2'>
        <a
          href={directionsUrl(lat, lng)}
          target='_blank'
          rel='noopener noreferrer'
          data-testid='gp-card-directions'
          className='vui-btn min-h-[40px] w-full justify-center whitespace-nowrap text-[14px]'
          data-variant='primary'>
          <Navigation className='size-4 shrink-0' aria-hidden='true' />
          <span>{__('Chỉ đường', 'laca')}</span>
        </a>
        <a
          href={detailHref}
          onClick={(e) => {
            if (
              e.metaKey ||
              e.ctrlKey ||
              e.shiftKey ||
              e.altKey ||
              e.button !== 0
            ) {
              return
            }
            e.preventDefault()
            onViewDetail(person.id)
          }}
          data-testid='gp-card-detail'
          className='vui-btn min-h-[40px] w-full justify-center whitespace-nowrap text-[14px]'
          data-variant='secondary'>
          <ExternalLink className='size-4 shrink-0' aria-hidden='true' />
          <span>{__('Xem chi tiết', 'laca')}</span>
        </a>
        {photoCount > 0 && onOpenPhotos && (
          <button
            type='button'
            onClick={() => onOpenPhotos(person)}
            data-testid='gp-card-photos'
            className='vui-btn min-h-[40px] w-full justify-center whitespace-nowrap text-[14px]'
            data-variant='secondary'>
            <Images className='size-4 shrink-0' aria-hidden='true' />
            <span>{__('Xem ảnh mộ', 'laca')}</span>
          </button>
        )}
      </div>
    </div>
  )
}

export interface HallInfoCardProps {
  hall: HallMarker
  onClose: () => void
}

export function HallInfoCard({ hall, onClose }: HallInfoCardProps) {
  const cleanPhone = hall.phone.replace(/[^+\d]/g, '')
  return (
    <div
      data-testid='gp-hall-info-card'
      className='relative w-full max-w-[300px] p-3.5 text-[14px] leading-snug text-ink'>
      <button
        type='button'
        onClick={onClose}
        aria-label={__('Đóng', 'laca')}
        className='absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-fill hover:text-ink'>
        <X className='size-4' aria-hidden='true' />
      </button>
      <div className='space-y-0.5 pr-8'>
        <span className='inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary'>
          {__('Nhà thờ họ', 'laca')}
        </span>
        <h3 className='m-0 font-display text-[15px] font-bold leading-tight text-ink'>
          {hall.name}
        </h3>
      </div>

      <div className='mt-2.5 space-y-1.5 border-t border-line pt-2.5 text-[14px]'>
        {hall.address && (
          <p className='m-0 flex items-start gap-1.5'>
            <MapPin
              className='mt-0.5 size-4 shrink-0 text-primary'
              aria-hidden='true'
            />
            <span>{hall.address}</span>
          </p>
        )}
        {hall.hours && (
          <p className='m-0 flex items-start gap-1.5 text-ink-muted'>
            <Clock className='mt-0.5 size-4 shrink-0' aria-hidden='true' />
            <span>{hall.hours}</span>
          </p>
        )}
        {hall.phone && (
          <p className='m-0 flex items-center gap-1.5'>
            <Phone
              className='size-4 shrink-0 text-primary'
              aria-hidden='true'
            />
            <a
              href={`tel:${cleanPhone || hall.phone}`}
              className='font-medium text-primary hover:underline'>
              {hall.phone}
            </a>
          </p>
        )}
      </div>

      <div className='mt-3'>
        <a
          href={directionsUrl(hall.lat, hall.lng)}
          target='_blank'
          rel='noopener noreferrer'
          data-testid='gp-hall-directions'
          className='vui-btn min-h-[40px] w-full justify-center text-[14px]'
          data-variant='primary'>
          <Navigation className='size-4' aria-hidden='true' />
          <span>{__('Chỉ đường', 'laca')}</span>
        </a>
      </div>
    </div>
  )
}
