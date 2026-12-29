import { __, sprintf } from '@wordpress/i18n'
import {
  ArrowRight,
  Award,
  BarChart2,
  BookMarked,
  BookOpen,
  Cake,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Database,
  Eye,
  Flower2,
  GitBranch,
  GitMerge,
  History,
  Image as ImageIcon,
  Info,
  ListOrdered,
  MapPin,
  Network,
  Printer,
  ScrollText,
  Star,
  UserPlus,
  Users,
  type LucideIcon
} from 'lucide-react'
import Link from 'next/link'
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import { useUser } from '@/components/UserProvider'
import { fetchEvents } from '@/lib/api/endpoints'
import { getAppConfig } from '@/lib/config'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { registerRefreshHandler } from '@/router/history'
import { computeCompleteness } from '@/utils/completeness'
import { getTodayLunar, vnToday } from '@/utils/dateHelpers'
import { eventTitle } from '@/utils/eventCardLabels'
import {
  computeEvents,
  type CustomEventRecord,
  eventHref,
  filterVisibleEvents,
  formatLunarDateLabel,
  getExcludedDivorcedInLawIds
} from '@/utils/eventHelpers'
import { createLatestGuard } from '@/utils/latestOnly'
import { computeLongevityReport } from '@/utils/longevity'
import { trackSiteViewOnce, type ViewCountResult } from '@/utils/viewTracking'

const eventTypeConfig = {
  birthday: {
    icon: Cake,
    color: 'text-accent',
    bg: 'bg-accent-soft'
  },
  death_anniversary: {
    icon: Flower2,
    color: 'text-highlight',
    bg: 'bg-highlight-soft'
  },
  custom_event: {
    icon: Star,
    color: 'text-success',
    bg: 'bg-success-soft'
  }
}

interface Feature {
  title: string
  description: string
  icon: LucideIcon
  href: string
}

const FEATURE_GRID = 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'

function FeatureCard({ feature, order }: { feature: Feature; order: number }) {
  const Icon = feature.icon
  return (
    <Link
      href={feature.href}
      style={{ '--enter-order': order } as CSSProperties}
      className='enter group vui-card flex items-center gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong active:translate-y-0'>
      <span className='flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary transition-transform duration-200 group-hover:scale-110'>
        <Icon className='size-5' aria-hidden='true' />
      </span>
      <span className='min-w-0'>
        <span className='block text-sm font-semibold text-ink transition-colors group-hover:text-primary'>
          {feature.title}
        </span>
        <span className='mt-0.5 line-clamp-2 block text-sm text-ink-muted'>
          {feature.description}
        </span>
      </span>
    </Link>
  )
}

