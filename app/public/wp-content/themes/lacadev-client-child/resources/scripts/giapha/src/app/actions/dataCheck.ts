import { fetchSnapshot } from '@/lib/api/endpoints'
import {
  DATA_CHECK_KINDS,
  runDataChecks,
  type DataCheckFinding,
  type DataCheckKind,
  type DataCheckPerson,
  type DataCheckRelationship
} from '@/utils/dataChecks'

const MAX_FINDINGS_PER_KIND = 200

export interface DataCheckResult {
  findings: DataCheckFinding[]
  counts: Record<DataCheckKind, number>
}

export async function checkTreeData(): Promise<
  DataCheckResult | { error: string }
> {
  try {
    const snap = await fetchSnapshot()
    const persons = (snap.data?.persons ?? []) as unknown as DataCheckPerson[]
    const relationships = (snap.data?.relationships ??
      []) as unknown as DataCheckRelationship[]

    const all = runDataChecks(persons, relationships)
    const counts = Object.fromEntries(
      DATA_CHECK_KINDS.map((kind) => [kind, 0])
    ) as Record<DataCheckKind, number>
    const findings = all.filter(
      (f) => ++counts[f.kind] <= MAX_FINDINGS_PER_KIND
    )
    return { findings, counts }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}
