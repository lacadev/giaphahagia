'use client'

import { useI18n } from '@/lib/i18n/useI18n'

export interface FooterProps {
  className?: string
}

export default function Footer({ className = '' }: FooterProps) {
  const { t } = useI18n()

  return (
    <footer
      className={`py-8 text-center text-sm text-ink-muted ${className} print:hidden`}>
      <div className='mx-auto max-w-7xl px-4'>
        <p className='flex items-center justify-center gap-1'>
          <span>{t('footerBuiltBy')}</span>{' '}
          <a
            href='https://lacadev.com'
            target='_blank'
            rel='noopener noreferrer'
            className='vui-link'>
            lacadev.com
          </a>
        </p>
      </div>
    </footer>
  )
}
