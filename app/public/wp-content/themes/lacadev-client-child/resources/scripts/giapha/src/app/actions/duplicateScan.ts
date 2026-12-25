import { fetchSnapshot } from '@/lib/api/endpoints'
import {
  groupPossibleDuplicates,
  type DuplicateGroup,
  type DuplicateScanPerson,
  type DuplicateScanRelationship
} from '@/utils/duplicatePeople'

const MAX_DUPLICATE_GROUPS = 200

export interface DuplicateScanResult {
  groups: DuplicateGroup[]
  remaining: number
}

export async function scanPossibleDuplicates(): Promise<
  DuplicateScanResult | { error: string }
> {
  try {
    const snap = await fetchSnapshot()
    const persons = (snap.data?.persons ??
      []) as unknown as DuplicateScanPerson[]
    const relationships = (snap.data?.relationships ??
      []) as unknown as DuplicateScanRelationship[]

    const groups = groupPossibleDuplicates(persons, relationships)
    return {
      groups: groups.slice(0, MAX_DUPLICATE_GROUPS),
      remaining: Math.max(0, groups.length - MAX_DUPLICATE_GROUPS)
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}
