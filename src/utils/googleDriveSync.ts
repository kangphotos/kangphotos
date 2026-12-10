import type { LocalSyncMeta, StudioSettings, Voucher } from '../types/studio'
import {
  DRIVE_APPDATA_SCOPE,
  hasActiveGoogleSession,
  requestGoogleAccessToken,
} from './googleCalendar'
import { DEFAULT_STUDIO_SETTINGS, sanitizeVouchers } from './storage'

const DRIVE_SYNC_FILENAME = 'kangphotos-studio-sync.json'

export interface CloudSyncPayload {
  app: 'KangPhotos'
  version: 2
  syncedAt: string
  settingsUpdatedAt: string
  settings: StudioSettings
  vouchers: Voucher[]
  deletedVoucherIds: Record<string, string>
}

export type DriveSyncMode = 'merge' | 'pull' | 'push'

export interface DriveSyncResult {
  vouchers: Voucher[]
  settings: StudioSettings
  meta: LocalSyncMeta
  mode: DriveSyncMode
  hadRemoteFile: boolean
  pulledCount: number
  pushedCount: number
}

export function isDriveSessionActive(clientId: string): boolean {
  return hasActiveGoogleSession(clientId, [DRIVE_APPDATA_SCOPE])
}

export function buildMobileSyncLink(clientId: string): string {
  const cleanId = clientId.trim()
  if (typeof window === 'undefined') {
    return `https://kangphotos.github.io/kangphotos/?gclient=${encodeURIComponent(cleanId)}`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  if (cleanId) {
    url.searchParams.set('gclient', cleanId)
  }
  return url.toString()
}

function safeTimestamp(iso?: string | null): number {
  if (!iso) return 0
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : 0
}

function hydrateSettings(
  candidate: Partial<StudioSettings> | undefined,
  fallbackClientId: string
): StudioSettings {
  const merged: StudioSettings = {
    ...DEFAULT_STUDIO_SETTINGS,
    ...(candidate || {}),
    servicePresets:
      Array.isArray(candidate?.servicePresets) &&
      candidate.servicePresets.length > 0
        ? candidate.servicePresets
        : DEFAULT_STUDIO_SETTINGS.servicePresets,
    quickDetailSnippets:
      Array.isArray(candidate?.quickDetailSnippets) &&
      candidate.quickDetailSnippets.length > 0
        ? candidate.quickDetailSnippets
        : DEFAULT_STUDIO_SETTINGS.quickDetailSnippets,
    teamMembers: Array.isArray(candidate?.teamMembers)
      ? candidate.teamMembers
      : DEFAULT_STUDIO_SETTINGS.teamMembers,
    googleCalendar: {
      ...DEFAULT_STUDIO_SETTINGS.googleCalendar,
      ...(candidate?.googleCalendar || {}),
    },
    realtimeRoom: {
      ...DEFAULT_STUDIO_SETTINGS.realtimeRoom,
      ...(candidate?.realtimeRoom || {}),
    },
  }
  if (!merged.googleCalendar.clientId.trim() && fallbackClientId.trim()) {
    merged.googleCalendar.clientId = fallbackClientId.trim()
  }
  return merged
}

function preserveGoogleEventLinks(winner: Voucher, loser: Voucher): Voucher {
  const loserById = new Map(loser.sessions.map((s) => [s.id, s]))
  let changed = false
  const sessions = winner.sessions.map((s, idx) => {
    if (s.googleEventId) return s
    const match =
      loserById.get(s.id) ||
      (winner.sessions.length === loser.sessions.length
        ? loser.sessions[idx]
        : undefined)
    if (!match?.googleEventId) return s
    changed = true
    return {
      ...s,
      googleEventId: match.googleEventId,
      googleEventUrl: match.googleEventUrl,
      googleSyncedAt: match.googleSyncedAt,
      googleSyncFingerprint: match.googleSyncFingerprint,
      attendeeResponses: match.attendeeResponses,
    }
  })
  return changed ? { ...winner, sessions } : winner
}

/**
 * Deterministic two-way merge between local device and Google Drive cloud payload.
 * Respects per-voucher updatedAt timestamps and deletedVoucherIds tombstones.
 */
export function mergeCloudPayloads(
  local: {
    vouchers: Voucher[]
    settings: StudioSettings
    meta: LocalSyncMeta
  },
  remote: CloudSyncPayload
): {
  vouchers: Voucher[]
  settings: StudioSettings
  settingsUpdatedAt: string
  deletedVoucherIds: Record<string, string>
  pulledCount: number
  pushedCount: number
} {
  const clientId =
    local.settings.googleCalendar.clientId.trim() ||
    remote.settings?.googleCalendar?.clientId?.trim() ||
    ''

  const safeRemoteVouchers = sanitizeVouchers(remote.vouchers)
  const safeLocalVouchers = sanitizeVouchers(local.vouchers)

  // If this device is fresh/unedited (only initial sample data), adopt cloud cleanly
  if (!local.meta.hasUserEdited) {
    const adoptedSettings = hydrateSettings(remote.settings, clientId)
    return {
      vouchers: safeRemoteVouchers,
      settings: adoptedSettings,
      settingsUpdatedAt:
        remote.settingsUpdatedAt || remote.syncedAt || new Date().toISOString(),
      deletedVoucherIds: { ...(remote.deletedVoucherIds || {}) },
      pulledCount: safeRemoteVouchers.length,
      pushedCount: 0,
    }
  }

  // Merge deletion tombstones (keep latest deletedAt per ID)
  const mergedDeleted: Record<string, string> = {
    ...(remote.deletedVoucherIds || {}),
  }
  for (const [id, delIso] of Object.entries(local.meta.deletedVoucherIds)) {
    if (safeTimestamp(delIso) > safeTimestamp(mergedDeleted[id])) {
      mergedDeleted[id] = delIso
    }
  }

  const localMap = new Map<string, Voucher>()
  for (const v of safeLocalVouchers) localMap.set(v.id, v)

  const remoteMap = new Map<string, Voucher>()
  for (const v of safeRemoteVouchers) remoteMap.set(v.id, v)

  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()])
  const mergedVouchers: Voucher[] = []
  let pulledCount = 0
  let pushedCount = 0

  for (const id of allIds) {
    const lv = localMap.get(id)
    const rv = remoteMap.get(id)
    const delTs = safeTimestamp(mergedDeleted[id])

    const lTs = lv ? safeTimestamp(lv.updatedAt || lv.createdAt) : 0
    const rTs = rv ? safeTimestamp(rv.updatedAt || rv.createdAt) : 0

    // If deleted more recently than both versions, omit it
    if (delTs > 0 && delTs >= lTs && delTs >= rTs) {
      continue
    }

    if (lv && !rv) {
      mergedVouchers.push(lv)
      pushedCount += 1
    } else if (!lv && rv) {
      mergedVouchers.push(rv)
      pulledCount += 1
    } else if (lv && rv) {
      if (rTs > lTs) {
        mergedVouchers.push(preserveGoogleEventLinks(rv, lv))
        pulledCount += 1
      } else {
        mergedVouchers.push(preserveGoogleEventLinks(lv, rv))
        if (lTs > rTs) pushedCount += 1
      }
    }
  }

  mergedVouchers.sort(
    (a, b) =>
      b.issueDate.localeCompare(a.issueDate) ||
      safeTimestamp(b.updatedAt) - safeTimestamp(a.updatedAt)
  )

  const localSettingsTs = safeTimestamp(local.meta.settingsUpdatedAt)
  const remoteSettingsTs = safeTimestamp(
    remote.settingsUpdatedAt || remote.syncedAt
  )

  const useRemoteSettings = remoteSettingsTs > localSettingsTs
  const finalSettings = useRemoteSettings
    ? hydrateSettings(remote.settings, clientId)
    : hydrateSettings(local.settings, clientId)
  const finalSettingsUpdatedAt = useRemoteSettings
    ? remote.settingsUpdatedAt || remote.syncedAt
    : local.meta.settingsUpdatedAt

  return {
    vouchers: mergedVouchers,
    settings: finalSettings,
    settingsUpdatedAt: finalSettingsUpdatedAt,
    deletedVoucherIds: mergedDeleted,
    pulledCount,
    pushedCount,
  }
}

