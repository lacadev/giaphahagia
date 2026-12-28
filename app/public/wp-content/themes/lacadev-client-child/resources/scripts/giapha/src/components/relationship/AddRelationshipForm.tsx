'use client'

import { useId, useState, type RefObject } from 'react'

import ChildCoParentFields from '@/components/relationship/ChildCoParentFields'
import MarriageStatusFields from '@/components/relationship/MarriageStatusFields'
import { useI18n } from '@/lib/i18n/useI18n'
import { ChildKind, MarriageStatus, Person, RelationshipType } from '@/types'
import { formatDisplayDate } from '@/utils/dateHelpers'
import { MAX_NOTE } from '@/utils/limits'
import { isImeComposing, pickerKeyNavigation } from '@/utils/pickerNavigation'
import type { CoParentSpouseInput } from '@/utils/relationships/coParent'

interface AddRelationshipFormProps {
  anchorPerson?: Person
  anchorSpouses?: CoParentSpouseInput[]
  selfHasAnyParent?: boolean
  selectedParentPerson?: Person | null
  selectedParentSpouses?: CoParentSpouseInput[]
  allPersons?: PickerPerson[]
  newRelNote: string
  onNoteChange: (value: string) => void
  newRelDirection: 'parent' | 'child' | 'spouse'
  onDirectionChange: (value: 'parent' | 'child' | 'spouse') => void
  newRelType: RelationshipType
  onTypeChange: (value: RelationshipType) => void
  childKind?: ChildKind
  onChildKindChange?: (kind: ChildKind, nextDefault: string) => void
  otherParentId?: string
  onOtherParentChange?: (val: string) => void
  showCoParentError?: boolean
  coParentSelectRef?: RefObject<HTMLSelectElement | null>
  marriageStatus?: MarriageStatus
  onMarriageStatusChange?: (status: MarriageStatus) => void
  marriageEndedYear?: string
  onMarriageEndedYearChange?: (year: string) => void
  searchTerm: string
  onSearchTermChange: (value: string) => void
  searchResults: PickerPerson[]
  recentMembers: PickerPerson[]
  selectedTargetId: string | null
  onTargetSelect: (person: PickerPerson) => void
  processing: boolean
  onSave: () => void
  onCancel: () => void
}

/** The few person fields the relationship picker lists and needs to choose one. */
export type PickerPerson = Pick<
  Person,
  | 'id'
  | 'full_name'
  | 'gender'
  | 'birth_year'
  | 'birth_month'
  | 'birth_day'
  | 'other_names'
>

