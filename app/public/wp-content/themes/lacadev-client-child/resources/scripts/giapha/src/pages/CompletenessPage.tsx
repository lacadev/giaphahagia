'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit3,
  HeartHandshake,
  Link2,
  RotateCcw,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useUser } from '@/components/UserProvider'
import {
  bulkLinkParent,
  createRelationship,
  deleteRelationship,
  updatePerson,
  updateRelationship
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { getFilteredBranchPersonIds } from '@/utils/branchHelpers'
import {
  COMPLETENESS_ISSUE_ORDER,
  type CompletenessIssue,
  type CompletenessIssueType,
  computeCompleteness,
  getIssueGroupTitle,
  isEffectivelyDeceased
} from '@/utils/completeness'
import { formatBirthOrderHint } from '@/utils/kinship/householdRank'
import { solarToLunar } from '@/utils/lunarCalendar'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { stripDivorceFromNote } from '@/utils/spouseLabel'

interface InlineUndoState {
  message: string
  undo?: () => Promise<void>
}

export default function CompletenessPage() {
  const { isAdmin, isGuest, settings } = useUser()
  const {
    persons,
    relationships,
    branches,
    personBranches,
    canEditPerson,
    branchOfPerson,
    loading,
    refresh
  } = useSnapshot()

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [selectedType, setSelectedType] = useState<
    'all' | CompletenessIssueType
  >('all')

  // Inline editors state per issue id
  const [motherPick, setMotherPick] = useState<Record<string, string>>({})
  const [birthOrderPick, setBirthOrderPick] = useState<Record<string, string>>(
    {}
  )
  const [birthYearPick, setBirthYearPick] = useState<Record<string, string>>({})
  const [deathDateOpen, setDeathDateOpen] = useState<Record<string, boolean>>(
    {}
  )
  const [deathLunarDay, setDeathLunarDay] = useState<Record<string, string>>({})
  const [deathLunarMonth, setDeathLunarMonth] = useState<
    Record<string, string>
  >({})
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // GP-12 F.3: Hộp xem trước & xác nhận nối hàng loạt (chỉ cap giapha_manage)
  const [bulkPreviewItems, setBulkPreviewItems] = useState<Array<{
    issueId: string
    childId: string
    childName: string
    parentId: string
    parentName: string
    parentGender: 'male' | 'female' | 'other'
    checked: boolean
  }> | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkDivorcePreview, setBulkDivorcePreview] = useState<Array<{
    issueId: string
    relId: string
    personName: string
    partnerName: string
    note: string
    checked: boolean
  }> | null>(null)
  const [bulkDivorceBusy, setBulkDivorceBusy] = useState(false)

  const [undoToast, setUndoToast] = useState<InlineUndoState | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const undoTimerRef = useRef<number | null>(null)

  const showUndo = (message: string, undo?: () => Promise<void>) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    setUndoToast({ message, undo })
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null)
      undoTimerRef.current = null
    }, 10000)
  }

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current)
      }
    }
  }, [])

  const hideLivingForGuest = Boolean(
    isGuest && settings.privacy_hide_living_for_guests
  )

  const report = useMemo(
    () =>
      computeCompleteness(persons, relationships, {
        lifeStatusCheckFromGeneration:
          settings.life_status_check_from_generation ?? undefined,
        generationStart: settings.generation_start ?? 1,
        branches,
        personBranches
      }),
    [
      persons,
      relationships,
      settings.life_status_check_from_generation,
      settings.generation_start,
      branches,
      personBranches
    ]
  )

  const allowedBranchPersonIds = useMemo(() => {
    if (selectedBranchId === 'all') return null
    return getFilteredBranchPersonIds(
      selectedBranchId,
      branches,
      personBranches
    )
  }, [selectedBranchId, branches, personBranches])

  const visibleIssues = useMemo(() => {
    return report.issues.filter((issue) => {
      if (hideLivingForGuest && !isEffectivelyDeceased(issue.person)) {
        return false
      }
      if (
        allowedBranchPersonIds &&
        !allowedBranchPersonIds.has(issue.person.id)
      ) {
        return false
      }
      if (selectedType !== 'all' && issue.type !== selectedType) {
        return false
      }
      return true
    })
  }, [report.issues, hideLivingForGuest, allowedBranchPersonIds, selectedType])

  const groupedVisible = useMemo(() => {
    const groups: Array<{
      type: CompletenessIssueType
      items: CompletenessIssue[]
    }> = []
    for (const type of COMPLETENESS_ISSUE_ORDER) {
      const list = visibleIssues.filter((i) => i.type === type)
      if (list.length > 0) {
        groups.push({ type, items: list })
      }
    }
    return groups
  }, [visibleIssues])

  const activeBranchScore = useMemo(() => {
    if (selectedBranchId === 'all') return null
    return (
      report.branchScores.find((b) => b.branchId === selectedBranchId) ?? null
    )
  }, [selectedBranchId, report.branchScores])

  const displayPercent = activeBranchScore
    ? activeBranchScore.percent
    : report.percent

  const handleUndoClick = async () => {
    if (!undoToast?.undo || undoBusy) return
    setUndoBusy(true)
    setActionError(null)
    try {
      await undoToast.undo()
      memberSearchCache.clear()
      await refresh()
      setUndoToast(null)
      showUndo(__('Đã hoàn tác thao tác vừa rồi.', 'laca'))
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : __('Không thể hoàn tác.', 'laca')
      )
    } finally {
      setUndoBusy(false)
    }
  }

  const handleAssignSecondParent = async (
    issue: CompletenessIssue,
    explicitParentId?: string
  ) => {
    const chosenId = (explicitParentId ?? motherPick[issue.id] ?? '').trim()
    if (!chosenId || busyIssueId) return
    setBusyIssueId(issue.id)
    setActionError(null)
    try {
      const created = await createRelationship({
        type: 'biological_child',
        person_a: chosenId,
        person_b: issue.person.id
      })
      memberSearchCache.clear()
      await refresh()
      const spouseName =
        issue.candidateSpouses?.find((s) => s.id === chosenId)?.full_name ?? ''
      showUndo(
        sprintf(
          /* translators: 1: child name, 2: parent name */
          __('Đã nối quan hệ cha/mẹ cho %1$s (%2$s).', 'laca'),
          issue.person.full_name,
          spouseName
        ),
        async () => {
          await deleteRelationship(created.id)
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể bổ sung quan hệ cha/mẹ.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  const openBulkLinkPreview = (items: CompletenessIssue[]) => {
    const rows = items
      .filter((i) => i.candidateSpouses && i.candidateSpouses.length === 1)
      .map((i) => {
        const sp = i.candidateSpouses![0]
        return {
          issueId: i.id,
          childId: i.person.id,
          childName: i.person.full_name,
          parentId: sp.id,
          parentName: sp.full_name,
          parentGender: sp.gender,
          checked: true
        }
      })
    if (rows.length > 0) {
      setBulkPreviewItems(rows)
    }
  }

  const handleConfirmBulkLink = async () => {
    if (!bulkPreviewItems || bulkBusy) return
    const selected = bulkPreviewItems.filter((r) => r.checked)
    if (selected.length === 0) {
      setBulkPreviewItems(null)
      return
    }
    setBulkBusy(true)
    setActionError(null)
    try {
      const res = await bulkLinkParent(
        selected.map((r) => ({
          parent_id: r.parentId,
          child_id: r.childId,
          type: 'biological_child'
        }))
      )
      memberSearchCache.clear()
      await refresh()
      setBulkPreviewItems(null)
      const createdIds = res.created_ids ?? []
      showUndo(
        sprintf(
          /* translators: %d: số quan hệ vừa nối */
          __('Đã nối cha/mẹ cho %d người con.', 'laca'),
          res.created_count
        ),
        createdIds.length > 0
          ? async () => {
              for (const relId of createdIds) {
                await deleteRelationship(relId)
              }
            }
          : undefined
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể nối hàng loạt. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setBulkBusy(false)
    }
  }

  const handleConvertMarriageToDivorced = async (issue: CompletenessIssue) => {
    const relId = issue.marriageRelId
    if (!relId || busyIssueId) return
    const partnerName = issue.marriagePartner?.full_name ?? ''
    if (
      !window.confirm(
        sprintf(
          /* translators: 1: tên thành viên, 2: tên vợ/chồng */
          __(
            'Chuyển hôn nhân giữa %1$s và %2$s sang tình trạng "Đã ly hôn"? (Không xoá quan hệ và không ảnh hưởng con cái.)',
            'laca'
          ),
          issue.person.full_name,
          partnerName
        )
      )
    ) {
      return
    }
    setBusyIssueId(issue.id)
    setActionError(null)
    const oldNote = issue.marriageNote ?? null
    const cleanedNote = stripDivorceFromNote(oldNote)
    const noteChanged = cleanedNote !== oldNote
    try {
      const payload: Record<string, unknown> = { status: 'divorced' }
      if (noteChanged) {
        payload.note = cleanedNote
      }
      await updateRelationship(relId, payload)
      memberSearchCache.clear()
      await refresh()
      showUndo(
        sprintf(
          /* translators: 1: tên thành viên, 2: tên vợ/chồng */
          __(
            'Đã chuyển hôn nhân %1$s – %2$s sang tình trạng Đã ly hôn.',
            'laca'
          ),
          issue.person.full_name,
          partnerName
        ),
        async () => {
          const undoPayload: Record<string, unknown> = { status: 'active' }
          if (noteChanged) {
            undoPayload.note = oldNote
          }
          await updateRelationship(relId, undoPayload)
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật tình trạng hôn nhân.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  const openBulkDivorcePreview = (items: CompletenessIssue[]) => {
    const rows = items
      .filter((i) => i.marriageRelId && i.marriagePartner)
      .map((i) => ({
        issueId: i.id,
        relId: i.marriageRelId!,
        personName: i.person.full_name,
        partnerName: i.marriagePartner!.full_name,
        note: i.marriageNote ?? '',
        checked: true
      }))
    if (rows.length > 0) {
      setBulkDivorcePreview(rows)
    }
  }

  const handleConfirmBulkDivorce = async () => {
    if (!bulkDivorcePreview || bulkDivorceBusy) return
    const selected = bulkDivorcePreview.filter((r) => r.checked)
    if (selected.length === 0) {
      setBulkDivorcePreview(null)
      return
    }
    setBulkDivorceBusy(true)
    setActionError(null)
    try {
      const updatedRows: Array<{
        relId: string
        oldNote: string | null
        noteChanged: boolean
      }> = []
      for (const row of selected) {
        const oldNote = row.note !== '' ? row.note : null
        const cleanedNote = stripDivorceFromNote(oldNote)
        const noteChanged = cleanedNote !== oldNote
        const payload: Record<string, unknown> = { status: 'divorced' }
        if (noteChanged) {
          payload.note = cleanedNote
        }
        await updateRelationship(row.relId, payload)
        updatedRows.push({ relId: row.relId, oldNote, noteChanged })
      }
      memberSearchCache.clear()
      await refresh()
      setBulkDivorcePreview(null)
      showUndo(
        sprintf(
          /* translators: %d: số quan hệ hôn nhân đã chuyển */
          __(
            'Đã chuyển %d quan hệ hôn nhân sang tình trạng Đã ly hôn.',
            'laca'
          ),
          updatedRows.length
        ),
        updatedRows.length > 0
          ? async () => {
              for (const item of updatedRows) {
                const undoPayload: Record<string, unknown> = {
                  status: 'active'
                }
                if (item.noteChanged) {
                  undoPayload.note = item.oldNote
                }
                await updateRelationship(item.relId, undoPayload)
              }
            }
          : undefined
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể chuyển hàng loạt tình trạng hôn nhân.', 'laca')
      )
    } finally {
      setBulkDivorceBusy(false)
    }
  }

  const handleSaveBirthOrder = async (issue: CompletenessIssue) => {
    const raw = (birthOrderPick[issue.id] ?? '').trim()
    const num = Number(raw)
    if (!Number.isInteger(num) || num < 1 || num > 30 || busyIssueId) return
    setBusyIssueId(issue.id)
    setActionError(null)
    const prevOrder = issue.person.birth_order
    try {
      await updatePerson(issue.person.id, { birth_order: num })
      memberSearchCache.clear()
      await refresh()
      showUndo(
        sprintf(
          /* translators: 1: full name, 2: birth order */
          __('Đã cập nhật thứ tự con %2$d cho %1$s.', 'laca'),
          issue.person.full_name,
          num
        ),
        async () => {
          await updatePerson(issue.person.id, { birth_order: prevOrder })
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu thứ tự con.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  const handleSaveBirthYear = async (issue: CompletenessIssue) => {
    const raw = (birthYearPick[issue.id] ?? '').trim()
    const year = Number(raw)
    if (!Number.isInteger(year) || year < 1000 || year > 2100 || busyIssueId)
      return
    setBusyIssueId(issue.id)
    setActionError(null)
    const prevYear = issue.person.birth_year
    try {
      await updatePerson(issue.person.id, { birth_year: year })
      memberSearchCache.clear()
      await refresh()
      showUndo(
        sprintf(
          /* translators: 1: full name, 2: birth year */
          __('Đã cập nhật năm sinh %2$d cho %1$s.', 'laca'),
          issue.person.full_name,
          year
        ),
        async () => {
          await updatePerson(issue.person.id, { birth_year: prevYear })
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu năm sinh.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  const handleConfirmLifeStatus = async (
    issue: CompletenessIssue,
    deceased: boolean
  ) => {
    if (busyIssueId) return
    setBusyIssueId(issue.id)
    setActionError(null)
    const prevDeceased = issue.person.is_deceased
    const prevConfirmed = Boolean(issue.person.status_confirmed)
    try {
      await updatePerson(issue.person.id, {
        is_deceased: deceased,
        status_confirmed: true
      })
      memberSearchCache.clear()
      await refresh()
      showUndo(
        deceased
          ? sprintf(
              /* translators: %s: person name */
              __('Đã ghi nhận %s đã mất.', 'laca'),
              issue.person.full_name
            )
          : sprintf(
              /* translators: %s: person name */
              __('Đã xác nhận %s còn sống.', 'laca'),
              issue.person.full_name
            ),
        async () => {
          await updatePerson(issue.person.id, {
            is_deceased: prevDeceased,
            status_confirmed: prevConfirmed
          })
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật trạng thái.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  const handleSaveDeathDate = async (issue: CompletenessIssue) => {
    const d = Number((deathLunarDay[issue.id] ?? '').trim())
    const m = Number((deathLunarMonth[issue.id] ?? '').trim())
    if (
      !Number.isInteger(d) ||
      d < 1 ||
      d > 30 ||
      !Number.isInteger(m) ||
      m < 1 ||
      m > 12 ||
      busyIssueId
    ) {
      return
    }
    setBusyIssueId(issue.id)
    setActionError(null)
    const prevDay = issue.person.death_lunar_day
    const prevMonth = issue.person.death_lunar_month
    const prevLunarYear = issue.person.death_lunar_year
    let inferredLunarYear: number | undefined
    if (
      issue.person.death_lunar_year == null &&
      issue.person.death_year != null
    ) {
      if (issue.person.death_month && issue.person.death_day) {
        const converted = solarToLunar(
          issue.person.death_year,
          issue.person.death_month,
          issue.person.death_day
        )
        inferredLunarYear = converted?.year ?? issue.person.death_year
      } else {
        inferredLunarYear = issue.person.death_year
      }
    }
    try {
      await updatePerson(issue.person.id, {
        is_deceased: true,
        status_confirmed: true,
        death_lunar_day: d,
        death_lunar_month: m,
        ...(inferredLunarYear != null
          ? { death_lunar_year: inferredLunarYear }
          : {})
      })
      setDeathDateOpen((prev) => ({ ...prev, [issue.id]: false }))
      memberSearchCache.clear()
      await refresh()
      showUndo(
        sprintf(
          /* translators: 1: person name, 2: day, 3: month */
          __('Đã ghi ngày giỗ %2$d/%3$d âm lịch cho %1$s.', 'laca'),
          issue.person.full_name,
          d,
          m
        ),
        async () => {
          await updatePerson(issue.person.id, {
            death_lunar_day: prevDay,
            death_lunar_month: prevMonth,
            ...(inferredLunarYear != null
              ? { death_lunar_year: prevLunarYear }
              : {})
          })
        }
      )
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu ngày giỗ.', 'laca')
      )
    } finally {
      setBusyIssueId(null)
    }
  }

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 pb-24 sm:p-8 md:pb-10'>
      <header className='mb-6'>
        <h1 className='flex items-center gap-2.5 font-display text-2xl font-bold text-ink sm:text-3xl'>
          <ClipboardList className='size-7 text-primary' aria-hidden='true' />
          <span>{__('Thông tin còn thiếu', 'laca')}</span>
        </h1>
        <p className='mt-1.5 text-[15px] text-ink-muted'>
          {__(
            'Danh sách các mục cần bổ sung để gia phả dòng họ ngày càng đầy đủ và chính xác.',
            'laca'
          )}
        </p>
      </header>

      {/* Thanh tiến độ tổng & theo từng chi */}
      <section
        className='vui-card mb-6 p-5'
        data-testid='completeness-summary-card'>
        <div className='flex flex-wrap items-baseline justify-between gap-2'>
          <h2 className='font-display text-lg font-bold text-ink sm:text-xl'>
            {activeBranchScore
              ? sprintf(
                  /* translators: 1: branch name, 2: percent text or em-dash */
                  __('%1$s hoàn thiện %2$s', 'laca'),
                  activeBranchScore.branchName,
                  displayPercent == null ? '—' : `${displayPercent}%`
                )
              : sprintf(
                  /* translators: %s: completion percentage with % sign or em-dash */
                  __('Gia phả hoàn thiện %s', 'laca'),
                  displayPercent == null ? '—' : `${displayPercent}%`
                )}
          </h2>
          <span className='text-[15px] font-medium text-ink-muted'>
            {sprintf(
              /* translators: %d: number of visible missing items */
              __('%d mục cần bổ sung', 'laca'),
              visibleIssues.length
            )}
          </span>
        </div>

        <div
          className='mt-3 h-3 w-full overflow-hidden rounded-full bg-surface'
          role='progressbar'
          aria-valuenow={displayPercent ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}>
          <div
            className='h-full rounded-full bg-primary transition-all duration-300'
            style={{
              width: `${Math.min(100, Math.max(0, displayPercent ?? 0))}%`
            }}
          />
        </div>

        {/* Bộ lọc theo chi */}
        {report.branchScores.length > 0 && (
          <div className='mt-4 flex flex-wrap gap-2'>
            <button
              type='button'
              onClick={() => setSelectedBranchId('all')}
              className='vui-btn min-h-11 text-sm'
              data-variant={
                selectedBranchId === 'all' ? 'primary' : 'secondary'
              }>
              {sprintf(
                /* translators: %s: overall percent with % sign or em-dash */
                __('Toàn dòng họ (%s)', 'laca'),
                report.percent == null ? '—' : `${report.percent}%`
              )}
            </button>
            {report.branchScores.map((bs) => (
              <button
                key={bs.branchId}
                type='button'
                onClick={() => setSelectedBranchId(bs.branchId)}
                className='vui-btn min-h-11 text-sm'
                data-variant={
                  selectedBranchId === bs.branchId ? 'primary' : 'secondary'
                }>
                <span>{bs.branchName}</span>
                <span className='rounded-full bg-canvas/80 px-2 py-0.5 text-xs font-semibold text-ink'>
                  {bs.percent == null ? '—' : `${bs.percent}%`}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {hideLivingForGuest && (
        <div className='mb-5 rounded-xl border border-line bg-raised px-4 py-3 text-sm text-ink-muted'>
          {__(
            'Một số mục thuộc thành viên còn sống đang được ẩn đối với khách. Đăng nhập để xem đầy đủ.',
            'laca'
          )}
        </div>
      )}

      {/* Bộ lọc theo loại thiếu */}
      <div className='mb-6 flex flex-wrap gap-2'>
        <button
          type='button'
          onClick={() => setSelectedType('all')}
          className='vui-btn min-h-11 text-sm'
          data-variant={selectedType === 'all' ? 'primary' : 'secondary'}>
          {__('Tất cả loại thiếu', 'laca')}
        </button>
        {COMPLETENESS_ISSUE_ORDER.map((tKey) => {
          const count = report.issuesByType[tKey].filter((issue) => {
            if (hideLivingForGuest && !isEffectivelyDeceased(issue.person))
              return false
            if (
              allowedBranchPersonIds &&
              !allowedBranchPersonIds.has(issue.person.id)
            )
              return false
            return true
          }).length
          if (count === 0) return null
          return (
            <button
              key={tKey}
              type='button'
              onClick={() => setSelectedType(tKey)}
              className='vui-btn min-h-11 text-sm'
              data-variant={selectedType === tKey ? 'primary' : 'secondary'}>
              {getIssueGroupTitle(tKey)} ({count})
            </button>
          )
        })}
      </div>

      {actionError && (
        <div
          role='alert'
          className='mb-5 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger'>
          <AlertCircle className='size-4 shrink-0' aria-hidden='true' />
          <span>{actionError}</span>
        </div>
      )}

      {loading && persons.length === 0 ? (
        <div className='vui-card p-8 text-center text-[15px] text-ink-muted'>
          {__('Đang phân tích dữ liệu gia phả…', 'laca')}
        </div>
      ) : groupedVisible.length === 0 ? (
        <div className='vui-card flex flex-col items-center justify-center p-10 text-center'>
          <CheckCircle2
            className='mb-3 size-12 text-success'
            aria-hidden='true'
          />
          <h2 className='font-display text-lg font-semibold text-ink'>
            {__('Không có mục nào còn thiếu trong phạm vi đang chọn', 'laca')}
          </h2>
          <p className='mt-1 text-[15px] text-ink-muted'>
            {__('Thông tin gia phả ở nhóm này đã rất đầy đủ.', 'laca')}
          </p>
        </div>
      ) : (
        <div className='space-y-6'>
          {groupedVisible.map(({ type, items }) => {
            const singleSpouseItems =
              type === 'missing_single_spouse_parent'
                ? items.filter(
                    (i) => i.candidateSpouses && i.candidateSpouses.length === 1
                  )
                : []
            const divorceNoteItems =
              type === 'divorce_note_marriage' ? items : []

            return (
              <section
                key={type}
                data-testid={`completeness-group-${type}`}
                className='vui-card overflow-hidden'>
                <div className='flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/50 px-5 py-3.5'>
                  <div className='flex items-center gap-2'>
                    <h2 className='font-display text-base font-bold text-ink sm:text-lg'>
                      {getIssueGroupTitle(type)}
                    </h2>
                    <span className='gp-badge gp-badge--warn'>
                      {items.length}
                    </span>
                  </div>
                  {isAdmin && singleSpouseItems.length > 0 && (
                    <button
                      type='button'
                      data-testid='bulk-link-single-parent-btn'
                      onClick={() => openBulkLinkPreview(singleSpouseItems)}
                      className='vui-btn min-h-11 text-xs sm:text-sm'
                      data-variant='secondary'>
                      <Link2 className='size-4' aria-hidden='true' />
                      <span>
                        {sprintf(
                          /* translators: %d: số cặp con cần nối */
                          __('Nối tất cả (%d)', 'laca'),
                          singleSpouseItems.length
                        )}
                      </span>
                    </button>
                  )}
                  {isAdmin && divorceNoteItems.length > 0 && (
                    <button
                      type='button'
                      data-testid='bulk-convert-divorce-btn'
                      onClick={() => openBulkDivorcePreview(divorceNoteItems)}
                      className='vui-btn min-h-11 text-xs sm:text-sm'
                      data-variant='secondary'>
                      <span>
                        {sprintf(
                          /* translators: %d: số quan hệ hôn nhân cần chuyển */
                          __('Chuyển cả nhóm (%d)', 'laca'),
                          divorceNoteItems.length
                        )}
                      </span>
                    </button>
                  )}
                </div>

                <ul className='divide-y divide-line'>
                  {items.map((issue) => {
                    const editable = canEditPerson(issue.person.id)
                    const branch = branchOfPerson(issue.person.id)
                    const isBusy = busyIssueId === issue.id
                    const orderVal = birthOrderPick[issue.id] ?? ''
                    const orderHint = formatBirthOrderHint(
                      orderVal ? Number(orderVal) : null
                    )
                    const suggestHref = `/dashboard/dong-gop?edit=${encodeURIComponent(
                      issue.person.id
                    )}&field=${encodeURIComponent(issue.type)}`

                    return (
                      <li
                        key={issue.id}
                        data-testid={`completeness-row-${issue.type}-${issue.person.id}`}
                        className='flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between'>
                        <div className='min-w-0 flex-1'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <Link
                              href={`/dashboard/members/${encodeURIComponent(
                                issue.person.id
                              )}`}
                              className='text-[16px] font-semibold text-ink hover:text-primary hover:underline'>
                              {issue.person.full_name}
                            </Link>
                            {issue.person.generation != null && (
                              <span className='rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink-muted'>
                                {sprintf(
                                  /* translators: %d: generation number */
                                  __('Đời %d', 'laca'),
                                  issue.person.generation
                                )}
                              </span>
                            )}
                            {branch && (
                              <span className='rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary'>
                                {branch.name}
                              </span>
                            )}
                          </div>
                          {issue.lineagePath && (
                            <p className='mt-0.5 text-sm text-ink-muted'>
                              {issue.lineagePath}
                            </p>
                          )}
                          <p className='mt-1 text-[15px] text-ink'>
                            {issue.description}
                          </p>
                        </div>

                        {/* Khu vực hành động: sửa ngay tại dòng cho người có quyền, hoặc nút Đề xuất cho khách */}
                        <div className='flex flex-wrap items-center gap-2 lg:justify-end'>
                          {!editable ? (
                            <Link
                              href={suggestHref}
                              data-testid={`suggest-fix-${issue.type}-${issue.person.id}`}
                              className='vui-btn min-h-11 text-sm'
                              data-variant='secondary'>
                              <HeartHandshake
                                className='size-4'
                                aria-hidden='true'
                              />
                              <span>
                                {__('Tôi biết, đề xuất bổ sung', 'laca')}
                              </span>
                            </Link>
                          ) : (issue.type === 'missing_single_spouse_parent' ||
                              issue.type === 'missing_second_parent') &&
                            issue.candidateSpouses &&
                            issue.candidateSpouses.length === 1 ? (
                            <button
                              type='button'
                              disabled={isBusy}
                              onClick={() =>
                                void handleAssignSecondParent(
                                  issue,
                                  issue.candidateSpouses![0].id
                                )
                              }
                              data-testid={`inline-link-single-parent-${issue.person.id}`}
                              className='vui-btn min-h-11 text-sm'
                              data-variant='primary'>
                              <Link2 className='size-4' aria-hidden='true' />
                              <span>
                                {isBusy
                                  ? __('Đang nối…', 'laca')
                                  : issue.missingParentRole === 'mother'
                                  ? sprintf(
                                      /* translators: %s: tên người mẹ */
                                      __('Nối với bà %s', 'laca'),
                                      issue.candidateSpouses[0].full_name
                                    )
                                  : issue.missingParentRole === 'father'
                                  ? sprintf(
                                      /* translators: %s: tên người cha */
                                      __('Nối với ông %s', 'laca'),
                                      issue.candidateSpouses[0].full_name
                                    )
                                  : sprintf(
                                      /* translators: %s: tên vợ/chồng */
                                      __('Nối với %s', 'laca'),
                                      issue.candidateSpouses[0].full_name
                                    )}
                              </span>
                            </button>
                          ) : issue.type === 'divorce_note_marriage' ? (
                            <button
                              type='button'
                              disabled={isBusy}
                              data-testid={`convert-divorce-btn-${issue.marriageRelId}`}
                              onClick={() =>
                                void handleConvertMarriageToDivorced(issue)
                              }
                              className='vui-btn min-h-11 text-sm'
                              data-variant='primary'>
                              <span>
                                {isBusy
                                  ? __('Đang chuyển…', 'laca')
                                  : __(
                                      'Chuyển sang tình trạng Đã ly hôn',
                                      'laca'
                                    )}
                              </span>
                            </button>
                          ) : issue.type === 'missing_second_parent' &&
                            issue.candidateSpouses &&
                            issue.candidateSpouses.length > 1 ? (
                            <div className='flex flex-wrap items-center gap-2'>
                              <select
                                aria-label={__('Chọn mẹ / cha', 'laca')}
                                data-testid={`inline-mother-select-${issue.person.id}`}
                                value={motherPick[issue.id] ?? ''}
                                onChange={(e) =>
                                  setMotherPick((prev) => ({
                                    ...prev,
                                    [issue.id]: e.target.value
                                  }))
                                }
                                className='vui-input min-h-11 text-[15px]'>
                                <option value=''>
                                  {issue.missingParentRole === 'mother'
                                    ? __('— Chọn bà —', 'laca')
                                    : issue.missingParentRole === 'father'
                                    ? __('— Chọn ông —', 'laca')
                                    : __('— Chọn cha / mẹ —', 'laca')}
                                </option>
                                {issue.candidateSpouses.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    {sp.full_name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type='button'
                                disabled={isBusy || !motherPick[issue.id]}
                                onClick={() =>
                                  void handleAssignSecondParent(issue)
                                }
                                data-testid={`inline-save-mother-${issue.person.id}`}
                                className='vui-btn min-h-11 text-sm'
                                data-variant='primary'>
                                <Check className='size-4' aria-hidden='true' />
                                <span>
                                  {isBusy
                                    ? __('Đang lưu…', 'laca')
                                    : issue.missingParentRole === 'mother'
                                    ? __('Chọn mẹ này', 'laca')
                                    : __('Lưu', 'laca')}
                                </span>
                              </button>
                            </div>
                          ) : issue.type === 'missing_birth_order' ? (
                            <div className='flex flex-wrap items-center gap-2'>
                              <input
                                type='number'
                                min={1}
                                max={30}
                                placeholder={__('Thứ tự (1, 2…)', 'laca')}
                                value={orderVal}
                                onChange={(e) =>
                                  setBirthOrderPick((prev) => ({
                                    ...prev,
                                    [issue.id]: e.target.value
                                  }))
                                }
                                className='vui-input min-h-11 w-32 text-[15px]'
                              />
                              {orderHint && (
                                <span className='text-sm font-medium text-primary'>
                                  {orderHint}
                                </span>
                              )}
                              <button
                                type='button'
                                disabled={isBusy || !orderVal}
                                onClick={() => void handleSaveBirthOrder(issue)}
                                className='vui-btn min-h-11 text-sm'
                                data-variant='primary'>
                                {__('Lưu', 'laca')}
                              </button>
                            </div>
                          ) : issue.type === 'unconfirmed_life_status' ||
                            issue.type === 'suspect_over_105' ? (
                            <div className='flex flex-wrap items-center gap-2'>
                              <button
                                type='button'
                                disabled={isBusy}
                                onClick={() =>
                                  void handleConfirmLifeStatus(issue, false)
                                }
                                className='vui-btn min-h-11 text-sm'
                                data-variant='secondary'>
                                {__('Xác nhận còn sống', 'laca')}
                              </button>
                              <button
                                type='button'
                                disabled={isBusy}
                                onClick={() =>
                                  void handleConfirmLifeStatus(issue, true)
                                }
                                className='vui-btn min-h-11 text-sm'
                                data-variant='primary'>
                                {__('Đã mất', 'laca')}
                              </button>
                            </div>
                          ) : issue.type === 'deceased_missing_death_date' ? (
                            deathDateOpen[issue.id] ? (
                              <div className='flex flex-wrap items-center gap-2'>
                                <input
                                  type='number'
                                  min={1}
                                  max={30}
                                  placeholder={__('Ngày ÂL', 'laca')}
                                  value={deathLunarDay[issue.id] ?? ''}
                                  onChange={(e) =>
                                    setDeathLunarDay((prev) => ({
                                      ...prev,
                                      [issue.id]: e.target.value
                                    }))
                                  }
                                  className='vui-input min-h-11 w-24 text-[15px]'
                                />
                                <input
                                  type='number'
                                  min={1}
                                  max={12}
                                  placeholder={__('Tháng ÂL', 'laca')}
                                  value={deathLunarMonth[issue.id] ?? ''}
                                  onChange={(e) =>
                                    setDeathLunarMonth((prev) => ({
                                      ...prev,
                                      [issue.id]: e.target.value
                                    }))
                                  }
                                  className='vui-input min-h-11 w-24 text-[15px]'
                                />
                                <button
                                  type='button'
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleSaveDeathDate(issue)
                                  }
                                  className='vui-btn min-h-11 text-sm'
                                  data-variant='primary'>
                                  {__('Lưu ngày giỗ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  onClick={() =>
                                    setDeathDateOpen((prev) => ({
                                      ...prev,
                                      [issue.id]: false
                                    }))
                                  }
                                  className='vui-btn min-h-11'
                                  data-variant='quiet'
                                  data-icon>
                                  <X className='size-4' aria-hidden='true' />
                                </button>
                              </div>
                            ) : (
                              <div className='flex items-center gap-2'>
                                <button
                                  type='button'
                                  onClick={() =>
                                    setDeathDateOpen((prev) => ({
                                      ...prev,
                                      [issue.id]: true
                                    }))
                                  }
                                  className='vui-btn min-h-11 text-sm'
                                  data-variant='primary'>
                                  {__('Nhập ngày giỗ', 'laca')}
                                </button>
                                <Link
                                  href={`/dashboard/members/${encodeURIComponent(
                                    issue.person.id
                                  )}/edit`}
                                  className='vui-btn min-h-11 text-sm'
                                  data-variant='secondary'>
                                  <Edit3
                                    className='size-4'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Sửa đủ', 'laca')}</span>
                                </Link>
                              </div>
                            )
                          ) : issue.type === 'missing_birth_year' ? (
                            <div className='flex flex-wrap items-center gap-2'>
                              <input
                                type='number'
                                min={1500}
                                max={2030}
                                placeholder={__('Năm sinh', 'laca')}
                                value={birthYearPick[issue.id] ?? ''}
                                onChange={(e) =>
                                  setBirthYearPick((prev) => ({
                                    ...prev,
                                    [issue.id]: e.target.value
                                  }))
                                }
                                className='vui-input min-h-11 w-28 text-[15px]'
                              />
                              <button
                                type='button'
                                disabled={isBusy || !birthYearPick[issue.id]}
                                onClick={() => void handleSaveBirthYear(issue)}
                                className='vui-btn min-h-11 text-sm'
                                data-variant='primary'>
                                {__('Lưu', 'laca')}
                              </button>
                            </div>
                          ) : (
                            <Link
                              href={`/dashboard/members/${encodeURIComponent(
                                issue.person.id
                              )}`}
                              className='vui-btn min-h-11 text-sm'
                              data-variant='secondary'>
                              <Edit3 className='size-4' aria-hidden='true' />
                              <span>{__('Mở trang chi tiết', 'laca')}</span>
                            </Link>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {/* Hộp xem trước nối hàng loạt (GP-12 F.3, chỉ giapha_manage) */}
      {typeof document !== 'undefined' &&
        bulkPreviewItems &&
        createPortal(
          <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
            <button
              type='button'
              tabIndex={-1}
              aria-label={__('Đóng hộp xem trước', 'laca')}
              disabled={bulkBusy}
              onClick={() => setBulkPreviewItems(null)}
              className='fixed inset-0 cursor-default border-0 bg-black/50'
            />
            <div
              role='dialog'
              aria-modal='true'
              aria-labelledby='bulk-link-preview-title'
              data-testid='bulk-link-preview-modal'
              className='vui-card relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-raised shadow-2xl sm:rounded-xl'>
              <div className='flex items-start justify-between gap-3 border-b border-line px-5 py-4'>
                <div>
                  <h2
                    id='bulk-link-preview-title'
                    className='font-display text-lg font-bold text-ink'>
                    {__('Xem trước danh sách nối mẹ / cha', 'laca')}
                  </h2>
                  <p className='mt-0.5 text-sm text-ink-muted'>
                    {__(
                      'Chỉ liệt kê con của người có đúng 1 vợ/chồng. Bạn có thể bỏ chọn những dòng không muốn nối (ví dụ con riêng).',
                      'laca'
                    )}
                  </p>
                </div>
                <button
                  type='button'
                  disabled={bulkBusy}
                  onClick={() => setBulkPreviewItems(null)}
                  aria-label={__('Đóng', 'laca')}
                  className='vui-btn shrink-0'
                  data-variant='quiet'
                  data-size='sm'
                  data-icon>
                  <X className='size-4' aria-hidden='true' />
                </button>
              </div>

              <ul className='min-h-0 flex-1 divide-y divide-line overflow-y-auto px-5 py-2'>
                {bulkPreviewItems.map((row) => (
                  <li key={row.issueId} className='py-2.5'>
                    <label className='vui-check min-h-11 text-sm'>
                      <input
                        type='checkbox'
                        checked={row.checked}
                        disabled={bulkBusy}
                        data-testid={`bulk-link-check-${row.childId}`}
                        onChange={(e) =>
                          setBulkPreviewItems((prev) =>
                            prev
                              ? prev.map((r) =>
                                  r.issueId === row.issueId
                                    ? { ...r, checked: e.target.checked }
                                    : r
                                )
                              : prev
                          )
                        }
                        className='vui-checkbox size-5'
                      />
                      <span className='text-ink'>
                        <strong>{row.childName}</strong>
                        {' → '}
                        {row.parentGender === 'female'
                          ? sprintf(
                              /* translators: %s: tên người mẹ */
                              __('bà %s', 'laca'),
                              row.parentName
                            )
                          : row.parentGender === 'male'
                          ? sprintf(
                              /* translators: %s: tên người cha */
                              __('ông %s', 'laca'),
                              row.parentName
                            )
                          : row.parentName}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>

              <div className='flex items-center justify-between gap-2 border-t border-line bg-raised px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'>
                <span className='text-xs text-ink-muted'>
                  {sprintf(
                    /* translators: 1: số dòng đã chọn, 2: tổng số dòng */
                    __('Đã chọn %1$d / %2$d dòng', 'laca'),
                    bulkPreviewItems.filter((r) => r.checked).length,
                    bulkPreviewItems.length
                  )}
                </span>
                <div className='flex items-center gap-2'>
                  <button
                    type='button'
                    disabled={bulkBusy}
                    onClick={() => setBulkPreviewItems(null)}
                    className='vui-btn min-h-11 text-sm'
                    data-variant='secondary'>
                    {__('Huỷ', 'laca')}
                  </button>
                  <button
                    type='button'
                    disabled={
                      bulkBusy ||
                      bulkPreviewItems.filter((r) => r.checked).length === 0
                    }
                    data-testid='bulk-link-confirm-btn'
                    onClick={() => void handleConfirmBulkLink()}
                    className='vui-btn min-h-11 text-sm'
                    data-variant='primary'>
                    {bulkBusy
                      ? __('Đang nối…', 'laca')
                      : __('Xác nhận nối', 'laca')}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Hộp xem trước chuyển hàng loạt sang Đã ly hôn (GP-16 H0) */}
      {typeof document !== 'undefined' &&
        bulkDivorcePreview &&
        createPortal(
          <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
            <button
              type='button'
              tabIndex={-1}
              aria-label={__('Đóng hộp xác nhận', 'laca')}
              disabled={bulkDivorceBusy}
              onClick={() => setBulkDivorcePreview(null)}
              className='fixed inset-0 cursor-default border-0 bg-black/50'
            />
            <div
              role='dialog'
              aria-modal='true'
              aria-labelledby='bulk-divorce-preview-title'
              className='vui-card relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-raised shadow-2xl sm:rounded-xl'>
              <div className='flex items-start justify-between gap-3 border-b border-line px-5 py-4'>
                <div>
                  <h2
                    id='bulk-divorce-preview-title'
                    className='font-display text-lg font-bold text-ink'>
                    {__('Xác nhận chuyển sang tình trạng Đã ly hôn', 'laca')}
                  </h2>
                  <p className='mt-0.5 text-sm text-ink-muted'>
                    {__(
                      'Chỉ đánh dấu tình trạng hôn nhân, không xoá quan hệ vợ chồng và không ảnh hưởng quan hệ cha mẹ – con.',
                      'laca'
                    )}
                  </p>
                </div>
                <button
                  type='button'
                  disabled={bulkDivorceBusy}
                  onClick={() => setBulkDivorcePreview(null)}
                  aria-label={__('Đóng', 'laca')}
                  className='vui-btn shrink-0'
                  data-variant='quiet'
                  data-size='sm'
                  data-icon>
                  <X className='size-4' aria-hidden='true' />
                </button>
              </div>
              <ul className='min-h-0 flex-1 divide-y divide-line overflow-y-auto px-5 py-2'>
                {bulkDivorcePreview.map((row) => (
                  <li key={row.issueId} className='py-2.5'>
                    <label className='vui-check min-h-11 text-sm'>
                      <input
                        type='checkbox'
                        checked={row.checked}
                        disabled={bulkDivorceBusy}
                        onChange={(e) =>
                          setBulkDivorcePreview((prev) =>
                            prev
                              ? prev.map((r) =>
                                  r.issueId === row.issueId
                                    ? { ...r, checked: e.target.checked }
                                    : r
                                )
                              : prev
                          )
                        }
                        className='vui-checkbox size-5'
                      />
                      <span className='text-ink'>
                        <strong>{row.personName}</strong> –{' '}
                        <strong>{row.partnerName}</strong>
                        {row.note ? ` (${row.note})` : ''}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className='flex items-center justify-end gap-2 border-t border-line bg-raised px-5 py-3'>
                <button
                  type='button'
                  disabled={bulkDivorceBusy}
                  onClick={() => setBulkDivorcePreview(null)}
                  className='vui-btn min-h-11 text-sm'
                  data-variant='secondary'>
                  {__('Huỷ', 'laca')}
                </button>
                <button
                  type='button'
                  disabled={
                    bulkDivorceBusy ||
                    bulkDivorcePreview.filter((r) => r.checked).length === 0
                  }
                  onClick={() => void handleConfirmBulkDivorce()}
                  className='vui-btn min-h-11 text-sm'
                  data-variant='primary'>
                  {bulkDivorceBusy
                    ? __('Đang chuyển…', 'laca')
                    : __('Xác nhận chuyển', 'laca')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Toast hoàn tác riêng cho trang Thông tin còn thiếu */}
      {undoToast && (
        <div
          role='status'
          aria-live='polite'
          data-testid='completeness-undo-toast'
          className='fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-60 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line-strong bg-raised px-4 py-3 text-sm text-ink shadow-xl md:inset-x-auto md:bottom-6 md:left-6 md:mx-0 md:w-96'>
          <span className='min-w-0 flex-1 font-medium'>
            {undoToast.message}
          </span>
          {undoToast.undo && (
            <button
              type='button'
              disabled={undoBusy}
              onClick={() => void handleUndoClick()}
              data-testid='completeness-undo-btn'
              className='vui-btn shrink-0'
              data-variant='primary'
              data-size='sm'>
              <RotateCcw className='size-3.5' aria-hidden='true' />
              <span>
                {undoBusy
                  ? __('Đang hoàn tác…', 'laca')
                  : __('Hoàn tác', 'laca')}
              </span>
            </button>
          )}
          <button
            type='button'
            onClick={() => setUndoToast(null)}
            aria-label={__('Đóng thông báo', 'laca')}
            className='vui-btn shrink-0'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>
      )}
    </main>
  )
}
