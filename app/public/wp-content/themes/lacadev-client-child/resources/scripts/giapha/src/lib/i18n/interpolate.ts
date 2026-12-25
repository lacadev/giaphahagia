export type TranslationValues = Record<string, string | number>

export type PluralResolver = (key: string, count: number) => string | undefined

// Replaces every `{name}` in the template with its value. A replacer function
// keeps the value literal, so names containing `$&` or `$1` show as typed.
export function interpolate(template: string, values?: TranslationValues) {
  if (!values) return template
  return template.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder
  )
}

const pluralRules = new Map<string, Intl.PluralRules>()

function pluralCategory(locale: string, count: number) {
  let rules = pluralRules.get(locale)
  if (!rules) {
    rules = new Intl.PluralRules(locale)
    pluralRules.set(locale, rules)
  }
  return rules.select(count)
}

export function translateWith(
  dictionary: Readonly<Record<string, string>>,
  locale: string,
  key: string,
  values?: TranslationValues,
  pluralResolver?: PluralResolver
) {
  const count = values?.count
  if (typeof count === 'number') {
    if (pluralResolver) {
      const resolved = pluralResolver(key, count)
      if (resolved !== undefined) return interpolate(resolved, values)
    }
    if (pluralCategory(locale, count) === 'one') {
      const singular = dictionary[`${key}_one`]
      if (singular !== undefined) return interpolate(singular, values)
    }
  }
  return interpolate(dictionary[key] ?? key, values)
}
