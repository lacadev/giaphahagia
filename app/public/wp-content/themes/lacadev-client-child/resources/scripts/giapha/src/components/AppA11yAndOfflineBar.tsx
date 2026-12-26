import { __, sprintf } from '@wordpress/i18n'
import { Download, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function AppA11yControl() {
  const [open, setOpen] = useState(false)
  const [scale, setScale] = useState<number>(() => {
    if (typeof window === 'undefined') return 100
    const s = parseInt(localStorage.getItem('gp_font_scale') || '100', 10)
    return s === 115 || s === 130 ? s : 100
  })
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('gp_high_contrast') === '1'
  })
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [showIosGuide, setShowIosGuide] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(
      window.matchMedia &&
      window.matchMedia('(display-mode: standalone)').matches
    )

  useEffect(() => {
    document.documentElement.style.fontSize = `${scale}%`
    document.documentElement.classList.toggle('gp-high-contrast', highContrast)
    try {
      localStorage.setItem('gp_font_scale', String(scale))
      localStorage.setItem('gp_high_contrast', highContrast ? '1' : '0')
    } catch {
      // ignore
    }
  }, [scale, highContrast])

  useEffect(() => {
    const onPrompt = (ev: Event) => {
      ev.preventDefault()
      setInstallPrompt(ev as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt()
      await installPrompt.userChoice
      setInstallPrompt(null)
      setOpen(false)
    } else if (isIos) {
      setShowIosGuide(true)
    }
  }

  return (
    <div className='relative' ref={wrapRef}>
      <button
        type='button'
        onClick={() => setOpen((v) => !v)}
        className='vui-btn px-2.5 font-display text-sm font-bold'
        data-variant='quiet'
        data-size='sm'
        aria-label={__('Cỡ chữ và tương phản cao', 'laca')}
        aria-expanded={open}>
        Aa
      </button>
      {open && (
        <div className='vui-card absolute right-0 z-50 mt-2 w-64 space-y-3 p-3.5 shadow-lg'>
          <div>
            <p className='mb-1.5 text-xs font-semibold text-ink-muted'>
              {__('Cỡ chữ hiển thị', 'laca')}
            </p>
            <div className='grid grid-cols-3 gap-1.5'>
              {[100, 115, 130].map((s) => (
                <button
                  key={s}
                  type='button'
                  className='vui-btn'
                  data-variant={scale === s ? 'primary' : 'outline'}
                  data-size='sm'
                  onClick={() => setScale(s)}>
                  {s}%
                </button>
              ))}
            </div>
          </div>

          <button
            type='button'
            className='vui-btn w-full'
            data-variant={highContrast ? 'primary' : 'outline'}
            data-size='sm'
            aria-pressed={highContrast}
            onClick={() => setHighContrast((v) => !v)}>
            {__('Tương phản cao', 'laca')}
          </button>

          {(installPrompt || isIos) && (
            <button
              type='button'
              className='vui-btn w-full'
              data-variant='outline'
              data-size='sm'
              onClick={() => void handleInstall()}>
              <Download className='size-4' aria-hidden='true' />
              <span>{__('Cài lên màn hình điện thoại', 'laca')}</span>
            </button>
          )}

          {showIosGuide && (
            <p className='rounded-lg bg-fill p-2 text-xs text-ink-muted'>
              {__(
                'Trên iPhone/iPad: bấm nút Chia sẻ (biểu tượng mũi tên lên) → chọn "Thêm vào MH chính".',
                'laca'
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function OfflineBanner() {
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )
  const [cachedDate, setCachedDate] = useState<string>('')

  useEffect(() => {
    const applyOfflineState = (isOff: boolean) => {
      setOffline(isOff)
      document.body.dataset.gpOffline = isOff ? '1' : '0'
      if (!isOff) {
        try {
          localStorage.setItem(
            'gp_last_online_at',
            new Date().toLocaleDateString('vi-VN')
          )
        } catch {
          // ignore
        }
      } else {
        try {
          setCachedDate(
            localStorage.getItem('gp_last_online_at') ||
              new Date().toLocaleDateString('vi-VN')
          )
        } catch {
          setCachedDate('')
        }
      }
    }
    const onOnline = () => applyOfflineState(false)
    const onOffline = () => applyOfflineState(true)
    applyOfflineState(!navigator.onLine)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  if (!offline) return null

  return (
    <div
      role='status'
      className='flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950 print:hidden'>
      <WifiOff className='size-4 shrink-0' aria-hidden='true' />
      <span>
        {sprintf(
          /* translators: %s: ngày lưu bản ngoại tuyến */
          __('Đang xem bản lưu ngày %s, không sửa được khi mất mạng.', 'laca'),
          cachedDate || new Date().toLocaleDateString('vi-VN')
        )}
      </span>
    </div>
  )
}
