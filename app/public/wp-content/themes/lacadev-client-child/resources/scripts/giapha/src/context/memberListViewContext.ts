'use client'

import { createContext } from 'react'

import type { HoverCardController } from '@/hooks/useHoverCard'
import type { QuickAddRelationKind } from '@/lib/api/endpoints'
import type { Person } from '@/types'
import type { KinshipModeStore } from '@/utils/kinshipModeStore'
import type { QuickUndoDescriptor } from '@/utils/quickEditHelpers'
import type { ViewMode } from '@/utils/viewMode'

export interface QuickActionMenuState {
  person: Person
  anchorRect: {
    top: number
    left: number
    bottom: number
    right: number
  } | null
  defaultSpouseId?: string | null
}

export interface QuickAddModalState {
  kind: QuickAddRelationKind
  anchor: Person
  defaultOtherParentId?: string | null
}

export type QuickEditTab = 'info' | 'relations'

export interface QuickEditModalState {
  person: Person
  tab: QuickEditTab
}

export interface UndoToastState {
  id: number
  message: string
  undo?: QuickUndoDescriptor
}

export interface FocusPersonRequest {
  personId: string
  ts: number
}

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
  // GP-10 Quick Edit / Contribute + Highlight + Focus + Undo
  quickEditMode: boolean
  setQuickEditMode: (enabled: boolean) => void
  quickActionMenu: QuickActionMenuState | null
  openQuickActionMenu: (
    person: Person,
    anchorEl?: HTMLElement | null,
    defaultSpouseId?: string | null
  ) => void
  closeQuickActionMenu: () => void
  quickAddModal: QuickAddModalState | null
  openQuickAdd: (
    kind: QuickAddRelationKind,
    anchor: Person,
    defaultOtherParentId?: string | null
  ) => void
  closeQuickAdd: () => void
  quickDeceasedPerson: Person | null
  openQuickDeceased: (person: Person) => void
  closeQuickDeceased: () => void
  quickEditModal: QuickEditModalState | null
  openQuickEdit: (person: Person, tab?: QuickEditTab) => void
  closeQuickEdit: () => void
  highlightedPersonId: string | null
  highlightPerson: (personId: string) => void
  focusRequest: FocusPersonRequest | null
  focusPersonOnCanvas: (personId: string) => void
  undoToast: UndoToastState | null
  showUndoToast: (message: string, undo?: QuickUndoDescriptor) => void
  dismissUndoToast: () => void
}

export const MemberListContext = createContext<MemberListViewState | undefined>(
  undefined
)
