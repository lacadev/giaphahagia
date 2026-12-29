import { __, sprintf } from '@wordpress/i18n'
import { CheckCircle2, Crop, Plus, Trash2, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

import AvatarCropDialog from '@/components/media/AvatarCropDialog'
import ChildCoParentFields from '@/components/relationship/ChildCoParentFields'
import { fetchGuestToken, postGuestSubmission } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { useSearchParams } from '@/shims/next/navigation'
import type { ChildKind, Gender, Person } from '@/types'
import { readBlobAsDataUrl } from '@/utils/avatarCrop'
import { IMAGE_ACCEPT, readImageType } from '@/utils/imageUpload'
import { formatBirthOrderHint } from '@/utils/kinship/householdRank'
import {
  buildChildRelationPayload,
  buildCoParentSpouseInputs,
  resolveCoParentRule
} from '@/utils/relationships/coParent'

interface DraftRel {
  relation: 'child' | 'parent' | 'spouse'
  related_person_id: string
  subtype: 'biological_child' | 'adopted_child'
  child_kind?: ChildKind
  other_parent_id?: string
}

export default function ContributeMemberPage() {
  const searchParams = useSearchParams()
  const editTargetId = searchParams?.get('edit') || ''
  const prefillField = searchParams?.get('field') || ''
  const prefillRelatedId = searchParams?.get('related') || ''
  const prefillKind = searchParams?.get('kind') || ''
  const prefillDeceased =
    searchParams?.get('deceased') === '1' ||
    prefillField === 'deceased_missing_death_date'
  const { persons, relationships } = useSnapshot()

  const targetPerson = useMemo(
    () =>
      editTargetId ? persons.find((p) => p.id === editTargetId) || null : null,
    [editTargetId, persons]
  )
  const isEditMode = Boolean(targetPerson)

  const [fullName, setFullName] = useState('')
  const [otherNames, setOtherNames] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  const [birthYear, setBirthYear] = useState('')
  const [birthMonth, setBirthMonth] = useState('')
  const [birthDay, setBirthDay] = useState('')
  const [birthTime, setBirthTime] = useState('')
  const [birthOrder, setBirthOrder] = useState('')
  const [proposedParentId, setProposedParentId] = useState('')
  const [isDeceased, setIsDeceased] = useState(false)
  const [deathYear, setDeathYear] = useState('')
  const [deathMonth, setDeathMonth] = useState('')
  const [deathDay, setDeathDay] = useState('')
  const [deathTime, setDeathTime] = useState('')
  const [burialPlace, setBurialPlace] = useState('')
  const [graveArea, setGraveArea] = useState('')
  const [graveRow, setGraveRow] = useState('')
  const [graveNumber, setGraveNumber] = useState('')
  const [note, setNote] = useState('')
  const [relations, setRelations] = useState<DraftRel[]>(() => {
    if (!prefillRelatedId) return []
    if (
      prefillKind === 'spouse' ||
      prefillKind === 'parent' ||
      prefillKind === 'child'
    ) {
      return [
        {
          relation: prefillKind,
          related_person_id: prefillRelatedId,
          subtype: 'biological_child'
        }
      ]
    }
    return [
      {
        relation: 'child',
        related_person_id: prefillRelatedId,
        subtype: 'biological_child'
      }
    ]
  })
  const [siblingPrefilled, setSiblingPrefilled] = useState(false)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null)
  const [cropSource, setCropSource] = useState<{
    src: string
    fileName: string
  } | null>(null)

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreviewUrl(null)
      return
    }
    let cancelled = false
    readBlobAsDataUrl(avatarFile)
      .then((url) => {
        if (!cancelled) setAvatarPreviewUrl(url)
      })
      .catch(() => {
        if (!cancelled) setAvatarPreviewUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [avatarFile])

  const closeAvatarCrop = () => {
    setCropSource(null)
  }

  const handleGuestAvatarPick = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 20 * 1024 * 1024) {
      setError(__('Ảnh vượt quá kích thước cho phép (tối đa 20 MB).', 'laca'))
      return
    }
    if (!(await readImageType(file))) {
      setError(__('Tệp tải lên phải là ảnh hợp lệ (JPG, PNG, WebP).', 'laca'))
      return
    }
    setError(null)
    try {
      const dataUrl = await readBlobAsDataUrl(file)
      setCropSource({
        src: dataUrl,
        fileName: file.name || 'avatar'
      })
    } catch {
      setError(__('Tệp tải lên phải là ảnh hợp lệ (JPG, PNG, WebP).', 'laca'))
    }
  }
  const [submitterName, setSubmitterName] = useState('')
  const [submitterContact, setSubmitterContact] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [submitterNote, setSubmitterNote] = useState('')
  const [hpWebsite, setHpWebsite] = useState('')
  const [formToken, setFormToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showRelCoParentErrors, setShowRelCoParentErrors] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [doneCode, setDoneCode] = useState<string | null>(null)

  const personsMap = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )

  useEffect(() => {
    if (targetPerson) {
      setFullName(targetPerson.full_name || '')
      setOtherNames(targetPerson.other_names || '')
      setGender(targetPerson.gender || 'male')
      setBirthYear(
        targetPerson.birth_year ? String(targetPerson.birth_year) : ''
      )
      setBirthMonth(
        targetPerson.birth_month ? String(targetPerson.birth_month) : ''
      )
      setBirthDay(targetPerson.birth_day ? String(targetPerson.birth_day) : '')
      setBirthTime(targetPerson.birth_time || '')
      setBirthOrder(
        targetPerson.birth_order ? String(targetPerson.birth_order) : ''
      )
      setIsDeceased(Boolean(targetPerson.is_deceased) || prefillDeceased)
      setDeathYear(
        targetPerson.death_year ? String(targetPerson.death_year) : ''
      )
      setDeathMonth(
        targetPerson.death_month ? String(targetPerson.death_month) : ''
      )
      setDeathDay(targetPerson.death_day ? String(targetPerson.death_day) : '')
      setDeathTime(targetPerson.death_time || '')
      setBurialPlace(targetPerson.burial_place || '')
      setGraveArea(targetPerson.grave_area || '')
      setGraveRow(targetPerson.grave_row || '')
      setGraveNumber(targetPerson.grave_number || '')
      setNote(targetPerson.note || '')
    }
  }, [targetPerson, prefillDeceased])

  useEffect(() => {
    if (
      isEditMode ||
      siblingPrefilled ||
      prefillKind !== 'sibling' ||
      !prefillRelatedId ||
      relationships.length === 0
    ) {
      return
    }
    const parentIds = Array.from(
      new Set(
        relationships
          .filter(
            (r) =>
              (r.type === 'biological_child' || r.type === 'adopted_child') &&
              r.person_b === prefillRelatedId
          )
          .map((r) => r.person_a)
      )
    )
    if (parentIds.length > 0) {
      setRelations(
        parentIds.map((pid) => ({
          relation: 'child' as const,
          related_person_id: pid,
          subtype: 'biological_child' as const
        }))
      )
      setSiblingPrefilled(true)
    }
  }, [
    isEditMode,
    siblingPrefilled,
    prefillKind,
    prefillRelatedId,
    relationships
  ])

  useEffect(() => {
    const action = isEditMode ? 'edit_person' : 'new_person'
    fetchGuestToken(action)
      .then((res) => setFormToken(res.form_token || ''))
      .catch(() => {})
  }, [isEditMode])

  const sortedPersons = useMemo(
    () =>
      [...persons].sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi')),
    [persons]
  )

  // Khi đề xuất bổ sung "chưa rõ mẹ / cha" (?field=missing_second_parent), dựng danh sách các bà vợ/ông chồng của cha/mẹ đã biết
  const candidateSecondParents = useMemo(() => {
    if (!targetPerson) return [] as Person[]
    const pIds = relationships
      .filter(
        (r) =>
          (r.type === 'biological_child' || r.type === 'adopted_child') &&
          r.person_b === targetPerson.id
      )
      .map((r) => r.person_a)
    if (pIds.length !== 1) return [] as Person[]
    const knownParentId = pIds[0]
    const spouseIds = new Set<string>()
    for (const r of relationships) {
      if (r.type === 'marriage') {
        if (r.person_a === knownParentId) spouseIds.add(r.person_b)
        if (r.person_b === knownParentId) spouseIds.add(r.person_a)
      }
    }
    return persons.filter((p) => spouseIds.has(p.id))
  }, [targetPerson, relationships, persons])

  const birthOrderHint = formatBirthOrderHint(
    birthOrder ? Number(birthOrder) : null
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      let recaptchaToken = ''
      const win = window as unknown as {
        lacaRecaptcha?: { execute?: (a: string) => Promise<string> }
      }
      if (win.lacaRecaptcha?.execute) {
        recaptchaToken = await win.lacaRecaptcha.execute(
          isEditMode ? 'edit_person' : 'new_person'
        )
      }

      const personPayload: Record<string, unknown> = {
        full_name: fullName.trim(),
        other_names: otherNames.trim() || null,
        gender,
        birth_year: birthYear ? Number(birthYear) : null,
        birth_month: birthMonth ? Number(birthMonth) : null,
        birth_day: birthDay ? Number(birthDay) : null,
        birth_time:
          birthYear || birthMonth || birthDay ? birthTime || null : null,
        birth_order: birthOrder ? Number(birthOrder) : null,
        is_deceased: isDeceased,
        death_year: isDeceased && deathYear ? Number(deathYear) : null,
        death_month: isDeceased && deathMonth ? Number(deathMonth) : null,
        death_day: isDeceased && deathDay ? Number(deathDay) : null,
        death_time:
          isDeceased && (deathYear || deathMonth || deathDay)
            ? deathTime || null
            : null,
        burial_place: isDeceased ? burialPlace.trim() || null : null,
        grave_area: isDeceased ? graveArea.trim() || null : null,
        grave_row: isDeceased ? graveRow.trim() || null : null,
        grave_number: isDeceased ? graveNumber.trim() || null : null,
        note: note.trim() || null
      }

      if (isEditMode && targetPerson) {
        const res = await postGuestSubmission({
          type: 'edit_person',
          target_id: targetPerson.id,
          fields: personPayload,
          proposed_parent_id: proposedParentId || null,
          source_note: sourceNote.trim() || null,
          submitter_name: submitterName.trim(),
          submitter_contact: submitterContact.trim(),
          submitter_note: submitterNote.trim() || null,
          hp_website: hpWebsite,
          form_token: formToken,
          recaptcha_token: recaptchaToken
        })
        setDoneCode(res.code)
      } else {
        // Kiểm tra luật H1 cho từng dòng "Là con của X" trước khi gửi
        for (let idx = 0; idx < relations.length; idx++) {
          const r = relations[idx]
          if (r.relation !== 'child' || !r.related_person_id) continue
          const anchor = personsMap.get(r.related_person_id)
          if (!anchor) continue
          const spouses = buildCoParentSpouseInputs(
            anchor.id,
            relationships,
            personsMap
          )
          const rule = resolveCoParentRule({
            anchor,
            spouses,
            childKind: r.child_kind ?? 'ruot',
            selectedValue: r.other_parent_id ?? '',
            allPersons: persons
          })
          if (rule.mode === 'required' && rule.error) {
            setShowRelCoParentErrors(true)
            setSubmitting(false)
            document.getElementById(`contrib-rel-${idx}-coparent`)?.focus()
            return
          }
        }

        const cleanRels = relations
          .filter((r) => r.related_person_id)
          .map((r) => {
            if (r.relation !== 'child') {
              return {
                relation: r.relation,
                related_person_id: r.related_person_id,
                subtype: r.subtype
              }
            }
            const anchor = personsMap.get(r.related_person_id)
            const ck: ChildKind = r.child_kind ?? 'ruot'
            if (!anchor) {
              return {
                relation: r.relation,
                related_person_id: r.related_person_id,
                subtype: ck === 'nuoi' ? 'adopted_child' : 'biological_child',
                child_kind: ck
              }
            }
            const spouses = buildCoParentSpouseInputs(
              anchor.id,
              relationships,
              personsMap
            )
            const rule = resolveCoParentRule({
              anchor,
              spouses,
              childKind: ck,
              selectedValue: r.other_parent_id ?? '',
              allPersons: persons
            })
            const childPayload = buildChildRelationPayload(
              ck,
              rule,
              r.other_parent_id
            )
            return {
              relation: 'child',
              related_person_id: r.related_person_id,
              subtype: childPayload.type,
              child_kind: childPayload.child_kind,
              ...(childPayload.other_parent_id
                ? { other_parent_id: childPayload.other_parent_id }
                : {}),
              ...(childPayload.other_parent_unknown
                ? { other_parent_unknown: true }
                : {})
            }
          })
        if (avatarFile) {
          const fd = new FormData()
          fd.append('type', 'new_person')
          fd.append('person', JSON.stringify(personPayload))
          fd.append('relations', JSON.stringify(cleanRels))
          fd.append('source_note', sourceNote.trim())
          fd.append('submitter_name', submitterName.trim())
          fd.append('submitter_contact', submitterContact.trim())
          fd.append('submitter_note', submitterNote.trim())
          fd.append('hp_website', hpWebsite)
          fd.append('form_token', formToken)
          if (recaptchaToken) fd.append('recaptcha_token', recaptchaToken)
          fd.append('avatar', avatarFile)
          const res = await postGuestSubmission(fd)
          setDoneCode(res.code)
        } else {
          const res = await postGuestSubmission({
            type: 'new_person',
            person: personPayload,
            relations: cleanRels,
            source_note: sourceNote.trim() || null,
            submitter_name: submitterName.trim(),
            submitter_contact: submitterContact.trim(),
            submitter_note: submitterNote.trim() || null,
            hp_website: hpWebsite,
            form_token: formToken,
            recaptcha_token: recaptchaToken
          })
          setDoneCode(res.code)
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Gửi đóng góp thất bại. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (doneCode) {
    return (
      <main className='mx-auto w-full max-w-xl px-4 py-12'>
        <div className='vui-card p-8 text-center'>
          <CheckCircle2
            className='mx-auto size-12 text-emerald-700'
            aria-hidden='true'
          />
          <h1 className='mt-4 font-display text-2xl font-bold text-ink'>
            {__('Cảm ơn Quý vị đã đóng góp!', 'laca')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>
            {__(
              'Thông tin sẽ hiển thị trên cây gia phả sau khi Ban quản trị kiểm tra và duyệt.',
              'laca'
            )}
          </p>
          <p className='mt-4 inline-block rounded-full bg-fill px-4 py-1.5 font-mono text-sm font-bold text-primary'>
            {sprintf(
              /* translators: %s: mã đóng góp */
              __('Mã đóng góp: #%s', 'laca'),
              doneCode
            )}
          </p>
          <div className='mt-6 flex flex-wrap justify-center gap-3'>
            <Link
              href='/dashboard/members'
              className='vui-btn'
              data-variant='primary'>
              {__('Về cây gia phả', 'laca')}
            </Link>
            <button
              type='button'
              className='vui-btn'
              data-variant='outline'
              onClick={() => {
                setDoneCode(null)
                setFullName('')
              }}>
              {__('Đóng góp thêm', 'laca')}
            </button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className='mx-auto w-full max-w-2xl px-4 py-6 sm:px-6'>
      <div className='mb-6'>
        <h1 className='flex items-center gap-2 font-display text-2xl font-bold text-ink'>
          <UserPlus className='size-6 text-primary' aria-hidden='true' />
          <span>
            {isEditMode
              ? sprintf(
                  /* translators: %s: họ tên thành viên */
                  __('Đề xuất chỉnh sửa: %s', 'laca'),
                  targetPerson?.full_name || ''
                )
              : __('Đóng góp thành viên vào gia phả', 'laca')}
          </span>
        </h1>
        <p className='mt-1.5 rounded-xl border border-line bg-fill px-3.5 py-2.5 text-sm text-ink-muted'>
          {__(
            'Không cần đăng ký tài khoản. Thông tin sẽ hiển thị sau khi Ban quản trị duyệt.',
            'laca'
          )}
        </p>
      </div>

      {error && (
        <div className='mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900'>
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className='vui-card space-y-5 p-5 sm:p-6'>
        <input
          type='text'
          name='hp_website'
          value={hpWebsite}
          onChange={(e) => setHpWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete='off'
          aria-hidden='true'
          className='pointer-events-none fixed -left-[9999px] opacity-0'
        />

        <div className='space-y-3'>
          {isEditMode &&
            prefillField === 'missing_second_parent' &&
            candidateSecondParents.length > 0 && (
              <div
                data-testid='contrib-proposed-parent-box'
                className='rounded-xl border border-primary/40 bg-primary-soft/60 p-4'>
                <label
                  htmlFor='gp-contrib-proposed-parent'
                  className='mb-1.5 block text-sm font-semibold text-ink'>
                  {__('Chọn mẹ / cha ruột của thành viên này', 'laca')}
                </label>
                <select
                  id='gp-contrib-proposed-parent'
                  value={proposedParentId}
                  onChange={(e) => setProposedParentId(e.target.value)}
                  className='vui-input min-h-11 w-full text-[15px]'>
                  <option value=''>{__('— Chọn bà —', 'laca')}</option>
                  {candidateSecondParents.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

          {isEditMode && prefillField === 'missing_birth_order' && (
            <div
              data-testid='contrib-birth-order-box'
              className='rounded-xl border border-primary/40 bg-primary-soft/60 p-4'>
              <label
                htmlFor='gp-contrib-birth-order'
                className='mb-1.5 block text-sm font-semibold text-ink'>
                {__(
                  'Thứ tự con trong gia đình (1 = con đầu, 2 = con thứ…)',
                  'laca'
                )}
              </label>
              <div className='flex flex-wrap items-center gap-3'>
                <input
                  id='gp-contrib-birth-order'
                  type='number'
                  min={1}
                  max={30}
                  value={birthOrder}
                  onChange={(e) => setBirthOrder(e.target.value)}
                  className='vui-input min-h-11 w-32 text-[15px]'
                />
                {birthOrderHint && (
                  <span className='text-sm font-semibold text-primary'>
                    {birthOrderHint}
                  </span>
                )}
              </div>
            </div>
          )}
          <h2 className='font-display text-base font-bold text-primary'>
            {__('1. Thông tin thành viên', 'laca')}
          </h2>
          <div>
            <label className='mb-1 block text-sm font-medium text-ink'>
              {__('Họ và tên', 'laca')} *
            </label>
            <input
              id='gp-contrib-fullname'
              type='text'
              required
              className='vui-input w-full min-w-0'
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={__('Ví dụ: Hà Văn Minh', 'laca')}
            />
          </div>

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div>
              <label className='mb-1 block text-sm font-medium text-ink'>
                {__('Giới tính', 'laca')} *
              </label>
              <select
                className='vui-input w-full'
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}>
                <option value='male'>{__('Nam', 'laca')}</option>
                <option value='female'>{__('Nữ', 'laca')}</option>
                <option value='other'>{__('Khác', 'laca')}</option>
              </select>
            </div>
            <div>
              <label className='mb-1 block text-sm font-medium text-ink'>
                {__('Tên khác (tên tự, huý, thường gọi)', 'laca')}
              </label>
              <input
                type='text'
                className='vui-input w-full'
                value={otherNames}
                onChange={(e) => setOtherNames(e.target.value)}
              />
            </div>
          </div>

          <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
            <div>
              <label className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Ngày sinh', 'laca')}
              </label>
              <input
                type='number'
                min={1}
                max={31}
                className='vui-input w-full'
                value={birthDay}
                onChange={(e) => setBirthDay(e.target.value)}
                placeholder='DD'
              />
            </div>
            <div>
              <label className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Tháng sinh', 'laca')}
              </label>
              <input
                type='number'
                min={1}
                max={12}
                className='vui-input w-full'
                value={birthMonth}
                onChange={(e) => setBirthMonth(e.target.value)}
                placeholder='MM'
              />
            </div>
            <div>
              <label className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Năm sinh', 'laca')}
              </label>
              <input
                type='number'
                min={1000}
                max={2100}
                className='vui-input w-full'
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder='YYYY'
              />
            </div>
            {(birthYear || birthMonth || birthDay) && (
              <div>
                <label className='mb-1 block text-xs font-medium text-ink-muted'>
                  {__('Giờ sinh', 'laca')}
                </label>
                <input
                  type='time'
                  className='vui-input w-full'
                  value={birthTime}
                  onChange={(e) => setBirthTime(e.target.value)}
                />
              </div>
            )}
          </div>

          <label className='flex items-center gap-2 text-sm font-medium text-ink'>
            <input
              type='checkbox'
              checked={isDeceased}
              onChange={(e) => setIsDeceased(e.target.checked)}
            />
            <span>{__('Thành viên đã qua đời', 'laca')}</span>
          </label>

          {isDeceased && (
            <div className='space-y-3 rounded-xl border border-line bg-canvas p-3.5'>
              <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
                <div>
                  <label className='mb-1 block text-xs font-medium text-ink-muted'>
                    {__('Ngày mất', 'laca')}
                  </label>
                  <input
                    type='number'
                    min={1}
                    max={31}
                    className='vui-input w-full'
                    value={deathDay}
                    onChange={(e) => setDeathDay(e.target.value)}
                    placeholder='DD'
                  />
                </div>
                <div>
                  <label className='mb-1 block text-xs font-medium text-ink-muted'>
                    {__('Tháng mất', 'laca')}
                  </label>
                  <input
                    type='number'
                    min={1}
                    max={12}
                    className='vui-input w-full'
                    value={deathMonth}
                    onChange={(e) => setDeathMonth(e.target.value)}
                    placeholder='MM'
                  />
                </div>
                <div>
                  <label className='mb-1 block text-xs font-medium text-ink-muted'>
                    {__('Năm mất', 'laca')}
                  </label>
                  <input
                    type='number'
                    min={1000}
                    max={2100}
                    className='vui-input w-full'
                    value={deathYear}
                    onChange={(e) => setDeathYear(e.target.value)}
                    placeholder='YYYY'
                  />
                </div>
                {(deathYear || deathMonth || deathDay) && (
                  <div>
                    <label className='mb-1 block text-xs font-medium text-ink-muted'>
                      {__('Giờ mất', 'laca')}
                    </label>
                    <input
                      type='time'
                      className='vui-input w-full'
                      value={deathTime}
                      onChange={(e) => setDeathTime(e.target.value)}
                    />
                  </div>
                )}
              </div>
              <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                <input
                  type='text'
                  className='vui-input w-full'
                  value={burialPlace}
                  onChange={(e) => setBurialPlace(e.target.value)}
                  placeholder={__('Nơi an táng / nghĩa trang', 'laca')}
                />
                <input
                  type='text'
                  className='vui-input w-full'
                  value={graveArea}
                  onChange={(e) => setGraveArea(e.target.value)}
                  placeholder={__('Khu mộ (tuỳ chọn)', 'laca')}
                />
                <input
                  type='text'
                  className='vui-input w-full'
                  value={graveRow}
                  onChange={(e) => setGraveRow(e.target.value)}
                  placeholder={__('Hàng mộ (tuỳ chọn)', 'laca')}
                />
                <input
                  type='text'
                  className='vui-input w-full'
                  value={graveNumber}
                  onChange={(e) => setGraveNumber(e.target.value)}
                  placeholder={__('Số mộ (tuỳ chọn)', 'laca')}
                />
              </div>
            </div>
          )}

          <div>
            <label className='mb-1 block text-sm font-medium text-ink'>
              {__('Ghi chú / tiểu sử ngắn', 'laca')}
            </label>
            <textarea
              className='vui-input w-full'
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {!isEditMode && (
            <div>
              <label className='mb-1 block text-sm font-medium text-ink'>
                {__('Ảnh chân dung (tuỳ chọn)', 'laca')}
              </label>
              <div className='flex flex-wrap items-center gap-3'>
                {avatarPreviewUrl && (
                  <div className='size-14 shrink-0 overflow-hidden rounded-full border-2 border-line bg-fill'>
                    <img
                      src={avatarPreviewUrl}
                      alt={__('Ảnh chân dung xem trước', 'laca')}
                      className='gp-av-img h-full w-full object-cover'
                    />
                  </div>
                )}
                <input
                  type='file'
                  accept={IMAGE_ACCEPT}
                  onChange={(e) => void handleGuestAvatarPick(e)}
                />
                {avatarPreviewUrl && (
                  <>
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='secondary'
                      data-size='sm'
                      onClick={() =>
                        setCropSource({
                          src: avatarPreviewUrl,
                          fileName: avatarFile?.name || 'avatar'
                        })
                      }>
                      <Crop className='size-4' aria-hidden='true' />
                      {__('Cắt lại', 'laca')}
                    </button>
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='ghost'
                      data-size='sm'
                      onClick={() => setAvatarFile(null)}>
                      <Trash2 className='size-4' aria-hidden='true' />
                      {__('Xoá ảnh', 'laca')}
                    </button>
                  </>
                )}
              </div>
              {cropSource && (
                <AvatarCropDialog
                  imageSrc={cropSource.src}
                  fileName={cropSource.fileName}
                  onConfirm={(cropped) => {
                    closeAvatarCrop()
                    setAvatarFile(cropped)
                  }}
                  onCancel={closeAvatarCrop}
                />
              )}
            </div>
          )}
        </div>

        {!isEditMode && (
          <div className='space-y-3 border-t border-line pt-4'>
            <div className='flex items-center justify-between'>
              <h2 className='font-display text-base font-bold text-primary'>
                {__('2. Quan hệ với người trong gia phả', 'laca')}
              </h2>
              <button
                type='button'
                className='vui-btn'
                data-variant='outline'
                data-size='sm'
                onClick={() =>
                  setRelations((prev) => [
                    ...prev,
                    {
                      relation: 'child',
                      related_person_id: '',
                      subtype: 'biological_child'
                    }
                  ])
                }>
                <Plus className='size-4' aria-hidden='true' />
                <span>{__('Thêm quan hệ', 'laca')}</span>
              </button>
            </div>
            {relations.map((rel, idx) => {
              const anchor =
                rel.relation === 'child' && rel.related_person_id
                  ? personsMap.get(rel.related_person_id) ?? null
                  : null
              const anchorSpouses = anchor
                ? buildCoParentSpouseInputs(
                    anchor.id,
                    relationships,
                    personsMap
                  )
                : []
              return (
                <div
                  key={idx}
                  className='space-y-3 rounded-xl border border-line bg-canvas p-3'>
                  <div className='grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto]'>
                    <select
                      className='vui-input'
                      value={rel.relation}
                      onChange={(e) => {
                        const nextRel = e.target.value as DraftRel['relation']
                        setRelations((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  relation: nextRel,
                                  child_kind: 'ruot',
                                  other_parent_id: ''
                                }
                              : r
                          )
                        )
                        setShowRelCoParentErrors(false)
                      }}>
                      <option value='child'>{__('Là con của', 'laca')}</option>
                      <option value='parent'>
                        {__('Là cha/mẹ của', 'laca')}
                      </option>
                      <option value='spouse'>
                        {__('Là vợ/chồng của', 'laca')}
                      </option>
                    </select>
                    <select
                      className='vui-input'
                      value={rel.related_person_id}
                      onChange={(e) => {
                        const nextId = e.target.value
                        let defaultOther = ''
                        if (rel.relation === 'child' && nextId) {
                          const target = personsMap.get(nextId)
                          if (target) {
                            const sp = buildCoParentSpouseInputs(
                              target.id,
                              relationships,
                              personsMap
                            )
                            const rule = resolveCoParentRule({
                              anchor: target,
                              spouses: sp,
                              childKind: rel.child_kind ?? 'ruot',
                              selectedValue: '',
                              allPersons: persons
                            })
                            defaultOther = rule.defaultValue
                          }
                        }
                        setRelations((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  related_person_id: nextId,
                                  other_parent_id: defaultOther
                                }
                              : r
                          )
                        )
                        setShowRelCoParentErrors(false)
                      }}>
                      <option value=''>
                        {__('Chọn thành viên có sẵn…', 'laca')}
                      </option>
                      {sortedPersons.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                          {p.generation ? ` (Đời ${p.generation})` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='outline'
                      data-size='sm'
                      onClick={() =>
                        setRelations((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={__('Xoá quan hệ', 'laca')}>
                      <Trash2 className='size-4' aria-hidden='true' />
                    </button>
                  </div>

                  {rel.relation === 'child' && anchor && (
                    <div className='border-t border-line pt-3'>
                      <ChildCoParentFields
                        idPrefix={`contrib-rel-${idx}`}
                        anchor={anchor}
                        spouses={anchorSpouses}
                        allPersons={persons}
                        childKind={rel.child_kind ?? 'ruot'}
                        selectedValue={rel.other_parent_id ?? ''}
                        onChildKindChange={(nextKind, nextDefault) => {
                          setRelations((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    child_kind: nextKind,
                                    subtype:
                                      nextKind === 'nuoi'
                                        ? 'adopted_child'
                                        : 'biological_child',
                                    other_parent_id: nextDefault
                                  }
                                : r
                            )
                          )
                          setShowRelCoParentErrors(false)
                        }}
                        onSelectedValueChange={(val) => {
                          setRelations((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, other_parent_id: val } : r
                            )
                          )
                          setShowRelCoParentErrors(false)
                        }}
                        showError={showRelCoParentErrors}
                        disabled={submitting}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className='space-y-3 border-t border-line pt-4'>
          <h2 className='font-display text-base font-bold text-primary'>
            {isEditMode
              ? __('2. Thông tin người đề xuất', 'laca')
              : __('3. Thông tin người gửi', 'laca')}
          </h2>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div>
              <label
                htmlFor='gp-contrib-submitter-name'
                className='mb-1 block text-sm font-medium text-ink'>
                {__('Họ tên người gửi', 'laca')} *
              </label>
              <input
                id='gp-contrib-submitter-name'
                type='text'
                required
                className='vui-input w-full min-w-0'
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor='gp-contrib-submitter-contact'
                className='mb-1 block text-sm font-medium text-ink'>
                {__('SĐT hoặc email liên hệ (tuỳ chọn)', 'laca')}
              </label>
              <input
                id='gp-contrib-submitter-contact'
                type='text'
                className='vui-input w-full min-w-0'
                value={submitterContact}
                onChange={(e) => setSubmitterContact(e.target.value)}
              />
              <p className='mt-1 text-xs text-ink-muted'>
                {__('Để lại nếu muốn Ban quản trị liên hệ lại.', 'laca')}
              </p>
            </div>
          </div>
          <div>
            <label
              htmlFor='gp-contrib-source-note'
              className='mb-1 block text-sm font-medium text-ink'>
              {__('Thông tin này bạn biết từ đâu? (tuỳ chọn)', 'laca')}
            </label>
            <input
              id='gp-contrib-source-note'
              type='text'
              className='vui-input min-h-11 w-full text-[15px]'
              value={sourceNote}
              onChange={(e) => setSourceNote(e.target.value)}
              placeholder={__(
                'Ví dụ: Lời kể của bác Hà Văn X, hoặc Sổ gia phả trang 42',
                'laca'
              )}
            />
          </div>
          <div>
            <label className='mb-1 block text-sm font-medium text-ink'>
              {__('Lời nhắn cho Ban quản trị (tuỳ chọn)', 'laca')}
            </label>
            <textarea
              className='vui-input w-full'
              rows={2}
              value={submitterNote}
              onChange={(e) => setSubmitterNote(e.target.value)}
            />
          </div>
        </div>

        <div className='flex flex-wrap justify-end gap-3 pt-2'>
          <Link
            href='/dashboard/members'
            className='vui-btn'
            data-variant='outline'>
            {__('Huỷ', 'laca')}
          </Link>
          <button
            type='submit'
            className='vui-btn'
            data-variant='primary'
            disabled={submitting}>
            {submitting ? __('Đang gửi…', 'laca') : __('Gửi chờ duyệt', 'laca')}
          </button>
        </div>
      </form>
    </main>
  )
}
