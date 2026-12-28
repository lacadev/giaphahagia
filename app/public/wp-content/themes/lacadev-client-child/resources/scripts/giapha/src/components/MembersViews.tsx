'use client'

import { __ } from '@wordpress/i18n'
import { GitBranch, Plus, UserPlus } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import MemberList from '@/components/MemberList'
import QuickActionMenu from '@/components/quick/QuickActionMenu'
import QuickAddMemberLauncher from '@/components/quick/QuickAddMemberLauncher'
import QuickAddModal from '@/components/quick/QuickAddModal'
import QuickDeceasedModal from '@/components/quick/QuickDeceasedModal'
import QuickEditModal from '@/components/quick/QuickEditModal'
import QuickEditToggle from '@/components/quick/QuickEditToggle'
import UndoToast from '@/components/quick/UndoToast'
import RootSelector from '@/components/RootSelector'
import PersonQuickCard from '@/components/tree/PersonQuickCard'
import TreeKinshipBar from '@/components/tree/TreeKinshipBar'
import { useUser } from '@/components/UserProvider'
import ViewToggle from '@/components/ViewToggle'
import { useMemberListView } from '@/context/useMemberListView'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { Person, Relationship } from '@/types'
import { getFilteredBranchPersonIds } from '@/utils/branchHelpers'
import { buildAdjacencyLists } from '@/utils/treeHelpers'
import {
  pickDefaultRootId,
  resolveRootId,
  ROOT_STORAGE_KEY,
  savedRootAction
} from '@/utils/treeRoot'

const FamilyTree = dynamic(() => import('@/components/FamilyTree'))
const MindmapTree = dynamic(() => import('@/components/MindmapTree'))

interface MembersViewsProps {
  persons: Person[]
  relationships: Relationship[]
  canEdit?: boolean
}

