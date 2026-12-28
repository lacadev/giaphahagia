'use client'

import { __ } from '@wordpress/i18n'
import { Minus, Plus, UserPlus } from 'lucide-react'
import { memo, useMemo, useSyncExternalStore } from 'react'

import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import { isDivorcedOrFormer, spouseRoleLabel } from '@/utils/spouseLabel'
import type { CollapseStore } from '@/utils/treeCollapseStore'
import type { SpouseBranchGroup, SpouseData } from '@/utils/treeHelpers'

import FamilyNodeCard from './FamilyNodeCard'

interface TreeData {
  person: Person | null
  spouses: SpouseData[]
  children: { id: string }[]
  spouseGroups?: SpouseBranchGroup[]
}

/** Everything nodes share; a new object re-renders the whole tree. */
export interface TreeRenderContext {
  getTreeData: (personId: string) => TreeData
  collapseStore: CollapseStore
  autoCollapsed: ReadonlySet<string>
  showAvatar: boolean
  hideExpandButtons: boolean
  canEdit: boolean
  /** The button is passed so the tree can keep it under the pointer. */
  toggleCollapse: (personId: string, button: HTMLElement) => void
}

/**
 * The +/- button under a tree row. The label names the person so a screen
 * reader can tell the buttons apart; `aria-expanded` carries the state.
 */
export function TreeExpandToggle({
  name,
  isCollapsed,
  onToggle
}: {
  name: string
  isCollapsed: boolean
  onToggle: (button: HTMLElement) => void
}) {
  const { t } = useI18n()
  return (
    <button
      type='button'
      {...EXPORT_IGNORE_PROPS}
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onToggle(e.currentTarget)
      }}
      className="absolute -bottom-4 left-1/2 z-100 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-line-strong bg-raised text-ink-muted shadow-xs transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:border-primary hover:bg-primary-soft hover:text-primary"
      title={isCollapsed ? t('expand') : t('collapse')}
      aria-label={t('branchOf', { name })}
      aria-expanded={!isCollapsed}>
      {isCollapsed ? (
        <Plus className='size-4' aria-hidden='true' />
      ) : (
        <Minus className='size-4' aria-hidden='true' />
      )}
    </button>
  )
}

/**
 * Một nhánh vợ/chồng (hoặc nhánh "Chưa rõ mẹ/cha") bên dưới người có ≥ 2 vợ/chồng.
 * Gắn `data-level={`${level}.5`}` để `equalizeNodeHeights` cân chiều cao riêng tầng
 * trung gian này, không làm lệch hàng thế hệ chính.
 */
