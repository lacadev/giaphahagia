'use client'

import {
  Briefcase,
  Calendar,
  ExternalLink,
  GitMerge,
  MapPin,
  Phone,
  Users
} from 'lucide-react'
import Image from 'next/image'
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

import DefaultAvatar from '@/components/DefaultAvatar'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import { useMemberListView } from '@/context/useMemberListView'
import { HOVER_CARD_POPUP_ID } from '@/hooks/useHoverCard'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Person } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import {
  computeHoverCardPosition,
  type HoverCardPosition
} from '@/utils/hoverCardPosition'
import { buildPersonQuickInfo } from '@/utils/personQuickInfo'
import { getAvatarBg } from '@/utils/styleHelpers'
import type { AdjacencyLists } from '@/utils/treeHelpers'

interface PersonQuickCardProps {
  personsMap: Map<string, Person>
  adj: AdjacencyLists
}

const DEFAULT_CARD_WIDTH = 280
const FALLBACK_CARD_HEIGHT = 260

export default function PersonQuickCard({
  personsMap,
  adj
}: PersonQuickCardProps) {
  const { hoverCard, startKinship, setMemberModalId } = useMemberListView()
  const { t } = useI18n()
  const avatarUrl = useAvatarUrl()

  const hoverState = useSyncExternalStore(
    hoverCard.subscribe,
    hoverCard.getState,
    hoverCard.getState
  )

  const popupRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<HoverCardPosition | null>(null)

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

  const quickInfo = useMemo(() => {
    if (!person) return null
    return buildPersonQuickInfo(person, adj, t)
  }, [person, adj, t])

  // Tính toạ độ position: fixed từ getBoundingClientRect() của thẻ (đã bao gồm scale).
  useLayoutEffect(() => {
    if (!person || !hoverState.anchorEl || !hoverState.anchorEl.isConnected) {
      setPos(null)
      return
    }
    const anchorRect = hoverState.anchorEl.getBoundingClientRect()
    const cardEl = popupRef.current
    const cardSize = {
      width: cardEl?.offsetWidth || DEFAULT_CARD_WIDTH,
      height: cardEl?.offsetHeight || FALLBACK_CARD_HEIGHT
    }
    const nextPos = computeHoverCardPosition(anchorRect, cardSize, {
      width: window.innerWidth,
      height: window.innerHeight
    })
    setPos(nextPos)
  }, [person, hoverState.anchorEl, quickInfo])

  // Đóng popup khi người dùng cuộn hoặc đổi kích thước cửa sổ
  useEffect(() => {
    if (!person) return
    const handleClose = () => hoverCard.closeNow()
    window.addEventListener('scroll', handleClose, {
      passive: true,
      capture: true
    })
    window.addEventListener('resize', handleClose, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleClose, { capture: true })
      window.removeEventListener('resize', handleClose)
    }
  }, [person, hoverCard])

  if (typeof document === 'undefined' || !person || !quickInfo) {
    return null
  }

  const resolvedAvatar = avatarUrl(person.avatar_url)

  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- non-modal dialog cần xử lý hover giữ mở và phím Esc/Tab cho bàn phím
    <div
      ref={setRef}
      id={HOVER_CARD_POPUP_ID}
      role='dialog'
      aria-modal='false'
      aria-label={quickInfo.fullName}
      {...EXPORT_IGNORE_PROPS}
      onPointerEnter={() => hoverCard.handleCardPointerEnter()}
      onPointerLeave={() => hoverCard.handleCardPointerLeave()}
      onBlur={(e) => hoverCard.handleCardBlur(e.relatedTarget as Node | null)}
      onKeyDown={(e) => hoverCard.handleCardKeyDown(e)}
      style={
        pos
          ? {
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              width: `${DEFAULT_CARD_WIDTH}px`
            }
          : {
              top: '-9999px',
              left: '-9999px',
              width: `${DEFAULT_CARD_WIDTH}px`
            }
      }
      className='vui-card fixed z-40 rounded-lg border border-line-strong bg-raised p-3.5 text-left text-ink shadow-lg'>
      {/* 1. Avatar + Họ tên + Nhãn */}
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
              className='h-full w-full object-cover'
            />
          ) : (
            <DefaultAvatar gender={person.gender} size={44} />
          )}
        </div>
        <div className='min-w-0 flex-1'>
          <p className='truncate font-display text-base leading-snug font-semibold text-ink'>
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
      </div>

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
            <p className='text-ink-muted'>
              <span className='font-medium text-ink'>
                {t('quickCardParents')}:{' '}
              </span>
              {quickInfo.parents.join(' – ')}
            </p>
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

      {/* 6. Hành động: Xưng hô & Chi tiết */}
      <div className='mt-3 flex items-center gap-2 border-t border-line pt-2.5'>
        <button
          type='button'
          onClick={() => {
            hoverCard.closeNow()
            startKinship(person.id)
          }}
          className='vui-btn flex-1 text-xs'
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
          className='vui-btn flex-1 text-xs'
          data-variant='secondary'>
          <ExternalLink className='size-3.5' aria-hidden='true' />
          {t('quickCardDetails')}
        </button>
      </div>
    </div>,
    document.body
  )
}
