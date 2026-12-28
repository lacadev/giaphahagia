'use client'

import { useContext } from 'react'

import { createHoverCardController } from '@/hooks/useHoverCard'
import { createKinshipModeStore } from '@/utils/kinshipModeStore'

import { MemberListContext, MemberListViewState } from './memberListViewContext'

const FALLBACK_KINSHIP_STORE = createKinshipModeStore()
const FALLBACK_HOVER_CARD = createHoverCardController({
  isSuppressed: () => true
})

export function useMemberListView(): MemberListViewState {
  const context = useContext(MemberListContext)
  // Return a safe no-op fallback when used outside MemberListProvider
  // (e.g., on the /dashboard/members/[id] standalone page)
  if (context === undefined) {
    return {
      memberModalId: null,
      setMemberModalId: () => {},
      showCreateMember: false,
      setShowCreateMember: () => {},
      showAvatar: true,
      setShowAvatar: () => {},
      view: 'list',
      setView: () => {},
      rootId: null,
      setRootId: () => {},
      kinshipStore: FALLBACK_KINSHIP_STORE,
      hoverCard: FALLBACK_HOVER_CARD,
      startKinship: () => {},
      pickKinshipTarget: () => {},
      stopKinship: () => {},
      activatePerson: () => {},
      quickEditMode: false,
      setQuickEditMode: () => {},
      quickActionMenu: null,
      openQuickActionMenu: () => {},
      closeQuickActionMenu: () => {},
      quickAddModal: null,
      openQuickAdd: () => {},
      closeQuickAdd: () => {},
      quickDeceasedPerson: null,
      openQuickDeceased: () => {},
      closeQuickDeceased: () => {},
      quickEditModal: null,
      openQuickEdit: () => {},
      closeQuickEdit: () => {},
      highlightedPersonId: null,
      highlightPerson: () => {},
      focusRequest: null,
      focusPersonOnCanvas: () => {},
      undoToast: null,
      showUndoToast: () => {},
      dismissUndoToast: () => {}
    }
  }
  return context
}
