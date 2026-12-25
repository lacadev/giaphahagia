'use client'

import { createContext } from 'react'

import type { HoverCardController } from '@/hooks/useHoverCard'
import type { KinshipModeStore } from '@/utils/kinshipModeStore'
import type { ViewMode } from '@/utils/viewMode'

export interface MemberListViewState {
  memberModalId: string | null
  setMemberModalId: (id: string | null) => void
  showCreateMember: boolean
  setShowCreateMember: (show: boolean) => void
  showAvatar: boolean
  setShowAvatar: (show: boolean) => void
  view: ViewMode
  setView: (view: ViewMode) => void
  rootId: string | null
  setRootId: (id: string | null) => void
  kinshipStore: KinshipModeStore
  hoverCard: HoverCardController
  startKinship: (personId: string) => void
  pickKinshipTarget: (personId: string) => void
  stopKinship: () => void
  activatePerson: (personId: string) => void
}

export const MemberListContext = createContext<MemberListViewState | undefined>(
  undefined
)
