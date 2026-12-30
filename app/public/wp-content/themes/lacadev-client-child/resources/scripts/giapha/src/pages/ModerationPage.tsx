import { __, sprintf } from '@wordpress/i18n'
import {
  AlertTriangle,
  Check,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  X
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import AlbumPersonsPicker from '@/components/AlbumPersonsPicker'
import { useUser } from '@/components/UserProvider'
import {
  type GalleryAlbumApiItem,
  type PendingAlbumAdditionGroup,
  fetchPendingGallery,
  fetchSubmissions,
  postApproveSubmission,
  postModerateGallery,
  postRejectSubmission
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { useSearchParams } from '@/shims/next/navigation'
import type { ChildKind, SubmissionItem } from '@/types'
import {
  dispatchNotificationsRefresh,
  parseModerationTabParam
} from '@/utils/notifications'
import {
  buildCoParentSpouseInputs,
  CO_PARENT_UNKNOWN,
  resolveCoParentRule
} from '@/utils/relationships/coParent'

type TabKey = 'new_person' | 'edit_person' | 'photos'

const FIELD_LABELS: Record<string, string> = {
  full_name: __('Họ và tên', 'laca'),
  gender: __('Giới tính', 'laca'),
  other_names: __('Tên khác', 'laca'),
  birth_year: __('Năm sinh', 'laca'),
  birth_month: __('Tháng sinh', 'laca'),
  birth_day: __('Ngày sinh', 'laca'),
  birth_time: __('Giờ sinh', 'laca'),
  is_deceased: __('Đã mất', 'laca'),
  death_year: __('Năm mất', 'laca'),
  death_month: __('Tháng mất', 'laca'),
  death_day: __('Ngày mất', 'laca'),
  death_time: __('Giờ mất', 'laca'),
  burial_place: __('Nơi an táng', 'laca'),
  grave_area: __('Khu mộ', 'laca'),
  grave_row: __('Hàng mộ', 'laca'),
  grave_number: __('Số mộ', 'laca'),
  note: __('Ghi chú', 'laca')
}

export default function ModerationPage() {
  const { isAdmin, recaptchaConfigured, refresh: refreshUser } = useUser()
  const { persons, relationships, refresh: refreshSnapshot } = useSnapshot()
  const searchParams = useSearchParams()
  const tabParam = parseModerationTabParam(searchParams.get('tab'))
  const [tab, setTab] = useState<TabKey>(() => {
    if (tabParam === 'photos' && !isAdmin) return 'new_person'
    return tabParam ?? 'new_person'
  })

  useEffect(() => {
    if (!tabParam) return
    if (tabParam === 'photos' && !isAdmin) return
    setTab(tabParam)
  }, [tabParam, isAdmin])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [privateDirExposed, setPrivateDirExposed] = useState(false)
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([])
  const [counts, setCounts] = useState({
    new_person: 0,
    edit_person: 0,
    photos: 0,
    total: 0
  })
  const [pendingAlbums, setPendingAlbums] = useState<GalleryAlbumApiItem[]>([])
  const [pendingAdditions, setPendingAdditions] = useState<
    PendingAlbumAdditionGroup[]
  >([])
  const [categories, setCategories] = useState<string[]>([])
  const [albumEdits, setAlbumEdits] = useState<
    Record<
      string,
      {
        title: string
        category: string
        event_date: string
        person_ids: string[]
      }
    >
  >({})
  const [droppedByAlbum, setDroppedByAlbum] = useState<
    Record<string, string[]>
  >({})
  const [droppedByAddition, setDroppedByAddition] = useState<
    Record<string, string[]>
  >({})
  const [expandedAdditionDesc, setExpandedAdditionDesc] = useState<
    Record<string, boolean>
  >({})
  const [relCoParentOverrides, setRelCoParentOverrides] = useState<
    Record<string, Record<number, string>>
  >({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const personsMap = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [subRes, galRes] = await Promise.all([
        fetchSubmissions({
          status: 'pending',
          type: tab === 'photos' ? '' : tab
        }),
        isAdmin ? fetchPendingGallery(1) : Promise.resolve(null)
      ])
      setSubmissions(subRes.items)
      setCounts(subRes.counts)
      if (galRes) {
        setPendingAlbums(galRes.items)
        setPendingAdditions(
          Array.isArray(galRes.additions) ? galRes.additions : []
        )
        setCategories(galRes.categories || [])
        setPrivateDirExposed(
          Boolean(subRes.private_dir_exposed || galRes.private_dir_exposed)
        )
        const nextEdits: Record<
          string,
          {
            title: string
            category: string
            event_date: string
            person_ids: string[]
          }
        > = {}
        galRes.items.forEach((album) => {
          nextEdits[album.id] = {
            title: album.title || '',
            category: album.category || '',
            event_date: album.event_date || '',
            person_ids: Array.isArray(album.person_ids) ? album.person_ids : []
          }
        })
        setAlbumEdits(nextEdits)
        setDroppedByAlbum({})
        setDroppedByAddition({})
      } else {
        setPendingAlbums([])
        setPendingAdditions([])
        setPrivateDirExposed(Boolean(subRes.private_dir_exposed))
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải hàng đợi duyệt.', 'laca')
      )
    } finally {
      setLoading(false)
    }
  }, [tab, isAdmin])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleApproveSubmission = async (
    item: SubmissionItem,
    forceOverwrite = false
  ) => {
    setBusyId(item.id)
    setNotice(null)
    setError(null)
    try {
      let overridePayload: Record<string, unknown> | undefined
      const overridesForItem = relCoParentOverrides[item.id]
      if (
        item.type === 'new_person' &&
        overridesForItem &&
        Array.isArray(item.payload?.relations)
      ) {
        const nextRels = (
          item.payload.relations as Array<Record<string, unknown>>
        ).map((rel, idx) => {
          const picked = overridesForItem[idx]
          if (picked === undefined || rel.relation !== 'child') return rel
          const copy = { ...rel }
          if (!copy.child_kind) {
            copy.child_kind = copy.subtype === 'adopted_child' ? 'nuoi' : 'ruot'
          }
          if (picked === CO_PARENT_UNKNOWN || picked === '') {
            delete copy.other_parent_id
            copy.other_parent_unknown = true
          } else {
            copy.other_parent_id = picked
            copy.other_parent_unknown = false
          }
          return copy
        })
        overridePayload = { relations: nextRels }
      }
      await postApproveSubmission(item.id, {
        force_overwrite: forceOverwrite,
        ...(overridePayload ? { override: overridePayload } : {})
      })
      setNotice(__('Đã duyệt và cập nhật vào gia phả.', 'laca'))
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshSnapshot(), refreshUser()])
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : __('Duyệt thất bại.', 'laca')
      if (
        (!forceOverwrite && msg.includes('xung đột')) ||
        msg.includes('thay đổi')
      ) {
        if (
          window.confirm(
            `${msg}\n\n${__(
              'Bạn có muốn ghi đè bằng đề xuất này không?',
              'laca'
            )}`
          )
        ) {
          await handleApproveSubmission(item, true)
          return
        }
      }
      setError(msg)
    } finally {
      setBusyId(null)
    }
  }

  const handleRejectSubmission = async (item: SubmissionItem) => {
    const reason = window.prompt(__('Lý do từ chối (tuỳ chọn):', 'laca')) ?? ''
    setBusyId(item.id)
    setNotice(null)
    setError(null)
    try {
      await postRejectSubmission(item.id, reason)
      setNotice(__('Đã từ chối mục đóng góp.', 'laca'))
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshUser(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error ? err.message : __('Từ chối thất bại.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  const toggleDropImage = (albumId: string, imageId: string) => {
    setDroppedByAlbum((prev) => {
      const list = prev[albumId] || []
      const next = list.includes(imageId)
        ? list.filter((id) => id !== imageId)
        : [...list, imageId]
      return { ...prev, [albumId]: next }
    })
  }

  const toggleDropAdditionImage = (albumId: string, imageId: string) => {
    setDroppedByAddition((prev) => {
      const list = prev[albumId] || []
      const next = list.includes(imageId)
        ? list.filter((id) => id !== imageId)
        : [...list, imageId]
      return { ...prev, [albumId]: next }
    })
  }

  const handleApproveAdditionGroup = async (
    group: PendingAlbumAdditionGroup
  ) => {
    const dropIds = droppedByAddition[group.album.id] || []
    const keepIds = group.images
      .map((img) => img.id)
      .filter((id) => !dropIds.includes(id))

    if (keepIds.length === 0) {
      await handleRejectAdditionGroup(group)
      return
    }
    if (
      dropIds.length > 0 &&
      !window.confirm(
        sprintf(
          /* translators: 1: số ảnh bị bỏ sẽ xoá ngay, 2: số ảnh sẽ được duyệt thêm vào album */
          __(
            'Sẽ XOÁ NGAY %1$d ảnh đã đánh dấu bỏ và duyệt %2$d ảnh còn lại vào album. Tiếp tục?',
            'laca'
          ),
          dropIds.length,
          keepIds.length
        )
      )
    ) {
      return
    }

    setBusyId(`add:${group.album.id}`)
    setNotice(null)
    setError(null)
    try {
      let rejectedCount = 0
      if (dropIds.length > 0) {
        const rejRes = await postModerateGallery({
          action: 'reject',
          ids: dropIds
        })
        rejectedCount = rejRes.rejected ?? dropIds.length
      }
      const appRes = await postModerateGallery({
        action: 'approve',
        ids: keepIds
      })
      const approvedCount = appRes.approved ?? keepIds.length
      setNotice(
        rejectedCount > 0
          ? sprintf(
              /* translators: 1: số ảnh đã duyệt thêm vào album, 2: số ảnh bị bỏ đã xoá */
              __('Đã duyệt %1$d ảnh vào album và xoá %2$d ảnh bị bỏ.', 'laca'),
              approvedCount,
              rejectedCount
            )
          : sprintf(
              /* translators: %d: số ảnh đã duyệt thêm vào album */
              __('Đã duyệt %d ảnh bổ sung vào album công khai.', 'laca'),
              approvedCount
            )
      )
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshUser(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể duyệt ảnh bổ sung.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleRejectAdditionGroup = async (
    group: PendingAlbumAdditionGroup
  ) => {
    if (
      !window.confirm(
        __(
          'Từ chối sẽ XOÁ VĨNH VIỄN toàn bộ ảnh bổ sung chờ duyệt của album này khỏi máy chủ. Tiếp tục?',
          'laca'
        )
      )
    ) {
      return
    }
    setBusyId(`add:${group.album.id}`)
    setNotice(null)
    setError(null)
    try {
      const allIds = group.images.map((img) => img.id)
      await postModerateGallery({
        action: 'reject',
        ids: allIds
      })
      setNotice(__('Đã từ chối và xoá toàn bộ ảnh bổ sung chờ duyệt.', 'laca'))
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshUser(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể từ chối ảnh bổ sung.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleApproveAlbum = async (album: GalleryAlbumApiItem) => {
    const dropIds = droppedByAlbum[album.id] || []
    const remainingCount = album.images.length - dropIds.length
    if (remainingCount <= 0) {
      await handleRejectAlbum(album)
      return
    }
    if (
      dropIds.length > 0 &&
      !window.confirm(
        sprintf(
          /* translators: 1: số ảnh bị bỏ sẽ xoá ngay, 2: số ảnh sẽ được duyệt */
          __(
            'Sẽ XOÁ NGAY %1$d ảnh đã đánh dấu bỏ và duyệt %2$d ảnh còn lại vào thư viện. Tiếp tục?',
            'laca'
          ),
          dropIds.length,
          remainingCount
        )
      )
    ) {
      return
    }
    setBusyId(album.id)
    setNotice(null)
    setError(null)
    try {
      const edits = albumEdits[album.id]
      const res = await postModerateGallery({
        action: 'approve_album',
        album_id: album.id,
        drop_image_ids: dropIds,
        edits
      })
      setNotice(
        res.dropped && res.dropped > 0
          ? sprintf(
              /* translators: 1: số ảnh đã duyệt, 2: số ảnh đã bỏ và xoá */
              __(
                'Đã duyệt album (%1$d ảnh hiển thị, đã xoá %2$d ảnh bị bỏ).',
                'laca'
              ),
              res.approved ?? remainingCount,
              res.dropped
            )
          : __('Đã duyệt album và hiển thị lên thư viện công khai.', 'laca')
      )
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshUser(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể duyệt album.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleRejectAlbum = async (album: GalleryAlbumApiItem) => {
    if (
      !window.confirm(
        __(
          'Từ chối sẽ XOÁ VĨNH VIỄN toàn bộ tệp ảnh trong album này khỏi máy chủ. Tiếp tục?',
          'laca'
        )
      )
    ) {
      return
    }
    setBusyId(album.id)
    setNotice(null)
    setError(null)
    try {
      await postModerateGallery({
        action: 'reject_album',
        album_id: album.id
      })
      setNotice(__('Đã từ chối và xoá toàn bộ tệp ảnh của album.', 'laca'))
      dispatchNotificationsRefresh()
      await Promise.all([loadData(), refreshUser(), refreshSnapshot()])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể từ chối album.', 'laca')
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className='mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='font-display text-2xl font-bold text-ink'>
            {__('Hàng đợi chờ duyệt', 'laca')}
          </h1>
          <p className='mt-1 text-sm text-ink-muted'>
            {__(
              'Kiểm tra và duyệt đóng góp thành viên mới, đề xuất chỉnh sửa và album ảnh tư liệu do con cháu gửi lên.',
              'laca'
            )}
          </p>
        </div>
        <button
          type='button'
          className='vui-btn'
          data-variant='outline'
          data-size='sm'
          onClick={() => void loadData()}
          disabled={loading}>
          <RefreshCw
            className={`size-4 ${loading ? 'animate-spin' : ''}`}
            aria-hidden='true'
          />
          <span>{__('Làm mới', 'laca')}</span>
        </button>
      </div>

      {privateDirExposed && (
        <div
          role='alert'
          className='mb-5 flex items-start gap-3 rounded-xl border border-red-400 bg-red-50 p-4 text-sm text-red-900'>
          <ShieldAlert
            className='mt-0.5 size-5 shrink-0 text-red-700'
            aria-hidden='true'
          />
          <div>
            <strong>
              {__(
                'Cảnh báo bảo mật: Thư mục ảnh riêng tư đang bị lộ qua HTTP!',
                'laca'
              )}
            </strong>{' '}
            {__(
              'Máy chủ Nginx chưa chặn truy cập trực tiếp vào thư mục tải lên riêng tư. Vui lòng thêm rule chặn Nginx theo mục 1 của tài liệu GIAPHA-PRODUCTION.md trước khi đưa lên production.',
              'laca'
            )}
          </div>
        </div>
      )}

      {!recaptchaConfigured && (
        <div className='mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900'>
          <AlertTriangle
            className='mt-0.5 size-5 shrink-0'
            aria-hidden='true'
          />
          <div>
            <strong>{__('Chưa bật Google reCAPTCHA v3:', 'laca')}</strong>{' '}
            {__(
              'Vào Laca Admin → Google reCAPTCHA để nhập Site Key và Secret Key nhằm chống bot tốt hơn (honeypot + giới hạn tần suất vẫn đang hoạt động).',
              'laca'
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className='mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900'>
          {notice}
        </div>
      )}
      {error && (
        <div className='mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900'>
          {error}
        </div>
      )}

      <div
        className='mb-6 flex flex-wrap gap-2 border-b border-line pb-3'
        role='tablist'>
        {(
          [
            [
              'new_person',
              __('Thành viên mới', 'laca'),
              UserPlus,
              counts.new_person
            ],
            [
              'edit_person',
              __('Đề xuất sửa', 'laca'),
              UserCheck,
              counts.edit_person
            ],
            ...(isAdmin
              ? ([
                  ['photos', __('Album ảnh', 'laca'), ImageIcon, counts.photos]
                ] as const)
              : [])
          ] as const
        ).map(([key, label, Icon, badge]) => (
          <button
            key={key}
            type='button'
            role='tab'
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className='vui-btn'
            data-variant={tab === key ? 'primary' : 'outline'}
            data-size='sm'>
            <Icon className='size-4' aria-hidden='true' />
            <span>{label}</span>
            <span className='rounded-full bg-black/10 px-2 py-0.5 text-xs font-bold'>
              {badge}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Đang tải danh sách chờ duyệt…', 'laca')}
        </div>
      ) : tab === 'photos' ? (
        pendingAlbums.length === 0 && pendingAdditions.length === 0 ? (
          <div className='vui-card p-8 text-center text-sm text-ink-muted'>
            {__('Không có album ảnh nào đang chờ duyệt.', 'laca')}
          </div>
        ) : (
          <div className='space-y-8'>
            {pendingAlbums.length > 0 && (
              <div className='space-y-6'>
                {pendingAlbums.map((album) => {
                  const edit = albumEdits[album.id] || {
                    title: album.title,
                    category: album.category || '',
                    event_date: album.event_date || '',
                    person_ids: Array.isArray(album.person_ids)
                      ? album.person_ids
                      : []
                  }
                  const droppedIds = droppedByAlbum[album.id] || []
                  const remaining = Math.max(
                    0,
                    album.images.length - droppedIds.length
                  )
                  const contactLabel =
                    album.submitter_contact && album.submitter_contact.trim()
                      ? album.submitter_contact
                      : __('Không để lại liên hệ', 'laca')

                  return (
                    <article key={album.id} className='vui-card p-5'>
                      <div className='flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4'>
                        <div className='min-w-0 flex-1 space-y-2'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <span className='rounded-full bg-amber-900/90 px-2.5 py-0.5 text-xs font-semibold text-white'>
                              {sprintf(
                                /* translators: %d: số ngày còn lại trước khi tự xoá */
                                __(
                                  'Tự xoá sau %d ngày nếu không duyệt',
                                  'laca'
                                ),
                                album.days_left ?? 14
                              )}
                            </span>
                            <span className='text-xs text-ink-muted'>
                              {sprintf(
                                /* translators: %d: tổng số ảnh trong album */
                                __('%d ảnh', 'laca'),
                                album.images.length
                              )}
                            </span>
                          </div>

                          <div className='grid grid-cols-1 gap-2 sm:grid-cols-3'>
                            <input
                              type='text'
                              className='vui-input w-full sm:col-span-1'
                              value={edit.title}
                              onChange={(e) =>
                                setAlbumEdits((prev) => ({
                                  ...prev,
                                  [album.id]: { ...edit, title: e.target.value }
                                }))
                              }
                              placeholder={__('Tiêu đề album', 'laca')}
                            />
                            <select
                              className='vui-input'
                              value={edit.category}
                              onChange={(e) =>
                                setAlbumEdits((prev) => ({
                                  ...prev,
                                  [album.id]: {
                                    ...edit,
                                    category: e.target.value
                                  }
                                }))
                              }>
                              <option value=''>
                                {__('Phân loại…', 'laca')}
                              </option>
                              {categories.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            <input
                              type='date'
                              className='vui-input'
                              value={edit.event_date}
                              onChange={(e) =>
                                setAlbumEdits((prev) => ({
                                  ...prev,
                                  [album.id]: {
                                    ...edit,
                                    event_date: e.target.value
                                  }
                                }))
                              }
                            />
                          </div>

                          <AlbumPersonsPicker
                            persons={persons}
                            relationships={relationships}
                            selectedIds={edit.person_ids}
                            onChange={(nextIds) =>
                              setAlbumEdits((prev) => ({
                                ...prev,
                                [album.id]: { ...edit, person_ids: nextIds }
                              }))
                            }
                            label={__('Người liên quan', 'laca')}
                          />

                          <p className='text-xs text-ink-muted'>
                            {__('Người gửi:', 'laca')}{' '}
                            <strong>{album.submitter_name || '—'}</strong> ·{' '}
                            <span>{contactLabel}</span>
                          </p>
                        </div>

                        <div className='flex flex-wrap gap-2'>
                          <button
                            type='button'
                            className='vui-btn'
                            data-variant='primary'
                            data-size='sm'
                            disabled={busyId !== null}
                            onClick={() => void handleApproveAlbum(album)}>
                            <Check className='size-4' aria-hidden='true' />
                            <span>
                              {droppedIds.length > 0
                                ? sprintf(
                                    /* translators: %d: số ảnh còn lại sẽ được duyệt */
                                    __('Duyệt album (%d ảnh)', 'laca'),
                                    remaining
                                  )
                                : __('Duyệt cả album', 'laca')}
                            </span>
                          </button>
                          <button
                            type='button'
                            className='vui-btn'
                            data-variant='outline'
                            data-size='sm'
                            disabled={busyId !== null}
                            onClick={() => void handleRejectAlbum(album)}>
                            <Trash2 className='size-4' aria-hidden='true' />
                            <span>{__('Từ chối & xoá cả album', 'laca')}</span>
                          </button>
                        </div>
                      </div>

                      {album.description && (
                        <p className='mt-3 text-sm text-ink-muted'>
                          {album.description}
                        </p>
                      )}

                      <div className='mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'>
                        {album.images.map((photo, idx) => {
                          const isDropped = droppedIds.includes(photo.id)
                          return (
                            <div
                              key={photo.id}
                              className={`relative overflow-hidden rounded-xl border ${
                                isDropped
                                  ? 'border-red-300 bg-red-50/40 opacity-55'
                                  : 'border-line bg-fill'
                              }`}>
                              <div className='aspect-square bg-fill'>
                                <img
                                  src={photo.thumb_url || photo.image_url}
                                  alt={photo.title || album.title}
                                  className={`h-full w-full object-cover ${
                                    isDropped ? 'grayscale' : ''
                                  }`}
                                />
                              </div>
                              <div className='flex items-center justify-between gap-2 p-2 text-xs'>
                                <span className='truncate text-ink-muted'>
                                  #{idx + 1}
                                  {photo.width && photo.height
                                    ? ` · ${photo.width}×${photo.height}`
                                    : ''}
                                </span>
                                <button
                                  type='button'
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    isDropped
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-red-100 text-red-800'
                                  }`}
                                  onClick={() =>
                                    toggleDropImage(album.id, photo.id)
                                  }>
                                  {isDropped ? (
                                    <>
                                      <RotateCcw
                                        className='size-3'
                                        aria-hidden='true'
                                      />
                                      <span>{__('Giữ lại', 'laca')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <X
                                        className='size-3'
                                        aria-hidden='true'
                                      />
                                      <span>{__('Bỏ ảnh này', 'laca')}</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {pendingAdditions.length > 0 && (
              <section data-testid='gp-pending-additions' className='space-y-4'>
                <h2 className='font-display text-lg font-bold text-ink'>
                  {__('Ảnh bổ sung vào album đã có', 'laca')}
                </h2>
                {pendingAdditions.map((group) => {
                  const droppedIds = droppedByAddition[group.album.id] || []
                  const remaining = Math.max(
                    0,
                    group.images.length - droppedIds.length
                  )
                  return (
                    <article
                      key={group.album.id}
                      data-testid='gp-pending-addition-card'
                      className='vui-card p-5'>
                      <div className='flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4'>
                        <div className='flex min-w-0 flex-1 items-start gap-3'>
                          {group.album.cover_url && (
                            <img
                              src={group.album.cover_url}
                              alt={group.album.title}
                              className='size-14 shrink-0 rounded-lg border border-line object-cover'
                            />
                          )}
                          <div className='min-w-0'>
                            <h3 className='m-0 font-display text-base font-bold text-ink'>
                              {group.album.title}
                            </h3>
                            <p className='mt-1 text-xs text-ink-muted'>
                              {sprintf(
                                /* translators: 1: số ảnh đã duyệt trong album, 2: số ảnh mới chờ duyệt */
                                __(
                                  'Đang có %1$d ảnh · +%2$d ảnh bổ sung chờ duyệt',
                                  'laca'
                                ),
                                group.album.approved_count,
                                group.images.length
                              )}
                            </p>
                          </div>
                        </div>

                        <div className='flex flex-wrap gap-2'>
                          <button
                            type='button'
                            data-testid='gp-approve-addition-btn'
                            className='vui-btn'
                            data-variant='primary'
                            data-size='sm'
                            disabled={busyId !== null}
                            onClick={() =>
                              void handleApproveAdditionGroup(group)
                            }>
                            <Check className='size-4' aria-hidden='true' />
                            <span>
                              {droppedIds.length > 0
                                ? sprintf(
                                    /* translators: %d: số ảnh được chọn để duyệt */
                                    __('Duyệt ảnh đã chọn (%d)', 'laca'),
                                    remaining
                                  )
                                : __('Duyệt ảnh đã chọn', 'laca')}
                            </span>
                          </button>
                          <button
                            type='button'
                            data-testid='gp-reject-addition-btn'
                            className='vui-btn'
                            data-variant='outline'
                            data-size='sm'
                            disabled={busyId !== null}
                            onClick={() =>
                              void handleRejectAdditionGroup(group)
                            }>
                            <Trash2 className='size-4' aria-hidden='true' />
                            <span>{__('Từ chối tất cả', 'laca')}</span>
                          </button>
                        </div>
                      </div>

                      <div className='mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                        {group.images.map((photo, idx) => {
                          const isDropped = droppedIds.includes(photo.id)
                          const sentDate = photo.created_at
                            ? new Date(photo.created_at).toLocaleDateString(
                                'vi-VN'
                              )
                            : ''
                          const takenDate = (
                            photo.taken_at ||
                            photo.event_date ||
                            ''
                          ).trim()
                          const titleText = (photo.title || '').trim()
                          const descText = (photo.description || '').trim()
                          const isDescExpanded = Boolean(
                            expandedAdditionDesc[photo.id]
                          )
                          const hasLongDesc =
                            descText.length > 100 || descText.includes('\n')
                          const metaLine = [
                            photo.submitter_name,
                            photo.submitter_contact,
                            sentDate
                          ]
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <div
                              key={photo.id}
                              data-testid='gp-pending-addition-img'
                              className={`relative overflow-hidden rounded-xl border ${
                                isDropped
                                  ? 'border-red-300 bg-red-50/40 opacity-55'
                                  : 'border-line bg-fill'
                              }`}>
                              <div className='aspect-square bg-fill'>
                                <img
                                  src={photo.thumb_url || photo.image_url}
                                  alt={titleText || group.album.title}
                                  className={`h-full w-full object-cover ${
                                    isDropped ? 'grayscale' : ''
                                  }`}
                                />
                              </div>
                              <div className='space-y-1.5 p-2.5 text-xs'>
                                <div className='flex items-center justify-between gap-2'>
                                  <span className='truncate text-ink-muted'>
                                    #{idx + 1}
                                    {photo.width && photo.height
                                      ? ` · ${photo.width}×${photo.height}`
                                      : ''}
                                  </span>
                                  <button
                                    type='button'
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      isDropped
                                        ? 'bg-emerald-100 text-emerald-900'
                                        : 'bg-red-100 text-red-800'
                                    }`}
                                    onClick={() =>
                                      toggleDropAdditionImage(
                                        group.album.id,
                                        photo.id
                                      )
                                    }>
                                    {isDropped ? (
                                      <>
                                        <RotateCcw
                                          className='size-3'
                                          aria-hidden='true'
                                        />
                                        <span>{__('Giữ lại', 'laca')}</span>
                                      </>
                                    ) : (
                                      <>
                                        <X
                                          className='size-3'
                                          aria-hidden='true'
                                        />
                                        <span>{__('Bỏ ảnh này', 'laca')}</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                {titleText && (
                                  <p
                                    className='m-0 truncate text-xs font-semibold text-ink'
                                    title={titleText}>
                                    {titleText}
                                  </p>
                                )}
                                {descText && (
                                  <div className='space-y-0.5'>
                                    <p
                                      className={
                                        isDescExpanded
                                          ? 'm-0 whitespace-pre-wrap break-words text-[11.5px] leading-snug text-ink'
                                          : 'm-0 line-clamp-3 break-words text-[11.5px] leading-snug text-ink'
                                      }
                                      title={descText}>
                                      {descText}
                                    </p>
                                    {hasLongDesc && (
                                      <button
                                        type='button'
                                        className='cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold text-primary hover:underline'
                                        onClick={() =>
                                          setExpandedAdditionDesc((prev) => ({
                                            ...prev,
                                            [photo.id]: !prev[photo.id]
                                          }))
                                        }>
                                        {isDescExpanded
                                          ? __('Thu gọn', 'laca')
                                          : __('Xem thêm', 'laca')}
                                      </button>
                                    )}
                                  </div>
                                )}
                                {takenDate && (
                                  <p className='m-0 truncate text-[11px] text-ink-muted'>
                                    {sprintf(
                                      /* translators: %s: ngày chụp ảnh */
                                      __('Ngày chụp: %s', 'laca'),
                                      takenDate
                                    )}
                                  </p>
                                )}
                                {metaLine && (
                                  <p
                                    className='m-0 truncate text-[11px] text-ink-muted'
                                    title={metaLine}>
                                    {metaLine}
                                  </p>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </article>
                  )
                })}
              </section>
            )}
          </div>
        )
      ) : submissions.length === 0 ? (
        <div className='vui-card p-8 text-center text-sm text-ink-muted'>
          {__('Không có mục nào đang chờ duyệt trong tab này.', 'laca')}
        </div>
      ) : (
        <div className='space-y-4'>
          {submissions.map((item) => {
            const person = (item.payload.person || {}) as Record<
              string,
              unknown
            >
            const relations = Array.isArray(item.payload.relations)
              ? (item.payload.relations as Array<Record<string, unknown>>)
              : []
            const changes = (item.payload.changes || {}) as Record<
              string,
              { from: unknown; to: unknown }
            >
            const contactText =
              item.submitter_contact && item.submitter_contact.trim()
                ? item.submitter_contact
                : __('Không để lại liên hệ', 'laca')

            return (
              <article key={item.id} className='vui-card p-5'>
                <div className='flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3'>
                  <div>
                    <h2 className='font-display text-lg font-bold text-ink'>
                      {item.type === 'new_person'
                        ? String(
                            person.full_name || __('Thành viên mới', 'laca')
                          )
                        : sprintf(
                            /* translators: %s: họ tên thành viên */
                            __('Đề xuất sửa: %s', 'laca'),
                            item.target_name || item.target_id || ''
                          )}
                    </h2>
                    <p className='mt-0.5 text-xs text-ink-muted'>
                      {__('Người gửi:', 'laca')}{' '}
                      <strong>{item.submitter_name}</strong> · {contactText}
                      {item.created_at
                        ? ` · ${new Date(item.created_at).toLocaleString(
                            'vi-VN'
                          )}`
                        : ''}
                      {item.captcha_score !== null
                        ? ` · reCAPTCHA ${item.captcha_score}`
                        : ''}
                    </p>
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='primary'
                      data-size='sm'
                      disabled={busyId === item.id}
                      onClick={() => void handleApproveSubmission(item)}>
                      <Check className='size-4' aria-hidden='true' />
                      <span>{__('Duyệt', 'laca')}</span>
                    </button>
                    <button
                      type='button'
                      className='vui-btn'
                      data-variant='outline'
                      data-size='sm'
                      disabled={busyId === item.id}
                      onClick={() => void handleRejectSubmission(item)}>
                      <X className='size-4' aria-hidden='true' />
                      <span>{__('Từ chối', 'laca')}</span>
                    </button>
                  </div>
                </div>

                {item.submitter_note && (
                  <p className='mt-3 rounded-lg bg-fill px-3 py-2 text-sm text-ink'>
                    <strong>{__('Lời nhắn:', 'laca')}</strong>{' '}
                    {item.submitter_note}
                  </p>
                )}

                {Boolean(item.payload?.source_note) && (
                  <p className='mt-2 rounded-lg bg-primary-soft/60 px-3 py-2 text-sm text-ink'>
                    <strong>{__('Nguồn thông tin:', 'laca')}</strong>{' '}
                    {String(item.payload.source_note)}
                  </p>
                )}

                {Boolean(item.payload?.proposed_parent_id) && (
                  <p className='mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-ink'>
                    <strong>{__('Đề xuất bổ sung cha/mẹ:', 'laca')}</strong>{' '}
                    {persons.find(
                      (p) => p.id === String(item.payload.proposed_parent_id)
                    )?.full_name ?? String(item.payload.proposed_parent_id)}
                  </p>
                )}

                {item.type === 'new_person' ? (
                  <div className='mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2'>
                    <div className='space-y-1'>
                      <p>
                        <span className='text-ink-muted'>
                          {__('Giới tính:', 'laca')}
                        </span>{' '}
                        {person.gender === 'female'
                          ? __('Nữ', 'laca')
                          : __('Nam', 'laca')}
                      </p>
                      {person.birth_year || person.birth_time ? (
                        <p>
                          <span className='text-ink-muted'>
                            {__('Sinh:', 'laca')}
                          </span>{' '}
                          {[
                            person.birth_day,
                            person.birth_month,
                            person.birth_year
                          ]
                            .filter(Boolean)
                            .join('/')}
                          {person.birth_time
                            ? ` (${String(person.birth_time)})`
                            : ''}
                        </p>
                      ) : null}
                      {Boolean(person.is_deceased) && (
                        <p>
                          <span className='text-ink-muted'>
                            {__('Mất:', 'laca')}
                          </span>{' '}
                          {[
                            person.death_day,
                            person.death_month,
                            person.death_year
                          ]
                            .filter(Boolean)
                            .join('/') || __('Đã mất', 'laca')}
                          {person.death_time
                            ? ` (${String(person.death_time)})`
                            : ''}
                        </p>
                      )}
                      {person.note ? (
                        <p>
                          <span className='text-ink-muted'>
                            {__('Ghi chú:', 'laca')}
                          </span>{' '}
                          {String(person.note)}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <p className='font-semibold text-ink'>
                        {__('Vị trí dự kiến trên cây:', 'laca')}
                      </p>
                      {relations.length === 0 ? (
                        <p className='text-xs text-ink-muted'>
                          {__(
                            'Chưa gắn quan hệ với thành viên có sẵn.',
                            'laca'
                          )}
                        </p>
                      ) : (
                        <ul className='mt-1 list-disc space-y-2 pl-5 text-sm'>
                          {relations.map((r, i) => {
                            const isChild = r.relation === 'child'
                            const anchorId = String(r.related_person_id ?? '')
                            const anchor = isChild
                              ? personsMap.get(anchorId) ?? null
                              : null
                            const anchorSpouses = anchor
                              ? buildCoParentSpouseInputs(
                                  anchor.id,
                                  relationships,
                                  personsMap
                                )
                              : []
                            const childKind: ChildKind =
                              r.child_kind === 'nuoi' ||
                              r.child_kind === 'roi' ||
                              r.child_kind === 'ruot'
                                ? r.child_kind
                                : r.subtype === 'adopted_child'
                                ? 'nuoi'
                                : 'ruot'
                            const currentVal =
                              relCoParentOverrides[item.id]?.[i] ??
                              (typeof r.other_parent_id === 'string' &&
                              r.other_parent_id
                                ? r.other_parent_id
                                : r.other_parent_unknown
                                ? CO_PARENT_UNKNOWN
                                : '')
                            const coRule = anchor
                              ? resolveCoParentRule({
                                  anchor,
                                  spouses: anchorSpouses,
                                  childKind,
                                  selectedValue: currentVal,
                                  allPersons: persons
                                })
                              : null
                            const showPicker =
                              isChild &&
                              anchor &&
                              coRule &&
                              coRule.mode === 'required'
                            return (
                              <li key={i} className='space-y-1.5'>
                                <div>
                                  {r.relation === 'parent'
                                    ? __('Là cha/mẹ của', 'laca')
                                    : r.relation === 'spouse'
                                    ? __('Là vợ/chồng của', 'laca')
                                    : childKind === 'nuoi'
                                    ? __('Là con nuôi của', 'laca')
                                    : childKind === 'roi'
                                    ? __('Là con ngoài giá thú của', 'laca')
                                    : __('Là con của', 'laca')}{' '}
                                  <strong>
                                    {String(
                                      r.related_person_name ||
                                        r.related_person_id
                                    )}
                                  </strong>
                                  {typeof r.other_parent_name === 'string' &&
                                    r.other_parent_name && (
                                      <span className='text-ink-muted'>
                                        {' '}
                                        (
                                        {sprintf(
                                          /* translators: %s: họ tên mẹ/cha còn lại */
                                          __('và %s', 'laca'),
                                          r.other_parent_name
                                        )}
                                        )
                                      </span>
                                    )}
                                </div>
                                {showPicker && coRule && (
                                  <div className='max-w-sm'>
                                    <label
                                      htmlFor={`mod-coparent-${item.id}-${i}`}
                                      className='mb-1 block text-xs font-medium text-ink-muted'>
                                      {sprintf(
                                        /* translators: %s: Mẹ / Cha / Cha/mẹ còn lại */
                                        __('Chọn %s khi duyệt:', 'laca'),
                                        coRule.coParentRoleLabel.toLowerCase()
                                      )}
                                    </label>
                                    <select
                                      id={`mod-coparent-${item.id}-${i}`}
                                      className='vui-select w-full text-xs'
                                      value={currentVal}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setRelCoParentOverrides((prev) => ({
                                          ...prev,
                                          [item.id]: {
                                            ...(prev[item.id] ?? {}),
                                            [i]: val
                                          }
                                        }))
                                      }}>
                                      <option value=''>
                                        {__(
                                          '— Giữ nguyên chưa rõ mẹ/cha —',
                                          'laca'
                                        )}
                                      </option>
                                      {coRule.options.map((opt) => (
                                        <option
                                          key={opt.value}
                                          value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className='mt-3 overflow-x-auto'>
                    <table className='w-full border-collapse text-left text-sm'>
                      <thead>
                        <tr className='border-b border-line text-xs text-ink-muted'>
                          <th className='py-2 pr-3'>
                            {__('Trường thông tin', 'laca')}
                          </th>
                          <th className='py-2 pr-3'>
                            {__('Hiện tại', 'laca')}
                          </th>
                          <th className='py-2'>{__('Đề xuất mới', 'laca')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(changes).map(([field, diff]) => (
                          <tr key={field} className='border-b border-line/60'>
                            <td className='py-2 pr-3 font-medium'>
                              {FIELD_LABELS[field] || field}
                            </td>
                            <td className='py-2 pr-3 text-ink-muted'>
                              {diff.from === null || diff.from === ''
                                ? '—'
                                : String(diff.from)}
                            </td>
                            <td className='py-2 font-semibold text-primary'>
                              {diff.to === null || diff.to === ''
                                ? '—'
                                : String(diff.to)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
