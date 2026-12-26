import { __, sprintf } from '@wordpress/i18n'
import { History, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { fetchAuditLogs, postRestoreAudit } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { AuditLogEntry } from '@/types'

const ACTION_LABELS: Record<string, string> = {
  create: __('Tạo mới', 'laca'),
  update: __('Cập nhật', 'laca'),
  delete: __('Xoá', 'laca'),
  restore: __('Khôi phục', 'laca'),
  approve: __('Duyệt đóng góp', 'laca'),
  reject: __('Từ chối', 'laca'),
  merge: __('Gộp trùng', 'laca')
}

const ENTITY_LABELS: Record<string, string> = {
  person: __('Thành viên', 'laca'),
  relationship: __('Quan hệ', 'laca'),
  private: __('Thông tin riêng tư', 'laca'),
  event: __('Sự kiện', 'laca'),
  gallery: __('Thư viện ảnh', 'laca'),
  submission: __('Đóng góp', 'laca'),
  tree: __('Toàn cây', 'laca')
}

function summarizeDiff(
  entry: AuditLogEntry
): Array<{ key: string; from: string; to: string }> {
  const before = entry.before || {}
  const after = entry.after || {}
  const keys = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)])
  ).filter(
    (k) =>
      ![
        'updated_at',
        'created_at',
        'id',
        'relationships',
        'search_text'
      ].includes(k)
  )
  const diffs: Array<{ key: string; from: string; to: string }> = []
  for (const k of keys) {
    const a =
      before[k] === undefined || before[k] === null ? '' : String(before[k])
    const b =
      after[k] === undefined || after[k] === null ? '' : String(after[k])
    if (a !== b) {
      diffs.push({ key: k, from: a || '—', to: b || '—' })
    }
  }
  return diffs.slice(0, 12)
}

