/**
 * External store cho chế độ "Xưng hô" ngay trên Sơ đồ cây & Mindmap.
 *
 * Thiết kế theo mẫu `treeCollapseStore`: mỗi thẻ người đăng ký selector
 * trả về giá trị nguyên thuỷ (`getCardRole`, `getTargetChip`, `getAnchorName`)
 * qua `useSyncExternalStore`. Khi chọn B mới, chỉ đúng thẻ B cũ, thẻ B mới
 * và thanh trạng thái re-render (≤ 3 phần tử trên cây 45+ người).
 */

export type KinshipCardRole = 'idle' | 'anchor' | 'target' | 'selectable'

export interface KinshipModeState {
  anchorId: string | null
  targetId: string | null
}

export interface KinshipDisplayResolver {
  getAnchorName: (anchorId: string) => string
  getTargetChip: (anchorId: string, targetId: string) => string | null
}

export type KinshipModeStore = ReturnType<typeof createKinshipModeStore>

export function createKinshipModeStore() {
  let state: KinshipModeState = { anchorId: null, targetId: null }
  let resolver: KinshipDisplayResolver = {
    getAnchorName: () => '',
    getTargetChip: () => null
  }
  const listeners = new Set<() => void>()

  const emit = () => {
    listeners.forEach((fn) => fn())
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getState(): KinshipModeState {
      return state
    },

    isActive(): boolean {
      return state.anchorId !== null
    },

    setResolver(next: KinshipDisplayResolver) {
      resolver = next
    },

    /** Bắt đầu chế độ Xưng hô với người gốc `personId`. */
    start(personId: string) {
      if (state.anchorId === personId && state.targetId === null) return
      state = { anchorId: personId, targetId: null }
      emit()
    },

    /**
     * Chọn mục tiêu B trong chế độ Xưng hô:
     * - Bấm lại chính A -> không đổi gì (giữ trạng thái).
     * - Bấm lại chính B -> bỏ chọn B.
     * - Bấm người khác -> thay B mới (B cũ tự tắt).
     */
    pickTarget(personId: string) {
      if (!state.anchorId) return
      if (personId === state.anchorId) return
      const nextTarget = state.targetId === personId ? null : personId
      if (nextTarget === state.targetId) return
      state = { anchorId: state.anchorId, targetId: nextTarget }
      emit()
    },

    /** Thoát chế độ Xưng hô. */
    stop() {
      if (state.anchorId === null && state.targetId === null) return
      state = { anchorId: null, targetId: null }
      emit()
    },

    /**
     * Đồng bộ khi danh sách snapshot thay đổi:
     * - Nếu A không còn trong snapshot -> tự tắt chế độ.
     * - Nếu chỉ B không còn -> bỏ chọn B, giữ nguyên A.
     */
    reconcile(validIds: ReadonlySet<string>) {
      if (!state.anchorId) return
      if (!validIds.has(state.anchorId)) {
        state = { anchorId: null, targetId: null }
        emit()
        return
      }
      if (state.targetId && !validIds.has(state.targetId)) {
        state = { anchorId: state.anchorId, targetId: null }
        emit()
      }
    },

    /** Selector nguyên thuỷ cho từng thẻ để tránh re-render toàn cây. */
    getCardRole(personId: string): KinshipCardRole {
      if (!state.anchorId) return 'idle'
      if (state.anchorId === personId) return 'anchor'
      if (state.targetId === personId) return 'target'
      return 'selectable'
    },

    /** Tên người gốc (chuỗi rỗng khi chế độ tắt; ổn định khi đổi B). */
    getAnchorName(): string {
      if (!state.anchorId) return ''
      return resolver.getAnchorName(state.anchorId)
    },

    /** Chỉ trả về chuỗi chip cho đúng thẻ B đang chọn; mọi thẻ khác trả null. */
    getTargetChip(personId: string): string | null {
      if (!state.anchorId || state.targetId !== personId) return null
      return resolver.getTargetChip(state.anchorId, personId)
    }
  }
}

/** Rút gọn tên gọi (phần tên cuối, giống SpouseChips) để hiển thị gọn trên chip. */
export function shortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : fullName
}
