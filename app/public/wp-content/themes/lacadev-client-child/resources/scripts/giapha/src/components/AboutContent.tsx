'use client'

import { m } from 'framer-motion'
import { ArrowLeft, Info, Mail, Phone, ShieldAlert } from 'lucide-react'
import Link from 'next/link'

import Footer from '@/components/Footer'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { useI18n } from '@/lib/i18n/useI18n'

interface AboutContentProps {
  siteName: string
  contactEmail?: string
  contactPhone?: string
}

export default function AboutContent({
  siteName,
  contactEmail = '',
  contactPhone = ''
}: AboutContentProps) {
  const { t } = useI18n()
  const email = contactEmail.trim()
  const phone = contactPhone.trim()
  const hasContact = Boolean(email || phone)

  return (
    <div className='relative flex min-h-screen flex-col bg-canvas'>
      <div className='absolute top-6 right-6 z-20 flex items-center gap-2'>
        <ThemeToggle
          data-size={undefined}
          toDarkLabel={t('themeToDark')}
          toLightLabel={t('themeToLight')}
        />
      </div>

      <Link
        href='/dashboard'
        className='vui-btn absolute top-6 left-6 z-20'
        data-variant='secondary'>
        <ArrowLeft className='size-4' aria-hidden='true' />
        {t('back')}
      </Link>

      <div className='relative z-10 mb-10 flex w-full flex-1 flex-col items-center justify-center px-4 py-20'>
        <m.div
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className='w-full max-w-3xl'>
          <div className='vui-card mt-6 mb-8 p-8 sm:p-12'>
            <div className='mb-6 flex items-center gap-3'>
              <div className='rounded-md bg-primary-soft p-3 text-primary'>
                <Info className='size-6' aria-hidden='true' />
              </div>
              <h1 className='font-display text-title font-semibold text-ink'>
                {t('aboutTitle')}
              </h1>
            </div>

            <div className='max-w-none'>
              <p className='mb-8 text-sm leading-relaxed text-ink-muted'>
                {t('aboutAppDescription', { siteName })}
              </p>

              <div className='mt-8 mb-4 flex items-center gap-3 border-t border-line pt-8'>
                <div className='rounded-md bg-success-soft p-2.5 text-success'>
                  <ShieldAlert className='size-5' aria-hidden='true' />
                </div>
                <h2 className='font-display text-heading font-semibold text-ink'>
                  {t('privacyTitle')}
                </h2>
              </div>

              <div className='rounded-lg bg-fill p-6 text-sm leading-relaxed text-ink-muted'>
                <p>{t('aboutPrivacyText')}</p>
              </div>

              {hasContact && (
                <>
                  <div className='mt-8 mb-4 flex items-center gap-3 border-t border-line pt-8'>
                    <div className='rounded-md bg-info-soft p-2.5 text-info'>
                      <Mail className='size-5' aria-hidden='true' />
                    </div>
                    <h2 className='font-display text-heading font-semibold text-ink'>
                      {t('contactTitle')}
                    </h2>
                  </div>

                  <p className='mb-4 text-sm leading-relaxed text-ink-muted'>
                    {t('aboutSiteContactIntro')}
                  </p>
                  <ul className='space-y-2 text-sm text-ink-muted'>
                    {email && (
                      <li className='flex items-center gap-2'>
                        <Mail className='size-4 shrink-0' aria-hidden='true' />
                        <span>{t('aboutContactEmailLabel')}</span>
                        <a
                          href={`mailto:${email}`}
                          className='vui-link font-medium'>
                          {email}
                        </a>
                      </li>
                    )}
                    {phone && (
                      <li className='flex items-center gap-2'>
                        <Phone className='size-4 shrink-0' aria-hidden='true' />
                        <span>{t('aboutContactPhoneLabel')}</span>
                        <a
                          href={`tel:${phone.replace(/[^0-9+]/g, '')}`}
                          className='vui-link font-medium'>
                          {phone}
                        </a>
                      </li>
                    )}
                  </ul>
                </>
              )}

              <p className='mt-8 border-t border-line pt-6 text-sm text-ink-muted'>
                {t('footerBuiltBy')}{' '}
                <a
                  href='https://lacadev.com'
                  target='_blank'
                  rel='noopener noreferrer'
                  className='vui-link font-medium'>
                  lacadev.com
                </a>
              </p>
            </div>
          </div>
        </m.div>
      </div>
      <Footer className='relative z-10' />
    </div>
  )
}
