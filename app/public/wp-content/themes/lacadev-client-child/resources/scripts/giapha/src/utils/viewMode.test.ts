import { describe, expect, it } from 'bun:test'

import { parseViewMode, treeViewHref } from './viewMode'

describe('parseViewMode', () => {
  it('keeps the three valid views', () => {
    for (const view of ['list', 'tree', 'mindmap'] as const) {
      expect(parseViewMode(view)).toBe(view)
    }
  })

  it('falls back to the mindmap for bubble, missing or unknown values', () => {
    expect(parseViewMode('bubble')).toBe('mindmap')
    expect(parseViewMode(undefined)).toBe('mindmap')
    expect(parseViewMode(null)).toBe('mindmap')
    expect(parseViewMode('')).toBe('mindmap')
    expect(parseViewMode('trees')).toBe('mindmap')
    expect(parseViewMode('TREE')).toBe('mindmap')
    expect(parseViewMode('constructor')).toBe('mindmap')
  })
})

describe('treeViewHref', () => {
  it('opens the tree view rooted at the person', () => {
    const id = '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c'
    expect(treeViewHref(id)).toBe(`/dashboard/members?view=tree&rootId=${id}`)
  })

  it('reads back as the tree view and the same root', () => {
    const href = treeViewHref('a b&c')
    const params = new URL(href, 'https://example.com').searchParams
    expect(parseViewMode(params.get('view'))).toBe('tree')
    expect(params.get('rootId')).toBe('a b&c')
  })
})
