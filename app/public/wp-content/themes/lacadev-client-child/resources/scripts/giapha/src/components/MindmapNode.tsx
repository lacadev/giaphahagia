'use client'

import { __, sprintf } from '@wordpress/i18n'
import { AnimatePresence, m } from 'framer-motion'
import {
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  UserPlus
} from 'lucide-react'
import { memo, useMemo, useState, useSyncExternalStore } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { supportsFineHover } from '@/hooks/useHoverCard'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { Person, Relationship } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import { compactCardLifeLabel } from '@/utils/memberSearch'
import { isDivorcedOrFormer, spouseRoleLabel } from '@/utils/spouseLabel'
import {
  AdjacencyLists,
  childrenOffPath,
  extendPath,
  getFilteredTreeData,
  groupChildrenBySpouse,
  type SpouseData
} from '@/utils/treeHelpers'

export interface MindmapContextData {
  personsMap: Map<string, Person>
  relationships: Relationship[]
  adj: AdjacencyLists
  hideDaughtersInLaw: boolean
  hideSonsInLaw: boolean
  hideDaughters: boolean
  hideSons: boolean
  hideMales: boolean
  hideFemales: boolean
  showAvatar: boolean
  hideExpandButtons: boolean
  autoCollapseLevel: number
  expandSignal: { type: 'expand' | 'collapse'; ts: number } | null
  setMemberModalId: (id: string | null) => void
  canEdit: boolean
  forceExpandIds: ReadonlySet<string>
  focusTs: number
}

const NO_ANCESTORS: ReadonlySet<string> = new Set()

const getTreeData = (personId: string, ctx: MindmapContextData) => {
  return getFilteredTreeData(personId, ctx.personsMap, ctx.adj, {
    hideDaughtersInLaw: ctx.hideDaughtersInLaw,
    hideSonsInLaw: ctx.hideSonsInLaw,
    hideDaughters: ctx.hideDaughters,
    hideSons: ctx.hideSons,
    hideMales: ctx.hideMales,
    hideFemales: ctx.hideFemales
  })
}

function NodeAvatar({ person }: { person: Person }) {
  return (
    <div className='pointer-events-none relative z-25 shrink-0'>
      <PersonAvatarCircle
        person={person}
        size='sm'
        showLotus
        className='ring-2 ring-raised'
      />
    </div>
  )
}

function InLawBadge({ person }: { person: Person }) {
  const { t } = useI18n()
  if (!(person.is_deceased || person.is_in_law)) return null
  return (
    <div className='mt-1.5 flex shrink-0 flex-wrap items-center gap-1'>
      {person.is_in_law && (
        <span
          className='vui-tag'
          data-tone={
            person.gender === 'male'
              ? 'info'
              : person.gender === 'female'
              ? 'highlight'
              : undefined
          }>
          {person.gender === 'male'
            ? t('inLawMale')
            : person.gender === 'female'
            ? t('inLawFemale')
            : t('inLawOther')}
        </span>
      )}
    </div>
  )
}

