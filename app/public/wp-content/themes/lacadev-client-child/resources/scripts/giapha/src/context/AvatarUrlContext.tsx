import { createContext, useCallback, useContext, type ReactNode } from 'react'

import {
  NO_SIGNED_AVATAR_URLS,
  resolveAvatarUrl,
  type SignedAvatarUrls
} from '@/utils/avatar'

const AvatarUrlContext = createContext<SignedAvatarUrls>(NO_SIGNED_AVATAR_URLS)

export function AvatarUrlProvider({
  signedUrls = NO_SIGNED_AVATAR_URLS,
  children
}: {
  signedUrls?: SignedAvatarUrls
  children: ReactNode
}) {
  return (
    <AvatarUrlContext.Provider value={signedUrls}>
      {children}
    </AvatarUrlContext.Provider>
  )
}

export function useAvatarUrl() {
  const signedUrls = useContext(AvatarUrlContext)
  return useCallback(
    (value: string | null | undefined) => resolveAvatarUrl(value, signedUrls),
    [signedUrls]
  )
}

export function useInAvatarUrlProvider() {
  return true
}
