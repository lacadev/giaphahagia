import { ReactNode, useEffect, useMemo } from 'react'

import { translateWith } from './interpolate'
import type { Locale } from './locales'
import { getMessages, getPluralMessage } from './messages'
import { I18nContext, type I18nContextValue } from './useI18n'

const FIXED_LOCALE: Locale = 'vi'
const noopSetLocale = () => {}

export function I18nProvider({
  children
}: {
  children: ReactNode
  initialLocale?: string
}) {
  // Built lazily inside provider render via @wordpress/i18n (Vietnamese msgid).
  const messages = useMemo(() => getMessages(), [])

  useEffect(() => {
    document.documentElement.lang = 'vi'
  }, [])

  const value = useMemo<I18nContextValue>(
    () => ({
      locale: FIXED_LOCALE,
      messages,
      setLocale: noopSetLocale,
      t: (key, values) =>
        translateWith(messages, FIXED_LOCALE, key, values, getPluralMessage)
    }),
    [messages]
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