export default function MembersViews({
  persons,
  relationships,
  canEdit = false
}: MembersViewsProps) {
  const {
    view: currentView,
    rootId,
    setRootId,
    kinshipStore
  } = useMemberListView()
  const { isGuest, isBranchManager } = useUser()
  const searchParams = useSearchParams()
  const { branches, personBranches } = useSnapshot()
  const [branchFilterId, setBranchFilterId] = useState<string>('')
  const [showQuickAddLauncher, setShowQuickAddLauncher] = useState(false)

  const canQuickAddMember = canEdit || isBranchManager

  const selectedBranch = useMemo(
    () =>
      branchFilterId
        ? branches.find((b) => b.id === branchFilterId) ?? null
        : null,
    [branchFilterId, branches]
  )

  const { scopedPersons, scopedRelationships } = useMemo(() => {
    if (!selectedBranch) {
      return { scopedPersons: persons, scopedRelationships: relationships }
    }
    const allowedIds = getFilteredBranchPersonIds(
      selectedBranch.id,
      branches,
      personBranches
    )
    allowedIds.add(selectedBranch.founder_person_id)
    return {
      scopedPersons: persons.filter((p) => allowedIds.has(p.id)),
      scopedRelationships: relationships.filter(
        (r) => allowedIds.has(r.person_a) && allowedIds.has(r.person_b)
      )
    }
  }, [selectedBranch, persons, relationships, branches, personBranches])

  // Prepare map and roots for tree views
  const { personsMap, roots, defaultRootId } = useMemo(() => {
    const pMap = new Map<string, Person>()
    scopedPersons.forEach((p) => pMap.set(p.id, p))

    let finalRootId = selectedBranch ? selectedBranch.founder_person_id : rootId

    // If no rootId is provided, open on the earliest ancestor
    if (!finalRootId || !pMap.has(finalRootId)) {
      finalRootId =
        pickDefaultRootId(scopedPersons, scopedRelationships) ?? null
    }

    let calculatedRoots: Person[] = []
    if (finalRootId && pMap.has(finalRootId)) {
      calculatedRoots = [pMap.get(finalRootId)!]
    }

    return {
      personsMap: pMap,
      roots: calculatedRoots,
      defaultRootId: finalRootId
    }
  }, [scopedPersons, scopedRelationships, rootId, selectedBranch])

  const activeRootId = selectedBranch
    ? selectedBranch.founder_person_id
    : resolveRootId(rootId, personsMap, defaultRootId)

  // Adjacency dựng một lần theo relationships để PersonQuickCard tra O(1) khi hover.
  const sharedAdj = useMemo(
    () => buildAdjacencyLists(scopedRelationships, personsMap),
    [scopedRelationships, personsMap]
  )

  // Nếu người gốc A bị xoá khỏi snapshot -> tự tắt chế độ Xưng hô.
  useEffect(() => {
    kinshipStore.reconcile(new Set(personsMap.keys()))
  }, [personsMap, kinshipStore])

  const isTreeOrMindmap = currentView === 'tree' || currentView === 'mindmap'

  // Restore the root picked earlier whenever the URL names none: on the first
  // render and after a client navigation from a `?rootId=` link.
  useEffect(() => {
    try {
      const action = savedRootAction(
        searchParams.get('rootId'),
        rootId,
        localStorage.getItem(ROOT_STORAGE_KEY),
        (id) => personsMap.has(id)
      )
      if (action && 'restore' in action) setRootId(action.restore)
      else if (action) localStorage.removeItem(ROOT_STORAGE_KEY)
    } catch (e) {
      console.warn('Failed to read from localStorage:', e)
    }
  }, [rootId, personsMap, searchParams, setRootId])

  const mobileTreeContextControls =
    isTreeOrMindmap && persons.length > 0 && activeRootId ? (
      <div className='space-y-3'>
        <RootSelector
          persons={persons}
          currentRootId={activeRootId}
          className='w-full'
        />
        {branches.length > 0 && (
          <label className='flex items-center gap-2 text-sm text-ink-muted'>
            <GitBranch
              className='size-4 shrink-0 text-primary'
              aria-hidden='true'
            />
            <select
              aria-label={__('Chỉ xem chi', 'laca')}
              data-testid='tree-branch-filter-mobile'
              value={branchFilterId}
              onChange={(e) => setBranchFilterId(e.target.value)}
              className='vui-select min-h-11 w-full text-sm'>
              <option value=''>{__('Tất cả các chi', 'laca')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {__('Chỉ xem:', 'laca')} {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isGuest && (
          <div className='flex flex-wrap items-center gap-2'>
            <QuickEditToggle canEdit={canEdit} />
          </div>
        )}
      </div>
    ) : null

  return (
    <>
      <div
        data-testid='members-sticky-toolbar'
        className='sticky top-14 z-25 border-b border-line bg-raised sm:top-16 print:hidden'>
        {/* Desktop (>= md): 1 hàng gọn cố định dưới header */}
        <div className='mx-auto hidden max-w-[1440px] items-center justify-between gap-2 px-4 py-2 md:flex lg:px-5'>
          <div className='flex min-w-0 flex-1 items-center gap-2'>
            <ViewToggle compact />

            {isTreeOrMindmap && persons.length > 0 && activeRootId && (
              <>
                <RootSelector
                  persons={persons}
                  currentRootId={activeRootId}
                  compact
                  className='w-36 min-w-0 shrink xl:w-44'
                />
                {branches.length > 0 && (
                  <label className='flex min-w-0 shrink items-center gap-1 text-sm text-ink-muted'>
                    <GitBranch
                      className='hidden size-4 shrink-0 text-primary xl:block'
                      aria-hidden='true'
                    />
                    <select
                      aria-label={__('Chỉ xem chi', 'laca')}
                      data-testid='tree-branch-filter'
                      value={branchFilterId}
                      onChange={(e) => setBranchFilterId(e.target.value)}
                      className='vui-select min-h-10 w-32 min-w-0 truncate text-sm xl:w-40'>
                      <option value=''>{__('Tất cả các chi', 'laca')}</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {__('Chỉ xem:', 'laca')} {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div
                  id='tree-toolbar-search-portal'
                  className='min-w-[130px] max-w-[200px] flex-1'
                />
              </>
            )}
          </div>

          <div className='flex shrink-0 items-center gap-2'>
            {canQuickAddMember ? (
              <button
                type='button'
                data-testid='sticky-add-member-btn'
                onClick={() => setShowQuickAddLauncher(true)}
                className='vui-btn min-h-10 shrink-0 px-3 text-sm whitespace-nowrap'
                data-variant='primary'>
                <Plus
                  className='size-4 shrink-0'
                  strokeWidth={2.5}
                  aria-hidden='true'
                />
                <span>{__('Thêm thành viên', 'laca')}</span>
              </button>
            ) : !isGuest ? (
              <Link
                href='/dashboard/dong-gop'
                data-testid='sticky-propose-member-btn'
                className='vui-btn min-h-10 shrink-0 px-3 text-sm whitespace-nowrap'
                data-variant='primary'>
                <UserPlus className='size-4 shrink-0' aria-hidden='true' />
                <span>{__('Đề xuất thêm thành viên', 'laca')}</span>
              </Link>
            ) : null}

            {!isGuest && <QuickEditToggle canEdit={canEdit} />}

            {isTreeOrMindmap && (
              <div
                id='tree-toolbar-tools-portal'
                className='flex shrink-0 items-center'
              />
            )}
          </div>
        </div>

        {/* Điện thoại (< md): 1 hàng gọn cố định (<= 112px), chọn kiểu xem + Thêm + Công cụ */}
        <div className='flex items-center justify-between gap-1.5 px-2 py-1.5 md:hidden'>
          <ViewToggle compact />

          <div className='flex shrink-0 items-center gap-1.5'>
            {canQuickAddMember ? (
              <button
                type='button'
                data-testid='sticky-add-member-btn-mobile'
                aria-label={__('Thêm thành viên', 'laca')}
                onClick={() => setShowQuickAddLauncher(true)}
                className='vui-btn min-h-11 shrink-0 px-2.5 text-xs whitespace-nowrap'
                data-variant='primary'>
                <Plus
                  className='size-4 shrink-0'
                  strokeWidth={2.5}
                  aria-hidden='true'
                />
                <span>{__('Thêm', 'laca')}</span>
              </button>
            ) : !isGuest ? (
              <Link
                href='/dashboard/dong-gop'
                data-testid='sticky-propose-member-btn-mobile'
                aria-label={__('Đề xuất thêm thành viên', 'laca')}
                className='vui-btn min-h-11 shrink-0 px-2.5 text-xs whitespace-nowrap'
                data-variant='primary'>
                <UserPlus className='size-4 shrink-0' aria-hidden='true' />
                <span>{__('Đề xuất', 'laca')}</span>
              </Link>
            ) : null}

            {isTreeOrMindmap ? (
              <div
                id='tree-toolbar-mobile-portal'
                className='flex shrink-0 items-center'
              />
            ) : !isGuest ? (
              <QuickEditToggle canEdit={canEdit} compact />
            ) : null}
          </div>
        </div>
      </div>

      {isTreeOrMindmap && (
        <TreeKinshipBar
          persons={persons}
          personsMap={personsMap}
          relationships={relationships}
        />
      )}

      <main className='flex flex-1 flex-col overflow-x-clip bg-canvas'>
        {currentView === 'list' && (
          <div className='relative z-10 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8'>
            <MemberList
              initialPersons={persons}
              relationships={relationships}
              canEdit={canEdit}
            />
          </div>
        )}

        <div className='relative z-10 w-full flex-1'>
          {currentView === 'tree' && (
            <FamilyTree
              personsMap={personsMap}
              relationships={scopedRelationships}
              roots={roots}
              canEdit={canEdit}
              mobileExtraControls={mobileTreeContextControls}
            />
          )}
          {currentView === 'mindmap' && (
            <MindmapTree
              personsMap={personsMap}
              relationships={scopedRelationships}
              roots={roots}
              canEdit={canEdit}
              mobileExtraControls={mobileTreeContextControls}
            />
          )}
        </div>

        <PersonQuickCard
          personsMap={personsMap}
          relationships={scopedRelationships}
          adj={sharedAdj}
          canEdit={canEdit}
        />
        <QuickActionMenu canEdit={canEdit} adj={sharedAdj} />
        <QuickAddMemberLauncher
          isOpen={showQuickAddLauncher}
          onClose={() => setShowQuickAddLauncher(false)}
          persons={persons}
          canGlobalEdit={canEdit}
        />
        <QuickAddModal adj={sharedAdj} />
        <QuickEditModal canGlobalEdit={canEdit} />
        <QuickDeceasedModal />
        <UndoToast />
      </main>
    </>
  )
}
