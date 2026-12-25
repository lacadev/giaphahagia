import { ApiError } from '@/lib/api/client'
import {
  updateFamilyIntroduction,
  updateFamilyKinshipTerms
} from '@/lib/api/endpoints'
import { interpolate } from '@/lib/i18n/interpolate'
import { getMessages } from '@/lib/i18n/messages'
import { triggerRefresh } from '@/router/history'
import { MAX_INTRODUCTION } from '@/utils/familySettings'
import {
  parseKinshipTerms,
  type KinshipTermMap
} from '@/utils/kinshipCustomTerms'

type SaveResult = { error?: string }

export async function saveFamilyIntroduction(
  introduction: string
): Promise<SaveResult> {
  const m = getMessages()
  const text = String(introduction ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .trim()

  if (text.length > MAX_INTRODUCTION) {
    return {
      error: interpolate(m.familyIntroTooLong, { max: MAX_INTRODUCTION })
    }
  }

  try {
    await updateFamilyIntroduction(text)
    triggerRefresh()
    return {}
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return { error: m.dataAccessDenied }
    }
    return { error: m.familySettingsSaveFailed }
  }
}

export async function saveKinshipTerms(
  terms: KinshipTermMap
): Promise<SaveResult> {
  const m = getMessages()
  try {
    await updateFamilyKinshipTerms(parseKinshipTerms(terms))
    triggerRefresh()
    return {}
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return { error: m.dataAccessDenied }
    }
    return { error: m.familySettingsSaveFailed }
  }
}
