'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  RefreshCw,
  Shield,
  SlidersHorizontal
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { useUser } from '@/components/UserProvider'
import {
  fetchBackups,
  getBackupDownloadUrl,
  getGedcomExportUrl,
  postRunBackup,
  updateSettingsOptions,
  type BackupsListResponse
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function AutoBackupAndSettingsPanel() {
  const { settings, refresh: refreshUser } = useUser()
  const { refresh: refreshSnapshot } = useSnapshot()

  const [backupsData, setBackupsData] = useState<BackupsListResponse | null>(
    null
  )
  const [loadingBackups, setLoadingBackups] = useState(true)
  const [runningBackup, setRunningBackup] = useState(false)
  const [backupNotice, setBackupNotice] = useState<{
    tone: 'success' | 'danger'
    text: string
  } | null>(null)

  const [hideLiving, setHideLiving] = useState<boolean>(
    Boolean(settings.privacy_hide_living_for_guests)
  )
  const [categoriesText, setCategoriesText] = useState<string>(
    (settings.gallery_categories ?? []).join('\n')
  )
  const [ttlDays, setTtlDays] = useState<number>(
    settings.gallery_pending_ttl_days ?? 14
  )
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState<{
    tone: 'success' | 'danger'
    text: string
  } | null>(null)

  useEffect(() => {
    setHideLiving(Boolean(settings.privacy_hide_living_for_guests))
    setCategoriesText((settings.gallery_categories ?? []).join('\n'))
    setTtlDays(settings.gallery_pending_ttl_days ?? 14)
  }, [
    settings.privacy_hide_living_for_guests,
    settings.gallery_categories,
    settings.gallery_pending_ttl_days
  ])

  const loadBackups = useCallback(async () => {
    setLoadingBackups(true)
    try {
      const res = await fetchBackups()
      setBackupsData(res)
    } catch (err) {
      setBackupNotice({
        tone: 'danger',
        text:
          err instanceof Error
            ? err.message
            : __('Không tải được danh sách sao lưu.', 'laca')
      })
    } finally {
      setLoadingBackups(false)
    }
  }, [])

  useEffect(() => {
    void loadBackups()
  }, [loadBackups])

  const handleRunBackup = async () => {
    setRunningBackup(true)
    setBackupNotice(null)
    try {
      const res = await postRunBackup()
      setBackupNotice({
        tone: 'success',
        text: sprintf(
          /* translators: 1: tên file, 2: kích thước */
          __('Đã tạo bản sao lưu %1$s (%2$s).', 'laca'),
          res.filename,
          formatBytes(res.size)
        )
      })
      await loadBackups()
    } catch (err) {
      setBackupNotice({
        tone: 'danger',
        text:
          err instanceof Error
            ? err.message
            : __('Không thể sao lưu ngay lúc này.', 'laca')
      })
    } finally {
      setRunningBackup(false)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setSettingsNotice(null)
    try {
      const parsedCategories = categoriesText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await updateSettingsOptions({
        privacy_hide_living_for_guests: hideLiving,
        gallery_categories: parsedCategories,
        gallery_pending_ttl_days: Math.max(1, Math.min(90, ttlDays))
      })
      await Promise.all([refreshUser(), refreshSnapshot()])
      setSettingsNotice({
        tone: 'success',
        text: __('Đã lưu cài đặt quyền riêng tư và thư viện ảnh.', 'laca')
      })
    } catch (err) {
      setSettingsNotice({
        tone: 'danger',
        text:
          err instanceof Error
            ? err.message
            : __('Không thể lưu cài đặt.', 'laca')
      })
    } finally {
      setSavingSettings(false)
    }
  }

  return (
    <div className='space-y-6'>
      {/* 1. Sao lưu tự động & GEDCOM 5.5.1 */}
      <section className='vui-card p-5 sm:p-6'>
        <div className='flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4'>
          <div className='flex items-start gap-3'>
            <span className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary'>
              <Database className='size-5' aria-hidden='true' />
            </span>
            <div>
              <h2 className='font-display text-lg font-bold text-ink'>
                {__('Sao lưu tự động định kỳ & Xuất GEDCOM 5.5.1', 'laca')}
              </h2>
              <p className='mt-1 text-sm text-ink-muted'>
                {__(
                  'Hệ thống tự động nén dữ liệu gia phả (.zip) mỗi ngày lúc 03:00 (lưu 14 bản ngày + 12 bản tháng) trong thư mục bảo vệ trên máy chủ.',
                  'laca'
                )}
              </p>
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              onClick={() => void handleRunBackup()}
              disabled={runningBackup}
              className='vui-btn'
              data-variant='primary'
              data-size='sm'>
              <RefreshCw
                className={`size-4 ${runningBackup ? 'animate-spin' : ''}`}
                aria-hidden='true'
              />
              {runningBackup
                ? __('Đang sao lưu…', 'laca')
                : __('Sao lưu ngay', 'laca')}
            </button>
            <a
              href={getGedcomExportUrl()}
              className='vui-btn'
              data-variant='secondary'
              data-size='sm'>
              <FileCode2 className='size-4' aria-hidden='true' />
              {__('Xuất GEDCOM (.ged)', 'laca')}
            </a>
          </div>
        </div>

        {backupsData?.private_dir_exposed && (
          <div role='alert' className='vui-alert mt-4' data-tone='danger'>
            <p className='vui-alert-text flex items-center gap-2 text-sm'>
              <AlertTriangle className='size-4 shrink-0' aria-hidden='true' />
              {__(
                'Cảnh báo bảo mật nghiêm trọng: Thư mục tệp riêng tư đang truy cập được trực tiếp qua HTTP (máy chủ Nginx chưa chặn .htaccess). Vui lòng thêm rule chặn trong tài liệu GIAPHA-PRODUCTION.md.',
                'laca'
              )}
            </p>
          </div>
        )}

        {backupsData?.stale_warning && (
          <div role='alert' className='vui-alert mt-4' data-tone='danger'>
            <p className='vui-alert-text flex items-center gap-2 text-sm'>
              <AlertTriangle className='size-4 shrink-0' aria-hidden='true' />
              {__(
                'Cảnh báo: Đã quá 48 giờ chưa có bản sao lưu tự động mới. Hãy kiểm tra WP-Cron hoặc bấm "Sao lưu ngay".',
                'laca'
              )}
            </p>
          </div>
        )}

        {backupNotice && (
          <div
            role={backupNotice.tone === 'danger' ? 'alert' : 'status'}
            className='vui-alert mt-4'
            data-tone={backupNotice.tone === 'danger' ? 'danger' : 'info'}>
            <p className='vui-alert-text flex items-center gap-2 text-sm'>
              {backupNotice.tone === 'success' && (
                <CheckCircle2 className='size-4 shrink-0' aria-hidden='true' />
              )}
              {backupNotice.text}
            </p>
          </div>
        )}

        <div className='mt-4'>
          {backupsData?.last_status?.last_run_at && (
            <p className='mb-3 text-xs text-ink-muted'>
              {sprintf(
                /* translators: 1: thời điểm, 2: trạng thái */
                __('Lần chạy gần nhất: %1$s (%2$s)', 'laca'),
                backupsData.last_status.last_run_at,
                backupsData.last_status.ok
                  ? 'ok'
                  : backupsData.last_status.error || 'error'
              )}
            </p>
          )}

          {loadingBackups ? (
            <p className='text-sm text-ink-muted'>
              {__('Đang tải danh sách bản sao lưu…', 'laca')}
            </p>
          ) : !backupsData || backupsData.items.length === 0 ? (
            <p className='rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted'>
              {__(
                'Chưa có bản sao lưu tự động nào. Bấm "Sao lưu ngay" để tạo bản đầu tiên.',
                'laca'
              )}
            </p>
          ) : (
            <div className='overflow-x-auto'>
              <table className='gp-table'>
                <thead>
                  <tr>
                    <th>{__('Tên tệp', 'laca')}</th>
                    <th>{__('Thời gian tạo', 'laca')}</th>
                    <th>{__('Dung lượng', 'laca')}</th>
                    <th className='text-right'>{__('Tải về', 'laca')}</th>
                  </tr>
                </thead>
                <tbody>
                  {backupsData.items.map((item) => (
                    <tr key={item.filename}>
                      <td className='font-mono text-xs font-medium text-ink'>
                        {item.filename}
                      </td>
                      <td className='text-sm text-ink-muted'>
                        {item.created_at}
                      </td>
                      <td className='text-sm text-ink-muted'>
                        {formatBytes(item.size)}
                      </td>
                      <td className='text-right'>
                        <a
                          href={getBackupDownloadUrl(item.filename)}
                          className='vui-btn inline-flex'
                          data-variant='secondary'
                          data-size='sm'>
                          <Download className='size-3.5' aria-hidden='true' />
                          {__('Tải .zip', 'laca')}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 2. Cài đặt quyền riêng tư & Thư viện ảnh */}
      <section className='vui-card p-5 sm:p-6'>
        <div className='mb-4 flex items-start gap-3 border-b border-line pb-4'>
          <span className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent'>
            <Shield className='size-5' aria-hidden='true' />
          </span>
          <div>
            <h2 className='font-display text-lg font-bold text-ink'>
              {__('Quyền riêng tư & Thư viện ảnh', 'laca')}
            </h2>
            <p className='mt-1 text-sm text-ink-muted'>
              {__(
                'Kiểm soát mức hiển thị thông tin người còn sống cho khách chưa đăng nhập và cấu hình danh mục thư viện ảnh.',
                'laca'
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className='space-y-5'>
          <div className='rounded-xl border border-line bg-canvas p-4'>
            <label className='vui-check items-start text-sm font-medium text-ink'>
              <input
                type='checkbox'
                checked={hideLiving}
                onChange={(e) => setHideLiving(e.target.checked)}
                className='vui-checkbox mt-0.5'
              />
              <span>
                {__(
                  'Ẩn thông tin chi tiết người còn sống với khách chưa đăng nhập',
                  'laca'
                )}
                <span className='mt-1 block text-xs font-normal text-ink-muted'>
                  {__(
                    'Khi bật: khách chưa đăng nhập chỉ thấy họ tên, giới tính, đời và nhánh trên phả đồ; ngày tháng năm sinh, điện thoại, nơi ở, nghề nghiệp và ghi chú của người còn sống sẽ được ẩn hoàn toàn ngay từ máy chủ.',
                    'laca'
                  )}
                </span>
              </span>
            </label>
          </div>

          <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
            <div className='vui-field'>
              <label
                htmlFor='gp-settings-gallery-cats'
                className='vui-label flex items-center gap-1.5'>
                <SlidersHorizontal className='size-4' aria-hidden='true' />
                {__('Danh mục thư viện ảnh (mỗi dòng 1 danh mục)', 'laca')}
              </label>
              <textarea
                id='gp-settings-gallery-cats'
                rows={4}
                value={categoriesText}
                onChange={(e) => setCategoriesText(e.target.value)}
                className='vui-input w-full'
                placeholder={__(
                  'Giỗ chạp, Từ đường, Họp họ, Chân dung, Khác',
                  'laca'
                )}
              />
            </div>

            <div className='vui-field'>
              <label htmlFor='gp-settings-pending-ttl' className='vui-label'>
                {__('Tự xóa ảnh chờ duyệt sau (ngày)', 'laca')}
              </label>
              <input
                id='gp-settings-pending-ttl'
                type='number'
                min={1}
                max={90}
                value={ttlDays}
                onChange={(e) => setTtlDays(Number(e.target.value) || 14)}
                className='vui-input w-36'
              />
              <p className='vui-hint'>
                {__(
                  'Ảnh khách gửi không được duyệt quá số ngày này sẽ tự động xóa sạch khỏi máy chủ để tránh đầy bộ nhớ.',
                  'laca'
                )}
              </p>
            </div>
          </div>

          {settingsNotice && (
            <div
              role={settingsNotice.tone === 'danger' ? 'alert' : 'status'}
              className='vui-alert'
              data-tone={settingsNotice.tone === 'danger' ? 'danger' : 'info'}>
              <p className='vui-alert-text text-sm'>{settingsNotice.text}</p>
            </div>
          )}

          <div>
            <button
              type='submit'
              disabled={savingSettings}
              className='vui-btn'
              data-variant='primary'>
              {savingSettings
                ? __('Đang lưu…', 'laca')
                : __('Lưu cài đặt', 'laca')}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
