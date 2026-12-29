'use client'

import { __, sprintf } from '@wordpress/i18n'
import { Check, MoreHorizontal, Pencil, UserPlus, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { updatePerson } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person, Relationship } from '@/types'
import { memberSearchCache } from '@/utils/memberSearchCache'
import {
  formatFamilyRelationSummary,
  formatFamilyRoleBadge,
  formatLifeSpan,
  isPersonDeceased
} from '@/utils/memberTableFormat'
import {
  buildInlineCellPatch,
  type InlineListField
} from '@/utils/quickEditHelpers'

interface MemberTableViewProps {
  persons: Person[]
  groupByGeneration: boolean
  generationSort: 'generation_asc' | 'generation_desc'
  parentsOf: Map<string, string[]>
  spousesOf: Map<string, string[]>
  childrenOf: Map<string, string[]>
  relationships: Relationship[]
  personMap: Map<string, Person>
  canEdit?: boolean
}

interface TableGroup {
  gen: number | null
  persons: Person[]
}

/**
 * Danh sách thành viên phương án B — bảng gọn theo đời (GP-06):
 *  - >= 1024px: 5 cột (Họ tên, Năm sinh – mất, Cha mẹ / vợ chồng, Vai trong họ, Tình trạng)
 *  - 640–1023px: ẩn cột "Vai trong họ"
 *  - <= 639px: danh sách 1 dòng gọn không cuộn ngang (avatar, tên, năm, 1 dòng quan hệ)
 */
