import { ApiError } from '@/lib/api/client'
import { createEvent, deleteEvent, updateEvent } from '@/lib/api/endpoints'
import type {
  CustomEventRecord,
  CustomEventRecurrence
} from '@/utils/eventHelpers'
import { checkTextLength, MAX_NAME, MAX_NOTE } from '@/utils/limits'

/** Only the creator or an admin can change a custom event. */
export function canEditCustomEvent(
  event: Pick<CustomEventRecord, 'created_by'>,
  userId: string | null | undefined,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true
  return Boolean(userId) && event.created_by === userId
}

/** Thrown when the server refuses a custom event edit/delete (403/404). */
export class CustomEventNotAllowedError extends Error {
  constructor() {
    super('Custom event not changed')
    this.name = 'CustomEventNotAllowedError'
  }
}

export interface CustomEventPayload {
  name: string
  event_date: string
  location: string | null
  content: string | null
  recurrence?: CustomEventRecurrence
}

export async function saveCustomEvent(
  payload: CustomEventPayload,
  eventId?: string
): Promise<void> {
  checkTextLength('eventName', payload.name, MAX_NAME)
  checkTextLength('location', payload.location, MAX_NOTE)
  checkTextLength('details', payload.content, MAX_NOTE)

  try {
    if (!eventId) {
      await createEvent(payload as unknown as Record<string, unknown>)
      return
    }
    await updateEvent(eventId, payload as unknown as Record<string, unknown>)
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      throw new CustomEventNotAllowedError()
    }
    throw err
  }
}

export async function deleteCustomEvent(eventId: string): Promise<void> {
  try {
    await deleteEvent(eventId)
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      throw new CustomEventNotAllowedError()
    }
    throw err
  }
}
