'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  BookMarked,
  Briefcase,
  Calendar,
  ChevronRight,
  ExternalLink,
  Flame,
  GitMerge,
  Images,
  Link2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Users,
  X
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'
import { createPortal } from 'react-dom'

import config from '@/app/config'
import DefaultAvatar from '@/components/DefaultAvatar'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import { useMemberListView } from '@/context/useMemberListView'
import { HOVER_CARD_POPUP_ID } from '@/hooks/useHoverCard'
import { updatePerson } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person, Relationship } from '@/types'
import { formatTimeWithCanChi } from '@/utils/canChiHour'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import {
  computeHoverCardPosition,
  type HoverCardPosition
} from '@/utils/hoverCardPosition'
import { solarToLunar } from '@/utils/lunarCalendar'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { buildPersonQuickInfo } from '@/utils/personQuickInfo'
import {
  buildContributeHref,
  buildDeceasedTogglePayload,
  buildLineageBreadcrumbs,
  buildOptionalDeathDetailsPayload,
  captureDeceasedSnapshot,
  type DeceasedSnapshot
} from '@/utils/quickEditHelpers'
import { formatQuickCardAlbums } from '@/utils/quickCardAlbums'
import {
  buildDocumentViewerUrl,
  formatCompactSourceSummary
} from '@/utils/sourceFormat'
import { getAvatarBg } from '@/utils/styleHelpers'
import type { AdjacencyLists } from '@/utils/treeHelpers'

interface PersonQuickCardProps {
  personsMap: Map<string, Person>
  relationships?: Relationship[]
  adj: AdjacencyLists
  canEdit?: boolean
}

const DEFAULT_CARD_WIDTH = 312
const FALLBACK_CARD_HEIGHT = 320

