import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react'

import {
  fetchBootstrap,
  type BootstrapResponse,
  type BootstrapUser,
  type FamilySettingsData
} from '@/lib/api/endpoints'
import { getAppConfig } from '@/lib/config'
import { registerRefreshHandler } from '@/router/history'
import type { AccountStatusType, Profile } from '@/types'

export interface AppUser {
  id: string
  email: string
  displayName: string
}

export interface DerivedUserSession {
  user: AppUser | null
  profile: Profile | null
  caps: string[]
  status: AccountStatusType | null
  lockedAt: string | null
  settings: FamilySettingsData
  dataVersion: string
  isGuest: boolean
  isActive: boolean
  canView: boolean
  isAdmin: boolean
  isEditor: boolean
}

export interface UserState extends DerivedUserSession {
  publicView: boolean
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const DEFAULT_SETTINGS: FamilySettingsData = {
  introduction: '',
  kinship_terms: {}
}

const UserContext = createContext<UserState | undefined>(undefined)

function toAppUser(u: BootstrapUser): AppUser {
  return {
    id: String(u.id),
    email: u.email,
    displayName: u.display_name
  }
}

function toProfile(u: BootstrapUser): Profile {
  return {
    id: String(u.id),
    role: u.role,
    is_active: u.status === 'active',
    status: u.status,
    locked_at: u.locked_at,
    created_at: '',
    updated_at: ''
  }
}

/**
 * Suy diễn trạng thái phiên người dùng/khách từ payload `/bootstrap` (hàm thuần để kiểm thử).
 */
export function deriveUserSession(
  data: BootstrapResponse | null,
  publicView: boolean
): DerivedUserSession {
  if (!data || !data.user) {
    return {
      user: null,
      profile: null,
      caps: [],
      status: null,
      lockedAt: null,
      settings: data?.settings || DEFAULT_SETTINGS,
      dataVersion: data?.data_version || '',
      isGuest: true,
      isActive: false,
      canView: publicView,
      isAdmin: false,
      isEditor: false
    }
  }

  const profile = toProfile(data.user)
  const isActive = data.user.status === 'active'
  const isAdmin = isActive && profile.role === 'admin'
  const isEditor = isActive && (profile.role === 'editor' || isAdmin)

  return {
    user: toAppUser(data.user),
    profile,
    caps: isActive ? data.user.caps : [],
    status: data.user.status,
    lockedAt: data.user.locked_at,
    settings: data.settings || DEFAULT_SETTINGS,
    dataVersion: data.data_version || '',
    isGuest: false,
    isActive,
    canView: isActive || publicView,
    isAdmin,
    isEditor
  }
}

export function UserProvider({ children }: { children: ReactNode }) {
  const publicView = getAppConfig().publicView
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setError(null)
      const data = await fetchBootstrap()
      setBootstrap(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => registerRefreshHandler(refresh), [refresh])

  const session = useMemo(
    () => deriveUserSession(bootstrap, publicView),
    [bootstrap, publicView]
  )

  const value = useMemo<UserState>(
    () => ({
      ...session,
      publicView,
      loading,
      error,
      refresh
    }),
    [session, publicView, loading, error, refresh]
  )

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUser(): UserState {
  const context = useContext(UserContext)
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider')
  }
  return context
}
