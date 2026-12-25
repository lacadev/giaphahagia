import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import { fetchSnapshot } from '@/lib/api/endpoints'
import { useUser } from '@/lib/session/UserProvider'
import { registerRefreshHandler } from '@/router/history'
import type { Person, Relationship } from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'

export interface SnapshotState {
  persons: Person[]
  relationships: Relationship[]
  version: string
  loading: boolean
  loaded: boolean
  error: string | null
  refresh: () => Promise<void>
}

const SnapshotContext = createContext<SnapshotState | undefined>(undefined)

export function SnapshotProvider({ children }: { children: ReactNode }) {
  const { canView, loading: userLoading } = useUser()
  const [persons, setPersons] = useState<Person[]>([])
  const [relationships, setRelationships] = useState<Relationship[]>([])
  const [version, setVersion] = useState('')
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const etagRef = useRef<string | null>(null)
  const latestRef = useRef(createLatestGuard())

  const refresh = useCallback(async () => {
    if (!canView) return
    const token = latestRef.current.begin()
    setLoading(true)
    setError(null)
    try {
      const res = await fetchSnapshot(etagRef.current)
      if (!latestRef.current.isCurrent(token)) return
      etagRef.current = res.etag
      if (!res.notModified && res.data) {
        setPersons(res.data.persons)
        setRelationships(res.data.relationships)
        setVersion(res.data.version)
      }
      setLoaded(true)
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setLoading(false)
      }
    }
  }, [canView])

  useEffect(() => {
    if (userLoading) return
    if (!canView) {
      latestRef.current.invalidate()
      setPersons([])
      setRelationships([])
      setVersion('')
      setLoaded(false)
      etagRef.current = null
      return
    }
    void refresh()
  }, [canView, userLoading, refresh])

  useEffect(() => registerRefreshHandler(refresh), [refresh])

  const value = useMemo<SnapshotState>(
    () => ({
      persons,
      relationships,
      version,
      loading,
      loaded,
      error,
      refresh
    }),
    [persons, relationships, version, loading, loaded, error, refresh]
  )

  return (
    <SnapshotContext.Provider value={value}>
      {children}
    </SnapshotContext.Provider>
  )
}

export function useSnapshot(): SnapshotState {
  const context = useContext(SnapshotContext)
  if (context === undefined) {
    throw new Error('useSnapshot must be used within a SnapshotProvider')
  }
  return context
}