export function PersonAuditHistory({ personId }: { personId: string }) {
  const { refresh: refreshSnapshot } = useSnapshot()
  const [items, setItems] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchAuditLogs({
        entity_type: 'person',
        entity_id: personId,
        page: 1,
        per_page: 30
      })
      setItems(res.items)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [personId])

  useEffect(() => {
    void load()
  }, [load])

  const handleRestore = async (entry: AuditLogEntry) => {
    if (
      !window.confirm(
        __(
          'Khôi phục thông tin thành viên về trạng thái trước thay đổi này?',
          'laca'
        )
      )
    ) {
      return
    }
    setBusyId(entry.id)
    setMsg(null)
    try {
      await postRestoreAudit(entry.id)
      setMsg(__('Đã khôi phục thành viên thành công.', 'laca'))
      await Promise.all([load(), refreshSnapshot()])
    } catch (err) {
      setMsg(
        err instanceof Error ? err.message : __('Khôi phục thất bại.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <p className='text-sm text-ink-muted'>
        {__('Đang tải lịch sử thay đổi…', 'laca')}
      </p>
    )
  }
  if (items.length === 0) {
    return (
      <p className='text-sm text-ink-muted'>
        {__('Chưa có bản ghi lịch sử nào cho thành viên này.', 'laca')}
      </p>
    )
  }

  return (
    <div className='space-y-3'>
      {msg && (
        <div className='rounded-lg border border-line bg-fill px-3 py-2 text-sm text-ink'>
          {msg}
        </div>
      )}
      {items.map((entry) => {
        const diffs = summarizeDiff(entry)
        const canRestore =
          entry.entity_type === 'person' &&
          (entry.action === 'update' || entry.action === 'delete') &&
          entry.before !== null
        return (
          <div
            key={entry.id}
            className='rounded-xl border border-line bg-canvas p-3.5 text-sm'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div>
                <span className='font-semibold text-primary'>
                  {ACTION_LABELS[entry.action] || entry.action}
                </span>{' '}
                <span className='text-xs text-ink-muted'>
                  · {entry.user_name || __('Hệ thống', 'laca')} ·{' '}
                  {new Date(entry.created_at).toLocaleString('vi-VN')}
                </span>
              </div>
              {canRestore && (
                <button
                  type='button'
                  className='vui-btn'
                  data-variant='outline'
                  data-size='sm'
                  disabled={busyId === entry.id}
                  onClick={() => void handleRestore(entry)}>
                  <RotateCcw className='size-3.5' aria-hidden='true' />
                  <span>{__('Khôi phục bản này', 'laca')}</span>
                </button>
              )}
            </div>
            {diffs.length > 0 && (
              <ul className='mt-2 space-y-1 text-xs text-ink-muted'>
                {diffs.map((d) => (
                  <li key={d.key}>
                    <strong className='text-ink'>{d.key}:</strong> {d.from} →{' '}
                    <span className='text-primary'>{d.to}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function AuditLogPage() {
  const { refresh: refreshSnapshot } = useSnapshot()
  const [entityType, setEntityType] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AuditLogEntry[]>([])
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchAuditLogs({
        entity_type: entityType || undefined,
        page,
        per_page: 50
      })
      setItems(res.items)
      setPageCount(res.pageCount)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [entityType, page])

  useEffect(() => {
    void load()
  }, [load])

  const handleRestore = async (entry: AuditLogEntry) => {
    if (
      !window.confirm(
        __('Khôi phục bản ghi này về trạng thái trước thay đổi?', 'laca')
      )
    ) {
      return
    }
    setBusyId(entry.id)
    setNotice(null)
    try {
      await postRestoreAudit(entry.id)
      setNotice(__('Đã khôi phục dữ liệu thành công.', 'laca'))
      await Promise.all([load(), refreshSnapshot()])
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : __('Khôi phục thất bại.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className='mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2.5'>
          <History className='size-6 text-primary' aria-hidden='true' />
          <div>
            <h1 className='font-display text-2xl font-bold text-ink'>
              {__('Lịch sử thay đổi toàn cây', 'laca')}
            </h1>
            <p className='text-sm text-ink-muted'>
              {sprintf(
                /* translators: %d: tổng số bản ghi lịch sử */
                __('Tổng cộng %d bản ghi lịch sử', 'laca'),
                total
              )}
            </p>
          </div>
        </div>
        <select
          className='vui-input'
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value)
            setPage(1)
          }}>
          <option value=''>{__('Mọi loại dữ liệu', 'laca')}</option>
          {Object.entries(ENTITY_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      {notice && (
        <div className='mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900'>
          {notice}
        </div>
      )}

      {loading ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Đang tải lịch sử…', 'laca')}
        </div>
      ) : items.length === 0 ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Chưa có bản ghi lịch sử nào.', 'laca')}
        </div>
      ) : (
        <div className='space-y-3'>
          {items.map((entry) => {
            const diffs = summarizeDiff(entry)
            const canRestore =
              entry.entity_type === 'person' &&
              (entry.action === 'update' || entry.action === 'delete') &&
              entry.before !== null
            return (
              <article key={entry.id} className='vui-card p-4 text-sm'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='rounded-full bg-fill px-2.5 py-0.5 text-xs font-semibold text-ink'>
                      {ENTITY_LABELS[entry.entity_type] || entry.entity_type}
                    </span>
                    <strong className='text-primary'>
                      {ACTION_LABELS[entry.action] || entry.action}
                    </strong>
                    <span className='text-xs text-ink-muted'>
                      #{entry.id} · {entry.user_name || __('Hệ thống', 'laca')}{' '}
                      · {new Date(entry.created_at).toLocaleString('vi-VN')} (
                      {entry.source})
                    </span>
                  </div>
                  {canRestore && (
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='outline'
                      data-size='sm'
                      disabled={busyId === entry.id}
                      onClick={() => void handleRestore(entry)}>
                      <RotateCcw className='size-3.5' aria-hidden='true' />
                      <span>{__('Khôi phục bản này', 'laca')}</span>
                    </button>
                  )}
                </div>
                {diffs.length > 0 && (
                  <ul className='mt-2 space-y-0.5 text-xs text-ink-muted'>
                    {diffs.map((d) => (
                      <li key={d.key}>
                        <strong className='text-ink'>{d.key}:</strong> {d.from}{' '}
                        → <span className='text-primary'>{d.to}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            )
          })}

          {pageCount > 1 && (
            <div className='flex items-center justify-center gap-3 pt-4'>
              <button
                type='button'
                className='vui-btn'
                data-variant='outline'
                data-size='sm'
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}>
                {__('Trang trước', 'laca')}
              </button>
              <span className='text-sm text-ink-muted'>
                {page} / {pageCount}
              </span>
              <button
                type='button'
                className='vui-btn'
                data-variant='outline'
                data-size='sm'
                disabled={page >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
                {__('Trang sau', 'laca')}
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  )
}