export default function PersonQuickCard({
  personsMap,
  relationships = [],
  adj,
  canEdit = false
}: PersonQuickCardProps) {
  const {
    hoverCard,
    startKinship,
    setMemberModalId,
    openQuickActionMenu,
    openQuickEdit,
    showUndoToast,
    highlightPerson
  } = useMemberListView()
  const { refresh, canEditPerson, personSources, personAlbums } = useSnapshot()
  const { t } = useI18n()
  const avatarUrl = useAvatarUrl()
  const router = useRouter()

  const hoverState = useSyncExternalStore(
    hoverCard.subscribe,
    hoverCard.getState,
    hoverCard.getState
  )

  const popupRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<HoverCardPosition | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showDeathDetails, setShowDeathDetails] = useState(false)
  const [deathDateStr, setDeathDateStr] = useState('')
  const [deathTimeStr, setDeathTimeStr] = useState('')
  const [hasFocusInside, setHasFocusInside] = useState(false)
  const previousBeforeTickRef = useRef<DeceasedSnapshot | null>(null)

  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      popupRef.current = el
      hoverCard.setPopupElement(el)
    },
    [hoverCard]
  )

  const person = hoverState.personId
    ? personsMap.get(hoverState.personId) ?? null
    : null
  const effectiveCanEdit = person ? canEdit || canEditPerson(person.id) : false
  const sourceSummary = person ? personSources[person.id] ?? null : null
  const albumsView = useMemo(
    () =>
      person
        ? formatQuickCardAlbums(
            personAlbums[person.id],
            person.id,
            config.homeUrl
          )
        : null,
    [person, personAlbums]
  )

  // Reset inline death date editor when switching person or closing popup
  useEffect(() => {
    setShowDeathDetails(false)
    setDeathDateStr('')
    setDeathTimeStr('')
    setErrorMsg(null)
    setBusy(false)
    setHasFocusInside(false)
    previousBeforeTickRef.current = null
  }, [hoverState.personId])

  // Keep popup open whenever user is interacting inside it (R2)
  const isInteracting = showDeathDetails || busy || hasFocusInside
  useEffect(() => {
    if (!person) return
    if (isInteracting) {
      hoverCard.setLocked(true)
    } else if (!hoverState.openedByKeyboard) {
      // Unlock only if not touch-opened (touch keeps locked until outside tap or close button)
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
      ) {
        hoverCard.setLocked(false)
      }
    }
  }, [person, isInteracting, hoverCard, hoverState.openedByKeyboard])

  const quickInfo = useMemo(() => {
    if (!person) return null
    return buildPersonQuickInfo(person, adj, t)
  }, [person, adj, t])

  const breadcrumbs = useMemo(() => {
    if (!person || relationships.length === 0) return [] as Person[]
    return buildLineageBreadcrumbs(person.id, personsMap, relationships)
  }, [person, personsMap, relationships])

  // Tính toạ độ position: fixed từ getBoundingClientRect() của thẻ (đã bao gồm scale).
  // Tự tính lại khi kích thước popup thay đổi (vd mở rộng 2 ô ngày/giờ mất) để không tràn khỏi đáy.
  const recomputePosition = useCallback(() => {
    if (!person || !hoverState.anchorEl || !hoverState.anchorEl.isConnected) {
      setPos(null)
      return
    }
    const anchorRect = hoverState.anchorEl.getBoundingClientRect()
    const cardEl = popupRef.current
    const cardWidth = Math.min(
      DEFAULT_CARD_WIDTH,
      Math.max(260, window.innerWidth - 24)
    )
    const isMobile = window.innerWidth < 768
    const bottomMargin = isMobile ? 84 : 24
    const cardSize = {
      width: cardEl?.offsetWidth || cardWidth,
      height: cardEl?.offsetHeight || FALLBACK_CARD_HEIGHT
    }
    const nextPos = computeHoverCardPosition(
      anchorRect,
      cardSize,
      {
        width: window.innerWidth,
        height: window.innerHeight
      },
      { margin: 12, bottomMargin }
    )
    setPos(nextPos)
  }, [person, hoverState.anchorEl])

  useLayoutEffect(() => {
    recomputePosition()
  }, [recomputePosition, quickInfo, showDeathDetails, errorMsg])

  useEffect(() => {
    const el = popupRef.current
    if (!person || !el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => recomputePosition())
    ro.observe(el)
    return () => ro.disconnect()
  }, [person, recomputePosition])

  // Đóng popup khi cuộn/đổi kích thước (chỉ khi không đang nhập liệu bên trong)
  // và khi bấm/chạm ra ngoài popup
  useEffect(() => {
    if (!person) return
    const handleScrollClose = (e: Event) => {
      if (hoverCard.isLocked()) return
      if (
        popupRef.current &&
        e.target instanceof Node &&
        popupRef.current.contains(e.target)
      ) {
        return
      }
      hoverCard.closeNow()
    }
    const handlePointerDownOutside = (e: PointerEvent) => {
      if (busy) return
      const target = e.target as Node | null
      if (!target) return
      if (popupRef.current?.contains(target)) return
      if (hoverState.anchorEl?.contains(target)) return
      hoverCard.closeNow()
    }
    window.addEventListener('scroll', handleScrollClose, {
      passive: true,
      capture: true
    })
    document.addEventListener('pointerdown', handlePointerDownOutside, true)
    return () => {
      window.removeEventListener('scroll', handleScrollClose, { capture: true })
      document.removeEventListener(
        'pointerdown',
        handlePointerDownOutside,
        true
      )
    }
  }, [person, hoverCard, hoverState.anchorEl, busy])

  if (typeof document === 'undefined' || !person || !quickInfo) {
    return null
  }

  const resolvedAvatar = avatarUrl(person.avatar_url)
  const cardWidth =
    typeof window !== 'undefined'
      ? Math.min(DEFAULT_CARD_WIDTH, Math.max(260, window.innerWidth - 24))
      : DEFAULT_CARD_WIDTH

  const lunarPreview = (() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deathDateStr.trim())
    if (!match) return null
    return solarToLunar(Number(match[1]), Number(match[2]), Number(match[3]))
  })()
  const canChiTime = formatTimeWithCanChi(deathTimeStr)

  const handleToggleDeceased = async (nextDeceased: boolean) => {
    if (busy) return
    setBusy(true)
    setErrorMsg(null)
    hoverCard.setLocked(true)

    const previous = captureDeceasedSnapshot(person)
    try {
      await updatePerson(person.id, buildDeceasedTogglePayload(nextDeceased))
      memberSearchCache.clear()
      await refresh()
      highlightPerson(person.id)

      if (nextDeceased) {
        previousBeforeTickRef.current = previous
        setShowDeathDetails(true)
        setDeathDateStr('')
        setDeathTimeStr(person.death_time || '')
        showUndoToast(
          sprintf(
            /* translators: %s: họ tên thành viên */
            __('Đã đánh dấu "%s" đã mất.', 'laca'),
            person.full_name
          ),
          {
            type: 'restore_deceased',
            personId: person.id,
            fullName: person.full_name,
            previous
          }
        )
      } else {
        previousBeforeTickRef.current = null
        setShowDeathDetails(false)
        showUndoToast(
          sprintf(
            /* translators: %s: họ tên thành viên */
            __('Đã đánh dấu "%s" còn sống.', 'laca'),
            person.full_name
          ),
          {
            type: 'restore_deceased',
            personId: person.id,
            fullName: person.full_name,
            previous
          }
        )
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật trạng thái.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSaveDeathDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!deathDateStr.trim() && !deathTimeStr.trim()) {
      setShowDeathDetails(false)
      return
    }
    setBusy(true)
    setErrorMsg(null)
    const previous =
      previousBeforeTickRef.current ?? captureDeceasedSnapshot(person)
    try {
      const payload = buildOptionalDeathDetailsPayload(
        deathDateStr,
        deathTimeStr
      )
      await updatePerson(person.id, payload)
      memberSearchCache.clear()
      await refresh()
      highlightPerson(person.id)
      setShowDeathDetails(false)
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên */
          __('Đã lưu ngày mất cho "%s".', 'laca'),
          person.full_name
        ),
        {
          type: 'restore_deceased',
          personId: person.id,
          fullName: person.full_name,
          previous
        }
      )
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : __('Không thể lưu ngày mất. Vui lòng kiểm tra lại.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- non-modal dialog cần xử lý hover giữ mở và phím Esc/Tab cho bàn phím
    <div
      ref={setRef}
      id={HOVER_CARD_POPUP_ID}
      role='dialog'
      aria-modal='false'
      aria-label={quickInfo.fullName}
      data-testid='person-quick-card'
      {...EXPORT_IGNORE_PROPS}
      onPointerEnter={() => hoverCard.handleCardPointerEnter()}
      onPointerLeave={() => {
        if (!isInteracting) hoverCard.handleCardPointerLeave()
      }}
      onFocusCapture={() => setHasFocusInside(true)}
      onBlur={(e) => {
        const nextTarget = e.relatedTarget as Node | null
        if (!nextTarget || !popupRef.current?.contains(nextTarget)) {
          setHasFocusInside(false)
          if (!showDeathDetails && !busy) {
            hoverCard.handleCardBlur(nextTarget)
          }
        }
      }}
      onKeyDown={(e) => hoverCard.handleCardKeyDown(e)}
      style={
        pos
          ? {
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              width: `${cardWidth}px`
            }
          : {
              top: '-9999px',
              left: '-9999px',
              width: `${cardWidth}px`
            }
      }
      className='vui-card fixed z-40 flex max-h-[min(78vh,calc(100vh-96px))] flex-col overflow-hidden rounded-xl border border-line-strong bg-raised p-3.5 text-left text-ink shadow-xl'>
      <div className='min-h-0 flex-1 overflow-y-auto pr-0.5'>
        {/* 1. Avatar + Họ tên + Nhãn + Nút đóng */}
        <div className='flex items-start gap-2.5'>
          <div
            className={`flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-canvas ring-2 ring-raised ${getAvatarBg(
              person.gender
            )}`}>
            {resolvedAvatar ? (
              <Image
                unoptimized
                src={resolvedAvatar}
                alt=''
                width={44}
                height={44}
                className='gp-av-img h-full w-full object-cover'
              />
            ) : (
              <DefaultAvatar gender={person.gender} size={44} />
            )}
          </div>
          <div className='min-w-0 flex-1'>
            <p className='font-display text-base leading-snug font-semibold break-words text-ink'>
              {quickInfo.fullName}
            </p>
            {quickInfo.otherNames && (
              <p className='truncate text-xs text-ink-muted'>
                {quickInfo.otherNames}
              </p>
            )}
            <div className='mt-1 flex flex-wrap items-center gap-1'>
              {quickInfo.generationLabel && (
                <span className='vui-tag'>{quickInfo.generationLabel}</span>
              )}
              {quickInfo.birthOrderLabel && (
                <span className='vui-tag'>{quickInfo.birthOrderLabel}</span>
              )}
              {quickInfo.inLawLabel && (
                <span
                  className='vui-tag'
                  data-tone={
                    person.gender === 'male'
                      ? 'info'
                      : person.gender === 'female'
                      ? 'highlight'
                      : undefined
                  }>
                  {quickInfo.inLawLabel}
                </span>
              )}
              {quickInfo.isDeceased && (
                <span className='vui-tag'>{t('deceased')}</span>
              )}
            </div>
          </div>
          <button
            type='button'
            onClick={() => hoverCard.closeNow()}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn -mt-1 -mr-1 shrink-0'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>

        {/* 1.5. Đường dẫn dòng dõi (GP-10 E.6) */}
        {breadcrumbs.length > 1 && (
          <nav
            aria-label={__('Dòng dõi trực hệ', 'laca')}
            className='mt-2 flex flex-wrap items-center gap-0.5 border-t border-line pt-2 text-xs text-ink-muted'>
            {breadcrumbs.map((crumb, idx) => (
              <span key={crumb.id} className='inline-flex items-center gap-0.5'>
                {idx > 0 && (
                  <ChevronRight
                    className='size-3 shrink-0 opacity-60'
                    aria-hidden='true'
                  />
                )}
                {idx === breadcrumbs.length - 1 ? (
                  <span className='font-semibold text-ink'>
                    {crumb.full_name}
                  </span>
                ) : (
                  <button
                    type='button'
                    onClick={() => {
                      hoverCard.closeNow()
                      setMemberModalId(crumb.id)
                    }}
                    className='text-left text-ink-muted underline-offset-2 hover:text-primary hover:underline'>
                    {crumb.full_name}
                  </button>
                )}
              </span>
            ))}
          </nav>
        )}

        {/* 2. Ngày sinh – mất & giỗ âm */}
        {(quickInfo.birthDeathLabel || quickInfo.lunarDeathLabel) && (
          <div className='mt-2.5 space-y-0.5 border-t border-line pt-2 text-xs text-ink-muted'>
            {quickInfo.birthDeathLabel && (
              <p className='flex items-center gap-1.5'>
                <Calendar className='size-3.5 shrink-0' aria-hidden='true' />
                <span>{quickInfo.birthDeathLabel}</span>
              </p>
            )}
            {quickInfo.lunarDeathLabel && (
              <p className='pl-5 text-ink-muted'>{quickInfo.lunarDeathLabel}</p>
            )}
          </div>
        )}

        {/* 3. Quan hệ gia đình (O(1) từ adjacency) */}
        {(quickInfo.parents.length > 0 ||
          quickInfo.spouses.length > 0 ||
          quickInfo.childrenCount > 0) && (
          <div className='mt-2 space-y-1 border-t border-line pt-2 text-xs'>
            {quickInfo.parents.length > 0 && (
              <div className='flex flex-wrap items-center gap-1.5 text-ink-muted'>
                <span className='font-medium text-ink'>
                  {t('quickCardParents')}:{' '}
                </span>
                <span>{quickInfo.parents.join(' – ')}</span>
                {quickInfo.parents.length === 1 && (
                  <span
                    data-testid='quick-card-unknown-parent'
                    className='inline-flex items-center gap-1 rounded border border-dashed border-line-strong bg-fill/60 px-1.5 py-0.5 text-[11px] text-ink-muted'>
                    <span>
                      {quickInfo.singleParentGender === 'male'
                        ? __('Mẹ: chưa rõ', 'laca')
                        : quickInfo.singleParentGender === 'female'
                        ? __('Cha: chưa rõ', 'laca')
                        : __('Cha/mẹ còn lại: chưa rõ', 'laca')}
                    </span>
                    {effectiveCanEdit ? (
                      <button
                        type='button'
                        onClick={() => {
                          hoverCard.closeNow()
                          openQuickEdit(person, 'relations')
                        }}
                        className='font-semibold text-primary hover:underline'>
                        {__('Bổ sung', 'laca')}
                      </button>
                    ) : (
                      <Link
                        href={`/dashboard/dong-gop?edit=${encodeURIComponent(
                          person.id
                        )}&field=missing_second_parent`}
                        onClick={() => hoverCard.closeNow()}
                        className='font-semibold text-primary hover:underline'>
                        {__('Đề xuất bổ sung', 'laca')}
                      </Link>
                    )}
                  </span>
                )}
              </div>
            )}
            {quickInfo.spouses.length > 0 && (
              <p className='text-ink-muted'>
                <span className='font-medium text-ink'>
                  {t('quickCardSpouses')}:{' '}
                </span>
                {quickInfo.spouses
                  .map((s) => (s.label ? `${s.name} (${s.label})` : s.name))
                  .join(', ')}
              </p>
            )}
            {quickInfo.childrenCount > 0 && (
              <p className='flex items-center gap-1 text-ink-muted'>
                <Users className='size-3.5 shrink-0' aria-hidden='true' />
                <span>
                  {t('quickCardChildrenCount', {
                    count: quickInfo.childrenCount
                  })}
                </span>
              </p>
            )}
          </div>
        )}

        {/* 4. Ghi chú ngắn (tối đa 2 dòng) */}
        {quickInfo.note && (
          <p className='mt-2 line-clamp-2 border-t border-line pt-2 text-xs text-ink-muted'>
            {quickInfo.note}
          </p>
        )}

        {/* 5. Thông tin riêng tư (chỉ hiện khi snapshot có — admin) */}
        {quickInfo.privateInfo && (
          <div className='mt-2 space-y-0.5 border-t border-line pt-2 text-xs text-ink-muted'>
            {quickInfo.privateInfo.phoneNumber && (
              <p className='flex items-center gap-1.5 truncate'>
                <Phone className='size-3.5 shrink-0' aria-hidden='true' />
                <span className='truncate'>
                  {quickInfo.privateInfo.phoneNumber}
                </span>
              </p>
            )}
            {quickInfo.privateInfo.occupation && (
              <p className='flex items-center gap-1.5 truncate'>
                <Briefcase className='size-3.5 shrink-0' aria-hidden='true' />
                <span className='truncate'>
                  {quickInfo.privateInfo.occupation}
                </span>
              </p>
            )}
            {quickInfo.privateInfo.currentResidence && (
              <p className='flex items-center gap-1.5 truncate'>
                <MapPin className='size-3.5 shrink-0' aria-hidden='true' />
                <span className='truncate'>
                  {quickInfo.privateInfo.currentResidence}
                </span>
              </p>
            )}
          </div>
        )}

        {/* 5.2. Nguồn tư liệu gốc tóm tắt (GP-11 A) */}
        {sourceSummary && (
          <div className='mt-2 border-t border-line pt-2 text-xs'>
            <Link
              href={buildDocumentViewerUrl(
                sourceSummary.document_id,
                sourceSummary.page_label
              )}
              onClick={() => hoverCard.closeNow()}
              data-testid='quick-card-source-link'
              className='flex items-center gap-1.5 font-medium text-primary hover:underline'>
              <BookMarked className='size-3.5 shrink-0' aria-hidden='true' />
              <span className='truncate'>
                {formatCompactSourceSummary(sourceSummary)}
              </span>
            </Link>
          </div>
        )}

        {/* 5.3. Album ảnh gắn với thành viên (GP-11 R4) */}
        {albumsView?.hasAlbums && (
          <div
            data-testid='quick-card-albums'
            className='mt-2 border-t border-line pt-2'>
            <div className='mb-1.5 flex items-center justify-between gap-2 text-xs'>
              <span className='flex items-center gap-1 font-semibold text-ink'>
                <Images className='size-3.5 text-primary' aria-hidden='true' />
                <span>{__('Album ảnh', 'laca')}</span>
              </span>
              {albumsView.extraCount > 0 && (
                <a
                  href={albumsView.moreHref}
                  onClick={() => hoverCard.closeNow()}
                  data-testid='quick-card-albums-more'
                  className='font-semibold text-primary hover:underline'>
                  {sprintf(
                    /* translators: %d: số album còn lại */
                    __('+%d album', 'laca'),
                    albumsView.extraCount
                  )}
                </a>
              )}
            </div>
            <div className='grid grid-cols-3 gap-1.5'>
              {albumsView.items.map((alb) => (
                <a
                  key={alb.id}
                  href={alb.href}
                  onClick={() => hoverCard.closeNow()}
                  data-testid={`quick-card-album-${alb.id}`}
                  title={alb.year ? `${alb.title} (${alb.year})` : alb.title}
                  className='group flex flex-col overflow-hidden rounded-lg border border-line bg-canvas transition-colors hover:border-primary'>
                  <div className='h-[72px] w-full shrink-0 overflow-hidden bg-fill'>
                    {alb.coverThumbUrl ? (
                      <img
                        src={alb.coverThumbUrl}
                        alt={alb.title}
                        width={72}
                        height={72}
                        loading='lazy'
                        decoding='async'
                        className='h-[72px] w-full object-cover transition-transform duration-150 group-hover:scale-105'
                      />
                    ) : (
                      <div className='flex h-[72px] w-full items-center justify-center text-ink-muted'>
                        <Images className='size-5' aria-hidden='true' />
                      </div>
                    )}
                  </div>
                  <div className='px-1.5 py-1'>
                    <p className='line-clamp-1 text-[11px] leading-tight font-medium text-ink group-hover:text-primary'>
                      {alb.title}
                    </p>
                    {alb.year && (
                      <p className='text-[10px] leading-tight text-ink-muted'>
                        {alb.year}
                      </p>
                    )}
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* 5.5. Tick nhanh "Đã mất" ngay trong popup xem nhanh (GP-10 R2) */}
        {effectiveCanEdit && (
          <div className='mt-2.5 border-t border-line pt-2'>
            <label
              htmlFor='gp-quick-card-deceased'
              className='flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg bg-fill/70 px-3 py-2 text-sm font-medium text-ink select-none hover:bg-fill'>
              <span className='flex items-center gap-2'>
                <Flame
                  className='size-4 shrink-0 text-amber-700'
                  aria-hidden='true'
                />
                <span>{__('Đã mất', 'laca')}</span>
              </span>
              <input
                id='gp-quick-card-deceased'
                data-testid='quick-card-deceased-toggle'
                type='checkbox'
                disabled={busy}
                checked={Boolean(person.is_deceased)}
                onChange={(e) => void handleToggleDeceased(e.target.checked)}
                className='vui-checkbox size-5'
              />
            </label>

            {showDeathDetails && person.is_deceased && (
              <form
                onSubmit={(e) => void handleSaveDeathDetails(e)}
                data-testid='quick-card-death-details'
                className='mt-2 space-y-2 rounded-lg border border-line bg-canvas p-2.5'>
                <div>
                  <label
                    htmlFor='gp-qc-death-date'
                    className='mb-1 block text-xs font-medium text-ink-muted'>
                    {__('Ngày mất (dương lịch)', 'laca')}
                  </label>
                  <input
                    id='gp-qc-death-date'
                    type='date'
                    value={deathDateStr}
                    onChange={(e) => setDeathDateStr(e.target.value)}
                    className='vui-input min-h-10 w-full text-sm'
                  />
                  {lunarPreview && (
                    <p className='mt-1 text-xs text-ink-muted'>
                      {sprintf(
                        /* translators: 1: ngày âm, 2: tháng âm, 3: năm âm */
                        __('Âm lịch: %1$d/%2$d/%3$d', 'laca'),
                        lunarPreview.day,
                        lunarPreview.month,
                        lunarPreview.year
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor='gp-qc-death-time'
                    className='mb-1 block text-xs font-medium text-ink-muted'>
                    {__('Giờ mất (tuỳ chọn)', 'laca')}
                  </label>
                  <div className='flex items-center gap-2'>
                    <input
                      id='gp-qc-death-time'
                      type='time'
                      value={deathTimeStr}
                      onChange={(e) => setDeathTimeStr(e.target.value)}
                      className='vui-input min-h-10 flex-1 text-sm'
                    />
                    {canChiTime && (
                      <span className='gp-badge gp-badge--gen shrink-0'>
                        {canChiTime}
                      </span>
                    )}
                  </div>
                </div>

                <div className='flex items-center justify-end gap-2 pt-1'>
                  <button
                    type='button'
                    disabled={busy}
                    onClick={() => setShowDeathDetails(false)}
                    className='vui-btn min-h-9 text-xs'
                    data-variant='secondary'>
                    {__('Bỏ qua', 'laca')}
                  </button>
                  <button
                    type='submit'
                    disabled={busy}
                    className='vui-btn min-h-9 text-xs'
                    data-variant='primary'>
                    {busy ? __('Đang lưu…', 'laca') : __('Lưu', 'laca')}
                  </button>
                </div>
              </form>
            )}

            {errorMsg && (
              <p
                role='alert'
                className='mt-1.5 rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger'>
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 6. Hành động: Xưng hô, Chi tiết, Sửa nhanh / Đề xuất & Báo đã mất (luôn ghim thấy ở đáy popup) */}
      <div className='mt-2.5 shrink-0 space-y-2 border-t border-line bg-raised pt-2.5'>
        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={() => {
              hoverCard.closeNow()
              startKinship(person.id)
            }}
            className='vui-btn min-h-10 flex-1 text-xs'
            data-variant='primary'>
            <GitMerge className='size-3.5' aria-hidden='true' />
            {t('kinshipShort')}
          </button>
          <button
            type='button'
            onClick={() => {
              hoverCard.closeNow()
              setMemberModalId(person.id)
            }}
            className='vui-btn min-h-10 flex-1 text-xs'
            data-variant='secondary'>
            <ExternalLink className='size-3.5' aria-hidden='true' />
            {t('quickCardDetails')}
          </button>
        </div>

        {effectiveCanEdit ? (
          <div className='flex items-center gap-1.5'>
            <button
              type='button'
              data-testid='quick-card-edit-info-btn'
              onClick={() => {
                hoverCard.closeNow()
                openQuickEdit(person, 'info')
              }}
              className='vui-btn min-h-11 flex-1 justify-center px-2 text-xs'
              data-variant='secondary'>
              <Pencil className='size-3.5' aria-hidden='true' />
              <span>{__('Sửa nhanh', 'laca')}</span>
            </button>
            <button
              type='button'
              data-testid='quick-card-edit-relations-btn'
              onClick={() => {
                hoverCard.closeNow()
                openQuickEdit(person, 'relations')
              }}
              className='vui-btn min-h-11 flex-1 justify-center px-2 text-xs'
              data-variant='secondary'>
              <Link2 className='size-3.5' aria-hidden='true' />
              <span>{__('Quan hệ', 'laca')}</span>
            </button>
            <button
              type='button'
              data-testid='quick-card-edit-menu-btn'
              aria-label={__('Thao tác khác', 'laca')}
              title={__('Thao tác khác', 'laca')}
              onClick={() => {
                const anchor = hoverState.anchorEl
                hoverCard.closeNow()
                openQuickActionMenu(person, anchor)
              }}
              className='vui-btn min-h-11 min-w-11 shrink-0 justify-center px-2 text-xs'
              data-variant='secondary'
              data-icon>
              <MoreHorizontal className='size-4' aria-hidden='true' />
            </button>
          </div>
        ) : (
          <div className='flex items-center gap-2'>
            {!person.is_deceased && (
              <button
                type='button'
                data-testid='quick-card-report-deceased'
                onClick={() => {
                  hoverCard.closeNow()
                  router.push(
                    buildContributeHref({ editId: person.id, deceased: true })
                  )
                }}
                className='vui-btn min-h-11 flex-1 text-xs'
                data-variant='secondary'>
                <Flame className='size-3.5 text-amber-700' aria-hidden='true' />
                <span>{__('Báo đã mất', 'laca')}</span>
              </button>
            )}
            <button
              type='button'
              data-testid='quick-card-propose-btn'
              onClick={() => {
                const anchor = hoverState.anchorEl
                hoverCard.closeNow()
                openQuickActionMenu(person, anchor)
              }}
              className='vui-btn min-h-11 flex-1 justify-center text-xs'
              data-variant='secondary'>
              <MoreHorizontal className='size-4' aria-hidden='true' />
              <span>{__('Đề xuất', 'laca')}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
