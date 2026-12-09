import type { LocalSyncMeta, StudioSettings, Voucher } from '../types/studio'
import {
  type CloudSyncPayload,
  type DriveSyncMode,
  type DriveSyncResult,
  mergeCloudPayloads,
} from './googleDriveSync'

export function generateAppsScriptCode(pin: string): string {
  const safePin = (pin.trim() || 'kangphotos2026').replace(/['\\]/g, '')
  return `// KangPhotos Cloud Sync — Google Apps Script (Không cần đăng nhập mail trên app)
// Dán vào script.google.com -> Deploy -> New deployment -> Web app
// Execute as: Me | Who has access: Anyone

const STUDIO_PIN = '${safePin}';
const FILE_NAME = 'kangphotos-cloud-sync.json';

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateFile() {
  const files = DriveApp.getFilesByName(FILE_NAME);
  if (files.hasNext()) return files.next();
  return DriveApp.createFile(FILE_NAME, '', MimeType.PLAIN_TEXT);
}

function doGet() {
  return jsonOut({ ok: true, service: 'KangPhotos Cloud Sync Ready' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const req = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (!req.pin || String(req.pin) !== STUDIO_PIN) {
      return jsonOut({ ok: false, error: 'Sai mã PIN đồng bộ.' });
    }
    const file = getOrCreateFile();
    if (req.action === 'pull') {
      const text = file.getBlob().getDataAsString('UTF-8');
      return jsonOut({ ok: true, data: text ? JSON.parse(text) : null });
    }
    if (req.action === 'push') {
      file.setContent(JSON.stringify(req.payload || {}));
      return jsonOut({ ok: true, syncedAt: new Date().toISOString() });
    }
    return jsonOut({ ok: false, error: 'Hành động không hợp lệ.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}`
}

export function buildNoLoginMobileLink(settings: StudioSettings): string {
  const webhookUrl = settings.cloudWebhook.webhookUrl.trim()
  const pin = settings.cloudWebhook.pin.trim()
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

  if (webhookUrl) baseUrl.searchParams.set('syncurl', webhookUrl)
  if (pin) baseUrl.searchParams.set('syncpin', pin)
  if (clientId) baseUrl.searchParams.set('gclient', clientId)
  return baseUrl.toString()
}

interface WebhookApiResponse {
  ok: boolean
  data?: CloudSyncPayload | null
  syncedAt?: string
  error?: string
}

async function callWebhook(
  webhookUrl: string,
  body: Record<string, unknown>
): Promise<WebhookApiResponse> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    // Use text/plain to keep this a CORS simple request (no OPTIONS preflight on Apps Script)
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    throw new Error(`Lỗi kết nối Apps Script (HTTP ${res.status}).`)
  }

  let parsed: WebhookApiResponse
  try {
    parsed = (await res.json()) as WebhookApiResponse
  } catch {
    throw new Error(
      'Link Apps Script trả về không phải JSON. Hãy kiểm tra quyền Web App đã chọn "Anyone (Bất kỳ ai)" chưa.'
    )
  }

  if (!parsed.ok) {
    throw new Error(parsed.error || 'Đồng bộ Apps Script thất bại.')
  }
  return parsed
}

function preserveLocalSyncSecrets(
  target: StudioSettings,
  local: StudioSettings
): StudioSettings {
  return {
    ...target,
    cloudWebhook: {
      ...target.cloudWebhook,
      webhookUrl:
        local.cloudWebhook.webhookUrl.trim() ||
        target.cloudWebhook.webhookUrl.trim(),
      pin: local.cloudWebhook.pin.trim() || target.cloudWebhook.pin.trim(),
      autoSync: local.cloudWebhook.autoSync,
    },
    googleCalendar: {
      ...target.googleCalendar,
      clientId:
        local.googleCalendar.clientId.trim() ||
        target.googleCalendar.clientId.trim(),
    },
  }
}

export async function syncWithCloudWebhook(params: {
  vouchers: Voucher[]
  settings: StudioSettings
  meta: LocalSyncMeta
  mode?: DriveSyncMode
}): Promise<DriveSyncResult> {
  const mode = params.mode || 'merge'
  const webhookUrl = params.settings.cloudWebhook.webhookUrl.trim()
  const pin = params.settings.cloudWebhook.pin.trim()

  if (!webhookUrl) {
    throw new Error(
      'Chưa nhập Link Web App Google Apps Script trong Cài đặt Studio.'
    )
  }
  if (!pin) {
    throw new Error('Vui lòng nhập Mã PIN bảo mật đồng bộ.')
  }

  let remotePayload: CloudSyncPayload | null = null
  if (mode !== 'push') {
    const pullRes = await callWebhook(webhookUrl, {
      action: 'pull',
      pin,
    })
    if (pullRes.data && typeof pullRes.data === 'object') {
      remotePayload = pullRes.data
    }
  }

  const nowIso = new Date().toISOString()

  if (mode === 'pull') {
    if (!remotePayload) {
      throw new Error(
        'Chưa có dữ liệu KangPhotos nào trên Google Drive (Apps Script). Hãy bấm "Đẩy lên đám mây" từ PC trước.'
      )
    }
    const pulledSettings = preserveLocalSyncSecrets(
      remotePayload.settings,
      params.settings
    )
    return {
      vouchers: Array.isArray(remotePayload.vouchers)
        ? remotePayload.vouchers
        : [],
      settings: pulledSettings,
      meta: {
        ...params.meta,
        hasUserEdited: true,
        settingsUpdatedAt: remotePayload.settingsUpdatedAt || nowIso,
        deletedVoucherIds: { ...(remotePayload.deletedVoucherIds || {}) },
        lastDriveSyncAt: nowIso,
      },
      mode: 'pull',
      hadRemoteFile: true,
      pulledCount: Array.isArray(remotePayload.vouchers)
        ? remotePayload.vouchers.length
        : 0,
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
    await callWebhook(webhookUrl, { action: 'push', pin, payload })
    return {
      vouchers: params.vouchers,
      settings: params.settings,
      meta: {
        ...params.meta,
        hasUserEdited: true,
        lastDriveSyncAt: nowIso,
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

  const finalSettings = preserveLocalSyncSecrets(
    merged.settings,
    params.settings
  )

  const mergedPayload: CloudSyncPayload = {
    app: 'KangPhotos',
    version: 2,
    syncedAt: nowIso,
    settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
    settings: finalSettings,
    vouchers: merged.vouchers,
    deletedVoucherIds: merged.deletedVoucherIds,
  }

  await callWebhook(webhookUrl, {
    action: 'push',
    pin,
    payload: mergedPayload,
  })

  return {
    vouchers: merged.vouchers,
    settings: finalSettings,
    meta: {
      ...params.meta,
      hasUserEdited: true,
      settingsUpdatedAt: merged.settingsUpdatedAt || nowIso,
      deletedVoucherIds: merged.deletedVoucherIds,
      lastDriveSyncAt: nowIso,
    },
    mode: 'merge',
    hadRemoteFile: true,
    pulledCount: merged.pulledCount,
    pushedCount: merged.pushedCount,
  }
}
