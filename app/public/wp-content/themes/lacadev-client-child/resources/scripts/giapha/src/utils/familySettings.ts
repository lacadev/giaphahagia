import type { KinshipTermMap } from './kinshipCustomTerms'

export const MAX_INTRODUCTION = 20000

export interface FamilySettings {
  introduction: string
  kinshipTerms: KinshipTermMap
  status: 'ok' | 'missing' | 'error'
}
