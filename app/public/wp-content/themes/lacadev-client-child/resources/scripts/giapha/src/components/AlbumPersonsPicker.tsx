'use client'

import { __, sprintf } from '@wordpress/i18n'
import { Search, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { Person, Relationship } from '@/types'
import { buildPersonDisambiguationHint } from '@/utils/quickCardAlbums'
import { searchPersons } from '@/utils/search'

interface AlbumPersonsPickerProps {
  persons: Person[]
  relationships: Relationship[]
  selectedIds: string[]
  onChange: (nextIds: string[]) => void
  maxCount?: number
  label?: string
  placeholder?: string
  testId?: string
}

export default function AlbumPersonsPicker({
  persons,
  relationships,
  selectedIds,
  onChange,
  maxCount = 50,
  label,
  placeholder,
  testId = 'album-persons-picker'
}: AlbumPersonsPickerProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const personsMap = useMemo(() => {
    const m = new Map<string, Person>()
    for (const p of persons) m.set(p.id, p)
    return m
  }, [persons])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const selectedPersons = useMemo(
    () =>
      selectedIds
        .map((id) => personsMap.get(id))
        .filter((p): p is Person => Boolean(p)),
    [selectedIds, personsMap]
  )

  const candidates = useMemo(() => {
    const available = persons.filter((p) => !selectedSet.has(p.id))
    const q = query.trim()
    if (!q) return available.slice(0, 15)
    return searchPersons(available, q, 20)
  }, [persons, selectedSet, query])

  const handleAdd = (id: string) => {
    if (selectedSet.has(id) || selectedIds.length >= maxCount) return
    onChange([...selectedIds, id])
    setQuery('')
  }

  const handleRemove = (id: string) => {
    onChange(selectedIds.filter((x) => x !== id))
  }

  return (
    <div data-testid={testId} className='space-y-2'>
      {label && (
        <div className='flex items-center justify-between gap-2 text-sm font-medium text-ink'>
          <span className='flex items-center gap-1.5'>
            <Users className='size-4 text-primary' aria-hidden='true' />
            <span>{label}</span>
          </span>
          <span className='text-xs font-normal text-ink-muted'>
            {sprintf(
              /* translators: 1: số đã chọn, 2: tối đa */
              __('%1$d/%2$d người', 'laca'),
              selectedIds.length,
              maxCount
            )}
          </span>
        </div>
      )}

      {selectedPersons.length > 0 && (
        <div className='flex flex-wrap gap-1.5'>
          {selectedPersons.map((p) => (
            <span
              key={p.id}
              className='inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-fill px-2.5 py-1 text-xs font-medium text-ink'>
              <span>{p.full_name}</span>
              {p.generation !== null && p.generation !== undefined && (
                <span className='text-ink-muted'>
                  {sprintf(
                    /* translators: %d: số đời */
                    __('Đ%d', 'laca'),
                    p.generation
                  )}
                </span>
              )}
              <button
                type='button'
                onClick={() => handleRemove(p.id)}
                aria-label={sprintf(
                  /* translators: %s: họ tên */
                  __('Gỡ %s', 'laca'),
                  p.full_name
                )}
                className='rounded-full p-0.5 text-ink-muted hover:bg-raised hover:text-danger'>
                <X className='size-3.5' aria-hidden='true' />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className='relative'>
        <Search
          className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted'
          aria-hidden='true'
        />
        <input
          type='search'
          value={query}
          disabled={selectedIds.length >= maxCount}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          placeholder={
            placeholder ??
            __('Gõ tên (có hoặc không dấu) để gắn người liên quan…', 'laca')
          }
          className='vui-input min-h-10 w-full pr-4 pl-9 text-sm'
        />

        {open && (
          <div
            role='listbox'
            className='vui-menu absolute top-full right-0 left-0 z-50 mt-1 max-h-60 overflow-y-auto p-1 shadow-xl'>
            {candidates.length === 0 ? (
              <p className='px-3 py-2 text-xs text-ink-muted'>
                {__('Không tìm thấy thành viên phù hợp.', 'laca')}
              </p>
            ) : (
              candidates.map((p) => {
                const hint = buildPersonDisambiguationHint(
                  p,
                  personsMap,
                  relationships
                )
                return (
                  <button
                    key={p.id}
                    type='button'
                    role='option'
                    aria-selected={false}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      handleAdd(p.id)
                    }}
                    className='flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-fill'>
                    <span className='text-sm font-medium text-ink'>
                      {p.full_name}
                    </span>
                    {hint && (
                      <span className='truncate text-xs text-ink-muted'>
                        {hint}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}
