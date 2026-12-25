import { describe, expect, test } from 'bun:test'

import { createKinshipModeStore, shortDisplayName } from './kinshipModeStore'

describe('createKinshipModeStore', () => {
  test('start -> pick B -> pick C -> pick A (no-op) -> pick C (deselect) -> stop', () => {
    const store = createKinshipModeStore()
    let notifications = 0
    store.subscribe(() => {
      notifications++
    })

    expect(store.getState()).toEqual({ anchorId: null, targetId: null })
    expect(store.getCardRole('A')).toBe('idle')

    // Start with A
    store.start('A')
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: null })
    expect(store.getCardRole('A')).toBe('anchor')
    expect(store.getCardRole('B')).toBe('selectable')
    expect(store.getCardRole('C')).toBe('selectable')

    // Pick B
    store.pickTarget('B')
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: 'B' })
    expect(store.getCardRole('B')).toBe('target')
    expect(store.getCardRole('C')).toBe('selectable')

    // Pick C -> B deselected, C selected
    store.pickTarget('C')
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: 'C' })
    expect(store.getCardRole('B')).toBe('selectable')
    expect(store.getCardRole('C')).toBe('target')

    // Pick A (anchor itself) -> unchanged, no notification
    const beforeSelfPick = notifications
    store.pickTarget('A')
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: 'C' })
    expect(notifications).toBe(beforeSelfPick)

    // Pick C again -> deselects C
    store.pickTarget('C')
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: null })
    expect(store.getCardRole('C')).toBe('selectable')

    // Stop -> back to idle
    store.stop()
    expect(store.getState()).toEqual({ anchorId: null, targetId: null })
    expect(store.isActive()).toBe(false)
    expect(store.getCardRole('A')).toBe('idle')
  })

  test('reconcile stops mode when anchor disappears from snapshot, clears only target when target disappears', () => {
    const store = createKinshipModeStore()
    store.start('A')
    store.pickTarget('B')

    // B removed -> keeps A active, clears B
    store.reconcile(new Set(['A', 'C']))
    expect(store.getState()).toEqual({ anchorId: 'A', targetId: null })

    // A removed -> stops mode completely
    store.reconcile(new Set(['C']))
    expect(store.getState()).toEqual({ anchorId: null, targetId: null })
    expect(store.isActive()).toBe(false)
  })

  test('getTargetChip returns string only for active targetId and null for every other person', () => {
    const store = createKinshipModeStore()
    store.setResolver({
      getAnchorName: (id) => (id === 'A' ? 'Lê Thị Gấm' : ''),
      getTargetChip: (a, b) => `${a}->${b}`
    })

    store.start('A')
    store.pickTarget('B')
    expect(store.getAnchorName()).toBe('Lê Thị Gấm')
    expect(store.getTargetChip('B')).toBe('A->B')
    expect(store.getTargetChip('A')).toBeNull()
    expect(store.getTargetChip('C')).toBeNull()
  })

  test('shortDisplayName returns the final given name word', () => {
    expect(shortDisplayName('Lê Thị Gấm')).toBe('Gấm')
    expect(shortDisplayName('  Hà Văn Tổ  ')).toBe('Tổ')
    expect(shortDisplayName('An')).toBe('An')
  })
})
