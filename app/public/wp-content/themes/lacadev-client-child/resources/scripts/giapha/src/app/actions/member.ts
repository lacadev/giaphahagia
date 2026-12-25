import { ApiError } from '@/lib/api/client'
import { deletePerson, fetchSnapshot } from '@/lib/api/endpoints'
import { getMessages } from '@/lib/i18n/messages'
import { navigate, triggerRefresh } from '@/router/history'
import { syncGenerations } from '@/utils/syncGenerations'
import { isUuid } from '@/utils/uuid'

export async function deleteMemberProfile(memberId: string) {
  const m = getMessages()

  if (!isUuid(memberId)) {
    return { error: m.invalidProfile }
  }

  try {
    await deletePerson(memberId, true)
    try {
      const snap = await fetchSnapshot()
      if (snap.data) {
        await syncGenerations(snap.data.persons, snap.data.relationships)
      }
    } catch {
      // Non-blocking: deletion already succeeded.
    }
    triggerRefresh()
    navigate('/dashboard/members')
    return {}
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 409 && err.code === 'giapha_conflict') {
        return { error: m.memberHasRelationships }
      }
      if (err.status === 403) {
        return { error: m.memberDeleteAccessDenied }
      }
      return { error: err.message || m.memberDeleteError }
    }
    return { error: m.memberDeleteError }
  }
}
