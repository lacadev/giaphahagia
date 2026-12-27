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
import type {
  BranchItem,
  Person,
  PersonAlbumSummary,
  PersonSourceSummary,
  Relationship
} from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'

export interface SnapshotState {
  persons: Person[]
  relationships: Relationship[]
  branches: BranchItem[]
  personBranches: Record<string, string>
  personSources: Record<string, PersonSourceSummary>
  personAlbums: Record<string, PersonAlbumSummary>
  canEditPerson: (personId: string) => boolean
  canDeletePerson: (personId: string) => boolean
  branchOfPerson: (personId: string) => BranchItem | null
  isBranchFounder: (personId: string) => boolean
  version: string
  loading: boolean
  loaded: boolean
  error: string | null
  refresh: () => Promise<void>
}

const SnapshotContext = createContext<SnapshotState | undefined>(undefined)

export function SnapshotProvider({ children }: { children: ReactNode }) {
  const {
    canView,
    isEditor,
    editableBranchIds,
    loading: userLoading
  } = useUser()
  const [persons, setPersons] = useState<Person[]>([])
  const [relationships, setRelationships] = useState<Relationship[]>([])
  const [branches, setBranches] = useState<BranchItem[]>([])
  const [personBranches, setPersonBranches] = useState<Record<string, string>>(
    {}
  )
  const [personSources, setPersonSources] = useState<
    Record<string, PersonSourceSummary>
  >({})
  const [personAlbums, setPersonAlbums] = useState<
    Record<string, PersonAlbumSummary>
  >({})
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
        setBranches(res.data.branches ?? [])
        setPersonBranches(res.data.person_branches ?? {})
        setPersonSources(res.data.person_sources ?? {})
        setPersonAlbums(res.data.person_albums ?? {})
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
      setBranches([])
      setPersonBranches({})
      setPersonSources({})
      setPersonAlbums({})
      setVersion('')
      setLoaded(false)
      etagRef.current = null
      return
    }
    void refresh()
  }, [canView, userLoading, refresh])

  useEffect(() => registerRefreshHandler(refresh), [refresh])

  const branchById = useMemo(() => {
    const map = new Map<string, BranchItem>()
    for (const b of branches) map.set(b.id, b)
    return map
  }, [branches])

  const founderPersonIds = useMemo(() => {
    const set = new Set<string>()
    for (const b of branches) set.add(b.founder_person_id)
    return set
  }, [branches])

  const editableBranchSet = useMemo(
    () => new Set(editableBranchIds),
    [editableBranchIds]
  )

  const canEditPerson = useCallback(
    (personId: string): boolean => {
      if (isEditor) return true
      if (editableBranchSet.size === 0) return false
      const bid = personBranches[personId]
      return Boolean(bid && editableBranchSet.has(bid))
    },
    [isEditor, editableBranchSet, personBranches]
  )

  const canDeletePerson = useCallback(
    (personId: string): boolean => {
      if (isEditor) return true
      if (founderPersonIds.has(personId)) return false
      return canEditPerson(personId)
    },
    [isEditor, founderPersonIds, canEditPerson]
  )

  const branchOfPerson = useCallback(
    (personId: string): BranchItem | null => {
      const bid = personBranches[personId]
      return bid ? branchById.get(bid) ?? null : null
    },
    [personBranches, branchById]
  )

  const isBranchFounder = useCallback(
    (personId: string): boolean => founderPersonIds.has(personId),
    [founderPersonIds]
  )

  const value = useMemo<SnapshotState>(
    () => ({
      persons,
      relationships,
      branches,
      personBranches,
      personSources,
      personAlbums,
      canEditPerson,
      canDeletePerson,
      branchOfPerson,
      isBranchFounder,
      version,
      loading,
      loaded,
      error,
      refresh
    }),
    [
      persons,
      relationships,
      branches,
      personBranches,
      personSources,
      personAlbums,
      canEditPerson,
      canDeletePerson,
      branchOfPerson,
      isBranchFounder,
      version,
      loading,
      loaded,
      error,
      refresh
    ]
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
