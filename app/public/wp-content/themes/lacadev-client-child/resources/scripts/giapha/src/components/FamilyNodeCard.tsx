'use client'

import { memo, useSyncExternalStore } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'

interface FamilyNodeCardProps {
  person: Person
  role?: string // e.g., "Chồng", "Vợ"
  badgeLabel?: string | null
  note?: string | null
  onClickCard?: () => void
  onClickName?: (e: React.MouseEvent) => void
  isRingVisible?: boolean
  ringPlacement?: 'seam' | 'corner'
  level: number
}

function PersonAvatar({ person }: { person: Person }) {
  return (
    <div className='relative z-10 mb-1.5 sm:mb-2'>
      <PersonAvatarCircle
        person={person}
        size='md'
        showLotus
        className='ring-2 ring-raised'
      />
    </div>
  )
}

function PersonName({
  person,
  showAvatar,
  onClickName
}: {
  person: Person
  showAvatar: boolean
  onClickName?: (e: React.MouseEvent) => void
}) {
  const nameText = showAvatar
    ? person.full_name
    : person.full_name.split(' ').map((word, i) => (
        <span key={`${word}-${i}`} className='block'>
          {word}
        </span>
      ))

  if (onClickName) {
    return (
      <button
        type='button'
        className='cursor-pointer text-center text-sm leading-tight font-medium text-ink transition-colors group-hover:text-primary hover:underline'
        title={person.full_name}
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault()
          onClickName(e)
        }}>
        {nameText}
      </button>
    )
  }

  return (
    <div
      className='cursor-pointer text-center text-sm leading-tight font-medium text-ink transition-colors group-hover:text-primary'
      title={person.full_name}>
      {nameText}
    </div>
  )
}

function CornerBadge({
  symbol,
  placement = 'seam'
}: {
  symbol: string
  placement?: 'seam' | 'corner'
}) {
  const posClass =
    placement === 'corner'
      ? 'top-1.5 right-1.5 size-5 text-xs'
      : 'top-[15%] -left-2.5 size-5 text-sm sm:-left-3.5 sm:size-6'
  return (
    <div
      className={`absolute z-100 flex items-center justify-center rounded-full border border-line bg-raised font-medium text-ink-muted ${posClass}`}>
      <span className='leading-none'>{symbol}</span>
    </div>
  )
}

function FamilyNodeCard({
  person,
  badgeLabel,
  onClickCard,
  onClickName,
  isRingVisible = false,
  ringPlacement = 'seam'
}: FamilyNodeCardProps) {
  const { showAvatar, kinshipStore, hoverCard, activatePerson } =
    useMemberListView()
  const { t } = useI18n()

  // Mỗi thẻ chỉ subscribe giá trị nguyên thuỷ của chính nó:
  // chọn B mới chỉ re-render đúng thẻ B cũ và thẻ B mới (0 re-render cho các thẻ khác).
  const kinshipRole = useSyncExternalStore(
    kinshipStore.subscribe,
    () => kinshipStore.getCardRole(person.id),
    () => 'idle' as const
  )
  const anchorName = useSyncExternalStore(
    kinshipStore.subscribe,
    () => (kinshipStore.isActive() ? kinshipStore.getAnchorName() : ''),
    () => ''
  )
  const targetChip = useSyncExternalStore(
    kinshipStore.subscribe,
    () => kinshipStore.getTargetChip(person.id),
    () => null
  )

  const isDeceased = person.is_deceased
  const inKinshipMode = kinshipRole !== 'idle'
  const isAnchor = kinshipRole === 'anchor'
  const isTarget = kinshipRole === 'target'

  const kinshipRingClass = isAnchor
    ? 'ring-2 ring-primary'
    : isTarget
    ? 'ring-2 ring-accent'
    : ''

  const content = (
    <div
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      className={`group relative flex h-full flex-col items-center justify-start rounded-lg px-1 py-2 transition-colors hover:bg-fill ${
        isDeceased ? 'opacity-80 grayscale-[0.4]' : ''
      } ${showAvatar ? 'w-20 sm:w-24 md:w-28' : 'px-3'} ${kinshipRingClass}`}>
      {onClickCard && (
        <button
          type='button'
          aria-label={person.full_name}
          className='absolute inset-0 z-20 rounded-lg'
          onClick={onClickCard}
        />
      )}
      {isRingVisible && <CornerBadge symbol='💍' placement={ringPlacement} />}

      {/* 1. Avatar */}
      {showAvatar && <PersonAvatar person={person} />}

      {/* 2. Anchor badge + Spouse order label + Name + Target kinship chip */}
      <div className='relative z-30 flex w-full flex-col items-center justify-center gap-0.5 px-0.5 sm:px-1'>
        {isAnchor && (
          <span
            {...EXPORT_IGNORE_PROPS}
            className='rounded bg-primary px-1.5 py-0.5 text-xs leading-none font-semibold text-on-primary'>
            {t('kinshipModeAnchorBadge')}
          </span>
        )}
        {badgeLabel && (
          <span className='max-w-full truncate text-center text-xs leading-tight font-medium text-ink-muted'>
            {badgeLabel}
          </span>
        )}
        <PersonName
          person={person}
          showAvatar={showAvatar}
          onClickName={onClickName}
        />
        {isTarget && targetChip && (
          <span
            {...EXPORT_IGNORE_PROPS}
            data-kinship-chip='true'
            title={targetChip}
            className='mt-0.5 max-w-full rounded bg-accent-soft px-1.5 py-0.5 text-center text-xs leading-tight font-medium break-words text-accent'>
            {targetChip}
          </span>
        )}
      </div>
    </div>
  )

  if (onClickCard || onClickName) {
    return content
  }

  return (
    <button
      type='button'
      onClick={() => activatePerson(person.id)}
      onPointerEnter={(e) =>
        hoverCard.handlePointerEnter(person.id, e.currentTarget, e.pointerType)
      }
      onPointerLeave={() => hoverCard.handlePointerLeave()}
      onFocus={(e) => hoverCard.handleFocus(person.id, e.currentTarget)}
      onBlur={(e) => hoverCard.handleBlur(e.relatedTarget as Node | null)}
      onKeyDown={(e) => hoverCard.handleAnchorKeyDown(e, person.id)}
      aria-pressed={inKinshipMode ? isTarget : undefined}
      aria-label={
        inKinshipMode && anchorName
          ? t('kinshipModeCardAria', {
              name: person.full_name,
              anchor: anchorName
            })
          : undefined
      }
      title={
        inKinshipMode && anchorName
          ? t('kinshipModeCardTitle', { name: anchorName })
          : undefined
      }
      className={`block w-fit rounded-lg ${
        inKinshipMode ? 'cursor-crosshair' : ''
      }`}>
      {content}
    </button>
  )
}

export default memo(FamilyNodeCard)
