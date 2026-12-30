import { useCallback, useEffect, useRef, useState } from 'react'

import {
  type AdminNotificationsResponse,
  getNotifications,
  markNotificationsSeen
} from '@/lib/api/endpoints'

const POLL_INTERVAL_MS = 60_000
export const NOTIFICATIONS_STALE_MS = 30_000

export function useAdminNotifications(enabled: boolean) {
  const [data, setData] = useState<AdminNotificationsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const lastFetchedRef = useRef(0)
  const inFlightRef = useRef(false)

  const refresh = useCallback(
    async (force = false): Promise<AdminNotificationsResponse | null> => {
      if (!enabled) return null
      if (inFlightRef.current && !force) return null
      inFlightRef.current = true
      setLoading(true)
      setError(false)
      try {
        const res = await getNotifications(30)
        setData(res)
        lastFetchedRef.current = Date.now()
        setError(false)
        return res
      } catch {
        setError(true)
        return null
      } finally {
        inFlightRef.current = false
        setLoading(false)
      }
    },
    [enabled]
  )

  const markSeen = useCallback(async () => {
    if (!enabled) return
    try {
      const res = await markNotificationsSeen()
      setData((prev) =>
        prev
          ? {
              ...prev,
              seen_at: res.seen_at,
              unread: 0
            }
          : prev
      )
    } catch {
      // Bỏ qua lỗi mạng khi đánh dấu đã xem; lần mở tiếp theo sẽ thử lại.
    }
  }, [enabled])

  const clearItemUnreadLocally = useCallback(() => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            unread: 0,
            items: prev.items.map((it) => ({ ...it, unread: false }))
          }
        : prev
    )
  }, [])

  useEffect(() => {
    if (!enabled) {
      setData(null)
      setError(false)
      setLoading(false)
      return
    }

    let timer: ReturnType<typeof setInterval> | null = null

    const startPolling = () => {
      if (timer) return
      timer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void refresh(false)
        }
      }, POLL_INTERVAL_MS)
    }

    const stopPolling = () => {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refresh(false)
        startPolling()
      } else {
        stopPolling()
      }
    }

    const onRefreshEvent = () => {
      void refresh(true)
    }

    void refresh(false)
    if (document.visibilityState === 'visible') {
      startPolling()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('gp:notifications-refresh', onRefreshEvent)

    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('gp:notifications-refresh', onRefreshEvent)
    }
  }, [enabled, refresh])

  return {
    data,
    loading,
    error,
    lastFetchedRef,
    refresh,
    markSeen,
    clearItemUnreadLocally
  }
}
