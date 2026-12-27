/**
 * Collapsed branches of the family tree, kept outside React state so each
 * node subscribes to its own branch: a toggle re-renders that node only, not
 * the whole (possibly huge) tree.
 *
 * Manual toggles (overrides) are preserved across snapshot refreshes (e.g.
 * quick-add / quick-edit) and only reset when `resetOverrides()` is called
 * explicitly (when autoCollapseLevel or root changes).
 */

/** `opened`: expanded by the latest toggle, so its children animate in. */
export type BranchState = 'collapsed' | 'expanded' | 'opened'

export type CollapseStore = ReturnType<typeof createCollapseStore>

export function createCollapseStore() {
  const overrides = new Map<string, boolean>() // true = collapsed, false = expanded
  let cachedAuto: ReadonlySet<string> | null = null
  let cachedVersion = -1
  let version = 0
  let cachedSet: ReadonlySet<string> = new Set()
  let opened: string | null = null
  const listeners = new Set<() => void>()

  const notify = () => {
    version++
    listeners.forEach((listener) => listener())
  }

  const collapsed = (auto: ReadonlySet<string>): ReadonlySet<string> => {
    if (cachedAuto === auto && cachedVersion === version) {
      return cachedSet
    }
    if (overrides.size === 0) {
      cachedAuto = auto
      cachedVersion = version
      cachedSet = auto
      return auto
    }
    const next = new Set(auto)
    for (const [id, isCollapsed] of overrides) {
      if (isCollapsed) next.add(id)
      else next.delete(id)
    }
    cachedAuto = auto
    cachedVersion = version
    cachedSet = next
    return next
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** The collapsed set; same identity until the next toggle or auto change. */
    collapsed,
    branchState(id: string, auto: ReadonlySet<string>): BranchState {
      if (collapsed(auto).has(id)) return 'collapsed'
      return opened === id ? 'opened' : 'expanded'
    },
    toggle(id: string, auto: ReadonlySet<string>) {
      const currentlyCollapsed = collapsed(auto).has(id)
      overrides.set(id, !currentlyCollapsed)
      opened = currentlyCollapsed ? id : null
      notify()
    },
    /** Mở đồng loạt danh sách nhánh (dùng cho Tìm trên sơ đồ & sau Thêm nhanh). */
    expandMany(ids: string[]) {
      let changed = false
      for (const id of ids) {
        if (overrides.get(id) !== false) {
          overrides.set(id, false)
          changed = true
        }
      }
      if (changed) {
        opened = ids[ids.length - 1] ?? null
        notify()
      }
    },
    resetOverrides() {
      if (overrides.size === 0) return
      overrides.clear()
      opened = null
      notify()
    }
  }
}
