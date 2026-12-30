'use client'

import { __, sprintf } from '@wordpress/i18n'
import { m } from 'framer-motion'
import {
  Calendar,
  Check,
  ChevronRight,
  Images,
  Link2,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Navigation,
  Network,
  Pencil,
  RotateCcw,
  ScrollText,
  Share2,
  UserPlus,
  Users,
  X
} from 'lucide-react'
import Link from 'next/link'
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import GalleryAlbumGridAndViewer from '@/components/GalleryAlbumGridAndViewer'
import { directionsUrl } from '@/components/map/geo'
import GravePhotoGallery from '@/components/media/GravePhotoGallery'
import PhotoLightbox from '@/components/media/PhotoLightbox'
import DrumMotif from '@/components/motifs/DrumMotif'
import LotusMark from '@/components/motifs/LotusMark'
import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import PersonSourcesSection from '@/components/PersonSourcesSection'
import QuickEditModal from '@/components/quick/QuickEditModal'
import RelationshipManager from '@/components/RelationshipManager'
import { useUser } from '@/components/UserProvider'
import ViewOnTreeLink from '@/components/ViewOnTreeLink'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import {
  containerVariants,
  itemVariants,
  RelationshipStats
} from '@/context/memberDetail/memberDetailShared'
import MemberPrivateInfo from '@/context/memberDetail/MemberPrivateInfo'
import {
  MemberListContext,
  type QuickEditTab
} from '@/context/memberListViewContext'
import {
  createRelationship,
  deletePerson,
  deleteRelationship,
  fetchGallery,
  reorderChildren,
  replaceRelationship,
  restorePerson,
  updatePerson,
  updateRelationship,
  type GalleryAlbumApiItem
} from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { PersonAuditHistory } from '@/pages/AuditLogPage'
import { type MarriageStatus, OUT_OF_WEDLOCK_NOTE, type Person } from '@/types'
import { compareBirth } from '@/utils/compareBirth'
import { formatTimeWithCanChi } from '@/utils/canChiHour'
import { memberSearchCache } from '@/utils/memberSearchCache'
import {
  buildLineageBreadcrumbs,
  executeQuickUndo,
  type QuickUndoDescriptor
} from '@/utils/quickEditHelpers'
import {
  formatMarriageStatusBadge,
  isDivorcedOrFormer,
  spouseRoleLabel
} from '@/utils/spouseLabel'
import { compareSpouses } from '@/utils/treeHelpers'
import {
  calculateAge,
  formatDisplayDate,
  formatLunarDate,
  getLunarDateString,
  getSolarDateString
} from '@/utils/dateHelpers'
import { isStoredLunarLeap } from '@/utils/lineageBook'
import {
  computeNextDeathAnniversary,
  formatFamilyRoleBadge,
  formatLifeSpan,
  isPersonDeceased
} from '@/utils/memberTableFormat'

interface MemberDetailContentProps {
  person: Person
  privateData: Record<string, unknown> | null
  isAdmin: boolean
  canEdit?: boolean
}

const MAX_CHILDREN_COLLAPSED = 6

function MiniTreeNode({
  person,
  isSelf = false,
  inModal,
  onSelect,
  badge,
  subBadge,
  dashed = false,
  marriageStatus
}: {
  person: Person
  isSelf?: boolean
  inModal: boolean
  onSelect: (id: string) => void
  badge?: string | null
  subBadge?: string | null
  dashed?: boolean
  marriageStatus?: MarriageStatus | null
}) {
  const { t } = useI18n()
  const span = formatLifeSpan(person, t)
  const inner = (
    <>
      <PersonAvatarCircle person={person} size='md' showLotus />
      <span className='min-w-0 flex-1'>
        <span className='flex flex-wrap items-center gap-1'>
          <span className='truncate font-semibold text-ink'>
            {person.full_name}
          </span>
          {badge && (
            <span className='shrink-0 rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted'>
              {badge}
            </span>
          )}
        </span>
        {subBadge && (
          <span className='mt-0.5 block truncate text-[11px] text-ink-muted'>
            {subBadge}
          </span>
        )}
        <span className='mt-0.5 flex items-center gap-1 text-xs text-ink-muted'>
          <Calendar className='size-3.5 shrink-0' aria-hidden='true' />
          <span className='truncate'>{span}</span>
        </span>
      </span>
    </>
  )

  const dashedClass = dashed ? '!border-dashed !border-line-strong' : ''

  if (isSelf) {
    return (
      <div className='gp-kin-node gp-kin-node--me' aria-current='true'>
        {inner}
      </div>
    )
  }

  if (inModal) {
    return (
      <button
        type='button'
        data-marriage-status={marriageStatus ?? undefined}
        onClick={() => onSelect(person.id)}
        className={`gp-kin-node gp-focus ${dashedClass}`}>
        {inner}
      </button>
    )
  }

  return (
    <Link
      href={`/dashboard/members/${person.id}`}
      data-marriage-status={marriageStatus ?? undefined}
      className={`gp-kin-node gp-focus no-underline ${dashedClass}`}>
      {inner}
    </Link>
  )
}

