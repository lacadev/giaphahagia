import {
  fetchMergePreviewData,
  fetchSnapshot,
  postMergePersons
} from '@/lib/api/endpoints'
import { getLocale } from '@/lib/i18n/locales'
import { translate } from '@/lib/i18n/messages'
import { triggerRefresh } from '@/router/history'
import {
  mergeIdsProblem,
  previewMerge,
  type MergePerson,
  type MergePreview,
  type MergeRelationshipRow
} from '@/utils/mergePersons'
import { syncGenerations } from '@/utils/syncGenerations'

export interface MergeSummary {
  relationships_moved: number
  relationships_dropped: number
  details_fields_filled: number
  person_fields_filled: number
}

type MergeResult = { summary: MergeSummary } | { error: string }

export async function loadMergePreview(
  keepId: string,
  dropId: string
): Promise<MergePreview | { error: string }> {
  const locale = getLocale()
  const problem = mergeIdsProblem(keepId, dropId)
  if (problem === 'same') return { error: translate(locale, 'mergeSameMember') }
  if (problem === 'invalid') {
    return { error: translate(locale, 'mergeInvalidMember') }
  }

  try {
    const [raw, snap] = await Promise.all([
      fetchMergePreviewData(keepId, dropId),
      fetchSnapshot()
    ])
    const allPersons = snap.data?.persons ?? []
    const genders: Record<string, string | null> = {}
    const names = new Map<string, string>()
    for (const p of allPersons) {
      genders[p.id] = p.gender
      names.set(p.id, p.full_name)
    }

    const preview = previewMerge({
      keep: raw.keep as unknown as MergePerson,
      drop: raw.drop as unknown as MergePerson,
      relationships: raw.relationships as unknown as MergeRelationshipRow[],
      privateKeep: raw.private_keep,
      privateDrop: raw.private_drop,
      lineage: raw.lineage,
      genders
    })

    const withNames = (rows: MergePreview['moved']): MergePreview['moved'] =>
      rows.map((r) => ({ ...r, otherName: names.get(r.otherId) ?? '' }))

    return {
      ...preview,
      moved: withNames(preview.moved),
      droppedPair: withNames(preview.droppedPair),
      droppedDuplicates: withNames(preview.droppedDuplicates)
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

export async function mergePersons(
  keepId: string,
  dropId: string
): Promise<MergeResult> {
  const locale = getLocale()
  if (!keepId || !dropId || keepId === dropId) {
    return { error: translate(locale, 'mergeSameMember') }
  }

  try {
    const res = await postMergePersons(keepId, dropId)
    try {
      const snap = await fetchSnapshot()
      if (snap.data) {
        await syncGenerations(snap.data.persons, snap.data.relationships)
      }
    } catch {
      // Non-blocking: merge already committed.
    }
    triggerRefresh()
    return { summary: res.summary }
  } catch (err) {
    return {
      error: translate(locale, 'mergeFailed', {
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }
}
