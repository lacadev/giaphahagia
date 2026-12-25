import { AlertCircle, RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { Component, type ErrorInfo, type ReactNode } from 'react'

import { useI18n } from '@/lib/i18n/useI18n'
import NotFoundPage from '@/pages/NotFoundPage'
import { NotFoundError } from '@/shims/next/navigation'

interface ErrorBoundaryState {
  error: Error | null
}

function ErrorFallback({ reset }: { reset: () => void }) {
  const { t } = useI18n()
  return (
    <main className='flex flex-1 flex-col items-center justify-center p-4'>
      <div className='vui-card w-full max-w-md p-8 text-center'>
        <div className='mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger'>
          <AlertCircle className='size-7' aria-hidden='true' />
        </div>
        <h1 className='mb-2 font-display text-xl font-semibold text-ink'>
          {t('pageErrorTitle')}
        </h1>
        <p className='text-sm text-ink-muted'>{t('pageErrorDescription')}</p>
        <div className='mt-6 flex flex-wrap justify-center gap-3'>
          <button
            type='button'
            onClick={reset}
            className='vui-btn'
            data-variant='primary'>
            <RotateCcw className='size-4' aria-hidden='true' />
            {t('tryAgain')}
          </button>
          <Link href='/dashboard' className='vui-btn' data-variant='secondary'>
            {t('home')}
          </Link>
        </div>
      </div>
    </main>
  )
}

export default class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error UI is shown to the user; avoid console clutter in production.
  }

  render() {
    if (this.state.error) {
      if (this.state.error instanceof NotFoundError) {
        return <NotFoundPage />
      }
      return <ErrorFallback reset={() => this.setState({ error: null })} />
    }
    return this.props.children
  }
}
