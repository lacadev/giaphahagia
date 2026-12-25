'use client'

import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { createHoverCardController } from '@/hooks/useHoverCard'
import { createKinshipModeStore } from '@/utils/kinshipModeStore'
import { parseViewMode, type ViewMode } from '@/utils/viewMode'

import { MemberListContext } from './memberListViewContext'

function setUrlParam(key: string, value: string | null) {
  if (typeof window === 'undefined') return
  const newUrl = new URL(window.location.href)
  if (value) {
    newUrl.searchParams.set(key, value)
  } else {
    newUrl.searchParams.delete(key)
  }
  window.history.replaceState(null, '', newUrl.toString())
}

export function MemberListProvider({
  children,
  initialView,
  initialRootId,
  initialShowAvatar
}: {
  children: React.ReactNode
  initialView?: ViewMode
  initialRootId?: string | null
  initialShowAvatar?: boolean
}) {
  const searchParams = useSearchParams()

  // Initialize state directly from URL to avoid flash of wrong view
  const [memberModalId, setMemberModalId] = useState<string | null>(
    () => searchParams.get('memberModalId') ?? null
  )
  const [showCreateMember, setShowCreateMember] = useState(false)
  const [showAvatar, setShowAvatar] = useState<boolean>(
    () => initialShowAvatar ?? searchParams.get('avatar') !== 'hide'
  )
  const [view, setViewState] = useState<ViewMode>(
    () => initialView ?? parseViewMode(searchParams.get('view'))
  )
  const [rootId, setRootIdState] = useState<string | null>(
    () => initialRootId ?? searchParams.get('rootId') ?? null
  )

  // External stores (giống treeCollapseStore) để hover/xưng hô không re-render toàn cây.
  const [kinshipStore] = useState(createKinshipModeStore)
  const [hoverCard] = useState(() => createHoverCardController())

  const modalOpenRef = useRef(Boolean(memberModalId || showCreateMember))
  useEffect(() => {
    modalOpenRef.current = Boolean(memberModalId || showCreateMember)
    if (modalOpenRef.current) {
      hoverCard.closeNow()
    }
  }, [memberModalId, showCreateMember, hoverCard])

  useEffect(() => {
    hoverCard.setSuppressedCheck(
      () => kinshipStore.isActive() || modalOpenRef.current
    )
  }, [hoverCard, kinshipStore])

  // Initialize from URL and listen to Next.js route changes
  useEffect(() => {
    const syncFromURL = () => {
      if (typeof window === 'undefined') return

      const sp = new URLSearchParams(window.location.search)

      const avatarParam = sp.get('avatar')
      setShowAvatar(avatarParam !== 'hide')

      const viewParam = sp.get('view')
      if (viewParam) setViewState(parseViewMode(viewParam))

      const rootIdParam = sp.get('rootId')
      setRootIdState(rootIdParam)

      const modalId = sp.get('memberModalId')
      setMemberModalId(modalId)
    }

    syncFromURL()
  }, [searchParams])

  // Đổi sang Danh sách thì tắt chế độ Xưng hô; giữa Cây ↔ Mindmap giữ nguyên.
  useEffect(() => {
    hoverCard.closeNow()
    if (view !== 'tree' && view !== 'mindmap') {
      kinshipStore.stop()
    }
  }, [view, hoverCard, kinshipStore])

  // Phím Esc: đóng popup hover trước, sau đó thoát chế độ Xưng hô (khi không có modal mở).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (hoverCard.isOpen()) {
        hoverCard.closeNow()
        return
      }
      if (modalOpenRef.current) return
      if (
        typeof document !== 'undefined' &&
        document.querySelector('dialog[open]')
      ) {
        return
      }
      if (kinshipStore.isActive()) {
        e.preventDefault()
        kinshipStore.stop()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hoverCard, kinshipStore])

  // Sync to URL silently. Callbacks are stable so memoized consumers
  // (tree nodes, person cards) don't re-render when unrelated state changes.
  const updateModalId = useCallback(
    (id: string | null) => {
      if (id) hoverCard.closeNow()
      setMemberModalId(id)
      setUrlParam('memberModalId', id)
    },
    [hoverCard]
  )

  const updateAvatar = useCallback((show: boolean) => {
    setShowAvatar(show)
    setUrlParam('avatar', show ? null : 'hide')
  }, [])

  const setView = useCallback(
    (v: ViewMode) => {
      hoverCard.closeNow()
      if (v !== 'tree' && v !== 'mindmap') {
        kinshipStore.stop()
      }
      setViewState(v)
      setUrlParam('view', v)
    },
    [hoverCard, kinshipStore]
  )

  const setRootId = useCallback(
    (id: string | null) => {
      hoverCard.closeNow()
      setRootIdState(id)
      setUrlParam('rootId', id)
    },
    [hoverCard]
  )

  const startKinship = useCallback(
    (personId: string) => {
      hoverCard.closeNow()
      setShowCreateMember(false)
      setMemberModalId(null)
      setUrlParam('memberModalId', null)
      kinshipStore.start(personId)
    },
    [hoverCard, kinshipStore]
  )

  const pickKinshipTarget = useCallback(
    (personId: string) => {
      kinshipStore.pickTarget(personId)
    },
    [kinshipStore]
  )

  const stopKinship = useCallback(() => {
    kinshipStore.stop()
  }, [kinshipStore])

  const activatePerson = useCallback(
    (personId: string) => {
      hoverCard.closeNow()
      if (kinshipStore.isActive()) {
        kinshipStore.pickTarget(personId)
      } else {
        updateModalId(personId)
      }
    },
    [hoverCard, kinshipStore, updateModalId]
  )

  const value = useMemo(
    () => ({
      memberModalId,
      setMemberModalId: updateModalId,
      showCreateMember,
      setShowCreateMember,
      showAvatar,
      setShowAvatar: updateAvatar,
      view,
      setView,
      rootId,
      setRootId,
      kinshipStore,
      hoverCard,
      startKinship,
      pickKinshipTarget,
      stopKinship,
      activatePerson
    }),
    [
      memberModalId,
      updateModalId,
      showCreateMember,
      showAvatar,
      updateAvatar,
      view,
      setView,
      rootId,
      setRootId,
      kinshipStore,
      hoverCard,
      startKinship,
      pickKinshipTarget,
      stopKinship,
      activatePerson
    ]
  )

  return (
    <MemberListContext.Provider value={value}>
      {children}
    </MemberListContext.Provider>
  )
}
