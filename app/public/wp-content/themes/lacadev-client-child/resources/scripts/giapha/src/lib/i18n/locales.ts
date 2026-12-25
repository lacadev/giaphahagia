export const locales = ['vi', 'en'] as const

export type Locale = (typeof locales)[number]

export const defaultLocale: Locale = 'vi'

export function getLocale(value?: string | null): Locale {
  if (!value) return defaultLocale
  return value.toLowerCase().startsWith('en') ? 'en' : defaultLocale
}

export function localeFromAcceptLanguage(header?: string | null): Locale {
  if (!header) return defaultLocale
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';')
      const q = params
        .map((param) => param.trim())
        .find((param) => param.startsWith('q='))
      const quality = q ? Number(q.slice(2)) : 1
      return { lang: tag.split('-')[0], quality, index }
    })
    .filter(
      ({ lang, quality }) =>
        (lang === 'en' || lang === 'vi') &&
        Number.isFinite(quality) &&
        quality > 0
    )
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
  return ranked[0]?.lang === 'en' ? 'en' : defaultLocale
}
