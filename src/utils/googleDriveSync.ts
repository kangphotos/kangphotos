import type {
  InternalCrewLog,
  LocalSyncMeta,
  StudioSettings,
  Voucher,
} from '../types/studio'
import {
  DRIVE_APPDATA_SCOPE,
  hasActiveGoogleSession,
  requestGoogleAccessToken,
} from './googleCalendar'
import {
  DEFAULT_STUDIO_SETTINGS,
  sanitizeCrewLogs,
  sanitizeVouchers,
} from './storage'

const DRIVE_SYNC_FILENAME = 'kangphotos-studio-sync.json'

export interface CloudSyncPayload {
  app: 'KangPhotos'
  version: 2
  syncedAt: string
  settingsUpdatedAt: string
  settings: StudioSettings
  vouchers: Voucher[]
  deletedVoucherIds: Record<string, string>
  crewLogs?: InternalCrewLog[]
  deletedCrewLogIds?: Record<string, string>
}

export type DriveSyncMode = 'merge' | 'pull' | 'push'

export interface DriveSyncResult {
  vouchers: Voucher[]
  crewLogs: InternalCrewLog[]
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
 * Deterministic two-way merge between local device and cloud payload.
 * Respects per-item updatedAt timestamps and deletion tombstones for both vouchers and internal crew logs.
 */
export function mergeCloudPayloads(
  local: {
    vouchers: Voucher[]
    crewLogs?: InternalCrewLog[]
    settings: StudioSettings
    meta: LocalSyncMeta
  },
  remote: CloudSyncPayload
): {
  vouchers: Voucher[]
  crewLogs: InternalCrewLog[]
  settings: StudioSettings
  settingsUpdatedAt: string
  deletedVoucherIds: Record<string, string>
  deletedCrewLogIds: Record<string, string>
  pulledCount: number
  pushedCount: number
} {
  const clientId =
    local.settings.googleCalendar.clientId.trim() ||
    remote.settings?.googleCalendar?.clientId?.trim() ||
    ''

  const safeRemoteVouchers = sanitizeVouchers(remote.vouchers)
  const safeLocalVouchers = sanitizeVouchers(local.vouchers)
  const safeRemoteCrewLogs = sanitizeCrewLogs(remote.crewLogs)
  const safeLocalCrewLogs = sanitizeCrewLogs(local.crewLogs ?? [])

  // If this device is fresh/unedited (only initial sample data), adopt cloud cleanly
  if (!local.meta.hasUserEdited) {
    const adoptedSettings = hydrateSettings(remote.settings, clientId)
    return {
      vouchers: safeRemoteVouchers,
      crewLogs: safeRemoteCrewLogs,
      settings: adoptedSettings,
      settingsUpdatedAt:
        remote.settingsUpdatedAt || remote.syncedAt || new Date().toISOString(),
      deletedVoucherIds: { ...(remote.deletedVoucherIds || {}) },
      deletedCrewLogIds: { ...(remote.deletedCrewLogIds || {}) },
      pulledCount: safeRemoteVouchers.length + safeRemoteCrewLogs.length,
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

  const mergedDeletedCrew: Record<string, string> = {
    ...(remote.deletedCrewLogIds || {}),
  }
  for (const [id, delIso] of Object.entries(
    local.meta.deletedCrewLogIds || {}
  )) {
    if (safeTimestamp(delIso) > safeTimestamp(mergedDeletedCrew[id])) {
      mergedDeletedCrew[id] = delIso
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

  // Merge standalone internal crew logs
  const localCrewMap = new Map<string, InternalCrewLog>()
  for (const item of safeLocalCrewLogs) localCrewMap.set(item.id, item)

  const remoteCrewMap = new Map<string, InternalCrewLog>()
  for (const item of safeRemoteCrewLogs) remoteCrewMap.set(item.id, item)

  const allCrewIds = new Set<string>([
    ...localCrewMap.keys(),
    ...remoteCrewMap.keys(),
  ])
  const mergedCrewLogs: InternalCrewLog[] = []

  for (const id of allCrewIds) {
    const lc = localCrewMap.get(id)
    const rc = remoteCrewMap.get(id)
    const delTs = safeTimestamp(mergedDeletedCrew[id])

    const lTs = lc ? safeTimestamp(lc.updatedAt || lc.createdAt) : 0
    const rTs = rc ? safeTimestamp(rc.updatedAt || rc.createdAt) : 0

    if (delTs > 0 && delTs >= lTs && delTs >= rTs) {
      continue
    }

    if (lc && !rc) {
      mergedCrewLogs.push(lc)
      pushedCount += 1
    } else if (!lc && rc) {
      mergedCrewLogs.push(rc)
      pulledCount += 1
    } else if (lc && rc) {
      if (rTs > lTs) {
        mergedCrewLogs.push(rc)
        pulledCount += 1
      } else {
        mergedCrewLogs.push(lc)
        if (lTs > rTs) pushedCount += 1
      }
    }
  }

  mergedCrewLogs.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (a.startTime || '').localeCompare(b.startTime || '') ||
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
    crewLogs: mergedCrewLogs,
    settings: finalSettings,
    settingsUpdatedAt: finalSettingsUpdatedAt,
    deletedVoucherIds: mergedDeleted,
    deletedCrewLogIds: mergedDeletedCrew,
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
    vouchers: sanitizeVouchers(parsed.vouchers),
    crewLogs: sanitizeCrewLogs(parsed.crewLogs),
    deletedVoucherIds:
      parsed.deletedVoucherIds && typeof parsed.deletedVoucherIds === 'object'
        ? parsed.deletedVoucherIds
        : {},
    deletedCrewLogIds:
      parsed.deletedCrewLogIds && typeof parsed.deletedCrewLogIds === 'object'
        ? parsed.deletedCrewLogIds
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
  crewLogs?: InternalCrewLog[]
  settings: StudioSettings
  meta: LocalSyncMeta
  mode?: DriveSyncMode
  silentOnly?: boolean
}): Promise<DriveSyncResult> {
  const mode = params.mode || 'merge'
  const localCrewLogs = params.crewLogs ?? []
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
    const pulledCrewLogs = sanitizeCrewLogs(remotePayload.crewLogs)
    return {
      vouchers: remotePayload.vouchers,
      crewLogs: pulledCrewLogs,
      settings: pulledSettings,
      meta: {
        hasUserEdited: true,
        settingsUpdatedAt: remotePayload.settingsUpdatedAt || nowIso,
        deletedVoucherIds: { ...remotePayload.deletedVoucherIds },
        deletedCrewLogIds: { ...(remotePayload.deletedCrewLogIds || {}) },
        lastDriveSyncAt: nowIso,
        driveFileId: fileId,
      },
      mode: 'pull',
      hadRemoteFile: true,
      pulledCount: remotePayload.vouchers.length + pulledCrewLogs.length,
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
      crewLogs: localCrewLogs,
      deletedCrewLogIds: params.meta.deletedCrewLogIds || {},
    }
    const savedId = await uploadDrivePayload(token, payload, fileId)
    return {
      vouchers: params.vouchers,
      crewLogs: localCrewLogs,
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
      pushedCount: params.vouchers.length + localCrewLogs.length,
    }
  }

  // Two-way smart merge
  const merged = mergeCloudPayloads(
    {
      vouchers: params.vouchers,
      crewLogs: localCrewLogs,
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
    crewLogs: merged.crewLogs,
    deletedCrewLogIds: merged.deletedCrewLogIds,
  }

  const savedId = await uploadDrivePayload(token, mergedPayload, fileId)

  return {
    vouchers: merged.vouchers,
    crewLogs: merged.crewLogs,
    settings: merged.settings,
    meta: {
      hasUserEdited: true,
      settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
      deletedVoucherIds: merged.deletedVoucherIds,
      deletedCrewLogIds: merged.deletedCrewLogIds,
      lastDriveSyncAt: nowIso,
      driveFileId: savedId,
    },
    mode: 'merge',
    hadRemoteFile: true,
    pulledCount: merged.pulledCount,
    pushedCount: merged.pushedCount,
  }
}
