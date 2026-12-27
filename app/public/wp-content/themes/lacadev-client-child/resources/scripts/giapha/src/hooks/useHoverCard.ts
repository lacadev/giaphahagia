import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

export interface HoverCardState {
  personId: string | null
  anchorEl: HTMLElement | null
  openedByKeyboard: boolean
}

export interface HoverCardControllerOptions {
  openDelayMs?: number
  closeDelayMs?: number
  isSuppressed?: () => boolean
}

export type HoverCardController = ReturnType<typeof createHoverCardController>

export const HOVER_CARD_POPUP_ID = 'gp-person-quick-card'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function supportsFineHover(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

function isKeyboardFocusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return false
  }
}

/**
 * External store điều khiển một popup xem nhanh duy nhất ở cấp canvas.
 * Chỉ `<PersonQuickCard />` subscribe store này — các thẻ thành viên không
 * re-render khi hover mở/đóng popup.
 */
export function createHoverCardController(
  options: HoverCardControllerOptions = {}
) {
  const openDelayMs = options.openDelayMs ?? 350
  const closeDelayMs = options.closeDelayMs ?? 200
  let suppressedCheck = options.isSuppressed ?? (() => false)

  let state: HoverCardState = {
    personId: null,
    anchorEl: null,
    openedByKeyboard: false
  }
  let popupEl: HTMLElement | null = null
  let interactionLocked = false
  let openTimer: ReturnType<typeof setTimeout> | null = null
  let closeTimer: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<() => void>()

  const emit = () => {
    listeners.forEach((fn) => fn())
  }

  const clearTimers = () => {
    if (openTimer !== null) {
      clearTimeout(openTimer)
      openTimer = null
    }
    if (closeTimer !== null) {
      clearTimeout(closeTimer)
      closeTimer = null
    }
  }

  const openNow = (
    personId: string,
    anchorEl: HTMLElement,
    openedByKeyboard: boolean
  ) => {
    if (suppressedCheck()) return
    state = { personId, anchorEl, openedByKeyboard }
    emit()
  }

  const closeNow = () => {
    clearTimers()
    interactionLocked = false
    if (state.personId === null && state.anchorEl === null) return
    state = { personId: null, anchorEl: null, openedByKeyboard: false }
    emit()
  }

  const scheduleClose = () => {
    if (interactionLocked) return
    if (openTimer !== null) {
      clearTimeout(openTimer)
      openTimer = null
    }
    if (closeTimer !== null) clearTimeout(closeTimer)
    closeTimer = setTimeout(() => {
      closeTimer = null
      if (interactionLocked) return
      closeNow()
    }, closeDelayMs)
  }

  const scheduleOpen = (
    personId: string,
    anchorEl: HTMLElement,
    openedByKeyboard: boolean
  ) => {
    if (suppressedCheck()) return
    if (interactionLocked && state.personId && state.personId !== personId) {
      return
    }
    if (closeTimer !== null) {
      clearTimeout(closeTimer)
      closeTimer = null
    }
    if (state.personId === personId && state.anchorEl === anchorEl) {
      return
    }
    if (openTimer !== null) clearTimeout(openTimer)
    openTimer = setTimeout(() => {
      openTimer = null
      if (interactionLocked && state.personId && state.personId !== personId) {
        return
      }
      if (!anchorEl.isConnected || suppressedCheck()) return
      openNow(personId, anchorEl, openedByKeyboard)
    }, openDelayMs)
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getState(): HoverCardState {
      return state
    },

    isOpen(): boolean {
      return state.personId !== null
    },

    setSuppressedCheck(fn: () => boolean) {
      suppressedCheck = fn
    },

    setPopupElement(el: HTMLElement | null) {
      popupEl = el
    },

    setLocked(locked: boolean) {
      interactionLocked = locked
      if (locked && closeTimer !== null) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
    },

    isLocked(): boolean {
      return interactionLocked
    },

    openForTouch(personId: string, anchorEl: HTMLElement) {
      if (suppressedCheck()) return
      clearTimers()
      interactionLocked = true
      openNow(personId, anchorEl, false)
    },

    handlePointerEnter(
      personId: string,
      anchorEl: HTMLElement,
      pointerType?: string
    ) {
      if (pointerType === 'touch' || !supportsFineHover()) return
      scheduleOpen(personId, anchorEl, false)
    },

    handlePointerLeave() {
      scheduleClose()
    },

    handleCardPointerEnter() {
      if (closeTimer !== null) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
    },

    handleCardPointerLeave() {
      scheduleClose()
    },

    handleFocus(personId: string, anchorEl: HTMLElement) {
      if (!isKeyboardFocusVisible(anchorEl)) return
      scheduleOpen(personId, anchorEl, true)
    },

    handleBlur(relatedTarget: Node | null) {
      if (openTimer !== null) {
        clearTimeout(openTimer)
        openTimer = null
      }
      if (relatedTarget && popupEl && popupEl.contains(relatedTarget)) {
        return
      }
      scheduleClose()
    },

    handleCardBlur(relatedTarget: Node | null) {
      if (relatedTarget && popupEl && popupEl.contains(relatedTarget)) {
        return
      }
      if (
        relatedTarget &&
        state.anchorEl &&
        state.anchorEl.contains(relatedTarget)
      ) {
        return
      }
      scheduleClose()
    },

    handleAnchorKeyDown(e: ReactKeyboardEvent<HTMLElement>, personId: string) {
      if (state.personId !== personId) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeNow()
        return
      }
      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
        const firstFocusable =
          popupEl?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
        if (firstFocusable) {
          e.preventDefault()
          if (closeTimer !== null) {
            clearTimeout(closeTimer)
            closeTimer = null
          }
          firstFocusable.focus()
        }
      }
    },

    handleCardKeyDown(e: ReactKeyboardEvent<HTMLElement>) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        const anchor = state.anchorEl
        closeNow()
        anchor?.focus()
        return
      }
      if (e.key === 'Tab' && popupEl) {
        const focusables = Array.from(
          popupEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        )
        if (focusables.length === 0) return
        const active = popupEl.ownerDocument.activeElement
        if (e.shiftKey && active === focusables[0]) {
          e.preventDefault()
          state.anchorEl?.focus()
        } else if (
          !e.shiftKey &&
          active === focusables[focusables.length - 1]
        ) {
          closeNow()
        }
      }
    },

    closeNow
  }
}