export default function MemberTableView({
  persons,
  groupByGeneration,
  generationSort,
  parentsOf,
  spousesOf,
  childrenOf,
  relationships,
  personMap,
  canEdit = false
}: MemberTableViewProps) {
  const { t } = useI18n()
  const { isGuest, settings } = useUser()
  const generationStart = settings.generation_start ?? 1
  const { canEditPerson, refresh } = useSnapshot()
  const {
    setMemberModalId,
    hoverCard,
    quickEditMode,
    openQuickActionMenu,
    openQuickAdd,
    openQuickEdit,
    highlightedPersonId,
    highlightPerson,
    showUndoToast,
    focusRequest
  } = useMemberListView()
  const showQuickControls = quickEditMode && !isGuest
  const containerRef = useRef<HTMLDivElement>(null)

  const [editingCell, setEditingCell] = useState<{
    personId: string
    field: Exclude<InlineListField, 'is_deceased'>
    value: string
  } | null>(null)
  const [cellBusy, setCellBusy] = useState(false)
  const [cellError, setCellError] = useState<string | null>(null)

  const startInlineEdit = (
    person: Person,
    field: Exclude<InlineListField, 'is_deceased'>
  ) => {
    if (cellBusy) return
    setCellError(null)
    let initial = ''
    if (field === 'full_name') initial = person.full_name
    else if (field === 'birth_order')
      initial = person.birth_order != null ? String(person.birth_order) : ''
    else if (field === 'birth_year')
      initial = person.birth_year != null ? String(person.birth_year) : ''
    else if (field === 'death_year')
      initial = person.death_year != null ? String(person.death_year) : ''
    setEditingCell({ personId: person.id, field, value: initial })
  }

  const cancelInlineEdit = () => {
    if (cellBusy) return
    setEditingCell(null)
    setCellError(null)
  }

  const commitInlineEdit = async (
    person: Person,
    field: InlineListField,
    rawValue: string | boolean
  ) => {
    if (cellBusy) return
    const { patch, previous, error } = buildInlineCellPatch(
      person,
      field,
      rawValue
    )
    if (error) {
      setCellError(error)
      return
    }
    if (Object.keys(patch).length === 0) {
      setEditingCell(null)
      setCellError(null)
      return
    }
    setCellBusy(true)
    setCellError(null)
    try {
      await updatePerson(person.id, patch)
      memberSearchCache.clear()
      await refresh()
      setEditingCell(null)
      highlightPerson(person.id)
      const nextName =
        typeof patch.full_name === 'string' ? patch.full_name : person.full_name
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên */
          __('Đã cập nhật "%s".', 'laca'),
          nextName
        ),
        {
          type: 'restore_person_patch',
          personId: person.id,
          fullName: nextName,
          previous
        }
      )
    } catch (err) {
      setCellError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu thay đổi.', 'laca')
      )
    } finally {
      setCellBusy(false)
    }
  }

  useEffect(() => {
    if (!focusRequest) return
    const timer = window.setTimeout(() => {
      const target = containerRef.current?.querySelector(
        `[data-person-id="${CSS.escape(focusRequest.personId)}"]`
      )
      if (target instanceof HTMLElement) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 80)
    return () => window.clearTimeout(timer)
  }, [focusRequest])

  const groups = useMemo<TableGroup[]>(() => {
    if (!groupByGeneration) {
      return [{ gen: null, persons }]
    }
    const map = new Map<number, Person[]>()
    for (const p of persons) {
      const g = p.generation ?? 0
      const list = map.get(g)
      if (list) list.push(p)
      else map.set(g, [p])
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        // GP-14 D7: Nhóm "Chưa rõ đời" (gen === 0) luôn xếp cuối, khớp sortPersonsByGeneration
        if (a === 0 && b === 0) return 0
        if (a === 0) return 1
        if (b === 0) return -1
        return generationSort === 'generation_desc' ? b - a : a - b
      })
      .map(([gen, list]) => ({ gen, persons: list }))
  }, [persons, groupByGeneration, generationSort])

  const renderGroupTitle = (gen: number, count: number) =>
    gen === 0
      ? t('tableUnknownGenHeader', { count })
      : t('tableGenGroupHeader', { generation: gen, count })

  const openDetail = (personId: string) => {
    hoverCard.closeNow()
    setMemberModalId(personId)
  }

  return (
    <div ref={containerRef} className='vui-card overflow-hidden'>
      {/* Desktop & Tablet (>= 640px): bảng gọn theo đời */}
      <div className='hidden sm:block'>
        <table className='gp-table'>
          <thead>
            <tr>
              <th scope='col'>{t('tableColName')}</th>
              <th scope='col'>{t('tableColLifeYears')}</th>
              <th scope='col'>{t('tableColFamilyRel')}</th>
              <th scope='col' className='hidden lg:table-cell'>
                {t('tableColRole')}
              </th>
              <th scope='col'>{t('tableColStatus')}</th>
              {showQuickControls && (
                <th scope='col' className='text-right'>
                  {__('Thao tác', 'laca')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((group, gIdx) => (
              <Fragment key={group.gen ?? `flat-${gIdx}`}>
                {group.gen !== null && (
                  <tr className='gp-table-gen'>
                    <td colSpan={showQuickControls ? 6 : 5}>
                      {renderGroupTitle(group.gen, group.persons.length)}
                    </td>
                  </tr>
                )}
                {group.persons.map((person) => {
                  const dead = isPersonDeceased(person)
                  const lifeSpan = formatLifeSpan(person, t)
                  const relSummary = formatFamilyRelationSummary(
                    person,
                    parentsOf,
                    spousesOf,
                    childrenOf,
                    relationships,
                    personMap,
                    t,
                    generationStart
                  )
                  const roleBadge = formatFamilyRoleBadge(
                    person,
                    spousesOf,
                    relationships,
                    t
                  )
                  const isHighlighted = highlightedPersonId === person.id
                  const rowCanEdit = canEdit || canEditPerson(person.id)
                  const rowBtnLabel = rowCanEdit
                    ? __('Sửa', 'laca')
                    : __('Đề xuất', 'laca')
                  const quickAria = rowCanEdit
                    ? sprintf(
                        /* translators: %s: họ tên thành viên */
                        __('Sửa nhanh %s', 'laca'),
                        person.full_name
                      )
                    : sprintf(
                        /* translators: %s: họ tên thành viên */
                        __('Đề xuất cho %s', 'laca'),
                        person.full_name
                      )
                  return (
                    <tr
                      key={person.id}
                      data-person-id={person.id}
                      className={
                        isHighlighted
                          ? 'bg-primary-soft/40 ring-2 ring-primary/50 ring-inset'
                          : undefined
                      }>
                      <td>
                        {showQuickControls &&
                        rowCanEdit &&
                        editingCell?.personId === person.id &&
                        editingCell.field === 'full_name' ? (
                          <div className='space-y-1'>
                            <div className='flex items-center gap-1'>
                              <input
                                type='text'
                                autoFocus
                                disabled={cellBusy}
                                data-testid={`inline-input-name-${person.id}`}
                                aria-label={__('Họ và tên', 'laca')}
                                value={editingCell.value}
                                onChange={(e) =>
                                  setEditingCell((c) =>
                                    c ? { ...c, value: e.target.value } : c
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    void commitInlineEdit(
                                      person,
                                      'full_name',
                                      editingCell.value
                                    )
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault()
                                    cancelInlineEdit()
                                  }
                                }}
                                className='vui-input min-h-9 w-48 text-sm'
                              />
                              <button
                                type='button'
                                disabled={cellBusy}
                                aria-label={__('Lưu', 'laca')}
                                onClick={() =>
                                  void commitInlineEdit(
                                    person,
                                    'full_name',
                                    editingCell.value
                                  )
                                }
                                className='vui-btn min-h-9 min-w-9 px-1.5'
                                data-variant='primary'
                                data-icon>
                                <Check
                                  className='size-3.5'
                                  aria-hidden='true'
                                />
                              </button>
                              <button
                                type='button'
                                disabled={cellBusy}
                                aria-label={__('Huỷ', 'laca')}
                                onClick={cancelInlineEdit}
                                className='vui-btn min-h-9 min-w-9 px-1.5'
                                data-variant='quiet'
                                data-icon>
                                <X className='size-3.5' aria-hidden='true' />
                              </button>
                            </div>
                            {cellError && (
                              <p role='alert' className='text-xs text-danger'>
                                {cellError}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className='flex items-center gap-2'>
                            <PersonAvatarCircle person={person} size='sm' />
                            <button
                              type='button'
                              onClick={() => openDetail(person.id)}
                              onPointerEnter={(e) =>
                                hoverCard.handlePointerEnter(
                                  person.id,
                                  e.currentTarget,
                                  e.pointerType
                                )
                              }
                              onPointerLeave={() =>
                                hoverCard.handlePointerLeave()
                              }
                              onFocus={(e) =>
                                hoverCard.handleFocus(
                                  person.id,
                                  e.currentTarget
                                )
                              }
                              onBlur={(e) =>
                                hoverCard.handleBlur(
                                  e.relatedTarget as Node | null
                                )
                              }
                              onKeyDown={(e) =>
                                hoverCard.handleAnchorKeyDown(e, person.id)
                              }
                              className='gp-focus rounded text-left font-semibold text-ink transition-colors hover:text-primary hover:underline'>
                              {person.full_name}
                            </button>
                            {showQuickControls && rowCanEdit && (
                              <button
                                type='button'
                                data-testid={`inline-edit-name-${person.id}`}
                                aria-label={sprintf(
                                  /* translators: %s: họ tên thành viên */
                                  __('Sửa tại chỗ tên %s', 'laca'),
                                  person.full_name
                                )}
                                title={__('Sửa họ tên tại chỗ', 'laca')}
                                onClick={() =>
                                  startInlineEdit(person, 'full_name')
                                }
                                className='rounded p-1 text-ink-muted hover:bg-fill hover:text-primary'>
                                <Pencil
                                  className='size-3.5'
                                  aria-hidden='true'
                                />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className='whitespace-nowrap text-ink-muted'>
                        {showQuickControls && rowCanEdit ? (
                          editingCell?.personId === person.id &&
                          (editingCell.field === 'birth_year' ||
                            editingCell.field === 'death_year') ? (
                            <div className='space-y-1'>
                              <div className='flex items-center gap-1'>
                                <input
                                  type='number'
                                  autoFocus
                                  disabled={cellBusy}
                                  min={1000}
                                  max={2100}
                                  data-testid={`inline-input-${editingCell.field}-${person.id}`}
                                  aria-label={
                                    editingCell.field === 'birth_year'
                                      ? __('Năm sinh', 'laca')
                                      : __('Năm mất', 'laca')
                                  }
                                  value={editingCell.value}
                                  onChange={(e) =>
                                    setEditingCell((c) =>
                                      c ? { ...c, value: e.target.value } : c
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      void commitInlineEdit(
                                        person,
                                        editingCell.field,
                                        editingCell.value
                                      )
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault()
                                      cancelInlineEdit()
                                    }
                                  }}
                                  className='vui-input min-h-9 w-24 text-xs'
                                />
                                <button
                                  type='button'
                                  disabled={cellBusy}
                                  aria-label={__('Lưu', 'laca')}
                                  onClick={() =>
                                    void commitInlineEdit(
                                      person,
                                      editingCell.field,
                                      editingCell.value
                                    )
                                  }
                                  className='vui-btn min-h-9 min-w-9 px-1.5'
                                  data-variant='primary'
                                  data-icon>
                                  <Check
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                </button>
                                <button
                                  type='button'
                                  disabled={cellBusy}
                                  aria-label={__('Huỷ', 'laca')}
                                  onClick={cancelInlineEdit}
                                  className='vui-btn min-h-9 min-w-9 px-1.5'
                                  data-variant='quiet'
                                  data-icon>
                                  <X className='size-3.5' aria-hidden='true' />
                                </button>
                              </div>
                              {cellError && (
                                <p role='alert' className='text-xs text-danger'>
                                  {cellError}
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className='inline-flex items-center gap-1'>
                              <button
                                type='button'
                                data-testid={`inline-edit-birth-${person.id}`}
                                title={__('Sửa năm sinh', 'laca')}
                                onClick={() =>
                                  startInlineEdit(person, 'birth_year')
                                }
                                className='rounded px-1.5 py-0.5 text-xs hover:bg-fill hover:text-primary'>
                                {person.birth_year ?? __('+ Sinh', 'laca')}
                              </button>
                              {dead && (
                                <>
                                  <span>–</span>
                                  <button
                                    type='button'
                                    data-testid={`inline-edit-death-${person.id}`}
                                    title={__('Sửa năm mất', 'laca')}
                                    onClick={() =>
                                      startInlineEdit(person, 'death_year')
                                    }
                                    className='rounded px-1.5 py-0.5 text-xs hover:bg-fill hover:text-primary'>
                                    {person.death_year ??
                                      person.death_lunar_year ??
                                      __('? Mất', 'laca')}
                                  </button>
                                </>
                              )}
                            </div>
                          )
                        ) : (
                          lifeSpan
                        )}
                      </td>
                      <td className='text-ink'>{relSummary}</td>
                      <td className='hidden whitespace-nowrap lg:table-cell'>
                        {showQuickControls &&
                        rowCanEdit &&
                        !person.is_in_law &&
                        editingCell?.personId === person.id &&
                        editingCell.field === 'birth_order' ? (
                          <div className='space-y-1'>
                            <div className='flex items-center gap-1'>
                              <input
                                type='number'
                                autoFocus
                                disabled={cellBusy}
                                min={1}
                                max={100}
                                data-testid={`inline-input-order-${person.id}`}
                                aria-label={__('Thứ tự trong nhà', 'laca')}
                                value={editingCell.value}
                                onChange={(e) =>
                                  setEditingCell((c) =>
                                    c ? { ...c, value: e.target.value } : c
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    void commitInlineEdit(
                                      person,
                                      'birth_order',
                                      editingCell.value
                                    )
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault()
                                    cancelInlineEdit()
                                  }
                                }}
                                className='vui-input min-h-9 w-20 text-xs'
                              />
                              <button
                                type='button'
                                disabled={cellBusy}
                                aria-label={__('Lưu', 'laca')}
                                onClick={() =>
                                  void commitInlineEdit(
                                    person,
                                    'birth_order',
                                    editingCell.value
                                  )
                                }
                                className='vui-btn min-h-9 min-w-9 px-1.5'
                                data-variant='primary'
                                data-icon>
                                <Check
                                  className='size-3.5'
                                  aria-hidden='true'
                                />
                              </button>
                              <button
                                type='button'
                                disabled={cellBusy}
                                aria-label={__('Huỷ', 'laca')}
                                onClick={cancelInlineEdit}
                                className='vui-btn min-h-9 min-w-9 px-1.5'
                                data-variant='quiet'
                                data-icon>
                                <X className='size-3.5' aria-hidden='true' />
                              </button>
                            </div>
                            {cellError && (
                              <p role='alert' className='text-xs text-danger'>
                                {cellError}
                              </p>
                            )}
                          </div>
                        ) : showQuickControls &&
                          rowCanEdit &&
                          !person.is_in_law ? (
                          <button
                            type='button'
                            data-testid={`inline-edit-order-${person.id}`}
                            title={__('Sửa thứ tự trong nhà', 'laca')}
                            onClick={() =>
                              startInlineEdit(person, 'birth_order')
                            }
                            className='rounded hover:ring-1 hover:ring-primary'>
                            {roleBadge ? (
                              <span className='gp-badge gp-badge--gen'>
                                {roleBadge.label}
                              </span>
                            ) : (
                              <span className='px-1.5 py-0.5 text-xs text-ink-muted hover:text-primary'>
                                {__('+ Thứ tự', 'laca')}
                              </span>
                            )}
                          </button>
                        ) : (
                          roleBadge && (
                            <span
                              className={`gp-badge ${
                                roleBadge.tone === 'inlaw'
                                  ? 'gp-badge--inlaw'
                                  : 'gp-badge--gen'
                              }`}>
                              {roleBadge.label}
                            </span>
                          )
                        )}
                      </td>
                      <td className='whitespace-nowrap'>
                        {showQuickControls && rowCanEdit ? (
                          <button
                            type='button'
                            disabled={cellBusy}
                            data-testid={`inline-toggle-deceased-${person.id}`}
                            title={
                              dead
                                ? __('Bấm để đánh dấu còn sống', 'laca')
                                : __('Bấm để đánh dấu đã mất', 'laca')
                            }
                            onClick={() =>
                              void commitInlineEdit(
                                person,
                                'is_deceased',
                                !dead
                              )
                            }
                            className='rounded transition-opacity hover:opacity-80'>
                            <span
                              className={`gp-badge ${
                                dead ? 'gp-badge--dead' : 'gp-badge--alive'
                              }`}>
                              {dead
                                ? t('tableStatusDeceased')
                                : t('tableStatusAlive')}
                            </span>
                          </button>
                        ) : (
                          <span
                            className={`gp-badge ${
                              dead ? 'gp-badge--dead' : 'gp-badge--alive'
                            }`}>
                            {dead
                              ? t('tableStatusDeceased')
                              : t('tableStatusAlive')}
                          </span>
                        )}
                      </td>
                      {showQuickControls && (
                        <td className='whitespace-nowrap'>
                          <div className='flex items-center justify-end gap-1.5'>
                            {rowCanEdit && (
                              <button
                                type='button'
                                data-testid={`quick-add-child-${person.id}`}
                                onClick={() => openQuickAdd('child', person)}
                                aria-label={sprintf(
                                  /* translators: %s: họ tên thành viên */
                                  __('Thêm con cho %s', 'laca'),
                                  person.full_name
                                )}
                                className='vui-btn min-h-11 px-2.5 text-xs'
                                data-variant='secondary'>
                                <UserPlus
                                  className='size-3.5 text-primary'
                                  aria-hidden='true'
                                />
                                <span className='hidden xl:inline'>
                                  {__('Thêm con', 'laca')}
                                </span>
                              </button>
                            )}
                            <button
                              type='button'
                              data-testid={`quick-edit-btn-${person.id}`}
                              aria-label={quickAria}
                              onClick={(e) =>
                                openQuickActionMenu(person, e.currentTarget)
                              }
                              className='vui-btn min-h-11 px-2.5 text-xs'
                              data-variant='secondary'>
                              <MoreHorizontal
                                className='size-4'
                                aria-hidden='true'
                              />
                              <span>{rowBtnLabel}</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile (<= 639px): mỗi người 1 dòng danh sách gọn, tuyệt đối không cuộn ngang */}
      <div className='divide-y divide-line sm:hidden'>
        {groups.map((group, gIdx) => (
          <Fragment key={group.gen ?? `m-flat-${gIdx}`}>
            {group.gen !== null && (
              <div className='bg-sunken px-3.5 py-2 font-display text-[15px] font-bold text-primary'>
                {renderGroupTitle(group.gen, group.persons.length)}
              </div>
            )}
            {group.persons.map((person) => {
              const lifeSpan = formatLifeSpan(person, t)
              const relSummary = formatFamilyRelationSummary(
                person,
                parentsOf,
                spousesOf,
                childrenOf,
                relationships,
                personMap,
                t,
                generationStart
              )
              const isHighlighted = highlightedPersonId === person.id
              const rowCanEdit = canEdit || canEditPerson(person.id)
              const quickAria = rowCanEdit
                ? sprintf(
                    /* translators: %s: họ tên thành viên */
                    __('Sửa nhanh %s', 'laca'),
                    person.full_name
                  )
                : sprintf(
                    /* translators: %s: họ tên thành viên */
                    __('Đề xuất cho %s', 'laca'),
                    person.full_name
                  )
              return (
                <div
                  key={person.id}
                  data-person-id={person.id}
                  className={`flex items-center gap-2 pr-2 transition-colors hover:bg-canvas ${
                    isHighlighted ? 'bg-primary-soft/40' : ''
                  }`}>
                  <button
                    type='button'
                    onClick={() => openDetail(person.id)}
                    className='gp-focus flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left'>
                    <PersonAvatarCircle person={person} size='sm' />
                    <div className='min-w-0 flex-1'>
                      <div className='flex items-baseline justify-between gap-2'>
                        <span className='truncate font-semibold text-ink'>
                          {person.full_name}
                        </span>
                        <span className='shrink-0 text-xs text-ink-muted'>
                          {lifeSpan}
                        </span>
                      </div>
                      <p className='mt-0.5 truncate text-xs text-ink-muted'>
                        {relSummary}
                      </p>
                    </div>
                  </button>
                  {showQuickControls && (
                    <div className='flex shrink-0 items-center gap-1'>
                      {rowCanEdit && (
                        <button
                          type='button'
                          data-testid={`quick-edit-info-m-${person.id}`}
                          aria-label={sprintf(
                            /* translators: %s: họ tên thành viên */
                            __('Sửa nhanh thông tin %s', 'laca'),
                            person.full_name
                          )}
                          onClick={() => openQuickEdit(person, 'info')}
                          className='vui-btn min-h-11 min-w-11 shrink-0 px-2 text-xs'
                          data-variant='secondary'>
                          <Pencil className='size-4' aria-hidden='true' />
                        </button>
                      )}
                      <button
                        type='button'
                        data-testid={`quick-edit-btn-m-${person.id}`}
                        aria-label={quickAria}
                        onClick={(e) =>
                          openQuickActionMenu(person, e.currentTarget)
                        }
                        className='vui-btn min-h-11 min-w-11 shrink-0 px-2.5 text-xs'
                        data-variant='secondary'>
                        <MoreHorizontal className='size-4' aria-hidden='true' />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}
