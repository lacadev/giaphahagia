'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  Edit3,
  GitBranch,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'

import PersonSelector from '@/components/PersonSelector'
import { useUser } from '@/components/UserProvider'
import {
  type AdminUserApiRecord,
  createBranch,
  deleteBranch,
  fetchBranches,
  fetchUsers,
  setBranchManagers,
  updateBranch
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { BranchItem } from '@/types'
import { computeCompleteness } from '@/utils/completeness'

export default function BranchesPage() {
  const { settings } = useUser()
  const {
    persons,
    relationships,
    personBranches,
    refresh: refreshSnapshot
  } = useSnapshot()

  const [branches, setBranches] = useState<BranchItem[]>([])
  const [users, setUsers] = useState<AdminUserApiRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Modal tạo/sửa chi
  const [editingBranch, setEditingBranch] = useState<BranchItem | null>(null)
  const [showFormModal, setShowFormModal] = useState(false)
  const [name, setName] = useState('')
  const [founderId, setFounderId] = useState<string | null>(null)
  const [parentBranchId, setParentBranchId] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  // Modal gán trưởng chi
  const [managerBranch, setManagerBranch] = useState<BranchItem | null>(null)
  const [selectedManagerIds, setSelectedManagerIds] = useState<number[]>([])
  const [savingManagers, setSavingManagers] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [branchRes, userRes] = await Promise.all([
        fetchBranches(),
        fetchUsers()
      ])
      setBranches(branchRes.items ?? [])
      setUsers(userRes.users ?? [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải danh sách chi họ.', 'laca')
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const personById = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )

  const completeness = useMemo(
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

  const scoreByBranchId = useMemo(
    () => new Map(completeness.branchScores.map((s) => [s.branchId, s])),
    [completeness.branchScores]
  )

  const activeUsers = useMemo(
    () => users.filter((u) => u.is_active && u.status !== 'locked'),
    [users]
  )

  const openCreateModal = () => {
    setEditingBranch(null)
    setName('')
    setFounderId(null)
    setParentBranchId('')
    setDescription('')
    setShowFormModal(true)
  }

  const openEditModal = (branch: BranchItem) => {
    setEditingBranch(branch)
    setName(branch.name)
    setFounderId(branch.founder_person_id)
    setParentBranchId(branch.parent_branch_id ?? '')
    setDescription(branch.description ?? '')
    setShowFormModal(true)
  }

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !founderId || saving) return
    setSaving(true)
    setError(null)
    try {
      if (editingBranch) {
        await updateBranch(editingBranch.id, {
          name: name.trim(),
          founder_person_id: founderId,
          parent_branch_id: parentBranchId || null,
          description: description.trim() || null
        })
        setNotice(__('Đã cập nhật thông tin chi họ.', 'laca'))
      } else {
        await createBranch({
          name: name.trim(),
          founder_person_id: founderId,
          parent_branch_id: parentBranchId || null,
          description: description.trim() || null
        })
        setNotice(__('Đã tạo chi họ mới.', 'laca'))
      }
      setShowFormModal(false)
      await Promise.all([loadAll(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error ? err.message : __('Không thể lưu chi họ.', 'laca')
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteBranch = async (branch: BranchItem) => {
    const ok = window.confirm(
      sprintf(
        /* translators: %s: branch name */
        __(
          'Xoá "%s"? Xoá chi KHÔNG xoá bất kỳ thành viên nào trong gia phả.',
          'laca'
        ),
        branch.name
      )
    )
    if (!ok) return
    setError(null)
    try {
      await deleteBranch(branch.id)
      setNotice(
        __('Đã xoá chi họ (dữ liệu thành viên vẫn nguyên vẹn).', 'laca')
      )
      await Promise.all([loadAll(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error ? err.message : __('Không thể xoá chi họ.', 'laca')
      )
    }
  }

  const openManagersModal = (branch: BranchItem) => {
    setManagerBranch(branch)
    setSelectedManagerIds((branch.managers ?? []).map((m) => m.id))
  }

  const toggleManager = (uid: number) => {
    setSelectedManagerIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    )
  }

  const handleSaveManagers = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!managerBranch || savingManagers) return
    setSavingManagers(true)
    setError(null)
    try {
      await setBranchManagers(managerBranch.id, selectedManagerIds)
      setManagerBranch(null)
      setNotice(__('Đã cập nhật danh sách trưởng chi.', 'laca'))
      await Promise.all([loadAll(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật trưởng chi.', 'laca')
      )
    } finally {
      setSavingManagers(false)
    }
  }

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 pb-24 sm:p-8 md:pb-10'>
      <header className='mb-6 flex flex-wrap items-start justify-between gap-4'>
        <div>
          <h1 className='flex items-center gap-2.5 font-display text-2xl font-bold text-ink sm:text-3xl'>
            <GitBranch className='size-7 text-primary' aria-hidden='true' />
            <span>{__('Chi họ & Phân quyền trưởng chi', 'laca')}</span>
          </h1>
          <p className='mt-1.5 text-[15px] text-ink-muted'>
            {__(
              'Thành viên thuộc chi được tự động suy diễn từ người khởi chi xuống hậu duệ và vợ/chồng. Trưởng chi chỉ sửa được người thuộc chi mình (và các nhánh con).',
              'laca'
            )}
          </p>
        </div>

        <button
          type='button'
          onClick={openCreateModal}
          data-testid='create-branch-btn'
          className='vui-btn min-h-11'
          data-variant='primary'>
          <Plus className='size-4' aria-hidden='true' />
          <span>{__('Thêm chi mới', 'laca')}</span>
        </button>
      </header>

      {error && (
        <div
          role='alert'
          className='mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger'>
          {error}
        </div>
      )}
      {notice && (
        <div
          role='status'
          className='mb-4 flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success-soft px-4 py-2.5 text-sm text-ink'>
          <span>{notice}</span>
          <button
            type='button'
            onClick={() => setNotice(null)}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn min-h-9 min-w-9'
            data-variant='quiet'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>
      )}

      {loading ? (
        <div className='vui-card p-8 text-center text-[15px] text-ink-muted'>
          {__('Đang tải danh sách chi họ…', 'laca')}
        </div>
      ) : branches.length === 0 ? (
        <div className='vui-card flex flex-col items-center justify-center p-10 text-center'>
          <GitBranch
            className='mb-3 size-12 text-ink-muted/60'
            aria-hidden='true'
          />
          <h2 className='font-display text-lg font-semibold text-ink'>
            {__('Chưa có chi họ nào', 'laca')}
          </h2>
          <p className='mt-1.5 text-[15px] text-ink-muted'>
            {__(
              'Tạo chi họ và chọn người khởi chi để phân quyền quản lý theo từng nhánh.',
              'laca'
            )}
          </p>
        </div>
      ) : (
        <div
          className='grid grid-cols-1 gap-4 lg:grid-cols-2'
          data-testid='branches-list'>
          {branches.map((branch) => {
            const founder = personById.get(branch.founder_person_id)
            const parent = branch.parent_branch_id
              ? branches.find((b) => b.id === branch.parent_branch_id)
              : null
            const score = scoreByBranchId.get(branch.id)
            const percent = score ? score.percent : null
            const memberCount = branch.member_count ?? score?.memberCount ?? 0

            return (
              <article
                key={branch.id}
                data-testid={`branch-card-${branch.id}`}
                className='vui-card flex flex-col gap-4 p-5'>
                <div className='flex items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <h2 className='font-display text-lg font-bold text-ink'>
                      {branch.name}
                    </h2>
                    {parent && (
                      <p className='mt-0.5 text-sm text-ink-muted'>
                        {sprintf(
                          /* translators: %s: parent branch name */
                          __('Thuộc %s', 'laca'),
                          parent.name
                        )}
                      </p>
                    )}
                    <p className='mt-1 text-[15px] text-ink-muted'>
                      {__('Khởi chi:', 'laca')}{' '}
                      {founder ? (
                        <Link
                          href={`/dashboard/members/${encodeURIComponent(
                            founder.id
                          )}`}
                          className='font-medium text-primary hover:underline'>
                          {founder.full_name}
                          {founder.generation != null
                            ? ` (${sprintf(
                                /* translators: %d: generation number */
                                __('Đời %d', 'laca'),
                                founder.generation
                              )})`
                            : ''}
                        </Link>
                      ) : (
                        <span>{branch.founder_person_id}</span>
                      )}
                    </p>
                  </div>

                  <div className='flex shrink-0 items-center gap-1'>
                    <button
                      type='button'
                      onClick={() => openEditModal(branch)}
                      aria-label={__('Sửa chi', 'laca')}
                      className='vui-btn min-h-11 min-w-11'
                      data-variant='quiet'
                      data-icon>
                      <Edit3 className='size-4' aria-hidden='true' />
                    </button>
                    <button
                      type='button'
                      onClick={() => void handleDeleteBranch(branch)}
                      aria-label={__('Xoá chi', 'laca')}
                      className='vui-btn min-h-11 min-w-11 text-danger'
                      data-variant='quiet'
                      data-icon>
                      <Trash2 className='size-4' aria-hidden='true' />
                    </button>
                  </div>
                </div>

                {branch.description && (
                  <p className='text-sm text-ink-muted'>{branch.description}</p>
                )}

                <div className='grid grid-cols-2 gap-3 rounded-lg bg-surface/60 p-3'>
                  <div>
                    <span className='block text-xs text-ink-muted'>
                      {__('Thành viên', 'laca')}
                    </span>
                    <span className='mt-0.5 flex items-center gap-1.5 text-lg font-bold text-ink tabular-nums'>
                      <Users
                        className='size-4 text-primary'
                        aria-hidden='true'
                      />
                      {memberCount}
                    </span>
                  </div>
                  <div>
                    <span className='block text-xs text-ink-muted'>
                      {__('Hoàn thiện thông tin', 'laca')}
                    </span>
                    <span className='mt-0.5 block text-lg font-bold text-primary tabular-nums'>
                      {percent == null ? '—' : `${percent}%`}
                    </span>
                  </div>
                </div>

                <div className='flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3'>
                  <div className='min-w-0 flex-1'>
                    <span className='block text-xs font-medium text-ink-muted'>
                      {__('Trưởng chi được phân công', 'laca')}
                    </span>
                    {branch.managers && branch.managers.length > 0 ? (
                      <div className='mt-1.5 flex flex-wrap gap-1.5'>
                        {branch.managers.map((m) => (
                          <span
                            key={m.id}
                            className='inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary'>
                            <ShieldCheck
                              className='size-3.5'
                              aria-hidden='true'
                            />
                            {m.display_name || m.email}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className='mt-1 text-sm text-ink-muted'>
                        {__(
                          'Chưa gán trưởng chi (quản trị chung phụ trách).',
                          'laca'
                        )}
                      </p>
                    )}
                  </div>

                  <button
                    type='button'
                    onClick={() => openManagersModal(branch)}
                    className='vui-btn min-h-11 shrink-0 text-sm'
                    data-variant='secondary'>
                    <UserCheck className='size-4' aria-hidden='true' />
                    <span>{__('Gán trưởng chi', 'laca')}</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Modal tạo / sửa chi */}
      {showFormModal && (
        <div
          className='fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4'
          role='dialog'
          aria-modal='true'
          aria-labelledby='branch-form-title'>
          <div className='vui-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6'>
            <div className='mb-4 flex items-center justify-between'>
              <h2
                id='branch-form-title'
                className='font-display text-xl font-bold text-ink'>
                {editingBranch
                  ? __('Sửa thông tin chi họ', 'laca')
                  : __('Thêm chi họ mới', 'laca')}
              </h2>
              <button
                type='button'
                onClick={() => setShowFormModal(false)}
                aria-label={__('Đóng', 'laca')}
                className='vui-btn min-h-11 min-w-11'
                data-variant='quiet'
                data-icon>
                <X className='size-5' aria-hidden='true' />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveBranch(e)}
              className='space-y-4'>
              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Tên chi họ *', 'laca')}
                </span>
                <input
                  type='text'
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={__('Ví dụ: Chi ông Hà Văn Hanh', 'laca')}
                  className='vui-input min-h-11 w-full text-[15px]'
                />
              </label>

              <div>
                <PersonSelector
                  persons={persons}
                  selectedId={founderId}
                  onSelect={setFounderId}
                  label={__('Người khởi chi *', 'laca')}
                  placeholder={__('Chọn người khởi chi…', 'laca')}
                  className='w-full'
                />
              </div>

              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Thuộc chi cha (tuỳ chọn)', 'laca')}
                </span>
                <select
                  value={parentBranchId}
                  onChange={(e) => setParentBranchId(e.target.value)}
                  className='vui-input min-h-11 w-full text-[15px]'>
                  <option value=''>
                    {__('Không có (là chi gốc độc lập)', 'laca')}
                  </option>
                  {branches
                    .filter((b) => b.id !== editingBranch?.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>

              <label className='block space-y-1'>
                <span className='block text-sm font-medium text-ink'>
                  {__('Ghi chú (tuỳ chọn)', 'laca')}
                </span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className='vui-input w-full text-[15px]'
                />
              </label>

              <div className='flex justify-end gap-2 pt-2'>
                <button
                  type='button'
                  onClick={() => setShowFormModal(false)}
                  className='vui-btn min-h-11'
                  data-variant='secondary'>
                  {__('Huỷ', 'laca')}
                </button>
                <button
                  type='submit'
                  disabled={saving || !name.trim() || !founderId}
                  className='vui-btn min-h-11'
                  data-variant='primary'>
                  {saving ? __('Đang lưu…', 'laca') : __('Lưu chi họ', 'laca')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal gán trưởng chi */}
      {managerBranch && (
        <div
          className='fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4'
          role='dialog'
          aria-modal='true'
          aria-labelledby='branch-managers-title'>
          <div className='vui-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6'>
            <div className='mb-4 flex items-center justify-between'>
              <h2
                id='branch-managers-title'
                className='font-display text-xl font-bold text-ink'>
                {sprintf(
                  /* translators: %s: branch name */
                  __('Trưởng chi: %s', 'laca'),
                  managerBranch.name
                )}
              </h2>
              <button
                type='button'
                onClick={() => setManagerBranch(null)}
                aria-label={__('Đóng', 'laca')}
                className='vui-btn min-h-11 min-w-11'
                data-variant='quiet'
                data-icon>
                <X className='size-5' aria-hidden='true' />
              </button>
            </div>

            <p className='mb-4 text-sm text-ink-muted'>
              {__(
                'Chọn các tài khoản thành viên đã được duyệt để phụ trách sửa thông tin và duyệt đóng góp trong chi này.',
                'laca'
              )}
            </p>

            <form
              onSubmit={(e) => void handleSaveManagers(e)}
              className='space-y-3'>
              {activeUsers.length === 0 ? (
                <p className='text-sm text-ink-muted'>
                  {__(
                    'Chưa có tài khoản thành viên nào đang hoạt động.',
                    'laca'
                  )}
                </p>
              ) : (
                <ul className='max-h-72 space-y-2 overflow-y-auto pr-1'>
                  {activeUsers.map((u) => {
                    const uid = Number(u.id)
                    const checked = selectedManagerIds.includes(uid)
                    return (
                      <li key={u.id}>
                        <label className='flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-canvas px-3 py-2 hover:border-line-strong'>
                          <input
                            type='checkbox'
                            checked={checked}
                            onChange={() => toggleManager(uid)}
                            className='size-4'
                          />
                          <div className='min-w-0 flex-1'>
                            <span className='block truncate text-[15px] font-medium text-ink'>
                              {u.display_name || u.email}
                            </span>
                            <span className='block truncate text-xs text-ink-muted'>
                              {u.email}
                            </span>
                          </div>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}

              <div className='flex justify-end gap-2 pt-3'>
                <button
                  type='button'
                  onClick={() => setManagerBranch(null)}
                  className='vui-btn min-h-11'
                  data-variant='secondary'>
                  {__('Huỷ', 'laca')}
                </button>
                <button
                  type='submit'
                  disabled={savingManagers}
                  className='vui-btn min-h-11'
                  data-variant='primary'>
                  {savingManagers
                    ? __('Đang lưu…', 'laca')
                    : __('Lưu danh sách trưởng chi', 'laca')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
