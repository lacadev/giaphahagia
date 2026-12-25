import { createUser, deleteUserApi, updateUser } from '@/lib/api/endpoints'
import { getMessages } from '@/lib/i18n/messages'
import { triggerRefresh } from '@/router/history'
import type { UserRole } from '@/types'

const MIN_PASSWORD_LENGTH = 8

type UserAdminResult = { error?: string; success?: boolean }

export async function changeUserRole(
  userId: string,
  newRole: UserRole
): Promise<UserAdminResult> {
  try {
    await updateUser(userId, { role: newRole })
    triggerRefresh()
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : getMessages().adminUnknownRoleError
    }
  }
}

export async function deleteUser(userId: string): Promise<UserAdminResult> {
  try {
    await deleteUserApi(userId)
    triggerRefresh()
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : getMessages().adminUnknownDeleteError
    }
  }
}

export async function adminCreateUser(
  formData: FormData
): Promise<UserAdminResult> {
  const m = getMessages()
  const email = formData.get('email')?.toString().trim() || ''
  const password = formData.get('password')?.toString() || ''
  const role = formData.get('role')?.toString() || 'member'

  if (role !== 'admin' && role !== 'editor' && role !== 'member') {
    return { error: m.invalidUserRole }
  }

  const isActiveStr = formData.get('is_active')?.toString()
  const isActive = isActiveStr === 'false' ? false : true

  if (!email || !password) {
    return { error: m.emailPasswordRequired }
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: m.userAdminPasswordTooShort }
  }

  try {
    await createUser({
      email,
      password,
      role,
      is_active: isActive
    })
    triggerRefresh()
    return { success: true }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : m.adminUnknownCreateError
    }
  }
}

export async function toggleUserStatus(
  userId: string,
  newStatus: boolean
): Promise<UserAdminResult> {
  try {
    await updateUser(userId, { is_active: newStatus })
    triggerRefresh()
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : getMessages().adminUnknownStatusError
    }
  }
}
