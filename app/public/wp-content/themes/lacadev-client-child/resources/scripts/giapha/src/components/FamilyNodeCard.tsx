'use client'

import { __, sprintf } from '@wordpress/i18n'
import { MoreHorizontal } from 'lucide-react'
import { memo, useSyncExternalStore } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { supportsFineHover } from '@/hooks/useHoverCard'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { Person } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import { compactCardLifeLabel } from '@/utils/memberSearch'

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
  canEdit?: boolean
  defaultSpouseId?: string | null
}

function PersonAvatar({ person }: { person: Person }) {
  return (
    <div className='pointer-events-none relative z-25 mb-1.5 sm:mb-2'>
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
        className='cursor-pointer text-center text-[15px] leading-snug font-semibold break-words text-ink transition-colors group-hover:text-primary hover:underline'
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
      className='cursor-pointer text-center text-[15px] leading-snug font-semibold break-words text-ink transition-colors group-hover:text-primary'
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
  ringPlacement = 'seam',
  canEdit = false,
  defaultSpouseId = null
}: FamilyNodeCardProps) {
  const {
    showAvatar,
    kinshipStore,
    hoverCard,
    activatePerson,
    quickEditMode,
    openQuickActionMenu,
    highlightedPersonId
  } = useMemberListView()
  const { t } = useI18n()
  const { isGuest } = useUser()
  const { branches, canEditPerson } = useSnapshot()
  const effectiveCanEdit = canEdit || canEditPerson(person.id)
  const showQuickButton = quickEditMode && !isGuest
  const founderBranch = branches.find((b) => b.founder_person_id === person.id)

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
  const isHighlighted = highlightedPersonId === person.id
  const lifeLabel = compactCardLifeLabel(person)

  const ringClass = isHighlighted
    ? 'ring-4 ring-primary/60 bg-primary-soft/20'
    : isAnchor
    ? 'ring-2 ring-primary'
    : isTarget
    ? 'ring-2 ring-accent'
    : ''

  const quickBtnLabel = effectiveCanEdit
    ? __('Sửa', 'laca')
    : __('Đề xuất', 'laca')
  const quickBtnAria = effectiveCanEdit
    ? sprintf(
        /* translators: %s: họ tên thành viên */
        __('Sửa nhanh %s', 'laca'),
        person.full_name
      )
    : sprintf(
        /* translators: %s: họ tên thành viên */
        __('Đề xuất cho %s', 'laca'),
        person.full_name
      )

  const cardInner = (
    <div
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      className={`group relative flex h-full flex-col items-center justify-start rounded-lg px-2 py-2.5 transition-colors hover:bg-fill ${
        isDeceased ? 'opacity-85 grayscale-[0.3]' : ''
      } ${showAvatar ? 'w-36 sm:w-40' : 'min-w-28 px-3'} ${ringClass}`}>
      {onClickCard ? (
        <button
          type='button'
          aria-label={person.full_name}
          className='absolute inset-0 z-10 rounded-lg'
          onClick={onClickCard}
        />
      ) : !onClickName ? (
        <button
          type='button'
          onClick={(e) => {
            if (
              !inKinshipMode &&
              !supportsFineHover() &&
              hoverCard.getState().personId !== person.id
            ) {
              hoverCard.openForTouch(person.id, e.currentTarget)
              return
            }
            activatePerson(person.id)
          }}
          onPointerEnter={(e) =>
            hoverCard.handlePointerEnter(
              person.id,
              e.currentTarget,
              e.pointerType
            )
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
              : person.full_name
          }
          title={
            inKinshipMode && anchorName
              ? t('kinshipModeCardTitle', { name: anchorName })
              : person.full_name
          }
          className={`absolute inset-0 z-10 rounded-lg ${
            inKinshipMode ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
        />
      ) : null}
      {isRingVisible && <CornerBadge symbol='💍' placement={ringPlacement} />}

      {/* 1. Avatar */}
      {showAvatar && <PersonAvatar person={person} />}

      {/* 2. Anchor badge + Generation + Spouse order label + Name + Life years + Target kinship chip */}
      <div className='pointer-events-none relative z-25 flex w-full flex-col items-center justify-center gap-0.5 px-0.5 sm:px-1'>
        <div className='flex flex-wrap items-center justify-center gap-1'>
          {isAnchor && (
            <span
              {...EXPORT_IGNORE_PROPS}
              className='rounded bg-primary px-1.5 py-0.5 text-xs leading-none font-semibold text-on-primary'>
              {t('kinshipModeAnchorBadge')}
            </span>
          )}
          {person.generation != null && (
            <span className='rounded bg-fill px-1.5 py-0.5 text-[11px] leading-none font-semibold text-primary'>
              {sprintf(
                /* translators: %d: số đời */
                __('Đời %d', 'laca'),
                person.generation
              )}
            </span>
          )}
          {badgeLabel && (
            <span className='max-w-full truncate text-center text-xs leading-tight font-medium text-ink-muted'>
              {badgeLabel}
            </span>
          )}
        </div>
        <div className={onClickName ? 'pointer-events-auto' : undefined}>
          <PersonName
            person={person}
            showAvatar={showAvatar}
            onClickName={onClickName}
          />
        </div>
        {lifeLabel && (
          <span className='mt-0.5 text-center text-xs font-medium text-ink-muted'>
            {lifeLabel}
          </span>
        )}
        {founderBranch && (
          <span
            data-testid={`branch-founder-badge-${person.id}`}
            title={founderBranch.name}
            className='mt-0.5 max-w-full truncate rounded-full bg-primary-soft px-1.5 py-0.5 text-[11px] leading-tight font-semibold text-primary'>
            {sprintf(
              /* translators: %s: branch name */
              __('Khởi chi: %s', 'laca'),
              founderBranch.name
            )}
          </span>
        )}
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

      {showQuickButton && (
        <button
          type='button'
          {...EXPORT_IGNORE_PROPS}
          data-testid={`quick-edit-btn-${person.id}`}
          aria-label={quickBtnAria}
          onClick={(e) => {
            e.stopPropagation()
            openQuickActionMenu(person, e.currentTarget, defaultSpouseId)
          }}
          className='vui-btn pointer-events-auto relative z-30 mt-2 min-h-11 w-full justify-center px-2 text-xs'
          data-variant='secondary'>
          <MoreHorizontal className='size-4' aria-hidden='true' />
          <span>{quickBtnLabel}</span>
        </button>
      )}
    </div>
  )

  return cardInner
}

export default memo(FamilyNodeCard)