const SpouseBranchNode = memo(function SpouseBranchNode({
  personId,
  parentPerson,
  group,
  level,
  path,
  ctx
}: {
  personId: string
  parentPerson: Person
  group: SpouseBranchGroup
  level: number
  path: ReadonlySet<string>
  ctx: TreeRenderContext
}) {
  const { quickEditMode, openQuickAdd } = useMemberListView()
  const { collapseStore, autoCollapsed } = ctx
  const branchKey = group.spouse
    ? `${personId}:${group.spouse.person.id}`
    : `${personId}:__unknown__`
  const branch = useSyncExternalStore(
    collapseStore.subscribe,
    () => collapseStore.branchState(branchKey, autoCollapsed),
    () => collapseStore.branchState(branchKey, autoCollapsed)
  )

  const hasChildren = group.children.length > 0
  const isCollapsed = branch === 'collapsed'
  const toggleName = group.spouse?.person.full_name ?? group.label ?? ''
  const halfLevel = `${level}.5`

  return (
    <li>
      <div
        className='node-container inline-flex flex-col items-center'
        data-level={halfLevel}>
        {group.spouse ? (
          <div
            data-marriage-status={group.spouse.status ?? 'active'}
            className={`relative z-10 flex h-full items-stretch ${
              ctx.showAvatar
                ? isDivorcedOrFormer(group.spouse.status)
                  ? 'rounded-lg border border-dashed border-line-strong bg-raised/90'
                  : 'rounded-lg border border-line bg-raised'
                : isDivorcedOrFormer(group.spouse.status)
                ? 'rounded-lg border border-dashed border-line-strong'
                : ''
            }`}>
            <FamilyNodeCard
              isRingVisible
              ringPlacement='corner'
              person={group.spouse.person}
              badgeLabel={group.label}
              level={level}
              canEdit={ctx.canEdit}
            />
            {!ctx.hideExpandButtons && hasChildren && (
              <TreeExpandToggle
                name={toggleName}
                isCollapsed={isCollapsed}
                onToggle={(button) => ctx.toggleCollapse(branchKey, button)}
              />
            )}
          </div>
        ) : (
          <div className='relative z-10 flex h-full items-stretch rounded-lg border border-dashed border-line-strong bg-fill/60'>
            <div className='flex min-w-20 flex-col items-center justify-center px-3 py-2 text-center text-xs font-medium text-ink-muted sm:min-w-24'>
              {group.label}
            </div>
            {!ctx.hideExpandButtons && hasChildren && (
              <TreeExpandToggle
                name={toggleName}
                isCollapsed={isCollapsed}
                onToggle={(button) => ctx.toggleCollapse(branchKey, button)}
              />
            )}
          </div>
        )}
        {quickEditMode && ctx.canEdit && (
          <button
            type='button'
            {...EXPORT_IGNORE_PROPS}
            onClick={(e) => {
              e.stopPropagation()
              openQuickAdd(
                'child',
                parentPerson,
                group.spouse?.person.id ?? null
              )
            }}
            className='vui-btn mt-5 min-h-10 px-2.5 text-xs'
            data-variant='secondary'>
            <UserPlus className='size-3.5 text-primary' aria-hidden='true' />
            <span>{__('Thêm con', 'laca')}</span>
          </button>
        )}
      </div>

      {hasChildren && !isCollapsed && (
        <ul className={branch === 'opened' ? 'tree-branch-enter' : undefined}>
          {group.children.map((child) => (
            <TreeNode
              key={child.id}
              personId={child.id}
              level={level + 1}
              ancestors={path}
              ctx={ctx}
            />
          ))}
        </ul>
      )}
    </li>
  )
})

/**
 * One person row and, unless collapsed, its children. Memoized and subscribed
 * to its own branch state, so a toggle re-renders the toggled node only.
 */
