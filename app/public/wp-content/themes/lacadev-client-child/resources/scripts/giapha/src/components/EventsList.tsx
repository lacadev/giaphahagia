'use client'

import { __, sprintf } from '@wordpress/i18n'
import { m } from 'framer-motion'
import {
  Award,
  Bell,
  CalendarDays,
  CalendarPlus,
  ExternalLink,
  Plus,
  Smartphone
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useSyncExternalStore } from 'react'

import config from '@/app/config'
import EventCard from '@/components/events/EventCard'
import CustomEventModal from '@/components/modal/CustomEventModal'
import { EmptyState } from '@/components/ui/empty-state'
import { useUser } from '@/components/UserProvider'
import { getIcsFeedUrl } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { toggleButtonProps } from '@/utils/a11y'
import { canEditCustomEvent } from '@/utils/customEventMutations'
import { getCurrentLunarYearVn } from '@/utils/completeness'
import { vnToday } from '@/utils/dateHelpers'
import {
  computeEvents,
  CustomEventRecord,
  FamilyEvent,
  filterVisibleEvents,
  getExcludedDivorcedInLawIds,
  isUpcomingEvent
} from '@/utils/eventHelpers'
import {
  buildIcs,
  ICS_REMIND_CHOICES,
  ICS_REMIND_DEFAULT,
  icsLastYear,
  readIcsRemind,
  writeIcsRemind
} from '@/utils/icsExport'
import { buildLongevityEventsForLunarYear } from '@/utils/longevity'
import { solarToLunar } from '@/utils/lunarCalendar'

const noopSubscribe = () => () => {}

interface EventsListProps {
  persons: {
    id: string
    full_name: string
    birth_year: number | null
    birth_month: number | null
    birth_day: number | null
    death_year: number | null
    death_month: number | null
    death_day: number | null
    death_lunar_year: number | null
    death_lunar_month: number | null
    death_lunar_day: number | null
    is_deceased: boolean
  }[]
  customEvents?: CustomEventRecord[]
  currentUserId?: string | null
  isAdmin?: boolean
  canCreate?: boolean
}

const EMPTY_CUSTOM_EVENTS: CustomEventRecord[] = []

