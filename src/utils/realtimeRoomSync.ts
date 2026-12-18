import type {
  InternalCrewLog,
  LocalSyncMeta,
  StudioSettings,
  Voucher,
} from '../types/studio'
import {
  type CloudSyncPayload,
  type DriveSyncMode,
  type DriveSyncResult,
  mergeCloudPayloads,
} from './googleDriveSync'
import { sanitizeCrewLogs, sanitizeVouchers } from './storage'

export type RealtimeConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'error'

export interface RealtimeRoomPayload extends CloudSyncPayload {
  pushedBy?: string
}

export const FIREBASE_RULES_SNIPPET = `{
  "rules": {
    "kangphotos_rooms": {
      "$roomId": {
        ".read": "$roomId.length >= 6",
        ".write": "$roomId.length >= 6"
      }
    }
  }
}`

export function normalizeFirebaseDbUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  let normalized = trimmed
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`
  }
  normalized = normalized.replace(/\.json(\?.*)?$/i, '').replace(/\/+$/, '')
  return normalized
}

export function sanitizeRoomCode(rawCode: string): string {
  return rawCode
    .trim()
    .replace(/[.$#[\]/\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function generateRandomRoomCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const pick = (len: number) => {
    let out = ''
    for (let i = 0; i < len; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)]
    }
    return out
  }
  return `kang-${pick(4)}-${pick(4)}`
}

export function buildRealtimeRoomEndpoint(
  databaseUrl: string,
  roomCode: string
): string {
  const base = normalizeFirebaseDbUrl(databaseUrl)
  const roomKey = sanitizeRoomCode(roomCode)
  if (!base || roomKey.length < 6) return ''
  return `${base}/kangphotos_rooms/${encodeURIComponent(roomKey)}.json`
}

export function buildRealtimeMobileLink(settings: StudioSettings): string {
  const dbUrl = normalizeFirebaseDbUrl(settings.realtimeRoom.databaseUrl)
  const roomCode = sanitizeRoomCode(settings.realtimeRoom.roomCode)
  const clientId = settings.googleCalendar.clientId.trim()

  const baseUrl =
    typeof window !== 'undefined'
      ? (() => {
          const u = new URL(window.location.href)
          u.search = ''
          u.hash = ''
          return u
        })()
      : new URL('https://kangphotos.github.io/kangphotos/')

  if (dbUrl) baseUrl.searchParams.set('roomdb', dbUrl)
  if (roomCode) baseUrl.searchParams.set('room', roomCode)
  if (clientId) baseUrl.searchParams.set('gclient', clientId)
  return baseUrl.toString()
}

export function preserveLocalRoomCredentials(
  target: Partial<StudioSettings> | undefined,
  local: StudioSettings
): StudioSettings {
  const mergedBase: StudioSettings = {
    ...local,
    ...(target || {}),
    servicePresets:
      Array.isArray(target?.servicePresets) && target.servicePresets.length > 0
        ? target.servicePresets
        : local.servicePresets,
    quickDetailSnippets:
      Array.isArray(target?.quickDetailSnippets) &&
      target.quickDetailSnippets.length > 0
        ? target.quickDetailSnippets
        : local.quickDetailSnippets,
    teamMembers: Array.isArray(target?.teamMembers)
      ? target.teamMembers
      : local.teamMembers,
    realtimeRoom: {
      ...local.realtimeRoom,
      ...(target?.realtimeRoom || {}),
      databaseUrl:
        local.realtimeRoom.databaseUrl.trim() ||
        (target?.realtimeRoom?.databaseUrl || '').trim(),
      roomCode:
        local.realtimeRoom.roomCode.trim() ||
        (target?.realtimeRoom?.roomCode || '').trim(),
      autoSync: local.realtimeRoom.autoSync,
    },
    googleCalendar: {
      ...local.googleCalendar,
      ...(target?.googleCalendar || {}),
      clientId:
        local.googleCalendar.clientId.trim() ||
        (target?.googleCalendar?.clientId || '').trim(),
    },
  }
  return mergedBase
}

function mapFirebaseHttpError(status: number): string {
  if (status === 401 || status === 403) {
    return 'Firebase từ chối quyền truy cập (HTTP 401/403). Hãy mở mục Rules trong Firebase Realtime Database và dán đoạn Rules trong hướng dẫn.'
  }
  if (status === 404) {
    return 'Không tìm thấy Firebase Database URL (HTTP 404). Hãy kiểm tra lại đường dẫn .firebasedatabase.app.'
  }
  return `Lỗi kết nối Realtime Cloud (HTTP ${status}).`
}

export async function syncWithRealtimeRoom(params: {
  vouchers: Voucher[]
  crewLogs?: InternalCrewLog[]
  settings: StudioSettings
  meta: LocalSyncMeta
  mode?: DriveSyncMode
  clientInstanceId: string
}): Promise<DriveSyncResult & { syncedAt: string }> {
  const mode = params.mode || 'merge'
  const localCrewLogs = params.crewLogs ?? []
  const dbUrl = normalizeFirebaseDbUrl(params.settings.realtimeRoom.databaseUrl)
  const roomKey = sanitizeRoomCode(params.settings.realtimeRoom.roomCode)

  if (!dbUrl) {
    throw new Error(
      'Chưa nhập Firebase Realtime Database URL trong Cài đặt Studio.'
    )
  }
  if (roomKey.length < 6) {
    throw new Error('Mã phòng Studio cần ít nhất 6 ký tự (chữ, số hoặc dấu -).')
  }

  const endpoint = buildRealtimeRoomEndpoint(dbUrl, roomKey)
  let remotePayload: RealtimeRoomPayload | null = null

  if (mode !== 'push') {
    const getRes = await fetch(endpoint, { method: 'GET' })
    if (!getRes.ok) {
      throw new Error(mapFirebaseHttpError(getRes.status))
    }
    const raw = (await getRes.json()) as RealtimeRoomPayload | null
    if (
      raw &&
      typeof raw === 'object' &&
      (raw.app === 'KangPhotos' ||
        raw.vouchers !== undefined ||
        raw.settings !== undefined)
    ) {
      remotePayload = {
        ...raw,
        vouchers: sanitizeVouchers(raw.vouchers),
        crewLogs: sanitizeCrewLogs(raw.crewLogs),
        deletedVoucherIds:
          raw.deletedVoucherIds && typeof raw.deletedVoucherIds === 'object'
            ? raw.deletedVoucherIds
            : {},
        deletedCrewLogIds:
          raw.deletedCrewLogIds && typeof raw.deletedCrewLogIds === 'object'
            ? raw.deletedCrewLogIds
            : {},
      }
    }
  }

  const nowIso = new Date().toISOString()

  if (mode === 'pull') {
    if (!remotePayload) {
      throw new Error(
        `Phòng "${roomKey}" chưa có dữ liệu trên Cloud. Hãy bấm "Đẩy máy này lên phòng" từ PC trước.`
      )
    }
    const pulledSettings = preserveLocalRoomCredentials(
      remotePayload.settings,
      params.settings
    )
    const safePulledVouchers = sanitizeVouchers(remotePayload.vouchers)
    const safePulledCrewLogs = sanitizeCrewLogs(remotePayload.crewLogs)
    return {
      vouchers: safePulledVouchers,
      crewLogs: safePulledCrewLogs,
      settings: pulledSettings,
      meta: {
        ...params.meta,
        hasUserEdited: true,
        settingsUpdatedAt: remotePayload.settingsUpdatedAt || nowIso,
        deletedVoucherIds: { ...(remotePayload.deletedVoucherIds || {}) },
        deletedCrewLogIds: { ...(remotePayload.deletedCrewLogIds || {}) },
        lastDriveSyncAt: nowIso,
      },
      mode: 'pull',
      hadRemoteFile: true,
      pulledCount: safePulledVouchers.length + safePulledCrewLogs.length,
      pushedCount: 0,
      syncedAt: remotePayload.syncedAt || nowIso,
    }
  }

  if (mode === 'push' || !remotePayload) {
    const payload: RealtimeRoomPayload = {
      app: 'KangPhotos',
      version: 2,
      syncedAt: nowIso,
      pushedBy: params.clientInstanceId,
      settingsUpdatedAt: params.meta.settingsUpdatedAt || nowIso,
      settings: params.settings,
      vouchers: params.vouchers,
      deletedVoucherIds: params.meta.deletedVoucherIds,
      crewLogs: localCrewLogs,
      deletedCrewLogIds: params.meta.deletedCrewLogIds || {},
    }
    const putRes = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!putRes.ok) {
      throw new Error(mapFirebaseHttpError(putRes.status))
    }
    return {
      vouchers: params.vouchers,
      crewLogs: localCrewLogs,
      settings: params.settings,
      meta: {
        ...params.meta,
        hasUserEdited: true,
        lastDriveSyncAt: nowIso,
      },
      mode,
      hadRemoteFile: Boolean(remotePayload),
      pulledCount: 0,
      pushedCount: params.vouchers.length + localCrewLogs.length,
      syncedAt: nowIso,
    }
  }

  // Deterministic 2-way merge
  const merged = mergeCloudPayloads(
    {
      vouchers: params.vouchers,
      crewLogs: localCrewLogs,
      settings: params.settings,
      meta: params.meta,
    },
    remotePayload
  )

  const finalSettings = preserveLocalRoomCredentials(
    merged.settings,
    params.settings
  )

  const localSettingsTime = new Date(
    params.meta.settingsUpdatedAt || 0
  ).getTime()
  const remoteSettingsTime = new Date(
    remotePayload.settingsUpdatedAt || 0
  ).getTime()
  const localDeletedKeys = Object.keys(params.meta.deletedVoucherIds || {})
  const remoteDeletedMap = remotePayload.deletedVoucherIds || {}
  const hasNewLocalDeletion = localDeletedKeys.some(
    (id) => !remoteDeletedMap[id]
  )
  const localDeletedCrewKeys = Object.keys(params.meta.deletedCrewLogIds || {})
  const remoteDeletedCrewMap = remotePayload.deletedCrewLogIds || {}
  const hasNewLocalCrewDeletion = localDeletedCrewKeys.some(
    (id) => !remoteDeletedCrewMap[id]
  )
  const needsRemoteWrite =
    merged.pushedCount > 0 ||
    hasNewLocalDeletion ||
    hasNewLocalCrewDeletion ||
    (params.meta.hasUserEdited && localSettingsTime > remoteSettingsTime)

  if (needsRemoteWrite) {
    const mergedPayload: RealtimeRoomPayload = {
      app: 'KangPhotos',
      version: 2,
      syncedAt: nowIso,
      pushedBy: params.clientInstanceId,
      settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
      settings: finalSettings,
      vouchers: merged.vouchers,
      deletedVoucherIds: merged.deletedVoucherIds,
      crewLogs: merged.crewLogs,
      deletedCrewLogIds: merged.deletedCrewLogIds,
    }

    const putRes = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mergedPayload),
    })
    if (!putRes.ok) {
      throw new Error(mapFirebaseHttpError(putRes.status))
    }
  }

  return {
    vouchers: merged.vouchers,
    crewLogs: merged.crewLogs,
    settings: finalSettings,
    meta: {
      ...params.meta,
      hasUserEdited: true,
      settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
      deletedVoucherIds: merged.deletedVoucherIds,
      deletedCrewLogIds: merged.deletedCrewLogIds,
      lastDriveSyncAt: nowIso,
    },
    mode: 'merge',
    hadRemoteFile: true,
    pulledCount: merged.pulledCount,
    pushedCount: needsRemoteWrite ? merged.pushedCount : 0,
    syncedAt: needsRemoteWrite ? nowIso : remotePayload.syncedAt || nowIso,
  }
}

/**
 * Subscribe to live Firebase Realtime Database updates via standard EventSource (SSE).
 * Zero SDK overhead and instant cross-device push whenever any device saves changes.
 */
export function subscribeRealtimeRoom(params: {
  databaseUrl: string
  roomCode: string
  onRemotePayload: (payload: RealtimeRoomPayload | null) => void
  onStatusChange: (status: RealtimeConnectionStatus) => void
}): () => void {
  const endpoint = buildRealtimeRoomEndpoint(params.databaseUrl, params.roomCode)
  if (!endpoint || typeof window === 'undefined' || !('EventSource' in window)) {
    return () => {}
  }

  const es = new EventSource(endpoint)

  es.onopen = () => {
    params.onStatusChange('connected')
  }

  const handlePut = (event: MessageEvent) => {
    params.onStatusChange('connected')
    try {
      const parsed = JSON.parse(String(event.data || '{}')) as {
        path?: string
        data?: RealtimeRoomPayload | null
      }
      if (parsed.path === '/') {
        params.onRemotePayload(
          parsed.data && typeof parsed.data === 'object' ? parsed.data : null
        )
      }
    } catch {
      // Ignore keep-alive or non-JSON frames
    }
  }

  es.addEventListener('put', handlePut as EventListener)
  es.addEventListener('cancel', () => {
    params.onStatusChange('error')
  })
  es.addEventListener('auth_revoked', () => {
    params.onStatusChange('error')
  })
  es.onerror = () => {
    params.onStatusChange('error')
  }

  return () => {
    es.removeEventListener('put', handlePut as EventListener)
    es.close()
  }
}
