'use client'

import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'

import FloatingZoomControls from '@/components/tree/FloatingZoomControls'
import { EmptyState } from '@/components/ui/empty-state'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person, Relationship } from '@/types'
import { buildAdjacencyLists } from '@/utils/treeHelpers'

import { MindmapContextData, MindmapNode } from './MindmapNode'
import MindmapToolbar from './MindmapToolbar'

const DEFAULT_AUTO_COLLAPSE_LEVEL = 2
const EMPTY_ID_SET: ReadonlySet<string> = new Set()

function collectAncestorIds(
  targetId: string,
  adj: ReturnType<typeof buildAdjacencyLists>
): Set<string> {
  const result = new Set<string>()
  const queue: string[] = [targetId]
  // If target is a spouse attached to a blood node, also include their spouses so their parent chain expands
  for (const sp of adj.spousesByPersonId.get(targetId) ?? []) {
    queue.push(sp.person.id)
  }
  const visited = new Set<string>(queue)
  while (queue.length > 0) {
    const cur = queue.shift()!
    for (const parent of adj.parentsByPersonId.get(cur) ?? []) {
      result.add(parent.id)
      if (!visited.has(parent.id)) {
        visited.add(parent.id)
        queue.push(parent.id)
      }
    }
  }
  return result
}

interface MindmapTreeProps {
  personsMap: Map<string, Person>
  relationships: Relationship[]
  roots: Person[]
  canEdit?: boolean
  mobileExtraControls?: ReactNode
}

export default function MindmapTree({
  personsMap,
  relationships,
  roots,
  canEdit,
  mobileExtraControls
}: MindmapTreeProps) {
  const { showAvatar, setMemberModalId, hoverCard, focusRequest } =
    useMemberListView()
  const { t } = useI18n()
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [hideDaughtersInLaw, setHideDaughtersInLaw] = useState(false)
  const [hideSonsInLaw, setHideSonsInLaw] = useState(false)
  const [hideDaughters, setHideDaughters] = useState(false)
  const [hideSons, setHideSons] = useState(false)
  const [hideMales, setHideMales] = useState(false)
  const [hideFemales, setHideFemales] = useState(false)
  const [hideExpandButtons, setHideExpandButtons] = useState(false)
  const [autoCollapseLevel, setAutoCollapseLevel] = useState(
    DEFAULT_AUTO_COLLAPSE_LEVEL
  )
  const [expandSignal, setExpandSignal] = useState<{
    type: 'expand' | 'collapse'
    ts: number
  } | null>(null)
  const [forceExpandState, setForceExpandState] = useState<{
    ids: ReadonlySet<string>
    ts: number
  }>({ ids: EMPTY_ID_SET, ts: 0 })

  // Adjacency lists only depend on the data, not on the view filters
  const adj = useMemo(
    () => buildAdjacencyLists(relationships, personsMap),
    [relationships, personsMap]
  )

  useEffect(() => {
    if (!focusRequest) return
    const ancestors = collectAncestorIds(focusRequest.personId, adj)
    setForceExpandState({ ids: ancestors, ts: focusRequest.ts })
    const timer = window.setTimeout(() => {
      const target = scrollContainerRef.current?.querySelector(
        `[data-person-id="${CSS.escape(focusRequest.personId)}"]`
      )
      if (target instanceof HTMLElement) {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'center'
        })
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [focusRequest, adj])

  const ctx: MindmapContextData = useMemo(() => {
    return {
      personsMap,
      relationships,
      adj,
      hideDaughtersInLaw,
      hideSonsInLaw,
      hideDaughters,
      hideSons,
      hideMales,
      hideFemales,
      showAvatar,
      hideExpandButtons,
      autoCollapseLevel,
      expandSignal,
      setMemberModalId,
      canEdit: Boolean(canEdit),
      forceExpandIds: forceExpandState.ids,
      focusTs: forceExpandState.ts
    }
  }, [
    personsMap,
    relationships,
    adj,
    hideDaughtersInLaw,
    hideSonsInLaw,
    hideDaughters,
    hideSons,
    hideMales,
    hideFemales,
    showAvatar,
    hideExpandButtons,
    autoCollapseLevel,
    expandSignal,
    setMemberModalId,
    canEdit,
    forceExpandState
  ])

  const handleZoomIn = () =>
    setScale((s) => Math.min(1.6, Math.round((s + 0.1) * 10) / 10))
  const handleZoomOut = () =>
    setScale((s) => Math.max(0.5, Math.round((s - 0.1) * 10) / 10))
  const handleFit = () => {
    setScale(1)
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        left: 0,
        top: 0,
        behavior: 'smooth'
      })
    }
  }

  if (roots.length === 0) {
    return <EmptyState headingLevel={2} title={t('emptyFamilyTree')} />
  }

  return (
    <div
      ref={scrollContainerRef}
      onScroll={() => {
        if (!hoverCard.isLocked()) hoverCard.closeNow()
      }}
      className='relative flex h-full min-h-[calc(100vh-140px)] w-full justify-start overflow-x-clip px-2.5 py-3 sm:px-4 md:overflow-x-auto md:p-6 lg:justify-center lg:p-8'>
      <MindmapToolbar
        hideDaughtersInLaw={hideDaughtersInLaw}
        setHideDaughtersInLaw={setHideDaughtersInLaw}
        hideSonsInLaw={hideSonsInLaw}
        setHideSonsInLaw={setHideSonsInLaw}
        hideDaughters={hideDaughters}
        setHideDaughters={setHideDaughters}
        hideSons={hideSons}
        setHideSons={setHideSons}
        hideMales={hideMales}
        setHideMales={setHideMales}
        hideFemales={hideFemales}
        setHideFemales={setHideFemales}
        hideExpandButtons={hideExpandButtons}
        setHideExpandButtons={setHideExpandButtons}
        autoCollapseLevel={autoCollapseLevel}
        setAutoCollapseLevel={setAutoCollapseLevel}
        setExpandSignal={setExpandSignal}
        canEdit={canEdit}
        mobileExtraControls={mobileExtraControls}
      />

      {/* Root Container */}
      <div
        id='export-container'
        style={{
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: 'top left'
        }}
        className='w-full max-w-full px-0 pt-1 pb-36 font-sans md:w-auto md:max-w-none md:min-w-max md:p-10 md:px-8 md:pb-28'>
        {roots.map((root, index) => (
          <MindmapNode
            key={root.id}
            personId={root.id}
            level={0}
            isLast={index === roots.length - 1}
            ctx={ctx}
          />
        ))}
      </div>

      <FloatingZoomControls
        scale={scale}
        minScale={0.5}
        maxScale={1.6}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFit={handleFit}
      />
    </div>
  )
}