export default function MemberDetailContent({
  person,
  privateData,
  isAdmin,
  canEdit = false
}: MemberDetailContentProps) {
  const { t } = useI18n()
  const { isGuest } = useUser()
  const avatarUrl = useAvatarUrl()
  const resolvedAvatarUrl = avatarUrl(person.avatar_url)
  const avatarBtnRef = useRef<HTMLButtonElement | null>(null)
  const [avatarLightboxOpen, setAvatarLightboxOpen] = useState(false)
  const listCtx = useContext(MemberListContext)
  const inModal = listCtx !== undefined
  const { persons, relationships, refresh } = useSnapshot()
  const [relStats, setRelStats] = useState<RelationshipStats | null>(null)
  const [showAllChildren, setShowAllChildren] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)
  const [relatedAlbums, setRelatedAlbums] = useState<GalleryAlbumApiItem[]>([])
  const [standaloneQuickTab, setStandaloneQuickTab] =
    useState<QuickEditTab | null>(null)
  const [localUndoToast, setLocalUndoToast] = useState<{
    message: string
    undo?: QuickUndoDescriptor
  } | null>(null)
  const [localUndoBusy, setLocalUndoBusy] = useState(false)

  const handleLocalUndo = async () => {
    if (!localUndoToast?.undo || localUndoBusy) return
    setLocalUndoBusy(true)
    try {
      await executeQuickUndo(localUndoToast.undo, {
        deletePerson: (id) => deletePerson(id, false),
        updatePerson: (id, payload) => updatePerson(id, payload),
        restorePerson: (bundle) => restorePerson(bundle),
        createRelationship: (payload) => createRelationship(payload),
        updateRelationship: (id, payload) => updateRelationship(id, payload),
        deleteRelationship: (id) => deleteRelationship(id),
        replaceRelationship: (payload) => replaceRelationship(payload),
        reorderChildren: (payload) => reorderChildren(payload)
      })
      memberSearchCache.clear()
      await refresh()
      setLocalUndoToast({
        message: __('Đã hoàn tác thao tác vừa rồi.', 'laca')
      })
    } catch (err) {
      setLocalUndoToast({
        message:
          err instanceof Error
            ? err.message
            : __('Không thể hoàn tác. Vui lòng thử lại.', 'laca')
      })
    } finally {
      setLocalUndoBusy(false)
    }
  }

  useEffect(() => {
    setAvatarLightboxOpen(false)
    let cancelled = false
    fetchGallery({ member: person.id, perPage: 12 })
      .then((res) => {
        if (!cancelled) {
          setRelatedAlbums(Array.isArray(res.items) ? res.items : [])
        }
      })
      .catch(() => {
        if (!cancelled) setRelatedAlbums([])
      })
    return () => {
      cancelled = true
    }
  }, [person.id])

  const handleStatsLoaded = useCallback((stats: RelationshipStats) => {
    setRelStats(stats)
  }, [])

  const fullPerson = { ...person, ...privateData }
  const note = (fullPerson.note as string) || ''
  const isDeceased = isPersonDeceased(person)

  // Dựng cây quan hệ nhỏ 3 tầng từ snapshot
  const { parents, spouses, children, spousesOf, breadcrumbs } = useMemo(() => {
    const map = new Map<string, Person>()
    persons.forEach((p) => map.set(p.id, p))
    const pList: Person[] = []
    const sEntries: Array<{
      person: Person
      note?: string | null
      status?: MarriageStatus | null
      endedYear?: number | null
      createdAt: string
      relId: string
    }> = []
    const cList: Array<{
      person: Person
      adopted: boolean
      outOfWedlock: boolean
    }> = []
    const sMap = new Map<string, string[]>()

    for (const r of relationships) {
      if (r.type === 'marriage') {
        if (!sMap.has(r.person_a)) sMap.set(r.person_a, [])
        if (!sMap.has(r.person_b)) sMap.set(r.person_b, [])
        sMap.get(r.person_a)!.push(r.person_b)
        sMap.get(r.person_b)!.push(r.person_a)
        if (r.person_a === person.id) {
          const other = map.get(r.person_b)
          if (other) {
            sEntries.push({
              person: other,
              note: r.note ?? null,
              status: r.status ?? 'active',
              endedYear: r.ended_year ?? null,
              createdAt: r.created_at ?? '',
              relId: r.id
            })
          }
        } else if (r.person_b === person.id) {
          const other = map.get(r.person_a)
          if (other) {
            sEntries.push({
              person: other,
              note: r.note ?? null,
              status: r.status ?? 'active',
              endedYear: r.ended_year ?? null,
              createdAt: r.created_at ?? '',
              relId: r.id
            })
          }
        }
      } else if (r.type === 'biological_child' || r.type === 'adopted_child') {
        if (r.person_b === person.id) {
          const par = map.get(r.person_a)
          if (par) pList.push(par)
        } else if (r.person_a === person.id) {
          const ch = map.get(r.person_b)
          if (ch) {
            cList.push({
              person: ch,
              adopted: r.type === 'adopted_child',
              outOfWedlock:
                r.type === 'biological_child' &&
                (r.note?.trim() ?? '') === OUT_OF_WEDLOCK_NOTE
            })
          }
        }
      }
    }

    sEntries.sort(compareSpouses)
    const hasDivorcedSpouse = sEntries.some((e) => isDivorcedOrFormer(e.status))
    const sList = sEntries.map((e, idx) => ({
      ...e,
      roleLabel: spouseRoleLabel({
        note: e.note,
        spouseGender: e.person.gender,
        spouseCount: sEntries.length,
        orderIndex: idx,
        status: e.status,
        hasDivorcedSpouse
      })
    }))

    pList.sort((a, b) =>
      a.gender === 'male' && b.gender !== 'male'
        ? -1
        : a.gender !== 'male' && b.gender === 'male'
        ? 1
        : 0
    )
    cList.sort((a, b) => compareBirth(a.person, b.person))

    return {
      parents: pList,
      spouses: sList,
      children: cList,
      spousesOf: sMap,
      breadcrumbs: buildLineageBreadcrumbs(person.id, map, relationships)
    }
  }, [persons, relationships, person.id])

  const roleBadge = useMemo(
    () => formatFamilyRoleBadge(person, spousesOf, relationships, t),
    [person, spousesOf, relationships, t]
  )

  const ageData = useMemo(
    () =>
      calculateAge(
        person.birth_year,
        person.birth_month,
        person.birth_day,
        person.death_year,
        person.death_month,
        person.death_day,
        isDeceased,
        undefined,
        {
          year: person.death_lunar_year,
          month: person.death_lunar_month,
          day: person.death_lunar_day
        }
      ),
    [person, isDeceased]
  )

  const annivInfo = useMemo(
    () => computeNextDeathAnniversary(person, t),
    [person, t]
  )

  const lifeSpan = formatLifeSpan(person, t)
  const lifeFact =
    ageData != null
      ? t('detailAgeFact', { span: lifeSpan, age: ageData.age })
      : lifeSpan

  const birthDisplay = formatDisplayDate(
    person.birth_year,
    person.birth_month,
    person.birth_day,
    t
  )
  const deathSolarDisplay =
    person.death_day || person.death_month || person.death_year
      ? formatDisplayDate(
          person.death_year,
          person.death_month,
          person.death_day,
          t
        )
      : getSolarDateString(
          person.death_lunar_year,
          person.death_lunar_month,
          person.death_lunar_day,
          t
        )
  const deathLunarDisplay =
    person.death_lunar_day ||
    person.death_lunar_month ||
    person.death_lunar_year
      ? formatLunarDate(
          {
            day: person.death_lunar_day,
            month: person.death_lunar_month,
            year: person.death_lunar_year,
            leap: isStoredLunarLeap(person)
          },
          t
        )
      : person.death_year || person.death_month || person.death_day
      ? getLunarDateString(
          person.death_year,
          person.death_month,
          person.death_day,
          t
        )
      : null

  const burialPlace = person.burial_place?.trim() || ''
  const birthTimeLabel = formatTimeWithCanChi(person.birth_time)
  const deathTimeLabel = formatTimeWithCanChi(person.death_time)
  const hasGraveCoords =
    typeof person.grave_lat === 'number' && typeof person.grave_lng === 'number'
  const hasGraveDetails =
    isDeceased &&
    Boolean(
      burialPlace ||
        person.grave_area ||
        person.grave_row ||
        person.grave_number ||
        person.grave_photo_url ||
        (person.grave_photo_count ?? 0) > 0 ||
        hasGraveCoords
    )
  const visibleChildren = showAllChildren
    ? children
    : children.slice(0, MAX_CHILDREN_COLLAPSED)
  const hiddenChildrenCount = Math.max(
    0,
    children.length - visibleChildren.length
  )

  const handleSelectRelative = (id: string) => {
    listCtx?.setMemberModalId(id)
  }

  const handleShare = async () => {
    if (typeof window === 'undefined') return
    const base = window.location.origin
    const pathPrefix = window.location.pathname.startsWith('/gia-pha')
      ? '/gia-pha'
      : '/dashboard'
    const shareUrl = `${base}${pathPrefix}/members/${encodeURIComponent(
      person.id
    )}`
    const shareTitle = `${person.full_name} — ${__(
      'Gia phả dòng họ Hà',
      'laca'
    )}`
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: shareTitle,
          text: shareTitle,
          url: shareUrl
        })
        return
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
      }
      setShareCopied(true)
      window.setTimeout(() => setShareCopied(false), 2500)
    } catch {
      // User cancelled native share sheet or clipboard denied
    }
  }

  return (
    <m.div
      variants={containerVariants}
      initial='hidden'
      animate='show'
      className='space-y-5 bg-canvas p-4 sm:p-6'>
      {/* 1. Đầu hồ sơ — Phương án A */}
      <m.section
        variants={itemVariants}
        className='vui-card relative overflow-hidden p-5 sm:p-7'>
        <span
          className='pointer-events-none absolute top-1/2 -right-28 -translate-y-1/2 text-gold opacity-12'
          aria-hidden='true'>
          <DrumMotif size={380} rings={3} />
        </span>

        <div className='relative z-10 flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left'>
          {/* Chân dung trong vành đôi vàng đồng */}
          <div className='relative grid size-28 shrink-0 place-items-center'>
            <svg
              className='pointer-events-none absolute inset-0 text-gold'
              viewBox='0 0 112 112'
              aria-hidden='true'>
              <circle
                cx='56'
                cy='56'
                r='54'
                fill='none'
                stroke='currentColor'
              />
              <circle
                cx='56'
                cy='56'
                r='49'
                fill='none'
                stroke='currentColor'
                strokeDasharray='1.2 3'
              />
            </svg>
            {resolvedAvatarUrl ? (
              <button
                ref={avatarBtnRef}
                type='button'
                onClick={() => setAvatarLightboxOpen(true)}
                data-testid='member-avatar-zoom-btn'
                aria-label={sprintf(
                  /* translators: %s: họ tên thành viên */
                  __('Xem ảnh lớn của %s', 'laca'),
                  fullPerson.full_name
                )}
                className='gp-focus inline-flex cursor-zoom-in rounded-full border-0 bg-transparent p-0'>
                <PersonAvatarCircle person={person} size='lg' />
              </button>
            ) : (
              <PersonAvatarCircle person={person} size='lg' />
            )}
          </div>

          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap justify-center gap-1.5 sm:justify-start'>
              {person.generation != null && (
                <span className='gp-badge gp-badge--gen'>
                  {t('generationOf', { generation: person.generation })}
                </span>
              )}
              {roleBadge && (
                <span
                  className={`gp-badge ${
                    roleBadge.tone === 'inlaw'
                      ? 'gp-badge--inlaw'
                      : 'gp-badge--gen'
                  }`}>
                  {roleBadge.label}
                </span>
              )}
              {isDeceased && (
                <span className='gp-badge gp-badge--dead'>
                  {t('tableStatusDeceased')}
                </span>
              )}
            </div>

            {inModal ? (
              <h2 className='mt-2 font-display text-2xl font-bold text-ink sm:text-[32px] sm:leading-tight'>
                {fullPerson.full_name}
              </h2>
            ) : (
              <h1 className='mt-2 font-display text-2xl font-bold text-ink sm:text-[32px] sm:leading-tight'>
                {fullPerson.full_name}
              </h1>
            )}

            {breadcrumbs.length > 1 && (
              <nav
                aria-label={__('Dòng dõi trực hệ', 'laca')}
                data-testid='lineage-breadcrumbs'
                className='mt-2 flex flex-wrap items-center justify-center gap-1 text-sm text-ink-muted sm:justify-start'>
                {breadcrumbs.map((crumb, idx) => (
                  <span
                    key={crumb.id}
                    className='inline-flex items-center gap-1'>
                    {idx > 0 && (
                      <ChevronRight
                        className='size-3.5 shrink-0 opacity-60'
                        aria-hidden='true'
                      />
                    )}
                    {idx === breadcrumbs.length - 1 ? (
                      <span className='font-semibold text-ink'>
                        {crumb.full_name}
                      </span>
                    ) : inModal ? (
                      <button
                        type='button'
                        onClick={() => handleSelectRelative(crumb.id)}
                        className='rounded text-ink-muted underline-offset-2 hover:text-primary hover:underline'>
                        {crumb.full_name}
                      </button>
                    ) : (
                      <Link
                        href={`/dashboard/members/${crumb.id}`}
                        className='rounded text-ink-muted no-underline underline-offset-2 hover:text-primary hover:underline'>
                        {crumb.full_name}
                      </Link>
                    )}
                  </span>
                ))}
              </nav>
            )}

            <div className='mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-sm text-ink-muted sm:justify-start sm:text-[15px]'>
              <span className='inline-flex items-center gap-1.5'>
                <Calendar className='size-4 shrink-0' aria-hidden='true' />
                {lifeFact}
              </span>
              {annivInfo && (
                <span className='inline-flex items-center gap-1.5'>
                  <LotusMark size={18} className='shrink-0 text-gold' />
                  {t('detailLunarDeathFact', {
                    date: annivInfo.lunarDayMonthShort
                  })}
                </span>
              )}
              {burialPlace && (
                <span className='inline-flex items-center gap-1.5'>
                  <MapPin className='size-4 shrink-0' aria-hidden='true' />
                  {burialPlace}
                </span>
              )}
            </div>

            <div className='mt-4 flex flex-wrap justify-center gap-2 sm:justify-start'>
              <Link
                href={`/dashboard/kinship?p1=${person.id}`}
                onClick={() => listCtx?.setMemberModalId(null)}
                className='vui-btn'
                data-variant='primary'
                data-size='sm'>
                <MessageSquare className='size-4' aria-hidden='true' />
                {t('viewKinship')}
              </Link>
              <ViewOnTreeLink
                personId={person.id}
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'
              />
              <button
                type='button'
                onClick={() => void handleShare()}
                data-testid='share-member-btn'
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'>
                {shareCopied ? (
                  <Check
                    className='size-4 text-emerald-700'
                    aria-hidden='true'
                  />
                ) : (
                  <Share2 className='size-4' aria-hidden='true' />
                )}
                <span>
                  {shareCopied
                    ? __('Đã sao chép liên kết', 'laca')
                    : __('Chia sẻ', 'laca')}
                </span>
              </button>
              {canEdit ? (
                <>
                  <button
                    type='button'
                    data-testid='detail-quick-edit-btn'
                    onClick={() => {
                      if (listCtx) {
                        listCtx.setMemberModalId(null)
                        listCtx.openQuickEdit(person, 'info')
                      } else {
                        setStandaloneQuickTab('info')
                      }
                    }}
                    className='vui-btn'
                    data-variant='secondary'
                    data-size='sm'>
                    <Pencil className='size-4' aria-hidden='true' />
                    {__('Sửa nhanh', 'laca')}
                  </button>
                  <button
                    type='button'
                    data-testid='detail-quick-relations-btn'
                    onClick={() => {
                      if (listCtx) {
                        listCtx.setMemberModalId(null)
                        listCtx.openQuickEdit(person, 'relations')
                      } else {
                        setStandaloneQuickTab('relations')
                      }
                    }}
                    className='vui-btn'
                    data-variant='secondary'
                    data-size='sm'>
                    <Link2 className='size-4' aria-hidden='true' />
                    {__('Sửa quan hệ', 'laca')}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href={`/dashboard/dong-gop?edit=${encodeURIComponent(
                      person.id
                    )}`}
                    onClick={() => listCtx?.setMemberModalId(null)}
                    className='vui-btn'
                    data-variant='secondary'
                    data-size='sm'>
                    <Pencil className='size-4' aria-hidden='true' />
                    {__('Đề xuất sửa', 'laca')}
                  </Link>
                  <Link
                    href={`/dashboard/dong-gop?related=${encodeURIComponent(
                      person.id
                    )}`}
                    onClick={() => listCtx?.setMemberModalId(null)}
                    className='vui-btn'
                    data-variant='quiet'
                    data-size='sm'>
                    <UserPlus className='size-4' aria-hidden='true' />
                    {__('Thêm người thân', 'laca')}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </m.section>

      {/* 2. Khối Gia đình — Cây nhỏ 3 tầng */}
      <m.section variants={itemVariants} className='vui-card p-5'>
        <h2 className='mb-4 flex items-center gap-2 font-display text-lg font-bold text-ink'>
          <Network className='size-[18px] text-gold' aria-hidden='true' />
          {t('family')}
        </h2>

        <div className='gp-kin-tree' data-testid='family-box-tree'>
          {parents.length > 0 && (
            <>
              <div className='gp-kin-level'>
                {parents.map((p) => (
                  <MiniTreeNode
                    key={p.id}
                    person={p}
                    inModal={inModal}
                    onSelect={handleSelectRelative}
                  />
                ))}
                {parents.length === 1 && (
                  <div
                    data-testid='unknown-parent-placeholder'
                    className='gp-kin-node flex-col items-start justify-center gap-1.5 !border-dashed !border-line-strong !bg-fill/40 text-ink-muted'>
                    <span className='text-sm font-medium text-ink-muted'>
                      {parents[0].gender === 'male'
                        ? __('Mẹ: chưa rõ', 'laca')
                        : parents[0].gender === 'female'
                        ? __('Cha: chưa rõ', 'laca')
                        : __('Cha/mẹ còn lại: chưa rõ', 'laca')}
                    </span>
                    {canEdit ? (
                      <button
                        type='button'
                        data-testid='unknown-parent-add-btn'
                        onClick={() => {
                          if (listCtx) {
                            listCtx.setMemberModalId(null)
                            listCtx.openQuickEdit(person, 'relations')
                          } else {
                            setStandaloneQuickTab('relations')
                          }
                        }}
                        className='vui-btn text-xs'
                        data-variant='secondary'
                        data-size='sm'>
                        {__('Bổ sung', 'laca')}
                      </button>
                    ) : (
                      <Link
                        href={`/dashboard/dong-gop?edit=${encodeURIComponent(
                          person.id
                        )}&field=missing_second_parent`}
                        onClick={() => listCtx?.setMemberModalId(null)}
                        data-testid='unknown-parent-suggest-link'
                        className='vui-btn text-xs no-underline'
                        data-variant='secondary'
                        data-size='sm'>
                        {__('Đề xuất bổ sung', 'laca')}
                      </Link>
                    )}
                  </div>
                )}
              </div>
              <span className='gp-kin-vline' aria-hidden='true' />
            </>
          )}

          <div className='gp-kin-level'>
            <MiniTreeNode
              person={person}
              isSelf
              inModal={inModal}
              onSelect={handleSelectRelative}
            />
            {spouses.map((s) => {
              const divorced = isDivorcedOrFormer(s.status)
              const statusText = formatMarriageStatusBadge(
                s.status,
                s.endedYear,
                isGuest
              )
              return (
                <MiniTreeNode
                  key={s.person.id}
                  person={s.person}
                  inModal={inModal}
                  onSelect={handleSelectRelative}
                  badge={s.roleLabel}
                  subBadge={statusText}
                  dashed={divorced}
                  marriageStatus={s.status}
                />
              )
            })}
          </div>

          {children.length > 0 && (
            <>
              <span className='gp-kin-vline' aria-hidden='true' />
              <div className='gp-kin-level'>
                {visibleChildren.map((c) => (
                  <MiniTreeNode
                    key={c.person.id}
                    person={c.person}
                    inModal={inModal}
                    onSelect={handleSelectRelative}
                    badge={
                      c.adopted
                        ? __('Con nuôi', 'laca')
                        : c.outOfWedlock
                        ? __('Con rơi', 'laca')
                        : null
                    }
                  />
                ))}
              </div>
              {(hiddenChildrenCount > 0 || showAllChildren) &&
                children.length > MAX_CHILDREN_COLLAPSED && (
                  <button
                    type='button'
                    onClick={() => setShowAllChildren((v) => !v)}
                    className='vui-btn mt-1'
                    data-variant='secondary'
                    data-size='sm'>
                    {showAllChildren
                      ? t('detailShowLessChildren')
                      : t('detailMoreChildren', { count: hiddenChildrenCount })}
                  </button>
                )}
            </>
          )}
        </div>
      </m.section>

      {/* 3. Tiểu sử (nhãn–giá trị) + Thẻ Giỗ năm nay + Thông tin riêng tư */}
      <div className='grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]'>
        <m.section variants={itemVariants} className='vui-card p-5'>
          <h2 className='mb-3.5 flex items-center gap-2 font-display text-lg font-bold text-ink'>
            <ScrollText className='size-[18px] text-gold' aria-hidden='true' />
            {t('detailBiographyTitle')}
          </h2>

          <dl className='grid grid-cols-1 gap-x-4 gap-y-2.5 text-[15px] sm:grid-cols-[140px_minmax(0,1fr)]'>
            {person.other_names && (
              <>
                <dt className='text-ink-muted'>{t('otherNames')}</dt>
                <dd className='m-0 font-medium text-ink'>
                  {person.other_names}
                </dd>
              </>
            )}
            <dt className='text-ink-muted'>{t('birth')}</dt>
            <dd className='m-0 font-medium text-ink'>
              {[birthDisplay, birthTimeLabel].filter(Boolean).join(' · ')}
            </dd>

            {isDeceased && (
              <>
                <dt className='text-ink-muted'>{t('death')}</dt>
                <dd className='m-0 font-medium text-ink'>
                  {[
                    deathSolarDisplay,
                    deathLunarDisplay
                      ? `${t('lunar')} ${deathLunarDisplay}`
                      : null,
                    deathTimeLabel
                  ]
                    .filter(Boolean)
                    .join(' · ') || t('unknownDate')}
                </dd>
              </>
            )}

            {burialPlace && (
              <>
                <dt className='text-ink-muted'>{t('burialPlace')}</dt>
                <dd className='m-0 font-medium text-ink'>{burialPlace}</dd>
              </>
            )}

            {relStats && relStats.biologicalChildren > 0 && (
              <>
                <dt className='text-ink-muted'>{t('lineageBookChildren')}</dt>
                <dd className='m-0 font-medium text-ink'>
                  {t('quickCardChildrenCount', {
                    count: relStats.biologicalChildren
                  })}
                </dd>
              </>
            )}

            {note && (
              <>
                <dt className='text-ink-muted'>{t('notes')}</dt>
                <dd className='m-0 font-normal whitespace-pre-line text-ink'>
                  {note}
                </dd>
              </>
            )}
          </dl>
        </m.section>

        <div className='space-y-5'>
          {annivInfo && (
            <m.div
              variants={itemVariants}
              className='flex items-center gap-3.5 rounded-xl bg-accent-soft p-4'>
              <LotusMark size={34} className='shrink-0 text-primary' />
              <div className='min-w-0'>
                <b className='block font-display text-base font-bold text-ink'>
                  {t(
                    annivInfo.isThisLunarYear
                      ? 'detailAnnivThisYear'
                      : 'detailAnnivUpcoming',
                    { date: annivInfo.solarDisplay }
                  )}
                </b>
                <p className='mt-0.5 text-sm text-ink-muted'>
                  {t('detailAnnivMeta', {
                    lunar: annivInfo.lunarDisplay,
                    kind: annivInfo.kindLabel,
                    left:
                      annivInfo.daysUntil === 0
                        ? t('detailAnnivToday')
                        : t('detailAnnivDaysLeft', {
                            days: annivInfo.daysUntil
                          })
                  })}
                </p>
              </div>
            </m.div>
          )}

          {hasGraveDetails && (
            <m.section variants={itemVariants} className='vui-card p-5'>
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
                <h2 className='flex items-center gap-2 font-display text-lg font-bold text-ink'>
                  <MapPin
                    className='size-[18px] text-gold'
                    aria-hidden='true'
                  />
                  {__('Mộ phần', 'laca')}
                </h2>
                {hasGraveCoords && (
                  <div className='flex flex-wrap items-center gap-2'>
                    <a
                      href={directionsUrl(
                        person.grave_lat as number,
                        person.grave_lng as number
                      )}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='vui-btn'
                      data-variant='primary'
                      data-size='sm'>
                      <Navigation className='size-4' aria-hidden='true' />
                      {__('Chỉ đường', 'laca')}
                    </a>
                    <Link
                      href={`/dashboard/mo-phan?mo=${encodeURIComponent(
                        person.id
                      )}`}
                      className='vui-btn'
                      data-variant='secondary'
                      data-size='sm'>
                      <MapIcon className='size-4' aria-hidden='true' />
                      {__('Xem trên bản đồ dòng họ', 'laca')}
                    </Link>
                  </div>
                )}
              </div>
              <dl className='grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[110px_minmax(0,1fr)]'>
                {burialPlace && (
                  <>
                    <dt className='text-ink-muted'>
                      {__('Nghĩa trang', 'laca')}
                    </dt>
                    <dd className='m-0 font-medium text-ink'>{burialPlace}</dd>
                  </>
                )}
                {person.grave_area && (
                  <>
                    <dt className='text-ink-muted'>{__('Khu mộ', 'laca')}</dt>
                    <dd className='m-0 font-medium text-ink'>
                      {person.grave_area}
                    </dd>
                  </>
                )}
                {person.grave_row && (
                  <>
                    <dt className='text-ink-muted'>{__('Hàng mộ', 'laca')}</dt>
                    <dd className='m-0 font-medium text-ink'>
                      {person.grave_row}
                    </dd>
                  </>
                )}
                {person.grave_number && (
                  <>
                    <dt className='text-ink-muted'>{__('Số mộ', 'laca')}</dt>
                    <dd className='m-0 font-medium text-ink'>
                      {person.grave_number}
                    </dd>
                  </>
                )}
                {hasGraveCoords && (
                  <>
                    <dt className='text-ink-muted'>{__('Tọa độ', 'laca')}</dt>
                    <dd className='m-0 font-mono text-xs text-ink-muted'>
                      {person.grave_lat}, {person.grave_lng}
                    </dd>
                  </>
                )}
              </dl>
              {(person.grave_photo_url ||
                (person.grave_photo_count ?? 0) > 0) && (
                <GravePhotoGallery
                  personId={person.id}
                  personName={person.full_name}
                  coverUrl={person.grave_photo_url}
                  photoCount={person.grave_photo_count}
                />
              )}
            </m.section>
          )}

          <MemberPrivateInfo isAdmin={isAdmin} fullPerson={fullPerson} />
        </div>
      </div>

      {/* 3.5. Nguồn tư liệu gốc (GP-11 A) */}
      <m.section variants={itemVariants}>
        <PersonSourcesSection personId={person.id} canEdit={canEdit} />
      </m.section>

      {/* 3.6. Album ảnh liên quan (GP-11 R4) */}
      {relatedAlbums.length > 0 && (
        <m.section data-testid='member-related-albums' variants={itemVariants}>
          <div className='mb-3 flex items-center justify-between gap-2'>
            <h2 className='flex items-center gap-2 font-display text-base font-bold text-ink sm:text-lg'>
              <Images className='size-5 text-primary' aria-hidden='true' />
              {__('Album liên quan', 'laca')}
            </h2>
            <Link
              href={`/dashboard/gallery?member=${encodeURIComponent(
                person.id
              )}`}
              className='text-sm font-semibold text-primary hover:underline'>
              {__('Xem trong thư viện', 'laca')}
            </Link>
          </div>
          <GalleryAlbumGridAndViewer
            albums={relatedAlbums}
            isAdmin={isAdmin}
            onAlbumDeleted={(albumId) =>
              setRelatedAlbums((prev) => prev.filter((a) => a.id !== albumId))
            }
            onAlbumUpdated={(fresh) =>
              setRelatedAlbums((prev) =>
                prev.map((a) => (a.id === fresh.id ? fresh : a))
              )
            }
          />
        </m.section>
      )}

      {/* 4. Quản lý quan hệ chi tiết (giữ nguyên anchor #relationships và chức năng thêm/xoá quan hệ) */}
      <m.section id='relationships' variants={itemVariants}>
        <h2 className='mb-3 flex items-center gap-2 font-display text-base font-bold text-ink sm:text-lg'>
          <Users className='size-5 text-primary' aria-hidden='true' />
          {t('detailManageRelationships')}
        </h2>
        <div className='vui-card p-4 sm:p-6'>
          <RelationshipManager
            person={person}
            isAdmin={isAdmin}
            canEdit={canEdit}
            onStatsLoaded={handleStatsLoaded}
          />
        </div>
      </m.section>

      {isAdmin && (
        <m.section variants={itemVariants}>
          <PersonAuditHistory personId={person.id} />
        </m.section>
      )}

      {!inModal && standaloneQuickTab && (
        <QuickEditModal
          personOverride={person}
          initialTabOverride={standaloneQuickTab}
          canGlobalEdit={isAdmin}
          onCloseOverride={() => setStandaloneQuickTab(null)}
          onUndoToastOverride={(message, undo) =>
            setLocalUndoToast({ message, undo })
          }
        />
      )}

      {!inModal && localUndoToast && (
        <div
          role='status'
          aria-live='polite'
          data-testid='detail-undo-toast'
          className='fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-70 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line-strong bg-raised px-4 py-3 text-sm text-ink shadow-xl md:inset-x-auto md:bottom-6 md:left-6 md:mx-0 md:w-96'>
          <span className='min-w-0 flex-1 font-medium'>
            {localUndoToast.message}
          </span>
          {localUndoToast.undo && (
            <button
              type='button'
              disabled={localUndoBusy}
              onClick={() => void handleLocalUndo()}
              className='vui-btn shrink-0'
              data-variant='primary'
              data-size='sm'>
              <RotateCcw className='size-3.5' aria-hidden='true' />
              <span>
                {localUndoBusy
                  ? __('Đang hoàn tác…', 'laca')
                  : __('Hoàn tác', 'laca')}
              </span>
            </button>
          )}
          <button
            type='button'
            onClick={() => setLocalUndoToast(null)}
            aria-label={__('Đóng thông báo', 'laca')}
            className='vui-btn shrink-0'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>
      )}
      {avatarLightboxOpen && resolvedAvatarUrl && (
        <PhotoLightbox
          photos={[
            {
              id: person.id,
              url: resolvedAvatarUrl,
              alt: fullPerson.full_name
            }
          ]}
          title={fullPerson.full_name}
          onClose={() => {
            setAvatarLightboxOpen(false)
            requestAnimationFrame(() => avatarBtnRef.current?.focus())
          }}
        />
      )}
    </m.div>
  )
}
