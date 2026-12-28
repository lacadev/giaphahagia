'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  MapPin,
  RefreshCw,
  Shield,
  SlidersHorizontal
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { useUser } from '@/components/UserProvider'
import {
  fetchBackups,
  fetchDvhcStatus,
  getBackupDownloadUrl,
  getGedcomExportUrl,
  postDvhcSync,
  postRunBackup,
  updateSettingsOptions,
  type BackupsListResponse
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { DvhcSyncStatus } from '@/types'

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
  const [includeDivorcedDeath, setIncludeDivorcedDeath] = useState<boolean>(
    Boolean(settings.include_divorced_in_death_calendar)
  )
  const [generationStart, setGenerationStart] = useState<number>(
    settings.generation_start ?? 1
  )
  const [categoriesText, setCategoriesText] = useState<string>(
    (settings.gallery_categories ?? []).join('\n')
  )
  const [ttlDays, setTtlDays] = useState<number>(
    settings.gallery_pending_ttl_days ?? 14
  )
  const [lifeStatusFromGen, setLifeStatusFromGen] = useState<number>(
    settings.life_status_check_from_generation ?? 13
  )
  const [milestonesText, setMilestonesText] = useState<string>(
    (settings.longevity_milestones ?? [70, 80, 90, 100]).join(', ')
  )
  const [seniorAge, setSeniorAge] = useState<number>(
    settings.longevity_senior_age ?? 70
  )
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState<{
    tone: 'success' | 'danger'
    text: string
  } | null>(null)

  const [dvhcStatus, setDvhcStatus] = useState<DvhcSyncStatus | null>(null)
  const [syncingDvhc, setSyncingDvhc] = useState(false)
  const [dvhcNotice, setDvhcNotice] = useState<{
    tone: 'success' | 'danger'
    text: string
  } | null>(null)

  const loadDvhcStatus = useCallback(async () => {
    try {
      const res = await fetchDvhcStatus()
      setDvhcStatus(res)
    } catch {
      // Non-blocking
    }
  }, [])

  useEffect(() => {
    void loadDvhcStatus()
  }, [loadDvhcStatus])

  const handleSyncDvhc = async () => {
    setSyncingDvhc(true)
    setDvhcNotice(null)
    try {
      const res = await postDvhcSync()
      setDvhcStatus(res.status)
      setDvhcNotice({
        tone: 'success',
        text: res.unchanged
          ? __(
              'Danh mục địa chỉ hiện tại đã là bản mới nhất, không có thay đổi.',
              'laca'
            )
          : __(
              'Đã cập nhật danh mục địa chỉ hành chính mới nhất từ provinces.open-api.vn.',
              'laca'
            )
      })
    } catch (err) {
      setDvhcNotice({
        tone: 'danger',
        text:
          err instanceof Error
            ? err.message
            : __(
                'Không thể đồng bộ danh mục địa chỉ. Đã giữ nguyên bản cũ.',
                'laca'
              )
      })
      await loadDvhcStatus()
    } finally {
      setSyncingDvhc(false)
    }
  }

  useEffect(() => {
    setHideLiving(Boolean(settings.privacy_hide_living_for_guests))
    setIncludeDivorcedDeath(
      Boolean(settings.include_divorced_in_death_calendar)
    )
    setGenerationStart(settings.generation_start ?? 1)
    setCategoriesText((settings.gallery_categories ?? []).join('\n'))
    setTtlDays(settings.gallery_pending_ttl_days ?? 14)
    setLifeStatusFromGen(settings.life_status_check_from_generation ?? 13)
    setMilestonesText(
      (settings.longevity_milestones ?? [70, 80, 90, 100]).join(', ')
    )
    setSeniorAge(settings.longevity_senior_age ?? 70)
  }, [
    settings.privacy_hide_living_for_guests,
    settings.include_divorced_in_death_calendar,
    settings.generation_start,
    settings.gallery_categories,
    settings.gallery_pending_ttl_days,
    settings.life_status_check_from_generation,
    settings.longevity_milestones,
    settings.longevity_senior_age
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
      const parsedMilestones = milestonesText
        .split(/[\s,;]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 50 && n <= 130)
      await updateSettingsOptions({
        privacy_hide_living_for_guests: hideLiving,
        include_divorced_in_death_calendar: includeDivorcedDeath,
        generation_start: Math.max(
          1,
          Math.min(99, Math.trunc(generationStart) || 1)
        ),
        gallery_categories: parsedCategories,
        gallery_pending_ttl_days: Math.max(1, Math.min(90, ttlDays)),
        life_status_check_from_generation: Math.max(
          1,
          Math.min(99, Math.trunc(lifeStatusFromGen) || 13)
        ),
        longevity_milestones:
          parsedMilestones.length > 0 ? parsedMilestones : [70, 80, 90, 100],
        longevity_senior_age: Math.max(
          50,
          Math.min(120, Math.trunc(seniorAge) || 70)
        )
      })
      await Promise.all([refreshUser(), refreshSnapshot()])
      setSettingsNotice({
        tone: 'success',
        text: __('Đã lưu cài đặt dòng họ và đồng bộ lại số đời.', 'laca')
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

          <div className='rounded-xl border border-line bg-canvas p-4'>
            <label className='vui-check items-start text-sm font-medium text-ink'>
              <input
                type='checkbox'
                checked={includeDivorcedDeath}
                onChange={(e) => setIncludeDivorcedDeath(e.target.checked)}
                className='vui-checkbox mt-0.5'
              />
              <span>
                {__('Đưa vợ/chồng đã ly hôn vào lịch giỗ', 'laca')}
                <span className='mt-1 block text-xs font-normal text-ink-muted'>
                  {__(
                    'Mặc định tắt: vợ/chồng đã ly hôn không tự đưa vào lịch giỗ chung của dòng họ; trang cá nhân của người con vẫn hiển thị ngày giỗ cha/mẹ ruột.',
                    'laca'
                  )}
                </span>
              </span>
            </label>
          </div>

          <div className='rounded-xl border border-line bg-canvas p-4'>
            <div className='vui-field'>
              <label
                htmlFor='gp-settings-generation-start'
                className='vui-label'>
                {__('Đời của người đứng đầu cây', 'laca')}
              </label>
              <input
                id='gp-settings-generation-start'
                type='number'
                min={1}
                max={99}
                value={generationStart}
                onChange={(e) =>
                  setGenerationStart(
                    Math.max(1, Math.min(99, Number(e.target.value) || 1))
                  )
                }
                className='vui-input w-36'
              />
              <p className='vui-hint'>
                {__(
                  'Ví dụ gia phả giấy bắt đầu từ đời thứ 11 thì nhập 11.',
                  'laca'
                )}
              </p>
            </div>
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

          <div className='grid grid-cols-1 gap-4 rounded-xl border border-line bg-canvas p-4 md:grid-cols-3'>
            <div className='vui-field'>
              <label
                htmlFor='gp-settings-life-status-gen'
                className='vui-label'>
                {__('Kiểm tra còn sống từ đời', 'laca')}
              </label>
              <input
                id='gp-settings-life-status-gen'
                type='number'
                min={1}
                max={99}
                value={lifeStatusFromGen}
                onChange={(e) =>
                  setLifeStatusFromGen(
                    Math.max(1, Math.min(99, Number(e.target.value) || 13))
                  )
                }
                className='vui-input w-full'
              />
              <p className='vui-hint'>
                {__(
                  'Dùng trong bảng Thông tin còn thiếu (mặc định từ đời 13).',
                  'laca'
                )}
              </p>
            </div>

            <div className='vui-field'>
              <label
                htmlFor='gp-settings-longevity-milestones'
                className='vui-label'>
                {__('Mốc mừng thọ (tuổi âm)', 'laca')}
              </label>
              <input
                id='gp-settings-longevity-milestones'
                type='text'
                value={milestonesText}
                onChange={(e) => setMilestonesText(e.target.value)}
                placeholder='70, 80, 90, 100'
                className='vui-input w-full'
              />
              <p className='vui-hint'>
                {__('Ngăn cách bằng dấu phẩy, ví dụ: 70, 80, 90, 100.', 'laca')}
              </p>
            </div>

            <div className='vui-field'>
              <label
                htmlFor='gp-settings-longevity-senior-age'
                className='vui-label'>
                {__('Ngưỡng các cụ cao niên (tuổi âm)', 'laca')}
              </label>
              <input
                id='gp-settings-longevity-senior-age'
                type='number'
                min={50}
                max={120}
                value={seniorAge}
                onChange={(e) =>
                  setSeniorAge(
                    Math.max(50, Math.min(120, Number(e.target.value) || 70))
                  )
                }
                className='vui-input w-full'
              />
              <p className='vui-hint'>
                {__('Mặc định từ 70 tuổi âm trở lên.', 'laca')}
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

      {/* 3. Danh mục địa chỉ hành chính (ĐVHC cũ / mới — GP-11 F) */}
      <section
        className='vui-card p-5 sm:p-6'
        data-testid='dvhc-sync-settings-panel'>
        <div className='flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4'>
          <div className='flex items-start gap-3'>
            <span className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary'>
              <MapPin className='size-5' aria-hidden='true' />
            </span>
            <div>
              <h2 className='font-display text-lg font-bold text-ink'>
                {__('Danh mục địa chỉ hành chính (ĐVHC cũ / mới)', 'laca')}
              </h2>
              <p className='mt-1 text-sm text-ink-muted'>
                {__(
                  'Tự động đồng bộ mỗi tháng từ provinces.open-api.vn (chỉ tải danh mục công khai, không gửi địa chỉ thành viên ra ngoài). Lỗi hoặc dữ liệu bất thường sẽ giữ nguyên bản đang dùng.',
                  'laca'
                )}
              </p>
            </div>
          </div>

          <button
            type='button'
            disabled={syncingDvhc}
            onClick={() => void handleSyncDvhc()}
            data-testid='dvhc-sync-now-btn'
            className='vui-btn min-h-11 shrink-0'
            data-variant='secondary'>
            <RefreshCw
              className={`size-4 ${syncingDvhc ? 'animate-spin' : ''}`}
              aria-hidden='true'
            />
            <span>
              {syncingDvhc
                ? __('Đang cập nhật…', 'laca')
                : __('Cập nhật danh mục địa chỉ ngay', 'laca')}
            </span>
          </button>
        </div>

        <div className='mt-4 space-y-3 text-sm'>
          {dvhcStatus ? (
            <>
              <p
                className='font-medium text-ink'
                data-testid='dvhc-status-line'>
                {sprintf(
                  /* translators: 1: date, 2: provinces count, 3: wards count, 4: source */
                  __(
                    'Danh mục địa chỉ cập nhật lần cuối: %1$s · %2$d tỉnh · %3$s xã · nguồn %4$s',
                    'laca'
                  ),
                  dvhcStatus.updated_at
                    ? new Date(dvhcStatus.updated_at).toLocaleDateString(
                        'vi-VN'
                      )
                    : '—',
                  dvhcStatus.new_provinces,
                  dvhcStatus.new_wards.toLocaleString('vi-VN'),
                  dvhcStatus.source_label
                )}
              </p>
              <p className='text-xs text-ink-muted'>
                {sprintf(
                  /* translators: 1: source type label, 2: old provinces, 3: old districts, 4: old wards */
                  __(
                    'Đang dùng: %1$s · Danh mục cũ: %2$d tỉnh, %3$d quận/huyện, %4$s xã/phường.',
                    'laca'
                  ),
                  dvhcStatus.active_source === 'synced'
                    ? __('Bản đồng bộ trên máy chủ', 'laca')
                    : __('Bản gói sẵn trong theme', 'laca'),
                  dvhcStatus.old_provinces,
                  dvhcStatus.old_districts,
                  dvhcStatus.old_wards.toLocaleString('vi-VN')
                )}
              </p>
              {dvhcStatus.last_error && (
                <div role='alert' className='vui-alert' data-tone='danger'>
                  <p className='vui-alert-text text-xs'>
                    {sprintf(
                      /* translators: 1: error timestamp, 2: error message */
                      __('Lần đồng bộ lỗi gần nhất (%1$s): %2$s', 'laca'),
                      dvhcStatus.last_error_at
                        ? new Date(dvhcStatus.last_error_at).toLocaleString(
                            'vi-VN'
                          )
                        : '—',
                      dvhcStatus.last_error
                    )}
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className='text-ink-muted'>
              {__('Đang tải trạng thái danh mục địa chỉ…', 'laca')}
            </p>
          )}

          {dvhcNotice && (
            <div
              role={dvhcNotice.tone === 'danger' ? 'alert' : 'status'}
              className='vui-alert'
              data-tone={dvhcNotice.tone === 'danger' ? 'danger' : 'info'}>
              <p className='vui-alert-text text-sm'>{dvhcNotice.text}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
