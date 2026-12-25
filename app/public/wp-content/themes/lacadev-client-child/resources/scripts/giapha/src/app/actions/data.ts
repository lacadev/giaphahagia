import {
  fetchExportData,
  fetchSnapshot,
  postAppendImport,
  postRestoreBackup
} from '@/lib/api/endpoints'
import { getLocale } from '@/lib/i18n/locales'
import { translate } from '@/lib/i18n/messages'
import { triggerRefresh } from '@/router/history'
import { remapImportIds } from '@/utils/appendImport'
import {
  buildRestorePayload,
  validateImportPayload,
  type BackupPayload,
  type ImportPayload,
  type RestoreCounts,
  type Translator
} from '@/utils/backupPayload'
import { syncGenerations } from '@/utils/syncGenerations'

function currentTranslator(): Translator {
  const locale = getLocale()
  return (key, values) => translate(locale, key, values)
}

export async function exportData(
  exportRootId?: string
): Promise<BackupPayload | { error: string }> {
  try {
    const data = await fetchExportData(exportRootId)
    return data as unknown as BackupPayload
  } catch (err) {
    const t = currentTranslator()
    return {
      error: t('loadDataError', {
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }
}

export async function importData(importPayload: ImportPayload): Promise<{
  success?: boolean
  imported?: RestoreCounts
  warning?: string
  error?: string
}> {
  const t = currentTranslator()
  const validationError = validateImportPayload(importPayload, t)
  if (validationError) return { error: validationError }

  try {
    const payload = buildRestorePayload(importPayload)
    const res = await postRestoreBackup(
      payload as unknown as Record<string, unknown>
    )
    try {
      const snap = await fetchSnapshot()
      if (snap.data) {
        await syncGenerations(snap.data.persons, snap.data.relationships)
      }
    } catch {
      // Non-blocking: restore already committed.
    }
    triggerRefresh()
    return { success: true, imported: res.imported }
  } catch (err) {
    return {
      error: t('restoreTransactionError', {
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }
}

export async function appendImportData(importPayload: ImportPayload): Promise<{
  success?: boolean
  imported?: RestoreCounts
  error?: string
}> {
  const t = currentTranslator()
  const validationError = validateImportPayload(importPayload, t)
  if (validationError) return { error: validationError }

  try {
    const payload = buildRestorePayload(remapImportIds(importPayload))
    const res = await postAppendImport(
      payload as unknown as Record<string, unknown>
    )
    try {
      const snap = await fetchSnapshot()
      if (snap.data) {
        await syncGenerations(snap.data.persons, snap.data.relationships)
      }
    } catch {
      // Non-blocking: import already committed.
    }
    triggerRefresh()
    return { success: true, imported: res.imported }
  } catch (err) {
    return {
      error: t('appendImportError', {
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }
}
