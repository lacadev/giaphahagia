import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'

import MotionProvider from '@/components/MotionProvider'
import { getAppConfig } from '@/lib/config'
import { I18nProvider } from '@/lib/i18n/I18nProvider'
import { UserProvider } from '@/lib/session/UserProvider'
import { SnapshotProvider } from '@/lib/store/SnapshotProvider'
import Router from '@/router/Router'
import { trackSiteViewOnce } from '@/utils/viewTracking'

import '../styles/app.css'
import '../styles/print-book.css'

function App() {
  const config = getAppConfig()

  useEffect(() => {
    void trackSiteViewOnce()
  }, [])

  return (
    <MotionProvider>
      <I18nProvider initialLocale={config.locale}>
        <UserProvider>
          <SnapshotProvider>
            <Router />
          </SnapshotProvider>
        </UserProvider>
      </I18nProvider>
    </MotionProvider>
  )
}

const rootEl = document.getElementById('giapha-root')
if (rootEl) {
  ;(window as unknown as Record<string, string>).__GIAPHA_REACT_VERSION__ =
    React.version
  createRoot(rootEl).render(<App />)

  if ('serviceWorker' in navigator) {
    const registerSw = () => {
      const basePath = (getAppConfig().basePath || '/gia-pha').replace(
        /\/+$/,
        ''
      )
      navigator.serviceWorker
        .register(`${basePath}/sw.js`, { scope: `${basePath}/` })
        .catch(() => {
          // Bỏ qua khi trình duyệt không hỗ trợ hoặc bị tắt SW.
        })
    }
    if (document.readyState === 'complete') {
      registerSw()
    } else {
      window.addEventListener('load', registerSw, { once: true })
    }
  }
}
