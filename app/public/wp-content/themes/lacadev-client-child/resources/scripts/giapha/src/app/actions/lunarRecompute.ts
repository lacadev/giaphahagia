import { fetchSnapshot, postLunarRecompute } from '@/lib/api/endpoints'
import { getLocale } from '@/lib/i18n/locales'
import { translate } from '@/lib/i18n/messages'
import { triggerRefresh } from '@/router/history'
import {
  findLunarMismatches,
  parseRecomputeIds,
  type LunarRecomputeRow,
  type LunarRecomputeSource
} from '@/utils/lunarRecompute'

export interface LunarRecomputeApplyResult {
  updated: number
  skipped: number
  failed: number
}

export async function previewLunarRecompute(): Promise<
  { rows: LunarRecomputeRow[] } | { error: string }
> {
  try {
    const snap = await fetchSnapshot()
    const persons = (snap.data?.persons ??
      []) as unknown as LunarRecomputeSource[]
    const candidates = persons.filter(
      (p) =>
        p.death_year != null &&
        p.death_month != null &&
        p.death_day != null &&
        p.death_lunar_year != null &&
        p.death_lunar_month != null &&
        p.death_lunar_day != null
    )
    return {
      rows: findLunarMismatches(candidates).sort((a, b) =>
        a.fullName.localeCompare(b.fullName, 'vi')
      )
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

export async function applyLunarRecompute(
  ids: string[]
): Promise<LunarRecomputeApplyResult | { error: string }> {
  const validIds = parseRecomputeIds(ids)
  if (!validIds) {
    return { error: translate(getLocale(), 'lunarRecomputeInvalidSelection') }
  }

  try {
    const snap = await fetchSnapshot()
    const idSet = new Set(validIds)
    const sources = (
      (snap.data?.persons ?? []) as unknown as LunarRecomputeSource[]
    ).filter((p) => idSet.has(p.id))
    const rows = findLunarMismatches(sources)

    if (rows.length === 0) {
      return { updated: 0, skipped: validIds.length, failed: 0 }
    }

    const res = await postLunarRecompute(
      rows.map((r) => ({
        id: r.id,
        death_lunar_year: r.recomputed.year,
        death_lunar_month: r.recomputed.month,
        death_lunar_day: r.recomputed.day,
        expected_solar_year: r.solar.year,
        expected_solar_month: r.solar.month,
        expected_solar_day: r.solar.day,
        expected_lunar_year: r.stored.year,
        expected_lunar_month: r.stored.month,
        expected_lunar_day: r.stored.day
      }))
    )

    if (res.updated > 0) {
      triggerRefresh()
    }

    return {
      updated: res.updated,
      failed: res.failed,
      skipped: validIds.length - res.updated - res.failed
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}
