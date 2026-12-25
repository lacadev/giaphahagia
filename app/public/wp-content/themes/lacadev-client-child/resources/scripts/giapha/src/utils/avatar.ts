export const AVATAR_SIGNED_URL_TTL_SECONDS = 24 * 60 * 60

export interface SignedAvatarUrls {
  urls: Record<string, string>
  expiresAt: number
}

export const NO_SIGNED_AVATAR_URLS: SignedAvatarUrls = {
  urls: {},
  expiresAt: 0
}

/**
 * In the WordPress port, avatar URLs are already signed by MediaStorage::signUrl()
 * under `/wp-json/giapha/v1/media?...` or previewed as `data:image/...` data URLs.
 */
export function getAvatarStoragePath(value: string | null | undefined) {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.includes('..')) return null
  return trimmed
}

export function getAvatarUrl(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed
  }
  return null
}

export function resolveAvatarUrl(
  value: string | null | undefined,
  signed: SignedAvatarUrls = NO_SIGNED_AVATAR_URLS
): string | null {
  if (!value) return null
  if (signed.urls[value]) return signed.urls[value]
  return getAvatarUrl(value)
}