export default function DashboardHomePage() {
  const { t } = useI18n()
  const { isAdmin, isGuest, canReviewSubmissions, pendingCounts, settings } =
    useUser()
  const pendingTotal = pendingCounts?.total ?? 0
  const appConfig = getAppConfig()
  const { persons, relationships, branches, personBranches } = useSnapshot()
  const [customEvents, setCustomEvents] = useState<CustomEventRecord[]>([])
  const [siteViews, setSiteViews] = useState<ViewCountResult | null>(null)
  const latestRef = useRef(createLatestGuard())

  const loadEvents = useCallback(async () => {
    const token = latestRef.current.begin()
    try {
      const res = await fetchEvents()
      if (!latestRef.current.isCurrent(token)) return
      setCustomEvents(res.events || [])
    } catch {
      // Non-blocking: upcoming events still compute from persons snapshot.
    }
  }, [])

  useEffect(() => {
    void loadEvents()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [loadEvents])

  useEffect(() => {
    let cancelled = false
    void trackSiteViewOnce().then((res) => {
      if (!cancelled && res) {
        setSiteViews(res)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => registerRefreshHandler(loadEvents), [loadEvents])

  const upcomingEvents = useMemo(() => {
    const excludedDeathPersonIds = settings.include_divorced_in_death_calendar
      ? undefined
      : getExcludedDivorcedInLawIds(persons, relationships)
    const allEvents = computeEvents(persons, customEvents, vnToday(), {
      excludedDeathPersonIds
    })
    return filterVisibleEvents(allEvents).filter(
      (e) => e.daysUntil >= 0 && e.daysUntil <= 30
    )
  }, [
    persons,
    relationships,
    customEvents,
    settings.include_divorced_in_death_calendar
  ])

  const lunar = useMemo(() => getTodayLunar(t), [t])

  const completeness = useMemo(
    () =>
      computeCompleteness(persons, relationships, {
        lifeStatusCheckFromGeneration:
          settings.life_status_check_from_generation ?? undefined,
        generationStart: settings.generation_start ?? 1,
        branches,
        personBranches
      }),
    [
      persons,
      relationships,
      settings.life_status_check_from_generation,
      settings.generation_start,
      branches,
      personBranches
    ]
  )

  const longevity = useMemo(
    () =>
      computeLongevityReport(persons, {
        milestones: settings.longevity_milestones,
        seniorAge: settings.longevity_senior_age,
        relationships,
        personBranches
      }),
    [
      persons,
      relationships,
      personBranches,
      settings.longevity_milestones,
      settings.longevity_senior_age
    ]
  )

  const showLongevitySummary = !(
    isGuest && settings.privacy_hide_living_for_guests
  )

  const publicFeatures: Feature[] = [
    {
      title: t('familyTree'),
      description: t('familyTreeDescription'),
      icon: Network,
      href: '/dashboard/members'
    },
    {
      title: t('familyIntroTitle'),
      description: t('familyIntroDescriptionShort'),
      icon: ScrollText,
      href: '/dashboard/family'
    },
    {
      title: t('lineageBookTitle'),
      description: t('lineageBookDescriptionShort'),
      icon: BookOpen,
      href: '/dashboard/lineage/book'
    },
    {
      title: t('lineagePrintTitle'),
      description: __(
        'Xuất sách PDF với 6 mẫu in trang nghiêm, chọn cả họ hoặc từng chi',
        'laca'
      ),
      icon: Printer,
      href: '/dashboard/lineage/print'
    },
    {
      title: __('Tư liệu gốc', 'laca'),
      description: __(
        'Xem bản chụp sổ gia phả, tờ tấu, sắc phong và nguồn gốc thông tin',
        'laca'
      ),
      icon: BookMarked,
      href: '/dashboard/tu-lieu'
    },
    {
      title: __('Thông tin còn thiếu', 'laca'),
      description: sprintf(
        /* translators: 1: percent text or em-dash, 2: missing item count */
        __('Gia phả hoàn thiện %1$s · %2$d mục cần bổ sung', 'laca'),
        completeness.percent == null ? '—' : `${completeness.percent}%`,
        completeness.issues.length
      ),
      icon: ClipboardList,
      href: '/dashboard/con-thieu'
    },
    {
      title: __('Mừng thọ', 'laca'),
      description: __(
        'Danh sách các cụ tròn mốc mừng thọ 70, 80, 90, 100 tuổi âm và các cụ cao niên',
        'laca'
      ),
      icon: Award,
      href: '/dashboard/mung-tho'
    },
    {
      title: t('kinship'),
      description: t('kinshipDescription'),
      icon: GitMerge,
      href: '/dashboard/kinship'
    },
    {
      title: t('statsPageTitle'),
      description: t('statisticsDescription'),
      icon: BarChart2,
      href: '/dashboard/stats'
    },
    {
      title: t('galleryTitle'),
      description: t('galleryDescriptionShort'),
      icon: ImageIcon,
      href: '/dashboard/gallery'
    },
    {
      title: __('Mộ phần', 'laca'),
      description: __('Tra cứu vị trí phần mộ tổ tiên và chỉ đường', 'laca'),
      icon: MapPin,
      href: '/dashboard/mo-phan'
    },
    {
      title: __('Đóng góp thành viên', 'laca'),
      description: __(
        'Gửi bổ sung thành viên mới hoặc đề xuất cập nhật thông tin',
        'laca'
      ),
      icon: UserPlus,
      href: '/dashboard/dong-gop'
    },
    {
      title: t('about'),
      description: t('aboutDescriptionShort'),
      icon: Info,
      href: '/about'
    }
  ]

  const adminFeatures: Feature[] = [
    {
      title:
        pendingTotal > 0
          ? sprintf(
              /* translators: %d: số mục chờ duyệt */
              __('Chờ duyệt (%d)', 'laca'),
              pendingTotal
            )
          : __('Chờ duyệt', 'laca'),
      description: __(
        'Duyệt thành viên mới, đề xuất sửa và ảnh con cháu gửi lên',
        'laca'
      ),
      icon: ClipboardCheck,
      href: '/dashboard/cho-duyet'
    },
    {
      title: __('Chi họ', 'laca'),
      description: __(
        'Quản lý các chi họ, người khởi chi và phân công trưởng chi',
        'laca'
      ),
      icon: GitBranch,
      href: '/dashboard/chi-ho'
    },
    {
      title: __('Lịch sử thay đổi', 'laca'),
      description: __(
        'Xem nhật ký chỉnh sửa và khôi phục bản ghi khi cần',
        'laca'
      ),
      icon: History,
      href: '/dashboard/lich-su'
    },
    {
      title: t('manageUsers'),
      description: t('manageUsersDescription'),
      icon: Users,
      href: '/dashboard/users'
    },
    {
      title: t('lineageOrder'),
      description: t('lineageDescription'),
      icon: ListOrdered,
      href: '/dashboard/lineage'
    },
    {
      title: t('backupRestore'),
      description: t('backupDescriptionShort'),
      icon: Database,
      href: '/dashboard/data'
    }
  ]

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-8'>
      <h1 className='sr-only'>{t('dashboard')}</h1>

      {/* Today's Date & Upcoming Events */}
      <section className='enter group vui-card relative mb-10 block overflow-hidden transition-colors duration-300 focus-within:border-line-strong hover:border-line-strong'>
        <div className='relative flex flex-col items-center gap-6 p-6 sm:gap-8 sm:p-8 md:flex-row'>
          {/* Date section */}
          <div className='flex w-full flex-col items-center gap-4 border-line text-center md:w-[35%] md:items-start md:border-r md:pr-8 md:text-left'>
            <div className='flex size-16 shrink-0 items-center justify-center rounded-lg bg-fill text-ink-muted'>
              <CalendarDays className='size-7' aria-hidden='true' />
            </div>
            <div className='mt-1'>
              <p className='text-sm font-medium text-ink'>{lunar.solarStr}</p>
              <div className='mt-3 inline-flex items-center gap-2 rounded-md bg-fill px-3 py-1.5'>
                <span className='text-sm font-medium text-ink-muted'>
                  {t('dashboardTodayLunar')}
                </span>
                <span className='text-sm font-medium text-ink'>
                  {lunar.lunarDayStr}
                </span>
              </div>
              <p className='mt-2 flex items-center justify-center gap-1 pl-1 text-sm font-medium text-ink-muted md:justify-start'>
                {t('lunarYear', { year: lunar.lunarYear })}
              </p>
            </div>
          </div>

          {/* Events summary */}
          <div className='w-full flex-1 md:w-[65%]'>
            {upcomingEvents.length > 0 ? (
              <div className='space-y-4'>
                <Link
                  href='/dashboard/events'
                  className='flex items-center justify-between after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus'>
                  <span className='flex items-center gap-2.5 text-sm font-medium text-ink-muted'>
                    <span className='relative flex size-2'>
                      <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75'></span>
                      <span className='relative inline-flex size-2 rounded-full bg-primary'></span>
                    </span>
                    {t('upcomingEvents', { count: upcomingEvents.length })}
                  </span>
                  <ArrowRight
                    aria-hidden='true'
                    className='size-5 text-line-strong transition duration-300 group-hover:text-ink-muted'
                  />
                </Link>
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  {upcomingEvents.slice(0, 4).map((evt) => {
                    const cfg = eventTypeConfig[evt.type]
                    const Icon = cfg.icon
                    return (
                      <Link
                        key={`${evt.type}-${
                          evt.personId
                        }-${evt.nextOccurrence.getTime()}`}
                        href={eventHref(evt)}
                        className='relative z-10 flex items-center gap-3.5 rounded-md bg-fill p-3 transition-colors duration-200 hover:bg-fill focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none'>
                        <div
                          className={`size-10 rounded-md ${cfg.bg} flex shrink-0 items-center justify-center`}>
                          <Icon
                            className={`size-4 ${cfg.color}`}
                            aria-hidden='true'
                          />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <span className='block truncate text-sm font-medium text-ink'>
                            {eventTitle(evt, t)}
                          </span>
                          <span className='block pt-0.5 text-sm font-medium text-ink-muted'>
                            {evt.daysUntil === 0
                              ? t('today')
                              : evt.daysUntil === 1
                              ? t('tomorrow')
                              : t('daysFromNow', {
                                  count: evt.daysUntil
                                })}{' '}
                            · {formatLunarDateLabel(evt, t)}
                          </span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
                {upcomingEvents.length > 4 && (
                  <p className='mt-2 text-center text-sm font-medium text-ink-muted sm:text-left'>
                    {t('moreEvents', {
                      count: upcomingEvents.length - 4
                    })}
                  </p>
                )}
              </div>
            ) : (
              <div className='flex h-full flex-col items-center justify-center gap-3 py-6'>
                <div className='rounded-lg bg-fill p-4 text-ink-muted'>
                  <CalendarDays className='size-6' aria-hidden='true' />
                </div>
                <Link
                  href='/dashboard/events'
                  className='px-4 text-center text-sm font-medium text-ink after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus'>
                  {t('noUpcomingEvents')}
                </Link>
                <div className='mt-1 flex items-center gap-2 text-sm font-medium text-primary'>
                  <span>{t('viewYearEvents')}</span>
                  <ArrowRight className='size-4' aria-hidden='true' />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Quick highlight cards: Completeness & Next-year Longevity (GP-11) */}
      <section className='mb-8 grid grid-cols-1 gap-4 md:grid-cols-2'>
        <Link
          href='/dashboard/con-thieu'
          data-testid='dashboard-completeness-card'
          className='group vui-card flex items-center justify-between gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong'>
          <div className='flex min-w-0 items-center gap-3.5'>
            <span className='flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary'>
              <ClipboardList className='size-5' aria-hidden='true' />
            </span>
            <div className='min-w-0'>
              <p className='text-[15px] font-semibold text-ink group-hover:text-primary'>
                {sprintf(
                  /* translators: 1: percent text or em-dash, 2: missing item count */
                  __('Gia phả hoàn thiện %1$s · %2$d mục cần bổ sung', 'laca'),
                  completeness.percent == null
                    ? '—'
                    : `${completeness.percent}%`,
                  completeness.issues.length
                )}
              </p>
              <div className='mt-2 h-2 w-full max-w-xs overflow-hidden rounded-full bg-surface'>
                <div
                  className='h-full rounded-full bg-primary'
                  style={{ width: `${completeness.percent ?? 0}%` }}
                />
              </div>
            </div>
          </div>
          <span className='inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary'>
            <span>{__('Xem', 'laca')}</span>
            <ArrowRight className='size-4' aria-hidden='true' />
          </span>
        </Link>

        {showLongevitySummary && (
          <Link
            href='/dashboard/mung-tho'
            data-testid='dashboard-longevity-card'
            className='group vui-card flex items-center justify-between gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong'>
            <div className='flex min-w-0 items-center gap-3.5'>
              <span className='flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent'>
                <Award className='size-5' aria-hidden='true' />
              </span>
              <div className='min-w-0'>
                <p className='text-[15px] font-semibold text-ink group-hover:text-primary'>
                  {sprintf(
                    /* translators: %d: next year celebrants count */
                    __('Năm tới có %d cụ mừng thọ', 'laca'),
                    longevity.nextYearCelebrants.length
                  )}
                </p>
                <p className='mt-0.5 text-sm text-ink-muted'>
                  {sprintf(
                    /* translators: 1: next year Can-Chi label, 2: current year celebrants count */
                    __('%1$s · Năm nay: %2$d cụ', 'laca'),
                    longevity.nextYearLabel,
                    longevity.currentYearCelebrants.length
                  )}
                </p>
              </div>
            </div>
            <span className='inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary'>
              <span>{__('Xem', 'laca')}</span>
              <ArrowRight className='size-4' aria-hidden='true' />
            </span>
          </Link>
        )}

        {siteViews && (
          <Link
            href='/dashboard/stats'
            data-testid='dashboard-site-views'
            className='group vui-card flex items-center justify-between gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong md:col-span-2'>
            <div className='flex min-w-0 items-center gap-3.5'>
              <span className='flex size-11 shrink-0 items-center justify-center rounded-lg bg-fill text-primary'>
                <Eye className='size-5' aria-hidden='true' />
              </span>
              <p className='min-w-0 text-[15px] font-semibold text-ink tabular-nums group-hover:text-primary'>
                {sprintf(
                  /* translators: 1: tổng lượt xem gia phả, 2: lượt xem hôm nay */
                  __('Gia phả đã được xem %1$s lượt · hôm nay %2$s', 'laca'),
                  siteViews.total.toLocaleString('vi-VN'),
                  siteViews.today.toLocaleString('vi-VN')
                )}
              </p>
            </div>
            <span className='inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary'>
              <span>{__('Thống kê', 'laca')}</span>
              <ArrowRight className='size-4' aria-hidden='true' />
            </span>
          </Link>
        )}
      </section>

      {/* Feature Grid */}
      <div className='space-y-10'>
        <section>
          <div className={FEATURE_GRID}>
            {publicFeatures.map((feat, i) => (
              <FeatureCard key={feat.href} feature={feat} order={i + 1} />
            ))}
          </div>
        </section>

        {canReviewSubmissions && !isAdmin && (
          <section>
            <h2 className='mb-4 font-display text-heading font-semibold text-ink'>
              {__('Quản lý chi', 'laca')}
            </h2>
            <div className={FEATURE_GRID}>
              <FeatureCard feature={adminFeatures[0]} order={1} />
            </div>
          </section>
        )}

        {isGuest && appConfig.registerUrl && (
          <p className='text-center text-sm text-ink-muted'>
            {t('guestRegisterInvite', { siteName: appConfig.siteName })}{' '}
            <a href={appConfig.registerUrl} className='vui-link font-medium'>
              {t('guestRegisterInviteAction')}
            </a>
          </p>
        )}

        {isAdmin && (
          <section>
            <h2 className='mb-4 font-display text-heading font-semibold text-ink'>
              {t('adminSection')}
            </h2>
            <div className={FEATURE_GRID}>
              {adminFeatures.map((feat, i) => (
                <FeatureCard
                  key={feat.href}
                  feature={feat}
                  order={publicFeatures.length + i + 1}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
