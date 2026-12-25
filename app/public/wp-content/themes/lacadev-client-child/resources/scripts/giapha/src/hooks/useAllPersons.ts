import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person } from '@/types'

export function useAllPersons(): {
  persons: Person[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
} {
  const { persons, loading, error, refresh } = useSnapshot()
  return { persons, loading, error, refresh }
}