function MobileSpouseRow({
  spouseData,
  spouseCount,
  orderIndex,
  hasDivorcedSpouse,
  ctx
}: {
  spouseData: SpouseData
  spouseCount: number
  orderIndex: number
  hasDivorcedSpouse: boolean
  ctx: MindmapContextData
}) {
  const { kinshipStore, hoverCard, activatePerson, highlightedPersonId } =
    useMemberListView()
  const { t } = useI18n()
  const person = spouseData.person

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

  const inKinshipMode = kinshipRole !== 'idle'
  const isAnchor = kinshipRole === 'anchor'
  const isTarget = kinshipRole === 'target'
  const isHighlighted = highlightedPersonId === person.id

  const divorced = isDivorcedOrFormer(spouseData.status)
  const roleLabel = spouseRoleLabel({
    note: spouseData.note,
    spouseGender: person.gender,
    spouseCount,
    orderIndex,
    status: spouseData.status,
    hasDivorcedSpouse
  })

  let ringClass = ''
  if (isHighlighted) ringClass = 'ring-2 ring-primary/60 bg-primary-soft/20'
  else if (isAnchor) ringClass = 'ring-2 ring-primary'
  else if (isTarget) ringClass = 'ring-2 ring-accent'

  return (
    <button
      type='button'
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      data-marriage-status={spouseData.status ?? 'active'}
      data-testid={`mindmap-mobile-spouse-${person.id}`}
      onClick={(e) => {
        e.stopPropagation()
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
      onPointerEnter={(e) => {
        e.stopPropagation()
        hoverCard.handlePointerEnter(person.id, e.currentTarget, e.pointerType)
      }}
      onPointerLeave={(e) => {
        e.stopPropagation()
        hoverCard.handlePointerLeave()
      }}
      onFocus={(e) => {
        e.stopPropagation()
        hoverCard.handleFocus(person.id, e.currentTarget)
      }}
      onBlur={(e) => hoverCard.handleBlur(e.relatedTarget as Node | null)}
      onKeyDown={(e) => hoverCard.handleAnchorKeyDown(e, person.id)}
      aria-pressed={inKinshipMode ? isTarget : undefined}
      aria-label={
        inKinshipMode && anchorName
          ? t('kinshipModeCardAria', {
              name: person.full_name,
              anchor: anchorName
            })
          : `${roleLabel}: ${person.full_name}`
      }
      className={`flex min-h-11 w-full items-center gap-2 rounded-lg bg-fill/75 px-2.5 py-1.5 text-left transition-colors hover:bg-fill ${
        divorced ? 'border border-dashed border-line-strong' : ''
      } ${
        person.is_deceased ? 'opacity-85 grayscale-[0.25]' : ''
      } ${ringClass}`}>
      {ctx.showAvatar && (
        <PersonAvatarCircle
          person={person}
          size='2xs'
          showLotus
          className='shrink-0 ring-1 ring-raised'
        />
      )}
      <div className='flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5'>
        <span className='shrink-0 rounded bg-raised px-1.5 py-0.5 text-[11px] leading-none font-medium text-ink-muted'>
          {roleLabel}
        </span>
        <span className='min-w-0 text-[15px] leading-snug font-medium break-words text-ink'>
          {person.full_name}
        </span>
        {isTarget && targetChip && (
          <span
            {...EXPORT_IGNORE_PROPS}
            data-kinship-chip='true'
            className='max-w-full truncate rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent'>
            {targetChip}
          </span>
        )}
      </div>
    </button>
  )
}

function NodeCard({
  person,
  ctx,
  spouses,
  hasChildren,
  childrenCount,
  isExpanded,
  onToggleExpand
}: {
  person: Person
  ctx: MindmapContextData
  spouses: SpouseData[]
  hasChildren: boolean
  childrenCount: number
  isExpanded: boolean
  onToggleExpand: () => void
}) {
  const { t } = useI18n()
  const { isGuest } = useUser()
  const { branches, canEditPerson } = useSnapshot()
  const effectiveCanEdit = ctx.canEdit || canEditPerson(person.id)
  const founderBranch = branches.find((b) => b.founder_person_id === person.id)
  const {
    kinshipStore,
    hoverCard,
    activatePerson,
    quickEditMode,
    openQuickActionMenu,
    openQuickAdd,
    highlightedPersonId
  } = useMemberListView()

  const showQuickControls = quickEditMode && !isGuest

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

  const inKinshipMode = kinshipRole !== 'idle'
  const isAnchor = kinshipRole === 'anchor'
  const isTarget = kinshipRole === 'target'
  const isHighlighted = highlightedPersonId === person.id
  const lifeLabel = compactCardLifeLabel(person)

  let ringClass = ''
  if (isHighlighted) ringClass = 'ring-4 ring-primary/60 bg-primary-soft/20'
  else if (isAnchor) ringClass = 'ring-2 ring-primary'
  else if (isTarget) ringClass = 'ring-2 ring-accent'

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

  const showMobileToggle = hasChildren && !ctx.hideExpandButtons

  return (
    <div className='flex w-full min-w-0 flex-col items-start gap-1.5 md:w-auto'>
      <div
        data-person-id={person.id}
        data-kinship-role={kinshipRole}
        className={`group/card relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-raised p-2.5 transition-colors hover:border-primary md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-2 md:rounded-lg md:p-3 ${
          person.is_deceased ? 'opacity-85 grayscale-[0.25]' : ''
        } ${ringClass}`}>
        <button
          type='button'
          aria-label={
            inKinshipMode && anchorName
              ? t('kinshipModeCardAria', {
                  name: person.full_name,
                  anchor: anchorName
                })
              : person.full_name
          }
          aria-pressed={inKinshipMode ? isTarget : undefined}
          title={
            inKinshipMode && anchorName
              ? t('kinshipModeCardTitle', { name: anchorName })
              : person.full_name
          }
          className={`absolute inset-0 z-0 ${
            inKinshipMode ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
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
        />

        {/* Hàng chính: pointer-events-none để vùng trống/tên/avatar bấm xuyên xuống lớp phủ z-0; mọi nút con dùng pointer-events-auto ở trên lớp phủ */}
        <div className='pointer-events-none relative z-10 flex w-full min-w-0 items-start gap-2 md:flex-wrap md:items-center md:gap-2.5'>
          {/* Mobile (< md): nút mở/thu nhánh nằm TRONG thẻ, bên trái avatar, vùng bấm 44px */}
          {showMobileToggle && (
            <button
              type='button'
              {...EXPORT_IGNORE_PROPS}
              data-testid={`mindmap-mobile-toggle-${person.id}`}
              onClick={(e) => {
                e.stopPropagation()
                onToggleExpand()
              }}
              aria-label={
                isExpanded
                  ? t('branchOf', { name: person.full_name })
                  : sprintf(
                      /* translators: 1: họ tên, 2: số con */
                      __('Mở nhánh của %1$s (%2$d người con)', 'laca'),
                      person.full_name,
                      childrenCount
                    )
              }
              aria-expanded={isExpanded}
              className='pointer-events-auto relative z-20 -my-1 -ml-1 flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-line bg-canvas/80 text-ink-muted transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary md:hidden'>
              {isExpanded ? (
                <ChevronDown
                  strokeWidth={2.5}
                  className='size-4'
                  aria-hidden='true'
                />
              ) : (
                <>
                  <ChevronRight
                    strokeWidth={2.5}
                    className='size-4'
                    aria-hidden='true'
                  />
                  <span className='text-[10px] leading-none font-bold text-primary'>
                    {childrenCount}
                  </span>
                </>
              )}
            </button>
          )}

          <div className='flex min-w-0 flex-1 items-start gap-2.5 md:items-center'>
            {ctx.showAvatar && <NodeAvatar person={person} />}
            <div className='flex min-w-0 flex-1 flex-col md:min-w-[140px]'>
              <div className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5'>
                {isAnchor && (
                  <span
                    {...EXPORT_IGNORE_PROPS}
                    className='shrink-0 rounded bg-primary px-1.5 py-0.5 text-[10px] leading-none font-semibold text-on-primary'>
                    {t('kinshipModeAnchorBadge')}
                  </span>
                )}
                <span
                  title={person.full_name}
                  className='text-base leading-snug font-bold break-words text-ink transition-colors group-hover/card:text-primary md:line-clamp-2 md:text-[15px] md:font-semibold'>
                  {person.full_name}
                </span>
                {person.generation != null && (
                  <span className='shrink-0 rounded bg-fill px-1.5 py-0.5 text-[11px] leading-none font-semibold text-primary md:order-first'>
                    {sprintf(
                      /* translators: %d: số đời */
                      __('Đời %d', 'laca'),
                      person.generation
                    )}
                  </span>
                )}
              </div>

              {lifeLabel && (
                <div className='mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-ink-muted'>
                  <span className='flex items-center gap-1'>
                    <svg
                      aria-hidden='true'
                      className='size-3 shrink-0 text-ink-muted'
                      fill='none'
                      viewBox='0 0 24 24'
                      stroke='currentColor'>
                      <path
                        strokeLinecap='round'
                        strokeLinejoin='round'
                        strokeWidth={2}
                        d='M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'
                      />
                    </svg>
                    <span>{lifeLabel}</span>
                  </span>
                </div>
              )}

              <InLawBadge person={person} />

              {founderBranch && (
                <span
                  data-testid={`branch-founder-badge-${person.id}`}
                  title={founderBranch.name}
                  className='mt-1 block w-fit max-w-full truncate rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary'>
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
                  className='mt-1 w-fit max-w-full truncate rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent'>
                  {targetChip}
                </span>
              )}
            </div>
          </div>

          {/* Mobile (< md): chỉ hiện 1 nút icon "⋯" 40×40 (không chữ) khi người đã đăng nhập bật Chỉnh sửa nhanh */}
          {showQuickControls && (
            <button
              type='button'
              {...EXPORT_IGNORE_PROPS}
              data-testid={`quick-edit-btn-mobile-${person.id}`}
              aria-label={quickBtnAria}
              onClick={(e) => {
                e.stopPropagation()
                openQuickActionMenu(person, e.currentTarget)
              }}
              className='pointer-events-auto relative z-20 flex size-10 shrink-0 items-center justify-center rounded-full border border-line-strong bg-canvas text-ink transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary md:hidden'>
              <MoreHorizontal className='size-4' aria-hidden='true' />
            </button>
          )}

          {/* Desktop (>= md): giữ nguyên nút "⋯ Sửa" / "⋯ Đề xuất" (ẩn hoàn toàn với khách) */}
          {showQuickControls && (
            <button
              type='button'
              {...EXPORT_IGNORE_PROPS}
              data-testid={`quick-edit-btn-${person.id}`}
              aria-label={quickBtnAria}
              onClick={(e) => {
                e.stopPropagation()
                openQuickActionMenu(person, e.currentTarget)
              }}
              className='vui-btn pointer-events-auto relative z-20 hidden min-h-11 shrink-0 px-2.5 text-xs md:inline-flex'
              data-variant='secondary'>
              <MoreHorizontal className='size-4' aria-hidden='true' />
              <span>{quickBtnLabel}</span>
            </button>
          )}

          {/* Desktop (>= md): giữ nguyên thẻ vợ/chồng nằm ngang bên phải */}
          {spouses.length > 0 && (
            <div className='pointer-events-auto relative z-20 hidden md:block'>
              <SpouseChips spouses={spouses} ctx={ctx} />
            </div>
          )}
        </div>

        {/* Mobile (< md): vợ/chồng xếp dưới tên trong CÙNG thẻ, mỗi người 1 dòng, họ tên đầy đủ không cắt */}
        {spouses.length > 0 && (
          <div className='pointer-events-auto relative z-20 mt-2 w-full space-y-1.5 border-t border-line/80 pt-2 md:hidden'>
            {spouses.map((spouseData, idx) => (
              <MobileSpouseRow
                key={spouseData.person.id}
                spouseData={spouseData}
                spouseCount={spouses.length}
                orderIndex={idx}
                hasDivorcedSpouse={spouses.some((s) =>
                  isDivorcedOrFormer(s.status)
                )}
                ctx={ctx}
              />
            ))}
          </div>
        )}
      </div>

      {showQuickControls && effectiveCanEdit && (
        <button
          type='button'
          {...EXPORT_IGNORE_PROPS}
          data-testid={`quick-add-child-${person.id}`}
          onClick={(e) => {
            e.stopPropagation()
            openQuickAdd('child', person)
          }}
          className='vui-btn hidden min-h-10 px-3 text-xs md:inline-flex'
          data-variant='secondary'>
          <UserPlus className='size-3.5 text-primary' aria-hidden='true' />
          <span>{__('Thêm con', 'laca')}</span>
        </button>
      )}
    </div>
  )
}

function SpouseChipButton({
  spouseData,
  spouseCount,
  orderIndex,
  hasDivorcedSpouse,
  ctx
}: {
  spouseData: SpouseData
  spouseCount: number
  orderIndex: number
  hasDivorcedSpouse: boolean
  ctx: MindmapContextData
}) {
  const {
    kinshipStore,
    hoverCard,
    activatePerson,
    quickEditMode,
    openQuickActionMenu,
    highlightedPersonId
  } = useMemberListView()
  const { t } = useI18n()
  const { isGuest } = useUser()
  const { canEditPerson } = useSnapshot()

  const person = spouseData.person
  const effectiveCanEdit = ctx.canEdit || canEditPerson(person.id)
  const showQuickControls = quickEditMode && !isGuest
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

  const inKinshipMode = kinshipRole !== 'idle'
  const isAnchor = kinshipRole === 'anchor'
  const isTarget = kinshipRole === 'target'
  const isHighlighted = highlightedPersonId === person.id

  let ringClass = ''
  if (isHighlighted) ringClass = 'ring-4 ring-primary/60 bg-primary-soft/20'
  else if (isAnchor) ringClass = 'ring-2 ring-primary'
  else if (isTarget) ringClass = 'ring-2 ring-accent'

  const divorced = isDivorcedOrFormer(spouseData.status)
  const roleLabel = spouseRoleLabel({
    note: spouseData.note,
    spouseGender: person.gender,
    spouseCount,
    orderIndex,
    status: spouseData.status,
    hasDivorcedSpouse
  })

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

  return (
    <div
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      data-marriage-status={spouseData.status ?? 'active'}
      className={`group/spouse relative flex min-w-[148px] max-w-[184px] items-center gap-1.5 rounded-md border bg-fill px-2 py-1.5 transition-colors hover:border-primary ${
        divorced ? 'border-dashed border-line-strong' : 'border-line'
      } ${
        person.is_deceased ? 'opacity-85 grayscale-[0.25]' : ''
      } ${ringClass}`}>
      <button
        type='button'
        onClick={(e) => {
          e.stopPropagation()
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
        onPointerEnter={(e) => {
          e.stopPropagation()
          hoverCard.handlePointerEnter(
            person.id,
            e.currentTarget,
            e.pointerType
          )
        }}
        onPointerLeave={(e) => {
          e.stopPropagation()
          hoverCard.handlePointerLeave()
        }}
        onFocus={(e) => {
          e.stopPropagation()
          hoverCard.handleFocus(person.id, e.currentTarget)
        }}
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
        className={`flex min-w-0 flex-1 items-center gap-2 text-left ${
          inKinshipMode ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
        title={
          inKinshipMode && anchorName
            ? t('kinshipModeCardTitle', { name: anchorName })
            : `${person.full_name} (${roleLabel})`
        }>
        {ctx.showAvatar && (
          <PersonAvatarCircle
            person={person}
            size='xs'
            showLotus
            className='shrink-0 ring-2 ring-raised'
          />
        )}
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-1'>
            {isAnchor && (
              <span
                {...EXPORT_IGNORE_PROPS}
                className='rounded bg-primary px-1 py-0.5 text-[10px] leading-none font-semibold text-on-primary'>
                {t('kinshipModeAnchorBadge')}
              </span>
            )}
            <span className='rounded bg-raised px-1 py-0.5 text-[10px] leading-none font-medium text-ink-muted'>
              {roleLabel}
            </span>
          </div>
          <span
            title={person.full_name}
            className='mt-0.5 line-clamp-2 block text-sm leading-snug font-medium break-words text-ink'>
            {person.full_name}
          </span>
          {isTarget && targetChip && (
            <span
              {...EXPORT_IGNORE_PROPS}
              data-kinship-chip='true'
              title={targetChip}
              className='mt-0.5 inline-block max-w-full truncate rounded bg-accent-soft px-1 py-0.5 text-[10px] leading-tight font-medium text-accent'>
              {targetChip}
            </span>
          )}
        </div>
      </button>

      {showQuickControls && (
        <button
          type='button'
          {...EXPORT_IGNORE_PROPS}
          data-testid={`quick-edit-btn-${person.id}`}
          aria-label={quickBtnAria}
          title={quickBtnLabel}
          onClick={(e) => {
            e.stopPropagation()
            openQuickActionMenu(person, e.currentTarget)
          }}
          className='vui-btn min-h-11 min-w-11 shrink-0 px-2 text-xs'
          data-variant='secondary'
          data-icon>
          <MoreHorizontal className='size-4' aria-hidden='true' />
        </button>
      )}
    </div>
  )
}

function SpouseChips({
  spouses,
  ctx
}: {
  spouses: SpouseData[]
  ctx: MindmapContextData
}) {
  const hasDivorcedSpouse = spouses.some((s) => isDivorcedOrFormer(s.status))
  const allDivorced =
    spouses.length > 0 && spouses.every((s) => isDivorcedOrFormer(s.status))
  return (
    <div
      className={`relative z-30 ml-1 flex flex-wrap gap-1.5 pl-2 before:absolute before:top-1/2 before:left-0 before:h-[70%] before:-translate-y-1/2 ${
        allDivorced
          ? 'before:border-l before:border-dashed before:border-line-strong'
          : 'before:w-px before:bg-line'
      }`}>
      {spouses.map((spouseData, idx) => (
        <SpouseChipButton
          key={spouseData.person.id}
          spouseData={spouseData}
          spouseCount={spouses.length}
          orderIndex={idx}
          hasDivorcedSpouse={hasDivorcedSpouse}
          ctx={ctx}
        />
      ))}
    </div>
  )
}

function NodeConnectors({ isLast, deep }: { isLast: boolean; deep: boolean }) {
  return (
    <>
      <div
        className='absolute border-l border-line-strong/75 md:border-l-[1.5px] md:border-line-strong'
        style={{
          left: '0',
          top: '-16px',
          bottom: isLast ? 'auto' : '-16px',
          height: isLast ? '40px' : '100%'
        }}
      />
      <div
        className={`absolute rounded-bl-lg border-b border-l border-line-strong/75 md:w-6 md:border-b-[1.5px] md:border-l-[1.5px] md:border-line-strong ${
          deep ? 'w-2' : 'w-3.5'
        }`}
        style={{
          left: '0',
          top: '24px',
          height: '24px'
        }}
      />
    </>
  )
}

/**
 * The chevron before a mind map node (Desktop >= md).
 */
export function ExpandToggle({
  name,
  visible,
  isExpanded,
  onToggle
}: {
  name: string
  visible: boolean
  isExpanded: boolean
  onToggle: () => void
}) {
  const { t } = useI18n()
  if (!visible) {
    return (
      <div className='h-1.5 w-1.5 rounded-full bg-line ring-2 ring-raised'></div>
    )
  }
  return (
    <button
      onClick={onToggle}
      type='button'
      {...EXPORT_IGNORE_PROPS}
      className="relative flex size-8 items-center justify-center rounded-md border border-line-strong bg-raised text-ink-muted transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:border-primary hover:bg-primary-soft hover:text-primary"
      title={isExpanded ? t('collapse') : t('expand')}
      aria-label={t('branchOf', { name })}
      aria-expanded={isExpanded}>
      {isExpanded ? (
        <ChevronDown strokeWidth={2.5} className='size-4' aria-hidden='true' />
      ) : (
        <ChevronRight strokeWidth={2.5} className='size-4' aria-hidden='true' />
      )}
    </button>
  )
}

export const MindmapNode = memo(
  ({
    personId,
    level = 0,
    isLast = false,
    ancestors = NO_ANCESTORS,
    ctx
  }: {
    personId: string
    level?: number
    isLast?: boolean
    /** People above this node on its path; they are never drawn again below it. */
    ancestors?: ReadonlySet<string>
    ctx: MindmapContextData
  }) => {
    const { t } = useI18n()
    const data = getTreeData(personId, ctx)
    const path = useMemo(
      () => extendPath(ancestors, personId),
      [ancestors, personId]
    )
    const children = childrenOffPath(data.children, path)
    const [isExpanded, setIsExpanded] = useState(
      ctx.autoCollapseLevel > 0 ? level < ctx.autoCollapseLevel : level < 2
    )
    const [lastSignalTs, setLastSignalTs] = useState(0)
    const [lastFocusTs, setLastFocusTs] = useState(0)
    const [lastCollapseLevel, setLastCollapseLevel] = useState(
      ctx.autoCollapseLevel
    )

    // React to global expand/collapse signal
    if (ctx.expandSignal && ctx.expandSignal.ts !== lastSignalTs) {
      setIsExpanded(ctx.expandSignal.type === 'expand')
      setLastSignalTs(ctx.expandSignal.ts)
    }

    // React to focus/search request: auto-expand ancestors on path to target
    if (ctx.focusTs > 0 && ctx.focusTs !== lastFocusTs) {
      setLastFocusTs(ctx.focusTs)
      if (ctx.forceExpandIds.has(personId)) {
        setIsExpanded(true)
      }
    }

    // React to autoCollapseLevel changes
    if (ctx.autoCollapseLevel !== lastCollapseLevel) {
      setLastCollapseLevel(ctx.autoCollapseLevel)
      if (ctx.autoCollapseLevel > 0) {
        setIsExpanded(level < ctx.autoCollapseLevel)
      }
    }

    if (!data.person) return null

    const hasChildren = children.length > 0
    const isDeepMobile = level > 6
    const indentClass =
      level === 0 ? 'pl-0' : isDeepMobile ? 'pl-2 md:pl-6' : 'pl-3.5 md:pl-6'

    const isMultiSpouse = data.spouses.length >= 2
    const mindmapGroups = isMultiSpouse
      ? groupChildrenBySpouse(personId, ctx.adj, data.spouses, {
          allowedChildren: new Set(children.map((c) => c.id)),
          personGender: data.person.gender,
          t
        }).filter((g) => g.children.length > 0)
      : null

    return (
      <div className={`relative py-1.5 ${indentClass}`}>
        {/* Draw the connecting L-shape line from the parent to this node */}
        {level > 0 && <NodeConnectors isLast={isLast} deep={isDeepMobile} />}

        <div className='group relative z-10 flex w-full min-w-0 items-center gap-2 md:w-auto'>
          {/* Desktop (>= md): nút mở/thu ở ngoài bên trái thẻ; mobile nằm trong thẻ */}
          <div className='z-10 hidden size-8 shrink-0 items-center justify-center bg-transparent md:flex'>
            <ExpandToggle
              name={data.person.full_name}
              visible={hasChildren && !ctx.hideExpandButtons}
              isExpanded={isExpanded}
              onToggle={() => setIsExpanded(!isExpanded)}
            />
          </div>

          <NodeCard
            person={data.person}
            ctx={ctx}
            spouses={data.spouses}
            hasChildren={hasChildren}
            childrenCount={children.length}
            isExpanded={isExpanded}
            onToggleExpand={() => setIsExpanded(!isExpanded)}
          />
        </div>

        {/* Children Container */}
        <AnimatePresence initial={false}>
          {hasChildren && isExpanded && (
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
              className='relative z-0 -mt-4 origin-top overflow-hidden pt-4'>
              <div className='pb-1'>
                {mindmapGroups && mindmapGroups.length > 0
                  ? mindmapGroups.map((group, gIndex) => {
                      const isLastGroup = gIndex === mindmapGroups.length - 1
                      let heading: string | null = group.label
                      if (group.spouse) {
                        heading = group.label
                          ? t('mindmapWithSpouseLabeled', {
                              name: group.spouse.person.full_name,
                              label: group.label
                            })
                          : t('mindmapWithSpouse', {
                              name: group.spouse.person.full_name
                            })
                      }

                      return (
                        <div
                          key={
                            group.spouse
                              ? group.spouse.person.id
                              : '__unknown__'
                          }
                          className='relative'>
                          {heading && (
                            <div className='relative pt-2.5 pb-0.5 pl-3.5 md:pl-6'>
                              <div
                                className='absolute border-l border-line-strong/75 md:border-l-[1.5px] md:border-line-strong'
                                style={{
                                  left: '0',
                                  top: '-16px',
                                  bottom: '-16px'
                                }}
                              />
                              <span className='inline-block rounded bg-fill px-2 py-0.5 text-xs font-medium text-ink-muted'>
                                {heading}
                              </span>
                            </div>
                          )}
                          {group.children.map((child, cIndex) => (
                            <MindmapNode
                              key={child.id}
                              personId={child.id}
                              level={level + 1}
                              isLast={
                                isLastGroup &&
                                cIndex === group.children.length - 1
                              }
                              ancestors={path}
                              ctx={ctx}
                            />
                          ))}
                        </div>
                      )
                    })
                  : children.map((child, index) => (
                      <MindmapNode
                        key={child.id}
                        personId={child.id}
                        level={level + 1}
                        isLast={index === children.length - 1}
                        ancestors={path}
                        ctx={ctx}
                      />
                    ))}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    )
  }
)
MindmapNode.displayName = 'MindmapNode'