export default function AddRelationshipForm({
  anchorPerson,
  anchorSpouses = [],
  selfHasAnyParent = false,
  selectedParentPerson = null,
  selectedParentSpouses = [],
  allPersons = [],
  newRelNote,
  onNoteChange,
  newRelDirection,
  onDirectionChange,
  newRelType,
  onTypeChange,
  childKind = 'ruot',
  onChildKindChange,
  otherParentId = '',
  onOtherParentChange,
  showCoParentError = false,
  coParentSelectRef,
  marriageStatus = 'active',
  onMarriageStatusChange,
  marriageEndedYear = '',
  onMarriageEndedYearChange,
  searchTerm,
  onSearchTermChange,
  searchResults,
  recentMembers,
  selectedTargetId,
  onTargetSelect,
  processing,
  onSave,
  onCancel
}: AddRelationshipFormProps) {
  const { t } = useI18n()
  const listId = useId()
  const [active, setActive] = useState(0)
  // Escape or a choice hides the list until the text changes again.
  const [dismissed, setDismissed] = useState(false)

  const showingRecent =
    searchResults.length === 0 &&
    searchTerm.length === 0 &&
    !selectedTargetId &&
    recentMembers.length > 0
  const options = searchResults.length > 0 ? searchResults : recentMembers
  const listOpen = !dismissed && (searchResults.length > 0 || showingRecent)
  const optionId = (i: number) => `${listId}-opt-${i}`

  const choose = (p: PickerPerson) => {
    onTargetSelect(p)
    setDismissed(true)
  }

  const onSearchKeyDown = (e: React.KeyboardEvent) => {
    if (!listOpen || isImeComposing(e)) return
    const result = pickerKeyNavigation(e.key, active, options.length)
    if (!result.handled) return
    e.preventDefault()
    setActive(Math.max(result.active, 0))
    if (result.action === 'close') setDismissed(true)
    else if (result.action === 'select') choose(options[result.active])
  }

  return (
    <div className='mt-4 rounded-lg border border-line bg-fill p-4 [--vui-focus-gap:var(--vui-color-bg-raised)] sm:p-5'>
      <h4 className='mb-3 text-base font-semibold text-ink'>
        {t('relationshipAddTitle')}
      </h4>

      <div className='space-y-3'>
        <div className='vui-field'>
          <label htmlFor='rel-note' className='vui-label'>
            {t('relationshipNote')}
          </label>
          <input
            id='rel-note'
            name='rel-note'
            type='text'
            placeholder={t('relationshipNotePlaceholder')}
            maxLength={MAX_NOTE}
            value={newRelNote}
            onChange={(e) => onNoteChange(e.target.value)}
            className='vui-input w-full'
          />
        </div>

        <div className='vui-field'>
          <label htmlFor='rel-direction' className='vui-label'>
            {t('relationshipType')}
          </label>
          <div className='vui-select-wrap'>
            <select
              id='rel-direction'
              name='rel-direction'
              value={newRelDirection}
              onChange={(e) =>
                onDirectionChange(
                  e.target.value as 'parent' | 'child' | 'spouse'
                )
              }
              className='vui-select w-full'>
              <option value='parent'>{t('relationParentOption')}</option>
              <option value='spouse'>{t('relationSpouseOption')}</option>
              <option value='child'>{t('relationChildOption')}</option>
            </select>
          </div>
        </div>

        {/* Child Type Sub-selection (chỉ hiện select cũ khi con đã có ít nhất 1 cha/mẹ) */}
        {newRelDirection === 'parent' && selfHasAnyParent && (
          <div className='vui-field'>
            <label htmlFor='rel-type' className='vui-label'>
              {t('relationshipDetails')}
            </label>
            <div className='vui-select-wrap'>
              <select
                id='rel-type'
                name='rel-type'
                value={newRelType}
                onChange={(e) =>
                  onTypeChange(e.target.value as RelationshipType)
                }
                className='vui-select w-full'>
                <option value='biological_child'>{t('biologicalChild')}</option>
                <option value='adopted_child'>{t('adoptedChild')}</option>
              </select>
            </div>
          </div>
        )}

        {newRelDirection === 'child' &&
          anchorPerson &&
          onChildKindChange &&
          onOtherParentChange && (
            <ChildCoParentFields
              ref={coParentSelectRef}
              idPrefix='add-rel'
              anchor={anchorPerson}
              spouses={anchorSpouses}
              allPersons={allPersons}
              childKind={childKind}
              selectedValue={otherParentId}
              onChildKindChange={onChildKindChange}
              onSelectedValueChange={onOtherParentChange}
              showError={showCoParentError}
              disabled={processing}
            />
          )}

        {newRelDirection === 'spouse' &&
          onMarriageStatusChange &&
          onMarriageEndedYearChange && (
            <MarriageStatusFields
              idPrefix='add-rel-marriage'
              status={marriageStatus}
              endedYear={marriageEndedYear}
              onStatusChange={onMarriageStatusChange}
              onEndedYearChange={onMarriageEndedYearChange}
              disabled={processing}
            />
          )}

        <div className='vui-field'>
          <label htmlFor='rel-search' className='vui-label'>
            {t('searchRelative')}
          </label>
          <input
            id='rel-search'
            name='rel-search'
            type='text'
            placeholder={t('searchRelativePlaceholder')}
            value={searchTerm}
            role='combobox'
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-autocomplete='list'
            aria-activedescendant={listOpen ? optionId(active) : undefined}
            autoComplete='off'
            onKeyDown={onSearchKeyDown}
            onChange={(e) => {
              onSearchTermChange(e.target.value)
              setActive(0)
              setDismissed(false)
            }}
            className='vui-input w-full'
          />
          {/* Search Results Dropdown */}
          {listOpen && (
            <div className='mt-2 max-h-62.5 overflow-y-auto rounded-md border border-line bg-raised'>
              <div
                id={`${listId}-label`}
                className='sticky top-0 z-10 border-b border-line bg-raised px-3 py-1.5 text-sm font-medium text-ink-muted'>
                {searchResults.length > 0
                  ? t('searchResults')
                  : t('recentMembers')}
              </div>
              <ul
                id={listId}
                role='listbox'
                aria-labelledby={`${listId}-label`}>
                {options.map((p, i) => (
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- phím Arrow/Enter được xử lý trên combobox input theo ARIA listbox
                  <li
                    key={p.id}
                    id={optionId(i)}
                    role='option'
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(p)}
                    className={`flex cursor-pointer items-center justify-between border-b border-line px-3 py-2 text-sm last:border-0 hover:bg-primary-soft ${
                      i === active ? 'bg-primary-soft' : ''
                    }`}>
                    <div className='flex items-center gap-2'>
                      <span
                        aria-hidden='true'
                        className={`flex size-3 shrink-0 items-center justify-center rounded-full text-sm font-medium text-canvas ${
                          p.gender === 'male'
                            ? 'bg-info'
                            : p.gender === 'female'
                            ? 'bg-highlight'
                            : 'bg-ink-muted'
                        }`}>
                        {p.gender === 'male'
                          ? '♂'
                          : p.gender === 'female'
                          ? '♀'
                          : '?'}
                      </span>
                      <span className='font-medium text-ink'>
                        {p.full_name}
                      </span>
                    </div>
                    <span className='text-sm text-ink-muted'>
                      {formatDisplayDate(
                        p.birth_year,
                        p.birth_month,
                        p.birth_day,
                        t
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p role='status' aria-live='polite' className='sr-only'>
            {listOpen ? t('pickerResultsCount', { count: options.length }) : ''}
          </p>
          {selectedTargetId && (
            <p className='mt-1 text-sm text-success'>
              {t('selectedPerson', { name: searchTerm })}
            </p>
          )}
        </div>

        {/* Hướng Cha/Mẹ khi người con chưa có cha/mẹ nào: áp luật H1 theo người cha/mẹ vừa chọn */}
        {newRelDirection === 'parent' &&
          !selfHasAnyParent &&
          selectedParentPerson &&
          onChildKindChange &&
          onOtherParentChange && (
            <ChildCoParentFields
              ref={coParentSelectRef}
              idPrefix='add-rel-parent'
              anchor={selectedParentPerson}
              spouses={selectedParentSpouses}
              allPersons={allPersons}
              childKind={childKind}
              selectedValue={otherParentId}
              onChildKindChange={onChildKindChange}
              onSelectedValueChange={onOtherParentChange}
              showError={showCoParentError}
              disabled={processing}
            />
          )}

        <div className='flex gap-2 pt-2'>
          <button
            type='button'
            onClick={onSave}
            disabled={!selectedTargetId || processing}
            className='vui-btn flex-1'
            data-variant='primary'>
            {processing ? t('saving') : t('save')}
          </button>
          <button
            type='button'
            onClick={onCancel}
            className='vui-btn'
            data-variant='secondary'>
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
