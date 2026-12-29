import { __, sprintf } from '@wordpress/i18n'
import { Eye, Images, RefreshCw, Users } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  fetchViewsSummary,
  formatViewCount,
  type ViewsSummaryResponse
} from '@/utils/viewTracking'

function formatShortDay(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return isoDate
  return `${m[3]}/${m[2]}`
}

export default function ViewStatsSection() {
  const [data, setData] = useState<ViewsSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchViewsSummary()
      setData(res)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể tải thống kê lượt xem.', 'laca')
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const last30Total = useMemo(() => {
    if (!data) return 0
    return data.site.last30.reduce((sum, pt) => sum + (pt.views || 0), 0)
  }, [data])

  const maxDaily = useMemo(() => {
    if (!data) return 0
    return data.site.last30.reduce((m, pt) => Math.max(m, pt.views || 0), 0)
  }, [data])

  const hasAnyViews =
    data !== null &&
    (data.site.total > 0 ||
      data.topAlbums.length > 0 ||
      data.topPersons.length > 0)

  return (
    <section
      className='mt-8 space-y-5'
      aria-labelledby='gp-stats-views-heading'
      data-testid='stats-views-section'>
      <div className='flex items-center gap-2'>
        <Eye className='size-5 text-primary' aria-hidden='true' />
        <h2
          id='gp-stats-views-heading'
          className='font-display text-lg font-semibold text-ink'>
          {__('Lượt xem', 'laca')}
        </h2>
      </div>

      {loading && !data ? (
        <div
          className='space-y-4'
          data-testid='stats-views-skeleton'
          aria-busy='true'>
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
            {[0, 1, 2].map((idx) => (
              <div key={idx} className='vui-card animate-pulse p-4'>
                <div className='h-3.5 w-24 rounded bg-fill' />
                <div className='mt-3 h-7 w-20 rounded bg-fill' />
              </div>
            ))}
          </div>
          <div className='vui-card h-44 animate-pulse p-5' />
        </div>
      ) : error && !data ? (
        <div
          className='vui-card flex flex-wrap items-center justify-between gap-3 p-5'
          role='alert'
          data-testid='stats-views-error'>
          <p className='text-sm text-ink-muted'>{error}</p>
          <button
            type='button'
            onClick={() => void load()}
            className='vui-btn'
            data-variant='secondary'
            data-size='sm'>
            <RefreshCw className='size-3.5' aria-hidden='true' />
            <span>{__('Thử lại', 'laca')}</span>
          </button>
        </div>
      ) : !hasAnyViews ? (
        <div
          className='vui-card p-6 text-center text-sm text-ink-muted'
          data-testid='stats-views-empty'>
          {__('Chưa có lượt xem nào', 'laca')}
        </div>
      ) : (
        data && (
          <>
            {/* 3 ô số liệu */}
            <div
              className='grid grid-cols-1 gap-4 sm:grid-cols-3'
              data-testid='stats-views-kpis'>
              <div className='vui-card p-4'>
                <p className='text-xs font-medium text-ink-muted'>
                  {__('Tổng lượt xem gia phả', 'laca')}
                </p>
                <p className='mt-1.5 font-display text-2xl font-bold text-ink tabular-nums'>
                  {data.site.total.toLocaleString('vi-VN')}
                </p>
              </div>
              <div className='vui-card p-4'>
                <p className='text-xs font-medium text-ink-muted'>
                  {__('30 ngày qua', 'laca')}
                </p>
                <p className='mt-1.5 font-display text-2xl font-bold text-ink tabular-nums'>
                  {last30Total.toLocaleString('vi-VN')}
                </p>
              </div>
              <div className='vui-card p-4'>
                <p className='text-xs font-medium text-ink-muted'>
                  {__('Hôm nay', 'laca')}
                </p>
                <p className='mt-1.5 font-display text-2xl font-bold text-primary tabular-nums'>
                  {data.site.today.toLocaleString('vi-VN')}
                </p>
              </div>
            </div>

            {/* Biểu đồ cột 30 ngày bằng CSS thuần + bảng sr-only cho trình đọc màn hình */}
            <div className='vui-card p-5' data-testid='stats-views-chart'>
              <div className='mb-4 flex flex-wrap items-baseline justify-between gap-2'>
                <h3 className='text-sm font-semibold text-ink'>
                  {__('Lượt xem gia phả 30 ngày qua', 'laca')}
                </h3>
                {data.site.last30.length > 0 && (
                  <span className='text-xs text-ink-muted tabular-nums'>
                    {formatShortDay(data.site.last30[0].date)} –{' '}
                    {formatShortDay(
                      data.site.last30[data.site.last30.length - 1].date
                    )}
                  </span>
                )}
              </div>

              <div
                className='flex h-32 items-end gap-1 pt-2'
                role='img'
                aria-label={__(
                  'Biểu đồ cột lượt xem gia phả 30 ngày qua',
                  'laca'
                )}>
                {data.site.last30.map((pt) => {
                  const pct =
                    maxDaily > 0 ? Math.round((pt.views / maxDaily) * 100) : 0
                  const barHeight =
                    pt.views > 0 ? `${Math.max(4, pct)}%` : '2px'
                  const label = sprintf(
                    /* translators: 1: ngày YYYY-MM-DD, 2: số lượt xem */
                    __('%1$s: %2$s', 'laca'),
                    formatShortDay(pt.date),
                    formatViewCount(pt.views)
                  )
                  return (
                    <div
                      key={pt.date}
                      title={label}
                      aria-label={label}
                      className='group flex h-full min-w-0 flex-1 items-end'>
                      <span
                        style={{ height: barHeight }}
                        className={`block w-full rounded-t-sm transition-colors ${
                          pt.views > 0
                            ? 'bg-primary/80 group-hover:bg-primary'
                            : 'bg-line'
                        }`}
                      />
                    </div>
                  )
                })}
              </div>

              <table className='sr-only'>
                <caption>{__('Lượt xem gia phả 30 ngày qua', 'laca')}</caption>
                <thead>
                  <tr>
                    <th scope='col'>{__('Ngày', 'laca')}</th>
                    <th scope='col'>{__('Lượt xem', 'laca')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.site.last30.map((pt) => (
                    <tr key={pt.date}>
                      <td>{pt.date}</td>
                      <td>{pt.views}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 2 danh sách xếp hạng cạnh nhau (mobile xếp dọc) */}
            <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
              {/* Album được xem nhiều */}
              <div className='vui-card p-5' data-testid='stats-top-albums'>
                <div className='mb-3 flex items-center gap-2'>
                  <Images className='size-4 text-primary' aria-hidden='true' />
                  <h3 className='text-sm font-semibold text-ink'>
                    {__('Album được xem nhiều', 'laca')}
                  </h3>
                </div>
                {data.topAlbums.length === 0 ? (
                  <p className='text-sm text-ink-muted'>
                    {__('Chưa có lượt xem nào', 'laca')}
                  </p>
                ) : (
                  <ol className='divide-y divide-line'>
                    {data.topAlbums.slice(0, 10).map((alb, idx) => (
                      <li
                        key={alb.id}
                        className='flex items-center justify-between gap-3 py-2 text-sm'>
                        <a
                          href={`/thu-vien-anh/?album=${encodeURIComponent(
                            alb.id
                          )}`}
                          className='flex min-w-0 flex-1 items-baseline gap-2 font-medium text-ink hover:text-primary'>
                          <span className='w-5 shrink-0 text-xs text-ink-muted tabular-nums'>
                            {idx + 1}.
                          </span>
                          <span className='truncate'>{alb.title}</span>
                        </a>
                        <span className='shrink-0 text-xs text-ink-muted tabular-nums'>
                          {formatViewCount(alb.views)}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* Thành viên được xem nhiều */}
              <div className='vui-card p-5' data-testid='stats-top-persons'>
                <div className='mb-3 flex items-center gap-2'>
                  <Users className='size-4 text-primary' aria-hidden='true' />
                  <h3 className='text-sm font-semibold text-ink'>
                    {__('Thành viên được xem nhiều', 'laca')}
                  </h3>
                </div>
                {data.topPersons.length === 0 ? (
                  <p className='text-sm text-ink-muted'>
                    {__('Chưa có lượt xem nào', 'laca')}
                  </p>
                ) : (
                  <ol className='divide-y divide-line'>
                    {data.topPersons.slice(0, 10).map((per, idx) => (
                      <li
                        key={per.id}
                        className='flex items-center justify-between gap-3 py-2 text-sm'>
                        <Link
                          href={`/dashboard/members/${per.id}`}
                          className='flex min-w-0 flex-1 items-baseline gap-2 font-medium text-ink hover:text-primary'>
                          <span className='w-5 shrink-0 text-xs text-ink-muted tabular-nums'>
                            {idx + 1}.
                          </span>
                          <span className='truncate'>{per.full_name}</span>
                        </Link>
                        <span className='shrink-0 text-xs text-ink-muted tabular-nums'>
                          {formatViewCount(per.views)}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </>
        )
      )}
    </section>
  )
}
