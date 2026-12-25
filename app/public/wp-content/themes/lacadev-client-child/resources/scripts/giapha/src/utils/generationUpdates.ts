import { updateGenerations } from '@/lib/api/endpoints'
import type { ComputedUpdate } from '@/utils/lineageCompute'

export interface GenerationUpdate {
  id: string
  generation?: number | null
  birth_order?: number | null
  is_in_law?: boolean
}

export function buildLineageUpdates(
  updates: ComputedUpdate[]
): GenerationUpdate[] {
  return updates
    .filter((u) => u.changed)
    .map((u) => ({
      id: u.id,
      generation: u.new_generation,
      birth_order: u.new_birth_order,
      is_in_law: u.new_is_in_law
    }))
}

export type ApplyGenerationUpdatesResult =
  | { ok: true; count: number; legacy: boolean }
  | { ok: false; error: string; legacy: boolean; failedIds: string[] }

export async function applyGenerationUpdates(
  updates: GenerationUpdate[]
): Promise<ApplyGenerationUpdatesResult> {
  if (updates.length === 0) return { ok: true, count: 0, legacy: false }

  try {
    const res = await updateGenerations(updates)
    return {
      ok: true,
      count: res.updated,
      legacy: false
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      legacy: false,
      failedIds: []
    }
  }
}
