'use client'

import { __, _n, sprintf } from '@wordpress/i18n'
import {
  Bell,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Pencil,
  UserCheck,
  UserPlus
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { useUser } from '@/components/UserProvider'
import {
  NOTIFICATIONS_STALE_MS,
  useAdminNotifications
} from '@/hooks/useAdminNotifications'
import { usePopupMenu } from '@/hooks/usePopupMenu'
import type {
  AdminNotificationItem,
  AdminNotificationType
} from '@/lib/api/endpoints'
import { getAppConfig } from '@/lib/config'
import {
  formatNotificationBadge,
  formatRelativeTime,
  toSpaNotificationHref
} from '@/utils/notifications'

function NotificationTypeIcon({ type }: { type: AdminNotificationType }) {
  switch (type) {
    case 'new_person':
      return (
        <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'>
          <UserPlus className='size-[18px]' aria-hidden='true' />
        </span>
      )
    case 'edit_person':
      return (
        <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'>
          <Pencil className='size-[18px]' aria-hidden='true' />
        </span>
      )
    case 'photos':
      return (
        <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-primary dark:bg-rose-950/60 dark:text-rose-300'>
          <ImageIcon className='size-[18px]' aria-hidden='true' />
        </span>
      )
    case 'accounts':
      return (
        <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'>
          <UserCheck className='size-[18px]' aria-hidden='true' />
        </span>
      )
    case 'expiring':
      return (
        <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'>
          <Clock className='size-[18px]' aria-hidden='true' />
        </span>
      )
  }
}

export default function AdminNotificationBell() {
  const { isAdmin } = useUser()
  const {
    data,
    loading,
    error,
    lastFetchedRef,
    refresh,
    markSeen,
    clearItemUnreadLocally
  } = useAdminNotifications(isAdmin)

  const {
    isOpen,
    close,
    toggle,
    containerRef,
    buttonRef,
    menuId,
    buttonProps
  } = usePopupMenu()

  const [displayItems, setDisplayItems] = useState<
    AdminNotificationItem[] | null
  >(null)
  const seenThisOpenRef = useRef(false)
  const prevOpenRef = useRef(false)

  const locale =
    (typeof document !== 'undefined' && document.documentElement.lang) ||
    getAppConfig().locale ||
    'vi'

  // Khi mở bảng: tải mới nếu quá 30 giây, giữ snapshot chấm chưa đọc cho phiên mở này và gọi POST /seen 1 lần.
  useEffect(() => {
    if (!isAdmin) return

    if (isOpen && !prevOpenRef.current) {
      seenThisOpenRef.current = false
      const stale =
        !data || Date.now() - lastFetchedRef.current > NOTIFICATIONS_STALE_MS
      if (stale) {
        setDisplayItems(null)
        void refresh(true).then((fresh) => {
          if (fresh) {
            setDisplayItems(fresh.items.map((it) => ({ ...it })))
            if (fresh.unread > 0 && !seenThisOpenRef.current) {
              seenThisOpenRef.current = true
              void markSeen()
            }
          }
        })
      } else {
        setDisplayItems(data.items.map((it) => ({ ...it })))
        if (data.unread > 0 && !seenThisOpenRef.current) {
          seenThisOpenRef.current = true
          void markSeen()
        }
      }
    } else if (!isOpen && prevOpenRef.current) {
      setDisplayItems(null)
      if (seenThisOpenRef.current) {
        clearItemUnreadLocally()
      }
    }
    prevOpenRef.current = isOpen
  }, [
    isAdmin,
    isOpen,
    data,
    lastFetchedRef,
    refresh,
    markSeen,
    clearItemUnreadLocally
  ])

  // Khi nhận dữ liệu mới trong lúc panel đang mở (vd bấm Thử lại)
  useEffect(() => {
    if (isOpen && data && displayItems === null) {
      setDisplayItems(data.items.map((it) => ({ ...it })))
    }
  }, [isOpen, data, displayItems])

  if (!isAdmin) {
    return null
  }

  const total = data?.total ?? 0
  const unread = data?.unread ?? 0
  const badgeText = formatNotificationBadge(total)
  const items = displayItems ?? data?.items ?? []

  const ariaLabel = sprintf(
    /* translators: %d: số mục cần xử lý */
    _n(
      'Thông báo, %d mục cần xử lý',
      'Thông báo, %d mục cần xử lý',
      total,
      'laca'
    ),
    total
  )

  const subLabel = sprintf(
    /* translators: %d: số mục cần xử lý */
    _n('%d mục cần xử lý', '%d mục cần xử lý', total, 'laca'),
    total
  )

  return (
    <div className='relative' ref={containerRef} data-gp-spa-notif>
      <button
        type='button'
        ref={buttonRef}
        {...buttonProps}
        aria-haspopup='dialog'
        aria-label={ariaLabel}
        onClick={toggle}
        className='vui-btn relative size-10 shrink-0 rounded-full p-0'
        data-variant='quiet'
        data-icon=''>
        <Bell className='size-5' aria-hidden='true' />
        {badgeText && (
          <span
            data-gp-spa-notif-badge
            className={`pointer-events-none absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white ${
              unread > 0 ? 'ring-2 ring-raised' : ''
            }`}>
            {badgeText}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id={menuId}
          role='dialog'
          aria-label={__('Thông báo', 'laca')}
          data-gp-spa-notif-panel
          className='vui-card fixed left-2 right-2 top-[60px] z-50 flex max-h-[calc(100dvh-4.75rem)] flex-col overflow-hidden border border-line bg-raised shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[70vh] sm:w-[380px]'>
          <div className='flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3'>
            <div className='min-w-0'>
              <p className='font-display text-base font-bold leading-tight text-ink'>
                {__('Thông báo', 'laca')}
              </p>
              <p className='mt-0.5 text-xs text-ink-muted'>{subLabel}</p>
            </div>
            <Link
              href='/dashboard/cho-duyet'
              onClick={close}
              className='shrink-0 text-xs font-semibold text-primary hover:underline'>
              {__('Mở trang duyệt', 'laca')}
            </Link>
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto'>
            {loading && !data ? (
              <div className='space-y-3 p-4'>
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className='flex items-center gap-3'>
                    <span className='size-9 shrink-0 animate-pulse rounded-full bg-fill' />
                    <div className='flex-1 space-y-1.5'>
                      <span className='block h-3 w-5/6 animate-pulse rounded bg-fill' />
                      <span className='block h-2.5 w-1/2 animate-pulse rounded bg-fill' />
                    </div>
                  </div>
                ))}
              </div>
            ) : error && !data ? (
              <div className='flex flex-col items-center justify-center gap-2.5 px-5 py-7 text-center'>
                <p className='text-sm text-ink-muted'>
                  {__('Không tải được thông báo', 'laca')}
                </p>
                <button
                  type='button'
                  className='vui-btn'
                  data-variant='outline'
                  data-size='sm'
                  onClick={() => void refresh(true)}>
                  {__('Thử lại', 'laca')}
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className='flex flex-col items-center justify-center gap-2 px-5 py-7 text-center'>
                <span className='inline-flex size-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'>
                  <CheckCircle2 className='size-5' aria-hidden='true' />
                </span>
                <p className='text-sm text-ink-muted'>
                  {__('Không có mục nào cần xử lý', 'laca')}
                </p>
              </div>
            ) : (
              <div className='divide-y divide-line'>
                {items.map((item) => (
                  <Link
                    key={item.id}
                    href={toSpaNotificationHref(item.url)}
                    onClick={close}
                    className={`flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-fill focus-visible:bg-fill focus-visible:outline-none ${
                      item.unread ? 'bg-primary/5' : ''
                    }`}>
                    <NotificationTypeIcon type={item.type} />
                    <div className='min-w-0 flex-1'>
                      <p className='line-clamp-2 text-[13.5px] leading-snug text-ink'>
                        {item.actor ? (
                          <>
                            <strong className='font-semibold'>
                              {item.actor}
                            </strong>{' '}
                            {item.action}
                          </>
                        ) : (
                          item.action
                        )}
                      </p>
                      <p className='mt-1 text-xs text-ink-muted'>
                        {formatRelativeTime(item.created_at, locale)}
                      </p>
                    </div>
                    {item.unread && (
                      <span
                        className='mt-1.5 size-2 shrink-0 rounded-full bg-primary'
                        aria-hidden='true'
                      />
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {total > items.length && (
            <div className='shrink-0 border-t border-line px-4 py-2.5 text-center'>
              <Link
                href='/dashboard/cho-duyet'
                onClick={close}
                className='text-xs font-semibold text-primary hover:underline'>
                {sprintf(
                  /* translators: %d: tổng số mục đang chờ xử lý */
                  __('Xem tất cả %d mục', 'laca'),
                  total
                )}
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
