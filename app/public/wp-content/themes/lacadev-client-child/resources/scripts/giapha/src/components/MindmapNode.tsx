'use client'

import { AnimatePresence, m } from 'framer-motion'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { memo, useMemo, useState, useSyncExternalStore } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person, Relationship } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import { lifeYearsLabel } from '@/utils/memberSearch'
import {
  AdjacencyLists,
  childrenOffPath,
  extendPath,
  getFilteredTreeData,
  groupChildrenBySpouse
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
    <div className='relative shrink-0'>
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

function NodeCard({
  person,
  ctx,
  spouses
}: {
  person: Person
  ctx: MindmapContextData
  spouses: { person: Person; note?: string | null }[]
}) {
  const { t } = useI18n()
  const { kinshipStore, hoverCard, activatePerson } = useMemberListView()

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

  let kinshipRingClass = ''
  if (isAnchor) kinshipRingClass = 'ring-2 ring-primary'
  else if (isTarget) kinshipRingClass = 'ring-2 ring-accent'

  return (
    <div
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      className={`group/card relative flex flex-wrap items-center gap-2 overflow-hidden rounded-lg border border-line bg-raised p-2 transition-colors hover:border-primary sm:p-2.5 ${
        person.is_deceased ? 'opacity-80 grayscale-[0.3]' : ''
      } ${kinshipRingClass}`}>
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
            : undefined
        }
        className={`absolute inset-0 z-20 ${
          inKinshipMode ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
        onClick={() => activatePerson(person.id)}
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
      <div className='relative z-10 flex w-full items-center gap-2.5'>
        <div className='flex min-w-0 flex-1 items-center gap-2.5'>
          {ctx.showAvatar && <NodeAvatar person={person} />}
          <div className='flex min-w-0 flex-1 flex-col'>
            <div className='mb-0.5 flex items-center gap-1.5'>
              {isAnchor && (
                <span
                  {...EXPORT_IGNORE_PROPS}
                  className='shrink-0 rounded bg-primary px-1.5 py-0.5 text-[10px] leading-none font-semibold text-on-primary'>
                  {t('kinshipModeAnchorBadge')}
                </span>
              )}
              <span className='truncate text-sm leading-tight font-medium text-ink transition-colors group-hover/card:text-primary'>
                {person.full_name}
              </span>
            </div>
            <span className='flex items-center gap-1 truncate text-sm font-medium text-ink-muted'>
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
              <span className='truncate'>
                {lifeYearsLabel(person, t('unknownDate'))}
              </span>
            </span>
            <InLawBadge person={person} />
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

        {/* Spouses attached to node */}
        {spouses.length > 0 && <SpouseChips spouses={spouses} ctx={ctx} />}
      </div>
    </div>
  )
}

function SpouseChipButton({
  spouseData,
  ctx
}: {
  spouseData: { person: Person; note?: string | null }
  ctx: MindmapContextData
}) {
  const { kinshipStore, hoverCard, activatePerson } = useMemberListView()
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

  let kinshipRingClass = ''
  if (isAnchor) kinshipRingClass = 'ring-2 ring-primary'
  else if (isTarget) kinshipRingClass = 'ring-2 ring-accent'

  const defaultTitle =
    spouseData.note ||
    (person.gender === 'male' ? t('inLawMale') : t('inLawFemale'))

  return (
    <button
      type='button'
      data-person-id={person.id}
      data-kinship-role={kinshipRole}
      onClick={(e) => {
        e.stopPropagation()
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
          : person.full_name
      }
      className={`group/spouse flex flex-col items-center gap-1 rounded-md border border-line bg-fill p-1.5 transition-colors hover:border-primary ${
        inKinshipMode ? 'cursor-crosshair' : 'cursor-pointer'
      } ${
        person.is_deceased ? 'opacity-80 grayscale-[0.3]' : ''
      } ${kinshipRingClass}`}
      title={
        inKinshipMode && anchorName
          ? t('kinshipModeCardTitle', { name: anchorName })
          : defaultTitle
      }>
      {ctx.showAvatar && (
        <PersonAvatarCircle
          person={person}
          size='xs'
          showLotus
          className='ring-2 ring-raised'
        />
      )}
      {isAnchor && (
        <span
          {...EXPORT_IGNORE_PROPS}
          className='rounded bg-primary px-1.5 py-0.5 text-xs leading-none font-semibold text-on-primary'>
          {t('kinshipModeAnchorBadge')}
        </span>
      )}
      <span className='max-w-12.5 truncate text-center text-sm font-medium text-ink-muted'>
        {person.full_name.split(' ').pop()}
      </span>
      {isTarget && targetChip && (
        <span
          {...EXPORT_IGNORE_PROPS}
          data-kinship-chip='true'
          title={targetChip}
          className='max-w-28 truncate rounded bg-accent-soft px-1 py-0.5 text-[10px] leading-tight font-medium text-accent'>
          {targetChip}
        </span>
      )}
    </button>
  )
}

function SpouseChips({
  spouses,
  ctx
}: {
  spouses: { person: Person; note?: string | null }[]
  ctx: MindmapContextData
}) {
  return (
    <div className='relative z-30 ml-1 flex flex-wrap gap-1.5 pl-2 before:absolute before:top-1/2 before:left-0 before:h-[70%] before:w-px before:-translate-y-1/2 before:bg-line'>
      {spouses.map((spouseData) => (
        <SpouseChipButton
          key={spouseData.person.id}
          spouseData={spouseData}
          ctx={ctx}
        />
      ))}
    </div>
  )
}

function NodeConnectors({ isLast }: { isLast: boolean }) {
  return (
    <>
      <div
        className='absolute border-l-[1.5px] border-line-strong'
        style={{
          left: '0',
          top: '-16px',
          bottom: isLast ? 'auto' : '-16px',
          height: isLast ? '40px' : '100%'
        }}></div>
      <div
        className='absolute rounded-bl-lg border-b-[1.5px] border-l-[1.5px] border-line-strong'
        style={{
          left: '0',
          top: '24px',
          width: '24px',
          height: '24px'
        }}></div>
    </>
  )
}

/**
 * The chevron before a mind map node. The label names the person so a screen
 * reader can tell the buttons apart; `aria-expanded` carries the state.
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
      // The visible box stays 20px; ::after widens the touch target to 40px
      className="relative flex size-5 items-center justify-center rounded-sm border border-line-strong bg-raised text-ink-muted transition-colors after:absolute after:-inset-2.5 after:content-[''] hover:bg-primary-soft hover:text-primary"
      title={isExpanded ? t('collapse') : t('expand')}
      aria-label={t('branchOf', { name })}
      aria-expanded={isExpanded}>
      {isExpanded ? (
        <ChevronDown
          strokeWidth={2.5}
          className='size-3.5'
          aria-hidden='true'
        />
      ) : (
        <ChevronRight
          strokeWidth={2.5}
          className='size-3.5'
          aria-hidden='true'
        />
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
    const [lastCollapseLevel, setLastCollapseLevel] = useState(
      ctx.autoCollapseLevel
    )

    // React to global expand/collapse signal
    if (ctx.expandSignal && ctx.expandSignal.ts !== lastSignalTs) {
      setIsExpanded(ctx.expandSignal.type === 'expand')
      setLastSignalTs(ctx.expandSignal.ts)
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
    const isMultiSpouse = data.spouses.length >= 2
    const mindmapGroups = isMultiSpouse
      ? groupChildrenBySpouse(personId, ctx.adj, data.spouses, {
          allowedChildren: new Set(children.map((c) => c.id)),
          personGender: data.person.gender,
          t
        }).filter((g) => g.children.length > 0)
      : null

    return (
      <div className={`relative py-1.5 ${level > 0 ? 'pl-6' : 'pl-0'}`}>
        {/* Draw the connecting L-shape line from the parent to this node */}
        {level > 0 && <NodeConnectors isLast={isLast} />}

        <div className='group relative z-10 flex items-center gap-2'>
          {/* Expand/Collapse Toggle or spacer */}
          <div className='z-10 flex size-5 shrink-0 items-center justify-center bg-transparent'>
            <ExpandToggle
              name={data.person.full_name}
              visible={hasChildren && !ctx.hideExpandButtons}
              isExpanded={isExpanded}
              onToggle={() => setIsExpanded(!isExpanded)}
            />
          </div>

          <NodeCard person={data.person} ctx={ctx} spouses={data.spouses} />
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
                            <div className='relative pt-2.5 pb-0.5 pl-6'>
                              <div
                                className='absolute border-l-[1.5px] border-line-strong'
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