export default function EventsList({
  persons,
  customEvents = EMPTY_CUSTOM_EVENTS,
  currentUserId = null,
  isAdmin = false,
  canCreate = true
}: EventsListProps) {
  const router = useRouter()
  const { t } = useI18n()
  const { isGuest, settings } = useUser()
  const { persons: fullPersons, relationships } = useSnapshot()
  const [filter, setFilter] = useState<
    | 'all'
    | 'birthday'
    | 'death_anniversary'
    | 'longevity'
    | 'custom_event'
    | 'past'
  >('all')
  const [showCount, setShowCount] = useState(20)
  const [showDeceasedBirthdays, setShowDeceasedBirthdays] = useState(false)

  // Custom Event Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingCustomEvent, setEditingCustomEvent] =
    useState<CustomEventRecord | null>(null)

  const handleOpenEditModal = (event: FamilyEvent) => {
    const rawEvent = customEvents.find((ce) => ce.id === event.personId)
    if (rawEvent && canEditCustomEvent(rawEvent, currentUserId, isAdmin)) {
      setEditingCustomEvent(rawEvent)
      setIsModalOpen(true)
    }
  }

  const canEditEvent = (eventId: string | null) => {
    const rawEvent = customEvents.find((ce) => ce.id === eventId)
    return Boolean(
      rawEvent && canEditCustomEvent(rawEvent, currentUserId, isAdmin)
    )
  }

  const handleOpenCreateModal = () => {
    setEditingCustomEvent(null)
    setIsModalOpen(true)
  }

  const savedRemind = useSyncExternalStore(
    noopSubscribe,
    readIcsRemind,
    () => ICS_REMIND_DEFAULT
  )
  const [remindChoice, setRemindChoice] = useState<number | null>(null)
  const remindDays = remindChoice ?? savedRemind

  const handleDownloadIcs = () => {
    const ics = buildIcs({
      persons,
      customEvents,
      t,
      siteUrl: window.location.origin,
      remindDaysBefore: remindDays
    })
    const url = URL.createObjectURL(
      new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    )
    const a = document.createElement('a')
    a.href = url
    a.download = `giapha-events-${vnToday().getFullYear()}-${icsLastYear()}.ics`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleModalSuccess = () => {
    router.refresh()
  }

  const [todayDate] = useState(() => {
    const today = vnToday()
    const weekdays = [
      t('weekdaySunday'),
      t('weekdayMonday'),
      t('weekdayTuesday'),
      t('weekdayWednesday'),
      t('weekdayThursday'),
      t('weekdayFriday'),
      t('weekdaySaturday')
    ]
    const dayOfWeek = weekdays[today.getDay()]
    const solarStr = t('todaySolarDate', {
      weekday: dayOfWeek,
      day: today.getDate(),
      month: today.getMonth() + 1,
      year: today.getFullYear()
    })
    let lunarStr = ''
    const lunar = solarToLunar(
      today.getFullYear(),
      today.getMonth() + 1,
      today.getDate()
    )
    if (lunar) {
      const lMonth = lunar.month.toString().padStart(2, '0')
      const lDay = lunar.day.toString().padStart(2, '0')
      lunarStr = `${lDay}/${lMonth}${lunar.leap ? t('leapMonth') : ''}${t(
        'lunarSuffix'
      )}`
    }
    return { solar: solarStr, lunar: lunarStr }
  })

  const excludedDeathPersonIds = useMemo(() => {
    if (settings.include_divorced_in_death_calendar) return undefined
    return getExcludedDivorcedInLawIds(fullPersons, relationships)
  }, [settings.include_divorced_in_death_calendar, fullPersons, relationships])

  const allEvents = useMemo(
    () =>
      computeEvents(persons, customEvents, vnToday(), {
        excludedDeathPersonIds
      }),
    [persons, customEvents, excludedDeathPersonIds]
  )

  const visibleEvents = useMemo(
    () => filterVisibleEvents(allEvents, { showDeceasedBirthdays }),
    [allEvents, showDeceasedBirthdays]
  )

  const filtered = useMemo(() => {
    let result = visibleEvents
    if (filter === 'past') {
      // Past tab: all event types from the past year
      return result
        .filter((e) => e.daysUntil < 0 && e.daysUntil >= -365)
        .sort((a, b) => b.daysUntil - a.daysUntil) // most recent first
    }
    if (filter !== 'all') {
      result = result.filter((e) => e.type === filter)
    }
    // Only show upcoming events (daysUntil >= 0) for non-past tabs
    return result.filter(isUpcomingEvent)
  }, [visibleEvents, filter])

  const visible = filtered.slice(0, showCount)

  const longevityEvents = useMemo(() => {
    if (isGuest && settings.privacy_hide_living_for_guests) return []
    const curYear = getCurrentLunarYearVn()
    return buildLongevityEventsForLunarYear(
      fullPersons,
      curYear,
      settings.longevity_milestones,
      curYear
    )
  }, [
    isGuest,
    settings.privacy_hide_living_for_guests,
    settings.longevity_milestones,
    fullPersons
  ])

  const todayCount = visibleEvents.filter((e) => e.daysUntil === 0).length
  const soonCount = visibleEvents.filter(
    (e) => e.daysUntil > 0 && e.daysUntil <= 7
  ).length

  return (
    <div className='space-y-5'>
      {/* Summary banner */}
      <m.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className='vui-card relative mb-8 flex flex-col justify-between gap-6 overflow-hidden p-6 sm:flex-row sm:items-center sm:p-8'>
        <div className='relative flex items-center gap-4 sm:gap-6'>
          <div className='flex size-16 shrink-0 items-center justify-center rounded-lg bg-fill text-ink-muted'>
            <CalendarDays className='size-8' aria-hidden='true' />
          </div>
          <div>
            <p className='text-sm font-medium text-ink'>{todayDate.solar}</p>
            {todayDate.lunar && (
              <div className='mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-md bg-fill px-3 py-1'>
                <span className='text-sm font-medium text-ink-muted'>
                  {t('lunarCalendar')}
                </span>
                <span className='text-sm font-medium text-ink'>
                  {todayDate.lunar}
                </span>
              </div>
            )}
            {(todayCount > 0 || soonCount > 0) && (
              <p className='mt-3 flex items-start gap-2.5 text-sm font-medium text-ink-muted sm:items-center'>
                <span className='relative mt-1 flex size-2.5 shrink-0 sm:mt-0'>
                  <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75'></span>
                  <span className='relative inline-flex size-2.5 rounded-full bg-primary'></span>
                </span>
                <span className='flex flex-wrap items-center gap-1.5'>
                  {todayCount > 0 && (
                    <span className='font-medium text-ink'>
                      {t('eventsToday', { count: todayCount })}
                    </span>
                  )}
                  {todayCount > 0 && soonCount > 0 && (
                    <span className='hidden sm:inline'>·</span>
                  )}
                  {soonCount > 0 && (
                    <span>{t('eventsNext7Days', { count: soonCount })}</span>
                  )}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className='relative z-10 flex w-full flex-col gap-2 sm:w-auto'>
          {canCreate && (
            <button
              type='button'
              onClick={handleOpenCreateModal}
              className='vui-btn w-full sm:w-auto'
              data-variant='primary'>
              <Plus className='size-5' aria-hidden='true' />
              <span>{t('addEvent')}</span>
            </button>
          )}
          <button
            type='button'
            onClick={handleDownloadIcs}
            title={t('addToCalendarHint')}
            className='vui-btn w-full sm:w-auto'
            data-variant='secondary'>
            <CalendarPlus className='size-5' aria-hidden='true' />
            <span>{t('addToCalendar')}</span>
          </button>
          <a
            href={getIcsFeedUrl().replace(/^https?:/i, 'webcal:')}
            className='vui-btn w-full sm:w-auto'
            data-variant='secondary'
            data-size='sm'>
            <Smartphone className='size-4' aria-hidden='true' />
            <span>{__('Theo dõi trên điện thoại', 'laca')}</span>
          </a>
          <a
            href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(
              getIcsFeedUrl().replace(/^https?:/i, 'webcal:')
            )}`}
            target='_blank'
            rel='noopener noreferrer'
            className='vui-btn w-full sm:w-auto'
            data-variant='quiet'
            data-size='sm'>
            <ExternalLink className='size-4' aria-hidden='true' />
            <span>{__('Thêm vào Google Lịch', 'laca')}</span>
          </a>
          <a
            href={`${config.homeUrl.replace(
              /\/+$/,
              ''
            )}/lich-gio-chap/#dang-ky-nhac-gio`}
            className='vui-btn w-full sm:w-auto'
            data-variant='quiet'
            data-size='sm'>
            <Bell className='size-4' aria-hidden='true' />
            <span>{__('Nhận nhắc giỗ qua email', 'laca')}</span>
          </a>
          <label
            htmlFor='events-ics-remind'
            className='flex items-center justify-center gap-2 text-sm text-ink-muted'>
            <span>{t('icsRemindLabel')}</span>
            <span className='vui-select-wrap'>
              <select
                id='events-ics-remind'
                value={remindDays}
                onChange={(e) => {
                  const days = Number(e.target.value)
                  setRemindChoice(days)
                  writeIcsRemind(days)
                }}
                className='vui-select text-sm'>
                {ICS_REMIND_CHOICES.map((days) => (
                  <option key={days} value={days}>
                    {days === 0
                      ? t('icsRemindNone')
                      : t('icsRemindDays', { days })}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <p className='text-center text-sm text-ink-muted'>
            {t('addToCalendarUntil', { year: icsLastYear() })}
          </p>
        </div>
      </m.div>

      {/* Controls */}
      <div className='flex flex-col gap-3'>
        {/* Filter tabs */}
        <div className='flex flex-wrap items-center gap-2'>
          {(
            [
              { key: 'all', label: t('eventAll') },
              { key: 'birthday', label: t('eventBirthdays') },
              { key: 'death_anniversary', label: t('eventDeaths') },
              {
                key: 'longevity',
                label: sprintf(
                  /* translators: %d: longevity events count */
                  __('Mừng thọ (%d)', 'laca'),
                  longevityEvents.length
                )
              },
              { key: 'custom_event', label: t('eventCustom') },
              { key: 'past', label: t('eventPast') }
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type='button'
              {...toggleButtonProps(tab.label, filter === tab.key)}
              onClick={() => {
                setFilter(tab.key)
                setShowCount(20)
              }}
              className='vui-toggle'>
              {tab.label}
            </button>
          ))}
          <span
            role='status'
            aria-live='polite'
            className='ml-auto self-center text-sm text-ink-muted'>
            {t('eventCount', { count: filtered.length })}
            {filter === 'past' ? t('eventPastYear') : ''}
          </span>
        </div>

        {/* Toggle options — hide when viewing past events */}
        {filter !== 'past' && (
          <div className='flex px-1'>
            <label
              htmlFor='events-show-deceased-birthdays'
              className='vui-check text-sm select-none'>
              <input
                id='events-show-deceased-birthdays'
                type='checkbox'
                checked={showDeceasedBirthdays}
                onChange={(e) => setShowDeceasedBirthdays(e.target.checked)}
                className='vui-checkbox'
              />
              {t('showDeceasedBirthdays')}
            </label>
          </div>
        )}
      </div>

      {/* Event list */}
      {filter === 'longevity' ? (
        longevityEvents.length === 0 ? (
          <EmptyState
            headingLevel={2}
            title={__(
              'Chưa có ngày mừng thọ âm lịch nào trong năm nay',
              'laca'
            )}
            description={__(
              'Chỉ hiển thị các cụ tròn mốc mừng thọ có ghi đủ ngày tháng sinh.',
              'laca'
            )}
          />
        ) : (
          <div className='space-y-2.5' data-testid='events-longevity-list'>
            {longevityEvents.map((ev) => (
              <Link
                key={`longevity-${ev.personId}`}
                href={`/dashboard/members/${encodeURIComponent(ev.personId)}`}
                className='vui-card flex items-center justify-between gap-4 p-4 transition hover:border-line-strong'>
                <div className='flex min-w-0 items-center gap-3'>
                  <span className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary'>
                    <Award className='size-5' aria-hidden='true' />
                  </span>
                  <div className='min-w-0'>
                    <p className='truncate font-semibold text-ink'>
                      {sprintf(
                        /* translators: 1: person name, 2: lunar age */
                        __('Mừng thọ %1$s — %2$d tuổi (tuổi âm)', 'laca'),
                        ev.personName,
                        ev.lunarAge
                      )}
                    </p>
                    <p className='mt-0.5 text-sm text-ink-muted'>
                      {sprintf(
                        /* translators: 1: lunar day, 2: lunar month, 3: solar day, 4: solar month, 5: solar year */
                        __(
                          'Ngày %1$d/%2$d âm lịch (dương lịch: %3$d/%4$d/%5$d)',
                          'laca'
                        ),
                        ev.lunarDay,
                        ev.lunarMonth,
                        ev.solarDay,
                        ev.solarMonth,
                        ev.solarYear
                      )}
                    </p>
                  </div>
                </div>
                <span className='shrink-0 text-sm font-medium text-primary'>
                  {__('Chi tiết', 'laca')}
                </span>
              </Link>
            ))}
          </div>
        )
      ) : visible.length === 0 ? (
        <EmptyState
          headingLevel={2}
          title={t('noEvents')}
          description={t('noEventsHint')}
        />
      ) : (
        <div className='space-y-2.5'>
          {visible.map((event, i) => (
            <EventCard
              key={`${event.personId}-${
                event.type
              }-${event.nextOccurrence.getTime()}`}
              event={event}
              index={i}
              canEdit={
                event.type !== 'custom_event' || canEditEvent(event.personId)
              }
              onEditCustomEvent={handleOpenEditModal}
            />
          ))}
        </div>
      )}

      {/* Load more */}
      {filtered.length > showCount && (
        <button
          type='button'
          onClick={() => setShowCount((n) => n + 20)}
          className='vui-btn w-full'
          data-variant='secondary'>
          {t('loadMoreEvents', { count: filtered.length - showCount })}
        </button>
      )}

      <CustomEventModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
        eventToEdit={editingCustomEvent}
      />
    </div>
  )
}
