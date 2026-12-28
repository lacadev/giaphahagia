'use client'

import { __ } from '@wordpress/i18n'
import { m } from 'framer-motion'
import { Plus, Trash2, Users } from 'lucide-react'
import { useMemo } from 'react'

import { formSectionVariants } from '@/components/member/memberFormStyles'
import PersonSelector from '@/components/PersonSelector'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Gender, Person, Relationship } from '@/types'
import {
  createEmptyDraftRow,
  expandDraftRelationships,
  findDuplicateTargetIds,
  type DraftRelationshipRole,
  type DraftRelationshipRow
} from '@/utils/memberForm/relationships'
import { suggestNextSpouseOrder } from '@/utils/quickEditHelpers'

interface MemberRelationshipsFieldProps {
  gender: Gender
  persons: Person[]
  relationships: Relationship[]
  rows: DraftRelationshipRow[]
  onRowsChange: (rows: DraftRelationshipRow[]) => void
}

function getParentLabelKey(gender: Gender) {
  if (gender === 'male') return 'memberFormRoleFather' as const
  if (gender === 'female') return 'memberFormRoleMother' as const
  return 'memberFormRoleParent' as const
}

function getSpouseLabelKey(gender: Gender) {
  if (gender === 'male') return 'memberFormRoleHusband' as const
  if (gender === 'female') return 'memberFormRoleWife' as const
  return 'memberFormRoleSpouse' as const
}

