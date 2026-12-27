'use client'

import { __, sprintf } from '@wordpress/i18n'
import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useMemberListView } from '@/context/useMemberListView'
import type { Person } from '@/types'
import { searchPersons } from '@/utils/search'

interface TreeSearchBoxProps {
  persons: Person[]
}

/**
 * Ô "Tìm trên sơ đồ" nằm trên toolbar Sơ đồ cây / Mindmap (GP-10 E.5).
 * Chọn kết quả sẽ tự mở nhánh cha cần thiết, cuộn tới và làm nổi bật người đó.
 */
export default function TreeSearchBox({ persons }: TreeSearchBoxProps) {
  const { focusPersonOnCanvas } = useMemberListView()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const matches = useMemo(() => {
    const q = query.trim()
    if (!q) return []
    return searchPersons(persons, q, 10)
  }, [persons, query])

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  const pick = (person: Person) => {
    setQuery(person.full_name)
    setOpen(false)
    focusPersonOnCanvas(person.id)
  }

  return (
    <div ref={wrapRef} className='relative w-full min-w-0'>
      <Search
        className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted'
        aria-hidden='true'
      />
      <input
        type='search'
        size={1}
        value={query}
        data-testid='tree-search-input'
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
          } else if (e.key === 'Enter' && matches.length > 0) {
            e.preventDefault()
            pick(matches[0])
          }
        }}
        placeholder={__('Tìm trên sơ đồ…', 'laca')}
        aria-label={__('Tìm thành viên trên sơ đồ', 'laca')}
        className='vui-input min-h-10 w-full min-w-0 pr-8 pl-9 text-sm [&::-webkit-search-cancel-button]:appearance-none'
      />
      {query && (
        <button
          type='button'
          onClick={() => {
            setQuery('')
            setOpen(false)
          }}
          aria-label={__('Xoá tìm kiếm', 'laca')}
          className='absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink'>
          <X className='size-3.5' aria-hidden='true' />
        </button>
      )}

      {open && query.trim() !== '' && (
        <div
          role='listbox'
          data-testid='tree-search-results'
          className='vui-menu absolute top-full right-0 left-0 z-50 mt-1.5 max-h-72 overflow-y-auto p-1.5 shadow-xl'>
          {matches.length === 0 ? (
            <p className='px-3 py-2 text-sm text-ink-muted'>
              {__('Không tìm thấy thành viên phù hợp.', 'laca')}
            </p>
          ) : (
            matches.map((p) => (
              <button
                key={p.id}
                type='button'
                role='option'
                aria-selected={false}
                onClick={() => pick(p)}
                className='flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-fill'>
                <span className='truncate font-medium'>{p.full_name}</span>
                {p.generation != null && (
                  <span className='shrink-0 rounded bg-fill px-1.5 py-0.5 text-xs text-ink-muted'>
                    {sprintf(
                      /* translators: %d: số đời */
                      __('Đời %d', 'laca'),
                      p.generation
                    )}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