async function findDriveSyncFileId(token: string): Promise<string | null> {
  const query = encodeURIComponent(
    `name = '${DRIVE_SYNC_FILENAME}' and trashed = false`
  )
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime+desc&pageSize=1`

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}))
    const msg =
      (errJson as { error?: { message?: string } }).error?.message ||
      `HTTP ${res.status}`
    throw new Error(
      `Không thể truy cập Google Drive (${msg}). Hãy đảm bảo đã bật Google Drive API trong Google Cloud Console.`
    )
  }
  const data = (await res.json()) as { files?: Array<{ id?: string }> }
  return data.files?.[0]?.id || null
}

async function downloadDrivePayload(
  token: string,
  fileId: string
): Promise<CloudSyncPayload | null> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 404) return null
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}))
    const msg =
      (errJson as { error?: { message?: string } }).error?.message ||
      `HTTP ${res.status}`
    throw new Error(`Không thể tải dữ liệu từ Google Drive: ${msg}`)
  }
  const parsed = (await res.json()) as Partial<CloudSyncPayload>
  if (!parsed || typeof parsed !== 'object') return null
  return {
    app: 'KangPhotos',
    version: 2,
    syncedAt: parsed.syncedAt || new Date().toISOString(),
    settingsUpdatedAt: parsed.settingsUpdatedAt || parsed.syncedAt || '',
    settings: hydrateSettings(parsed.settings, ''),
    vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
    deletedVoucherIds:
      parsed.deletedVoucherIds && typeof parsed.deletedVoucherIds === 'object'
        ? parsed.deletedVoucherIds
        : {},
  }
}

async function uploadDrivePayload(
  token: string,
  payload: CloudSyncPayload,
  existingFileId: string | null
): Promise<string> {
  const boundary = `kp_drive_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const metadata = existingFileId
    ? { name: DRIVE_SYNC_FILENAME, mimeType: 'application/json' }
    : {
        name: DRIVE_SYNC_FILENAME,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
      }

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(payload),
    `--${boundary}--`,
  ].join('\r\n')

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,modifiedTime`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime'

  const res = await fetch(endpoint, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  })

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}))
    const msg =
      (errJson as { error?: { message?: string } }).error?.message ||
      `HTTP ${res.status}`
    throw new Error(`Không thể lưu dữ liệu lên Google Drive: ${msg}`)
  }

  const saved = (await res.json()) as { id?: string }
  return saved.id || existingFileId || ''
}

export async function syncWithGoogleDrive(params: {
  vouchers: Voucher[]
  settings: StudioSettings
  meta: LocalSyncMeta
  mode?: DriveSyncMode
  silentOnly?: boolean
}): Promise<DriveSyncResult> {
  const mode = params.mode || 'merge'
  const clientId = params.settings.googleCalendar.clientId.trim()
  if (!clientId) {
    throw new Error(
      'Chưa cấu hình Google OAuth Client ID trong Cài đặt Studio.'
    )
  }

  if (params.silentOnly && !isDriveSessionActive(clientId)) {
    throw new Error('Phiên Google Drive chưa kích hoạt.')
  }

  const token = await requestGoogleAccessToken(clientId, [DRIVE_APPDATA_SCOPE])
  let fileId = params.meta.driveFileId
  if (!fileId) {
    fileId = await findDriveSyncFileId(token)
  }

  let remotePayload: CloudSyncPayload | null = null
  if (fileId && mode !== 'push') {
    remotePayload = await downloadDrivePayload(token, fileId)
    if (!remotePayload) {
      // Cached fileId was stale — re-search once
      fileId = await findDriveSyncFileId(token)
      if (fileId) {
        remotePayload = await downloadDrivePayload(token, fileId)
      }
    }
  }

  const nowIso = new Date().toISOString()

  if (mode === 'pull') {
    if (!remotePayload) {
      throw new Error(
        'Chưa tìm thấy bản sao lưu KangPhotos nào trên Google Drive này.'
      )
    }
    const pulledSettings = hydrateSettings(remotePayload.settings, clientId)
    return {
      vouchers: remotePayload.vouchers,
      settings: pulledSettings,
      meta: {
        hasUserEdited: true,
        settingsUpdatedAt: remotePayload.settingsUpdatedAt || nowIso,
        deletedVoucherIds: { ...remotePayload.deletedVoucherIds },
        lastDriveSyncAt: nowIso,
        driveFileId: fileId,
      },
      mode: 'pull',
      hadRemoteFile: true,
      pulledCount: remotePayload.vouchers.length,
      pushedCount: 0,
    }
  }

  if (mode === 'push' || !remotePayload) {
    const payload: CloudSyncPayload = {
      app: 'KangPhotos',
      version: 2,
      syncedAt: nowIso,
      settingsUpdatedAt: params.meta.settingsUpdatedAt || nowIso,
      settings: params.settings,
      vouchers: params.vouchers,
      deletedVoucherIds: params.meta.deletedVoucherIds,
    }
    const savedId = await uploadDrivePayload(token, payload, fileId)
    return {
      vouchers: params.vouchers,
      settings: params.settings,
      meta: {
        ...params.meta,
        hasUserEdited: true,
        lastDriveSyncAt: nowIso,
        driveFileId: savedId,
      },
      mode,
      hadRemoteFile: Boolean(remotePayload),
      pulledCount: 0,
      pushedCount: params.vouchers.length,
    }
  }

  // Two-way smart merge
  const merged = mergeCloudPayloads(
    {
      vouchers: params.vouchers,
      settings: params.settings,
      meta: params.meta,
    },
    remotePayload
  )

  const mergedPayload: CloudSyncPayload = {
    app: 'KangPhotos',
    version: 2,
    syncedAt: nowIso,
    settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
    settings: merged.settings,
    vouchers: merged.vouchers,
    deletedVoucherIds: merged.deletedVoucherIds,
  }

  const savedId = await uploadDrivePayload(token, mergedPayload, fileId)

  return {
    vouchers: merged.vouchers,
    settings: merged.settings,
    meta: {
      hasUserEdited: true,
      settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
      deletedVoucherIds: merged.deletedVoucherIds,
      lastDriveSyncAt: nowIso,
      driveFileId: savedId,
    },
    mode: 'merge',
    hadRemoteFile: true,
    pulledCount: merged.pulledCount,
    pushedCount: merged.pushedCount,
  }
}