export default function MemberRelationshipsField({
  gender,
  persons,
  relationships,
  rows,
  onRowsChange
}: MemberRelationshipsFieldProps) {
  const { t } = useI18n()

  const personsById = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )

  const spousesByPersonId = useMemo(() => {
    const map = new Map<string, Person[]>()
    for (const r of relationships) {
      if (r.type !== 'marriage') continue
      const pA = personsById.get(r.person_a)
      const pB = personsById.get(r.person_b)
      if (pA && pB) {
        if (!map.has(pA.id)) map.set(pA.id, [])
        if (!map.get(pA.id)!.some((s) => s.id === pB.id)) {
          map.get(pA.id)!.push(pB)
        }
        if (!map.has(pB.id)) map.set(pB.id, [])
        if (!map.get(pB.id)!.some((s) => s.id === pA.id)) {
          map.get(pB.id)!.push(pA)
        }
      }
    }
    return map
  }, [relationships, personsById])

  const resolved = useMemo(() => expandDraftRelationships(rows), [rows])
  const duplicateTargets = useMemo(
    () => findDuplicateTargetIds(resolved),
    [resolved]
  )

  const parentLabel = t(getParentLabelKey(gender))
  const spouseLabel = t(getSpouseLabelKey(gender))
  const childLabel = t('memberFormRoleChild')

  const updateRow = (rowId: string, patch: Partial<DraftRelationshipRow>) => {
    onRowsChange(rows.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)))
  }

  const removeRow = (rowId: string) => {
    onRowsChange(rows.filter((r) => r.rowId !== rowId))
  }

  const addRow = () => {
    const nextId = `rel-row-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`
    onRowsChange([...rows, createEmptyDraftRow(nextId)])
  }

  const toggleCoParent = (row: DraftRelationshipRow, spouseId: string) => {
    const exists = row.coParentIds.includes(spouseId)
    const nextCoParents = exists
      ? row.coParentIds.filter((id) => id !== spouseId)
      : [...row.coParentIds, spouseId]
    updateRow(row.rowId, { coParentIds: nextCoParents })
  }

  const otherSelectedIds = (currentRowId: string) => {
    const set = new Set<string>()
    for (const r of rows) {
      if (r.rowId === currentRowId) continue
      if (r.targetId) set.add(r.targetId)
      for (const coId of r.coParentIds) set.add(coId)
    }
    return set
  }

  return (
    <m.div
      variants={formSectionVariants}
      initial='hidden'
      animate='show'
      transition={{ delay: 0.05 }}
      className='vui-card p-5 sm:p-8'>
      <div className='mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4'>
        <div>
          <h3 className='flex items-center gap-2 font-display text-lg font-semibold text-ink sm:text-xl'>
            <Users className='size-5 text-primary' aria-hidden='true' />
            {t('memberFormRelationshipsTitle')}
          </h3>
          <p className='mt-1 text-sm text-ink-muted'>
            {t('memberFormRelationshipsHint')}
          </p>
        </div>
        <button
          type='button'
          onClick={addRow}
          className='vui-btn shrink-0'
          data-variant='secondary'
          data-size='sm'>
          <Plus className='size-4' aria-hidden='true' />
          {t('memberFormAddRelationship')}
        </button>
      </div>

      {rows.length > 0 && (
        <div className='space-y-4'>
          {rows.map((row, idx) => {
            const targetSpouses =
              row.role === 'child_of' && row.targetId
                ? spousesByPersonId.get(row.targetId) ?? []
                : []
            const alreadyInOtherRows = otherSelectedIds(row.rowId)
            const selectableSpouses = targetSpouses.filter(
              (s) => !alreadyInOtherRows.has(s.id)
            )

            return (
              <div
                key={row.rowId}
                className='rounded-lg border border-line bg-fill/50 p-3.5 sm:p-4'>
                <div className='flex flex-col gap-3 lg:flex-row lg:items-center'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='text-sm font-medium whitespace-nowrap text-ink-muted'>
                      {t('memberFormPersonIs')}
                    </span>

                    <div className='vui-select-wrap'>
                      <select
                        id={`member-rel-role-${idx}`}
                        aria-label={`${t('memberFormPersonIs')} #${idx + 1}`}
                        value={row.role}
                        onChange={(e) => {
                          const nextRole = e.target
                            .value as DraftRelationshipRole
                          let nextCoParents: string[] = []
                          if (nextRole === 'child_of' && row.targetId) {
                            const candidates = (
                              spousesByPersonId.get(row.targetId) ?? []
                            ).filter((s) => !alreadyInOtherRows.has(s.id))
                            if (candidates.length === 1) {
                              nextCoParents = [candidates[0].id]
                            }
                          }
                          updateRow(row.rowId, {
                            role: nextRole,
                            coParentIds: nextCoParents
                          })
                        }}
                        className='vui-select'>
                        <option value='parent_of'>{parentLabel}</option>
                        <option value='child_of'>{childLabel}</option>
                        <option value='spouse_of'>{spouseLabel}</option>
                      </select>
                    </div>

                    {row.role === 'child_of' && (
                      <div className='vui-select-wrap'>
                        <select
                          id={`member-rel-kind-${idx}`}
                          aria-label={t('relationshipDetails')}
                          value={row.childKind}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              childKind: e.target.value as
                                | 'biological_child'
                                | 'adopted_child'
                            })
                          }
                          className='vui-select'>
                          <option value='biological_child'>
                            {t('biologicalChild')}
                          </option>
                          <option value='adopted_child'>
                            {t('adoptedChild')}
                          </option>
                        </select>
                      </div>
                    )}

                    {row.role === 'spouse_of' && (
                      <div className='vui-select-wrap'>
                        <select
                          id={`member-rel-spouse-order-${idx}`}
                          aria-label={__('Thứ bậc hôn nhân', 'laca')}
                          value={row.note ?? ''}
                          onChange={(e) =>
                            updateRow(row.rowId, { note: e.target.value })
                          }
                          className='vui-select'>
                          <option value=''>
                            {__('— Không ghi —', 'laca')}
                          </option>
                          <option value='Vợ cả'>{__('Vợ cả', 'laca')}</option>
                          <option value='Vợ hai'>{__('Vợ hai', 'laca')}</option>
                          <option value='Vợ ba'>{__('Vợ ba', 'laca')}</option>
                          <option value='Vợ kế'>{__('Vợ kế', 'laca')}</option>
                          <option value='Chồng'>{__('Chồng', 'laca')}</option>
                        </select>
                      </div>
                    )}

                    <span className='text-sm font-medium whitespace-nowrap text-ink-muted'>
                      {t('memberFormOf')}
                    </span>
                  </div>

                  <div className='flex min-w-0 flex-1 items-center gap-2'>
                    <div className='min-w-0 flex-1'>
                      <PersonSelector
                        persons={persons}
                        selectedId={row.targetId}
                        onSelect={(id) => {
                          const existingSpouses = id
                            ? spousesByPersonId.get(id) ?? []
                            : []
                          let nextCoParents: string[] = []
                          if (row.role === 'child_of' && id) {
                            const candidates = existingSpouses.filter(
                              (s) => !alreadyInOtherRows.has(s.id)
                            )
                            if (candidates.length === 1) {
                              nextCoParents = [candidates[0].id]
                            }
                          }
                          updateRow(row.rowId, {
                            targetId: id,
                            coParentIds: nextCoParents,
                            ...(row.role === 'spouse_of'
                              ? {
                                  note: suggestNextSpouseOrder(
                                    existingSpouses.length,
                                    gender
                                  )
                                }
                              : {})
                          })
                        }}
                        placeholder={t('memberFormChooseRelative')}
                        className='w-full'
                      />
                    </div>
                    <button
                      type='button'
                      onClick={() => removeRow(row.rowId)}
                      className='vui-btn shrink-0 text-ink-muted hover:text-danger'
                      data-variant='quiet'
                      data-size='sm'
                      data-icon
                      aria-label={t('memberFormRemoveRelationship')}
                      title={t('memberFormRemoveRelationship')}>
                      <Trash2 className='size-4' aria-hidden='true' />
                    </button>
                  </div>
                </div>

                {selectableSpouses.length > 0 && (
                  <div className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-sm'>
                    <span className='font-medium text-ink-muted'>
                      {t('memberFormAlsoChildOf')}
                    </span>
                    {selectableSpouses.map((spouse) => {
                      const checkId = `member-rel-coparent-${row.rowId}-${spouse.id}`
                      return (
                        <label
                          key={spouse.id}
                          htmlFor={checkId}
                          className='vui-check text-sm'>
                          <input
                            id={checkId}
                            type='checkbox'
                            className='vui-checkbox'
                            checked={row.coParentIds.includes(spouse.id)}
                            onChange={() => toggleCoParent(row, spouse.id)}
                          />
                          <span>
                            {spouse.full_name}
                            {spouse.birth_year ? ` (${spouse.birth_year})` : ''}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {duplicateTargets.length > 0 && (
        <div role='alert' className='vui-alert mt-4' data-tone='danger'>
          <p className='vui-alert-text'>
            {t('memberFormDuplicateTargetError')}
          </p>
        </div>
      )}

      {persons.length > 0 && resolved.length === 0 && (
        <div role='status' className='vui-alert mt-4' data-tone='accent'>
          <p className='vui-alert-text'>
            {t('memberFormNoRelationshipSoftWarning')}
          </p>
        </div>
      )}
    </m.div>
  )
}