const TreeNode = memo(function TreeNode({
  personId,
  level,
  ancestors,
  ctx
}: {
  personId: string
  level: number
  /** Ids on the path from the root, to stop at circular relationships. */
  ancestors: ReadonlySet<string>
  ctx: TreeRenderContext
}) {
  const { quickEditMode, openQuickAdd } = useMemberListView()
  const { collapseStore, autoCollapsed } = ctx
  const branch = useSyncExternalStore(
    collapseStore.subscribe,
    () => collapseStore.branchState(personId, autoCollapsed),
    () => collapseStore.branchState(personId, autoCollapsed)
  )
  // Stable while this node re-renders, so its children stay memoized
  const path = useMemo(
    () => new Set(ancestors).add(personId),
    [ancestors, personId]
  )

  if (ancestors.has(personId)) return null // cycle guard
  const data = ctx.getTreeData(personId)
  if (!data.person) return null

  const isMultiSpouse = data.spouses.length >= 2 && !!data.spouseGroups
  const hasChildren = data.children.length > 0
  const hasSubtree = isMultiSpouse
    ? (data.spouseGroups?.length ?? 0) > 0
    : hasChildren
  const isCollapsed = branch === 'collapsed'

  return (
    <li>
      <div
        className='node-container inline-flex flex-col items-center'
        data-level={level}>
        {/* Main Person & (for 0–1 spouse) Spouses Row */}
        <div
          className={`relative z-10 flex h-full items-stretch ${
            ctx.showAvatar ? 'rounded-lg border border-line bg-raised' : ''
          }`}>
          <FamilyNodeCard
            person={data.person}
            level={level}
            canEdit={ctx.canEdit}
            defaultSpouseId={
              !isMultiSpouse && data.spouses.length === 1
                ? data.spouses[0].person.id
                : null
            }
          />

          {/* 0–1 vợ/chồng: giữ nguyên bố cục thẻ ghép ngang.
              ≥ 2 vợ/chồng: tách mỗi vợ/chồng thành nhánh riêng bên dưới. */}
          {!isMultiSpouse &&
            data.spouses.map((spouseData, idx) => {
              const divorced = isDivorcedOrFormer(spouseData.status)
              const hasDivorcedSpouse = data.spouses.some((s) =>
                isDivorcedOrFormer(s.status)
              )
              return (
                <div
                  key={spouseData.person.id}
                  data-marriage-status={spouseData.status ?? 'active'}
                  className={`relative flex ${
                    divorced
                      ? 'border-l-2 border-dashed border-line-strong'
                      : ''
                  }`}>
                  <FamilyNodeCard
                    isRingVisible={!divorced}
                    person={spouseData.person}
                    badgeLabel={spouseRoleLabel({
                      note: spouseData.note,
                      spouseGender: spouseData.person.gender,
                      spouseCount: data.spouses.length,
                      orderIndex: idx,
                      status: spouseData.status,
                      hasDivorcedSpouse
                    })}
                    level={level}
                    canEdit={ctx.canEdit}
                  />
                </div>
              )
            })}

          {/* Expand/Collapse Toggle – centered on the row */}
          {!ctx.hideExpandButtons && hasSubtree && (
            <TreeExpandToggle
              name={data.person.full_name}
              isCollapsed={isCollapsed}
              onToggle={(button) => ctx.toggleCollapse(personId, button)}
            />
          )}
        </div>

        {quickEditMode && ctx.canEdit && !isMultiSpouse && (
          <button
            type='button'
            {...EXPORT_IGNORE_PROPS}
            data-testid={`quick-add-child-${data.person.id}`}
            onClick={(e) => {
              e.stopPropagation()
              openQuickAdd(
                'child',
                data.person!,
                data.spouses.length === 1 ? data.spouses[0].person.id : null
              )
            }}
            className='vui-btn mt-5 min-h-10 px-2.5 text-xs'
            data-variant='secondary'>
            <UserPlus className='size-3.5 text-primary' aria-hidden='true' />
            <span>{__('Thêm con', 'laca')}</span>
          </button>
        )}
      </div>

      {/* Multi-spouse intermediate branches */}
      {isMultiSpouse && !isCollapsed && data.spouseGroups && (
        <ul className={branch === 'opened' ? 'tree-branch-enter' : undefined}>
          {data.spouseGroups.map((group) => (
            <SpouseBranchNode
              key={group.spouse ? group.spouse.person.id : '__unknown__'}
              personId={personId}
              parentPerson={data.person!}
              group={group}
              level={level}
              path={path}
              ctx={ctx}
            />
          ))}
        </ul>
      )}

      {/* Children (0–1 spouse mode); a branch the user just opened animates in */}
      {!isMultiSpouse && hasChildren && !isCollapsed && (
        <ul className={branch === 'opened' ? 'tree-branch-enter' : undefined}>
          {data.children.map((child) => (
            <TreeNode
              key={child.id}
              personId={child.id}
              level={level + 1}
              ancestors={path}
              ctx={ctx}
            />
          ))}
        </ul>
      )}
    </li>
  )
})

const NO_ANCESTORS: ReadonlySet<string> = new Set()

/** Renders the CSS-tree node list. */
export default function FamilyTreeNodeRenderer({
  roots,
  ctx
}: {
  roots: Person[]
  ctx: TreeRenderContext
}) {
  return roots.map((root) => (
    <TreeNode
      key={root.id}
      personId={root.id}
      level={0}
      ancestors={NO_ANCESTORS}
      ctx={ctx}
    />
  ))
}
