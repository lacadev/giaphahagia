'use client'

import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo } from 'react'

import MemberList from '@/components/MemberList'
import RootSelector from '@/components/RootSelector'
import PersonQuickCard from '@/components/tree/PersonQuickCard'
import TreeKinshipBar from '@/components/tree/TreeKinshipBar'
import { useMemberListView } from '@/context/useMemberListView'
import { Person, Relationship } from '@/types'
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
  const searchParams = useSearchParams()

  // Prepare map and roots for tree views
  const { personsMap, roots, defaultRootId } = useMemo(() => {
    const pMap = new Map<string, Person>()
    persons.forEach((p) => pMap.set(p.id, p))

    let finalRootId = rootId

    // If no rootId is provided, open on the earliest ancestor
    if (!finalRootId || !pMap.has(finalRootId)) {
      finalRootId = pickDefaultRootId(persons, relationships) ?? null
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
  }, [persons, relationships, rootId])

  const activeRootId = resolveRootId(rootId, personsMap, defaultRootId)

  // Adjacency dựng một lần theo relationships để PersonQuickCard tra O(1) khi hover.
  const sharedAdj = useMemo(
    () => buildAdjacencyLists(relationships, personsMap),
    [relationships, personsMap]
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

  return (
    <>
      {isTreeOrMindmap && (
        <TreeKinshipBar
          persons={persons}
          personsMap={personsMap}
          relationships={relationships}
        />
      )}

      <main className='flex flex-1 flex-col overflow-auto bg-canvas'>
        {currentView !== 'list' && persons.length > 0 && activeRootId && (
          <div className='relative z-20 mx-auto flex w-full max-w-7xl flex-col flex-wrap items-center gap-4 px-4 pt-6 pb-2 sm:flex-row sm:justify-between sm:px-6 lg:px-8'>
            <RootSelector persons={persons} currentRootId={activeRootId} />
            <div
              id='tree-toolbar-portal'
              className='flex flex-wrap items-center justify-center gap-2'
            />
          </div>
        )}

        {currentView === 'list' && (
          <div className='relative z-10 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8'>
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
              relationships={relationships}
              roots={roots}
              canEdit={canEdit}
            />
          )}
          {currentView === 'mindmap' && (
            <MindmapTree
              personsMap={personsMap}
              relationships={relationships}
              roots={roots}
              canEdit={canEdit}
            />
          )}
        </div>

        <PersonQuickCard personsMap={personsMap} adj={sharedAdj} />
      </main>
    </>
  )
}
