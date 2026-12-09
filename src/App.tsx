import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  Cloud,
  CloudCheck,
  FileSpreadsheet,
  Home,
  PenSquare,
  RefreshCw,
  Settings,
  Wallet,
  WifiOff,
} from 'lucide-react'
import { CalendarSyncModal } from './components/CalendarSyncModal'
import { HomeDashboard } from './components/HomeDashboard'
import { PayrollProfitView } from './components/PayrollProfitView'
import { PwaInstallModal } from './components/PwaInstallModal'
import { ShootCalendar } from './components/ShootCalendar'
import { SmartImportModal } from './components/SmartImportModal'
import { StudioLogo } from './components/StudioLogo'
import { StudioSettingsView } from './components/StudioSettingsView'
import { ToastContainer, type ToastMessage } from './components/Toast'
import { VoucherEditor } from './components/VoucherEditor'
import { VoucherList } from './components/VoucherList'
import { VoucherPreview } from './components/VoucherPreview'
import type {
  AppTab,
  LocalSyncMeta,
  ShootSession,
  StudioSettings,
  Voucher,
  VoucherStatus,
} from './types/studio'
import { exportVoucherToPng, triggerPrintPdf } from './utils/export'
import { generateId, generateVoucherCode, getTodayISO } from './utils/format'
import {
  type DriveSyncMode,
  isDriveSessionActive,
  mergeCloudPayloads,
  syncWithGoogleDrive,
} from './utils/googleDriveSync'
import {
  type BeforeInstallPromptEvent,
  isRunningStandalone,
  registerPwaServiceWorker,
} from './utils/pwa'
import {
  preserveLocalRoomCredentials,
  type RealtimeConnectionStatus,
  type RealtimeRoomPayload,
  sanitizeRoomCode,
  subscribeRealtimeRoom,
  syncWithRealtimeRoom,
} from './utils/realtimeRoomSync'
import {
  applyDraftToVoucher,
  type ParsedVoucherDraft,
} from './utils/smartImport'
import {
  createBlankVoucher,
  DEFAULT_STUDIO_SETTINGS,
  loadStudioSettings,
  loadSyncMeta,
  loadVouchers,
  saveStudioSettings,
  saveSyncMeta,
  saveVouchers,
} from './utils/storage'

const NAV_TABS: Array<{
  id: AppTab
  label: string
  icon: typeof PenSquare
}> = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'editor', label: 'Tạo phiếu', icon: PenSquare },
  { id: 'vouchers', label: 'Danh sách', icon: FileSpreadsheet },
  { id: 'schedule', label: 'Lịch chụp', icon: CalendarDays },
  { id: 'payroll', label: 'Chấm công', icon: Wallet },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
]

function formatShortTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

interface IncomingSyncParams {
  roomDb: string
  roomCode: string
  clientId: string
}

function readIncomingSyncParams(): IncomingSyncParams {
  if (typeof window === 'undefined') {
    return { roomDb: '', roomCode: '', clientId: '' }
  }
  const params = new URLSearchParams(window.location.search)
  return {
    roomDb: params.get('roomdb')?.trim() || '',
    roomCode: params.get('room')?.trim() || '',
    clientId: params.get('gclient')?.trim() || '',
  }
}

export function App() {
  const [incomingSync] = useState<IncomingSyncParams>(() =>
    readIncomingSyncParams()
  )
  const [settings, setSettings] = useState<StudioSettings>(() => {
    const loaded = loadStudioSettings()
    const fromUrl = readIncomingSyncParams()
    if (!fromUrl.roomDb && !fromUrl.roomCode && !fromUrl.clientId) return loaded
    return {
      ...loaded,
      realtimeRoom: {
        ...loaded.realtimeRoom,
        databaseUrl: fromUrl.roomDb || loaded.realtimeRoom.databaseUrl,
        roomCode: fromUrl.roomCode || loaded.realtimeRoom.roomCode,
        autoSync: fromUrl.roomDb ? true : loaded.realtimeRoom.autoSync,
      },
      googleCalendar: {
        ...loaded.googleCalendar,
        clientId: fromUrl.clientId || loaded.googleCalendar.clientId,
      },
    }
  })
  const [vouchers, setVouchers] = useState<Voucher[]>(() =>
    loadVouchers(loadStudioSettings())
  )
  const [syncMeta, setSyncMeta] = useState<LocalSyncMeta>(() => loadSyncMeta())
  const [activeTab, setActiveTab] = useState<AppTab>('home')
  const [activeVoucher, setActiveVoucher] = useState<Voucher>(() => {
    const initialSettings = loadStudioSettings()
    const initialVouchers = loadVouchers(initialSettings)
    if (initialVouchers.length > 0) {
      return initialVouchers[0]
    }
    const code = generateVoucherCode(initialSettings.codePrefix, [])
    return createBlankVoucher(initialSettings, code)
  })
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [isDriveSyncing, setIsDriveSyncing] = useState(false)
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>('idle')
  const [exportVoucherTarget, setExportVoucherTarget] = useState<Voucher | null>(
    null
  )
  const [calendarModalTargetId, setCalendarModalTargetId] = useState<
    string | null
  >(null)
  const [smartImportOpen, setSmartImportOpen] = useState(false)
  const [pwaModalOpen, setPwaModalOpen] = useState(false)
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    isRunningStandalone()
  )
  const [isOfflineReady, setIsOfflineReady] = useState(false)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const hiddenExportRef = useRef<HTMLDivElement | null>(null)
  const autoSyncRevisionRef = useRef(0)
  const driveSyncingRef = useRef(false)
  const clientInstanceIdRef = useRef<string>(generateId())
  const lastPushedSyncedAtRef = useRef<string | null>(null)

  const addToast = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = generateId()
      setToasts((prev) => [...prev, { id, type, text }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 4400)
    },
    []
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Register offline Service Worker & listen to PWA install / network events
  useEffect(() => {
    let active = true
    void registerPwaServiceWorker().then((ok) => {
      if (active && ok) setIsOfflineReady(true)
    })

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent)
    }
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null)
      setIsStandalone(true)
      setPwaModalOpen(false)
      addToast('Đã cài App KangPhotos lên màn hình chính thành công!')
    }
    const onOnline = () => {
      setIsOnline(true)
      addToast('Đã kết nối mạng trở lại!', 'info')
    }
    const onOffline = () => {
      setIsOnline(false)
      addToast(
        'Đang ở chế độ ngoại tuyến — Bạn vẫn xem lịch, tạo phiếu & xuất PNG bình thường.',
        'info'
      )
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onAppInstalled)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    return () => {
      active = false
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onAppInstalled)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [addToast])

  const handleTriggerNativeInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return
    try {
      await deferredInstallPrompt.prompt()
      const choice = await deferredInstallPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null)
        setPwaModalOpen(false)
      }
    } catch {
      // Ignore user cancellation
    }
  }, [deferredInstallPrompt])

  useEffect(() => {
    saveVouchers(vouchers)
  }, [vouchers])

  useEffect(() => {
    saveStudioSettings(settings)
  }, [settings])

  useEffect(() => {
    saveSyncMeta(syncMeta)
  }, [syncMeta])

  const markLocalDirty = useCallback(() => {
    autoSyncRevisionRef.current += 1
  }, [])

  const isExistingActive = vouchers.some((v) => v.id === activeVoucher.id)

  const latestStateRef = useRef({ vouchers, settings, syncMeta })
  useEffect(() => {
    latestStateRef.current = { vouchers, settings, syncMeta }
  }, [vouchers, settings, syncMeta])

  const handleDriveSync = useCallback(
    async (
      mode: DriveSyncMode = 'merge',
      settingsOverride?: StudioSettings,
      silent = false,
      provider: 'auto' | 'room' | 'drive' = 'auto'
    ) => {
      if (driveSyncingRef.current) return
      const effectiveSettings = settingsOverride ?? settings
      const dbUrl = effectiveSettings.realtimeRoom.databaseUrl.trim()
      const roomCode = sanitizeRoomCode(effectiveSettings.realtimeRoom.roomCode)
      const hasRoom = Boolean(dbUrl && roomCode.length >= 6)
      const clientId = effectiveSettings.googleCalendar.clientId.trim()

      const useRoom = provider === 'room' || (provider === 'auto' && hasRoom)

      if (useRoom && !hasRoom) {
        if (!silent) {
          setActiveTab('settings')
          addToast(
            'Nhập Firebase Realtime Database URL và Mã phòng (tối thiểu 6 ký tự) trong Cài đặt Studio để đồng bộ không cần đăng nhập.',
            'info'
          )
        }
        return
      }

      if (!useRoom && !clientId) {
        if (!silent) {
          setActiveTab('settings')
          addToast(
            'Thiết lập Mã phòng Realtime Cloud (không cần đăng nhập) hoặc Google Drive trong Cài đặt Studio để đồng bộ PC ↔ Điện thoại.',
            'info'
          )
        }
        return
      }

      driveSyncingRef.current = true
      setIsDriveSyncing(true)
      try {
        if (useRoom) {
          const result = await syncWithRealtimeRoom({
            vouchers,
            settings: effectiveSettings,
            meta: syncMeta,
            mode,
            clientInstanceId: clientInstanceIdRef.current,
          })
          lastPushedSyncedAtRef.current = result.syncedAt
          setRealtimeStatus('connected')
          setVouchers(result.vouchers)
          setSettings(result.settings)
          setSyncMeta(result.meta)

          setActiveVoucher((curr) => {
            const updated = result.vouchers.find((v) => v.id === curr.id)
            if (updated) return updated
            if (mode === 'pull' && result.vouchers.length > 0) {
              return result.vouchers[0]
            }
            if (!syncMeta.hasUserEdited && result.vouchers.length > 0) {
              return result.vouchers[0]
            }
            return curr
          })

          if (!silent) {
            if (mode === 'pull') {
              addToast(
                `Đã tải ${result.vouchers.length} phiếu & cài đặt từ phòng Realtime Cloud!`
              )
            } else if (mode === 'push') {
              addToast(
                `Đã đẩy ${result.vouchers.length} phiếu & cài đặt lên phòng Realtime Cloud!`
              )
            } else {
              const summary = result.hadRemoteFile
                ? `Đồng bộ Realtime Cloud thành công (nhận ${result.pulledCount}, gửi ${result.pushedCount} thay đổi)!`
                : `Đã tạo phòng đồng bộ Realtime đầu tiên (${result.vouchers.length} phiếu)!`
              addToast(summary)
            }
          }
        } else {
          const result = await syncWithGoogleDrive({
            vouchers,
            settings: effectiveSettings,
            meta: syncMeta,
            mode,
            silentOnly: silent,
          })

          setVouchers(result.vouchers)
          setSettings(result.settings)
          setSyncMeta(result.meta)

          setActiveVoucher((curr) => {
            const updated = result.vouchers.find((v) => v.id === curr.id)
            if (updated) return updated
            if (mode === 'pull' && result.vouchers.length > 0) {
              return result.vouchers[0]
            }
            if (!syncMeta.hasUserEdited && result.vouchers.length > 0) {
              return result.vouchers[0]
            }
            return curr
          })

          if (!silent) {
            if (mode === 'pull') {
              addToast(
                `Đã tải ${result.vouchers.length} phiếu & cài đặt từ Google Drive!`
              )
            } else if (mode === 'push') {
              addToast(
                `Đã đẩy ${result.vouchers.length} phiếu & cài đặt lên Google Drive!`
              )
            } else {
              const summary = result.hadRemoteFile
                ? `Đồng bộ Google Drive thành công (nhận ${result.pulledCount}, gửi ${result.pushedCount} thay đổi)!`
                : `Đã tạo bản đồng bộ đầu tiên (${result.vouchers.length} phiếu) trên Google Drive!`
              addToast(summary)
            }
          }
        }
      } catch (err) {
        if (useRoom) setRealtimeStatus('error')
        if (!silent) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Không thể đồng bộ dữ liệu đám mây.'
          addToast(msg, 'error')
        }
      } finally {
        driveSyncingRef.current = false
        setIsDriveSyncing(false)
      }
    },
    [settings, vouchers, syncMeta, addToast]
  )

  const handleDriveSyncRef = useRef(handleDriveSync)
  useEffect(() => {
    handleDriveSyncRef.current = handleDriveSync
  }, [handleDriveSync])

  // Clean ?roomdb, ?room, ?gclient query params after initial capture & auto-join incoming mobile room links
  useEffect(() => {
    const hasIncoming =
      Boolean(incomingSync.roomDb) ||
      Boolean(incomingSync.roomCode) ||
      Boolean(incomingSync.clientId)
    if (!hasIncoming) return

    const params = new URLSearchParams(window.location.search)
    let dirtyUrl = false
    for (const key of ['roomdb', 'room', 'gclient']) {
      if (params.has(key)) {
        params.delete(key)
        dirtyUrl = true
      }
    }
    if (dirtyUrl) {
      const cleanQuery = params.toString()
      const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`
      window.history.replaceState({}, '', cleanUrl)
    }

    const timer = window.setTimeout(() => {
      if (incomingSync.roomDb) {
        addToast(
          'Đã vào phòng đồng bộ Realtime Cloud! Đang tự động tải dữ liệu Studio...',
          'info'
        )
        void handleDriveSyncRef.current('merge', undefined, false, 'room')
      } else if (incomingSync.clientId) {
        addToast(
          'Đã nhận mã Google Client ID! Bấm nút "Đồng bộ Cloud" trên thanh trên cùng để tải toàn bộ dữ liệu Studio.',
          'info'
        )
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [incomingSync, addToast])

  // Live Realtime SSE subscription to Firebase Realtime Database room
  const roomDbUrl = settings.realtimeRoom.databaseUrl.trim()
  const roomCodeClean = sanitizeRoomCode(settings.realtimeRoom.roomCode)
  const canRealtimeSubscribe = Boolean(
    isOnline &&
      settings.realtimeRoom.autoSync &&
      roomDbUrl &&
      roomCodeClean.length >= 6
  )

  useEffect(() => {
    if (!canRealtimeSubscribe) return

    let receivedFirstFrame = false
    const unsubscribe = subscribeRealtimeRoom({
      databaseUrl: roomDbUrl,
      roomCode: roomCodeClean,
      onStatusChange: (status) => {
        setRealtimeStatus(status)
      },
      onRemotePayload: (remote: RealtimeRoomPayload | null) => {
        const isInitialFrame = !receivedFirstFrame
        receivedFirstFrame = true

        if (!remote || !Array.isArray(remote.vouchers)) return
        if (
          remote.pushedBy === clientInstanceIdRef.current ||
          (remote.syncedAt && remote.syncedAt === lastPushedSyncedAtRef.current)
        ) {
          return
        }

        const current = latestStateRef.current
        const merged = mergeCloudPayloads(
          {
            vouchers: current.vouchers,
            settings: current.settings,
            meta: current.syncMeta,
          },
          remote
        )
        const nextSettings = preserveLocalRoomCredentials(
          merged.settings,
          current.settings
        )
        const nowIso = new Date().toISOString()

        setVouchers(merged.vouchers)
        setSettings(nextSettings)
        setSyncMeta((prev) => ({
          ...prev,
          hasUserEdited: true,
          settingsUpdatedAt: merged.settingsUpdatedAt || prev.settingsUpdatedAt,
          deletedVoucherIds: merged.deletedVoucherIds,
          lastDriveSyncAt: nowIso,
        }))
        setActiveVoucher((curr) => {
          const updated = merged.vouchers.find((v) => v.id === curr.id)
          if (updated) return updated
          if (!current.syncMeta.hasUserEdited && merged.vouchers.length > 0) {
            return merged.vouchers[0]
          }
          return curr
        })

        if (!isInitialFrame && merged.pulledCount > 0) {
          addToast(
            `Đã tự động nhận ${merged.pulledCount} cập nhật mới từ thiết bị khác!`,
            'info'
          )
        }
      },
    })

    return () => {
      unsubscribe()
    }
  }, [canRealtimeSubscribe, roomDbUrl, roomCodeClean, addToast])

  // Auto-sync when returning back online after offline show work
  const wasOfflineRef = useRef(false)
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true
      return
    }
    if (!wasOfflineRef.current) return
    wasOfflineRef.current = false
    if (canRealtimeSubscribe) {
      const timer = window.setTimeout(() => {
        void handleDriveSyncRef.current('merge', undefined, true, 'room')
      }, 1000)
      return () => window.clearTimeout(timer)
    }
  }, [isOnline, canRealtimeSubscribe])

  // Automatic background cloud sync (debounced 1.5s for Realtime Room, 2.5s for Drive OAuth)
  const [autoSyncTick, setAutoSyncTick] = useState(0)
  const scheduleAutoSync = useCallback(() => {
    markLocalDirty()
    setAutoSyncTick((t) => t + 1)
  }, [markLocalDirty])

  useEffect(() => {
    if (autoSyncTick === 0 || !isOnline) return
    if (canRealtimeSubscribe) {
      const timer = window.setTimeout(() => {
        void handleDriveSync('merge', undefined, true, 'room')
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const clientId = settings.googleCalendar.clientId.trim()
    if (
      !settings.googleCalendar.autoSyncDrive ||
      !clientId ||
      !isDriveSessionActive(clientId)
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      void handleDriveSync('merge', undefined, true, 'drive')
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [
    autoSyncTick,
    isOnline,
    canRealtimeSubscribe,
    settings.googleCalendar.autoSyncDrive,
    settings.googleCalendar.clientId,
    handleDriveSync,
  ])

  const handleSaveActiveVoucher = useCallback(() => {
    const nowIso = new Date().toISOString()
    const normalized: Voucher = {
      ...activeVoucher,
      code:
        activeVoucher.code.trim() ||
        generateVoucherCode(
          settings.codePrefix,
          vouchers.map((v) => v.code),
          activeVoucher.issueDate
        ),
      updatedAt: nowIso,
    }

    setActiveVoucher(normalized)
    setVouchers((prev) => {
      const exists = prev.some((v) => v.id === normalized.id)
      if (exists) {
        return prev.map((v) => (v.id === normalized.id ? normalized : v))
      }
      return [normalized, ...prev]
    })
    setSyncMeta((prev) => {
      const nextDeleted = { ...prev.deletedVoucherIds }
      delete nextDeleted[normalized.id]
      return {
        ...prev,
        hasUserEdited: true,
        deletedVoucherIds: nextDeleted,
      }
    })
    scheduleAutoSync()

    const displayName = normalized.customerName.trim() || normalized.code
    addToast(
      isExistingActive
        ? `Đã cập nhật phiếu của ${displayName}`
        : `Đã lưu phiếu mới của ${displayName}`
    )
  }, [
    activeVoucher,
    isExistingActive,
    settings.codePrefix,
    vouchers,
    scheduleAutoSync,
    addToast,
  ])

  const handleCreateNewVoucher = useCallback(
    (shootDate?: string) => {
      const nextCode = generateVoucherCode(
        settings.codePrefix,
        vouchers.map((v) => v.code)
      )
      const blank = createBlankVoucher(settings, nextCode, shootDate)
      setActiveVoucher(blank)
      setActiveTab('editor')
      addToast(`Đã khởi tạo phiếu mới (${nextCode})`, 'info')
    },
    [settings, vouchers, addToast]
  )

  const handleEditVoucher = useCallback((voucher: Voucher) => {
    setActiveVoucher(voucher)
    setActiveTab('editor')
  }, [])

  const handleDuplicateVoucher = useCallback(
    (voucher: Voucher) => {
      const nextCode = generateVoucherCode(
        settings.codePrefix,
        vouchers.map((v) => v.code)
      )
      const nowIso = new Date().toISOString()
      const duplicated: Voucher = {
        ...voucher,
        id: generateId(),
        code: nextCode,
        issueDate: getTodayISO(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        sessions: voucher.sessions.map((s) => ({
          ...s,
          id: generateId(),
          googleEventId: undefined,
          googleEventUrl: undefined,
          googleSyncedAt: undefined,
          attendeeResponses: undefined,
        })),
        items: voucher.items.map((item) => ({ ...item, id: generateId() })),
        deposits: [],
        crewPayouts: (voucher.crewPayouts ?? []).map((p) => ({
          ...p,
          id: generateId(),
          paid: false,
          paidDate: undefined,
        })),
        expenses: (voucher.expenses ?? []).map((ex) => ({
          ...ex,
          id: generateId(),
        })),
      }
      setVouchers((prev) => [duplicated, ...prev])
      setActiveVoucher(duplicated)
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      scheduleAutoSync()
      setActiveTab('editor')
      addToast(`Đã nhân bản thành phiếu ${nextCode}`)
    },
    [settings.codePrefix, vouchers, scheduleAutoSync, addToast]
  )

  const handleDeleteVoucher = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString()
      const target = vouchers.find((v) => v.id === id)
      setVouchers((prev) => prev.filter((v) => v.id !== id))
      setSyncMeta((prev) => ({
        ...prev,
        hasUserEdited: true,
        deletedVoucherIds: {
          ...prev.deletedVoucherIds,
          [id]: nowIso,
        },
      }))
      scheduleAutoSync()

      if (activeVoucher.id === id) {
        const remaining = vouchers.filter((v) => v.id !== id)
        if (remaining.length > 0) {
          setActiveVoucher(remaining[0])
        } else {
          const code = generateVoucherCode(settings.codePrefix, [])
          setActiveVoucher(createBlankVoucher(settings, code))
        }
      }
      if (target) {
        addToast(`Đã xoá phiếu ${target.customerName || target.code}`, 'info')
      }
    },
    [vouchers, activeVoucher.id, settings, scheduleAutoSync, addToast]
  )

  const handleStatusChange = useCallback(
    (id: string, status: VoucherStatus) => {
      const nowIso = new Date().toISOString()
      setVouchers((prev) =>
        prev.map((v) =>
          v.id === id ? { ...v, status, updatedAt: nowIso } : v
        )
      )
      if (activeVoucher.id === id) {
        setActiveVoucher((prev) => ({ ...prev, status, updatedAt: nowIso }))
      }
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      scheduleAutoSync()
      addToast('Đã cập nhật trạng thái phiếu', 'info')
    },
    [activeVoucher.id, scheduleAutoSync, addToast]
  )

  const handleUpdateSessionsForVoucher = useCallback(
    (voucherId: string, updatedSessions: ShootSession[]) => {
      const nowIso = new Date().toISOString()
      setVouchers((prev) =>
        prev.map((v) =>
          v.id === voucherId
            ? { ...v, sessions: updatedSessions, updatedAt: nowIso }
            : v
        )
      )
      if (activeVoucher.id === voucherId) {
        setActiveVoucher((prev) => ({
          ...prev,
          sessions: updatedSessions,
          updatedAt: nowIso,
        }))
      }
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      scheduleAutoSync()
    },
    [activeVoucher.id, scheduleAutoSync]
  )

  const handleExportEditorPng = useCallback(
    async (element: HTMLElement | null) => {
      if (!element || isExportingPng) return
      setIsExportingPng(true)
      try {
        const fileName = await exportVoucherToPng(
          element,
          settings.brandSlug,
          activeVoucher.customerName,
          activeVoucher.issueDate
        )
        addToast(`Đã xuất PNG: ${fileName}`)
      } catch (err) {
        console.error(err)
        addToast('Không thể xuất PNG. Vui lòng thử lại.', 'error')
      } finally {
        setIsExportingPng(false)
      }
    },
    [
      settings.brandSlug,
      activeVoucher.customerName,
      activeVoucher.issueDate,
      isExportingPng,
      addToast,
    ]
  )

  const handleQuickExportPng = useCallback(
    (voucher: Voucher) => {
      if (isExportingPng) return
      setExportVoucherTarget(voucher)
      setIsExportingPng(true)
      window.setTimeout(async () => {
        try {
          if (hiddenExportRef.current) {
            const fileName = await exportVoucherToPng(
              hiddenExportRef.current,
              settings.brandSlug,
              voucher.customerName,
              voucher.issueDate
            )
            addToast(`Đã xuất PNG: ${fileName}`)
          }
        } catch (err) {
          console.error(err)
          addToast('Không thể xuất PNG. Vui lòng thử lại.', 'error')
        } finally {
          setIsExportingPng(false)
          setExportVoucherTarget(null)
        }
      }, 150)
    },
    [isExportingPng, settings.brandSlug, addToast]
  )

  const handlePrintPdf = useCallback(
    (voucher: Voucher) => {
      setExportVoucherTarget(voucher)
      window.setTimeout(() => {
        triggerPrintPdf(
          settings.brandSlug,
          voucher.customerName,
          voucher.issueDate
        )
      }, 100)
    },
    [settings.brandSlug]
  )

  const handleSaveSettings = useCallback(
    (next: StudioSettings) => {
      const nowIso = new Date().toISOString()
      setSettings(next)
      setSyncMeta((prev) => ({
        ...prev,
        hasUserEdited: true,
        settingsUpdatedAt: nowIso,
      }))
      scheduleAutoSync()
      addToast('Đã lưu cài đặt Studio')
    },
    [scheduleAutoSync, addToast]
  )

  const handleExportBackup = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'KangPhotos',
      version: 2,
      settings,
      vouchers,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `kangphotos-backup-${getTodayISO()}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    addToast('Đã tải xuống tệp sao lưu JSON')
  }, [settings, vouchers, addToast])

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader()
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}')) as {
            settings?: Partial<StudioSettings>
            vouchers?: Voucher[]
          }
          if (Array.isArray(parsed.vouchers)) {
            setVouchers(parsed.vouchers)
            if (parsed.vouchers.length > 0) {
              setActiveVoucher(parsed.vouchers[0])
            }
          }
          if (parsed.settings && typeof parsed.settings === 'object') {
            setSettings((prev) => ({
              ...DEFAULT_STUDIO_SETTINGS,
              ...prev,
              ...parsed.settings,
              realtimeRoom: {
                ...DEFAULT_STUDIO_SETTINGS.realtimeRoom,
                ...(prev.realtimeRoom || {}),
                ...(parsed.settings?.realtimeRoom || {}),
              },
              googleCalendar: {
                ...DEFAULT_STUDIO_SETTINGS.googleCalendar,
                ...(prev.googleCalendar || {}),
                ...(parsed.settings?.googleCalendar || {}),
              },
            }))
          }
          setSyncMeta((prev) => ({
            ...prev,
            hasUserEdited: true,
            settingsUpdatedAt: new Date().toISOString(),
          }))
          scheduleAutoSync()
          addToast('Đã khôi phục dữ liệu từ tệp JSON')
        } catch {
          addToast('Tệp JSON không hợp lệ', 'error')
        }
      }
      reader.readAsText(file)
    },
    [scheduleAutoSync, addToast]
  )

  const printVoucher = exportVoucherTarget ?? activeVoucher
  const calendarModalVoucher = calendarModalTargetId
    ? activeVoucher.id === calendarModalTargetId
      ? activeVoucher
      : (vouchers.find((v) => v.id === calendarModalTargetId) ?? null)
    : null

  const handleApplySmartImportToCurrent = useCallback(
    (draft: ParsedVoucherDraft) => {
      const merged = applyDraftToVoucher(activeVoucher, draft)
      setActiveVoucher(merged)
      setActiveTab('editor')
      setSmartImportOpen(false)
      addToast('Đã tự động điền dữ liệu vào phiếu đang mở!')
    },
    [activeVoucher, addToast]
  )

  const handleCreateNewFromSmartImport = useCallback(
    (draft: ParsedVoucherDraft) => {
      const nextCode = generateVoucherCode(
        settings.codePrefix,
        vouchers.map((v) => v.code),
        draft.issueDate
      )
      const blank = createBlankVoucher(settings, nextCode)
      const filled = applyDraftToVoucher(blank, draft)
      setActiveVoucher(filled)
      setActiveTab('editor')
      setSmartImportOpen(false)
      addToast(
        `Đã khởi tạo phiếu mới (${filled.customerName || nextCode}) — bấm "Lưu phiếu" khi kiểm tra xong!`
      )
    },
    [settings, vouchers, addToast]
  )

  const handleTogglePayoutPaid = useCallback(
    (voucherId: string, payoutId: string, paid: boolean) => {
      const nowIso = new Date().toISOString()
      const paidDate = paid ? getTodayISO() : undefined
      const patchVoucher = (v: Voucher): Voucher => ({
        ...v,
        updatedAt: nowIso,
        crewPayouts: (v.crewPayouts ?? []).map((p) =>
          p.id === payoutId ? { ...p, paid, paidDate } : p
        ),
      })

      setVouchers((prev) =>
        prev.map((v) => (v.id === voucherId ? patchVoucher(v) : v))
      )
      if (activeVoucher.id === voucherId) {
        setActiveVoucher((prev) => patchVoucher(prev))
      }
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      scheduleAutoSync()
      addToast(
        paid ? 'Đã đánh dấu đã thanh toán công ekip' : 'Đã chuyển về chưa thanh toán',
        'info'
      )
    },
    [activeVoucher.id, scheduleAutoSync, addToast]
  )

  const handleMarkMemberPaidForPeriod = useCallback(
    (entries: Array<{ voucherId: string; payoutId: string }>) => {
      if (entries.length === 0) return
      const nowIso = new Date().toISOString()
      const todayISO = getTodayISO()
      const byVoucher = new Map<string, Set<string>>()
      for (const e of entries) {
        const set = byVoucher.get(e.voucherId) ?? new Set<string>()
        set.add(e.payoutId)
        byVoucher.set(e.voucherId, set)
      }

      const patchVoucher = (v: Voucher): Voucher => {
        const targetIds = byVoucher.get(v.id)
        if (!targetIds) return v
        return {
          ...v,
          updatedAt: nowIso,
          crewPayouts: (v.crewPayouts ?? []).map((p) =>
            targetIds.has(p.id) ? { ...p, paid: true, paidDate: todayISO } : p
          ),
        }
      }

      setVouchers((prev) => prev.map(patchVoucher))
      if (byVoucher.has(activeVoucher.id)) {
        setActiveVoucher((prev) => patchVoucher(prev))
      }
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      scheduleAutoSync()
      addToast(`Đã đánh dấu thanh toán công cho ${entries.length} show!`)
    },
    [activeVoucher.id, scheduleAutoSync, addToast]
  )

  const hasRoomSync = Boolean(roomDbUrl && roomCodeClean.length >= 6)
  const hasClientId = Boolean(settings.googleCalendar.clientId.trim())
  const hasCloudSync = hasRoomSync || hasClientId
  const driveSyncedTime = formatShortTime(syncMeta.lastDriveSyncAt)
  const displayRealtimeStatus: RealtimeConnectionStatus = canRealtimeSubscribe
    ? realtimeStatus === 'idle'
      ? 'connecting'
      : realtimeStatus
    : 'idle'

  return (
    <>
      <div className="app-shell no-print">
        <header className="top-nav">
          <div className="top-nav-inner">
            <button
              type="button"
              className="brand-home-btn"
              onClick={() => setActiveTab('home')}
            >
              <StudioLogo
                logoDataUrl={settings.logoDataUrl}
                studioName={settings.studioName}
                size={36}
              />
              <div className="brand-home-text">
                <span className="brand-home-name">{settings.studioName}</span>
                <span className="brand-home-sub">Phiếu Xác Nhận Dịch Vụ</span>
              </div>
            </button>

            <div className="top-nav-right">
              <nav className="nav-tabs" aria-label="Điều hướng chính">
                {NAV_TABS.map((tab) => {
                  const Icon = tab.icon
                  const isActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      id={`nav-tab-${tab.id}`}
                      type="button"
                      className={`nav-tab ${isActive ? 'is-active' : ''}`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      <Icon size={16} />
                      <span>{tab.label}</span>
                      {tab.id === 'vouchers' && (
                        <span className="nav-count">{vouchers.length}</span>
                      )}
                    </button>
                  )
                })}
              </nav>

              <button
                type="button"
                id="btn-top-drive-sync"
                className={`drive-nav-pill ${displayRealtimeStatus === 'connected' || (hasCloudSync && driveSyncedTime) ? 'is-synced' : ''} ${hasCloudSync && displayRealtimeStatus !== 'connected' && !driveSyncedTime ? 'is-ready' : ''}`}
                disabled={isDriveSyncing}
                onClick={() => void handleDriveSync('merge')}
                title={
                  hasRoomSync
                    ? displayRealtimeStatus === 'connected'
                      ? `Realtime Cloud đang kết nối (Phòng: ${roomCodeClean}) — Bấm để đồng bộ ngay`
                      : `Đồng bộ Mã phòng Cloud (${roomCodeClean}) — Bấm để đồng bộ ngay`
                    : hasClientId
                      ? syncMeta.lastDriveSyncAt
                        ? `Đồng bộ Google Drive (lần cuối ${driveSyncedTime}) — Bấm để đồng bộ ngay`
                        : 'Bấm để đồng bộ dữ liệu PC ↔ Điện thoại qua Google Drive'
                      : 'Thiết lập Mã phòng Realtime Cloud (không cần đăng nhập mail)'
                }
              >
                {isDriveSyncing ? (
                  <RefreshCw size={14} className="spin-icon" />
                ) : displayRealtimeStatus === 'connected' ? (
                  <span className="realtime-dot" aria-hidden="true" />
                ) : hasCloudSync && driveSyncedTime ? (
                  <CloudCheck size={14} />
                ) : (
                  <Cloud size={14} />
                )}
                <span>
                  {isDriveSyncing
                    ? 'Đang đồng bộ...'
                    : hasRoomSync
                      ? displayRealtimeStatus === 'connected'
                        ? driveSyncedTime
                          ? `Realtime · ${driveSyncedTime}`
                          : 'Realtime'
                        : driveSyncedTime
                          ? `Cloud · ${driveSyncedTime}`
                          : 'Đồng bộ Cloud'
                      : hasClientId && driveSyncedTime
                        ? `Drive · ${driveSyncedTime}`
                        : 'Đồng bộ Cloud'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="offline-banner" role="status">
            <WifiOff size={14} />
            <span>
              <strong>Chế độ ngoại tuyến (Offline):</strong> Bạn vẫn xem lịch chụp, tạo/sửa phiếu, chấm công &amp; xuất PNG bình thường. Dữ liệu sẽ tự đồng bộ khi có mạng trở lại.
            </span>
          </div>
        )}

        <main className="app-main">
          {activeTab === 'home' && (
            <HomeDashboard
              vouchers={vouchers}
              activeVoucher={activeVoucher}
              settings={settings}
              syncMeta={syncMeta}
              isDriveSyncing={isDriveSyncing}
              realtimeStatus={displayRealtimeStatus}
              isStandalone={isStandalone}
              canNativeInstall={Boolean(deferredInstallPrompt)}
              onNavigate={setActiveTab}
              onCreateNewVoucher={() => handleCreateNewVoucher()}
              onEditVoucher={handleEditVoucher}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
              onDriveSync={() => void handleDriveSync('merge')}
              onOpenPwaInstall={() => setPwaModalOpen(true)}
            />
          )}

          {activeTab === 'editor' && (
            <VoucherEditor
              voucher={activeVoucher}
              isExisting={isExistingActive}
              settings={settings}
              isExportingPng={isExportingPng}
              onChange={setActiveVoucher}
              onSave={handleSaveActiveVoucher}
              onCreateNew={() => handleCreateNewVoucher()}
              onExportPng={handleExportEditorPng}
              onPrintPdf={() => handlePrintPdf(activeVoucher)}
              onOpenCalendarSync={() =>
                setCalendarModalTargetId(activeVoucher.id)
              }
              onOpenSmartImport={() => setSmartImportOpen(true)}
            />
          )}

          {activeTab === 'vouchers' && (
            <VoucherList
              vouchers={vouchers}
              onCreateNew={() => handleCreateNewVoucher()}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onEdit={handleEditVoucher}
              onDuplicate={handleDuplicateVoucher}
              onDelete={handleDeleteVoucher}
              onStatusChange={handleStatusChange}
              onQuickExportPng={handleQuickExportPng}
              onQuickPrintPdf={handlePrintPdf}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          )}

          {activeTab === 'schedule' && (
            <ShootCalendar
              vouchers={vouchers}
              settings={settings}
              onEditVoucher={handleEditVoucher}
              onCreateForDate={(dateISO) => handleCreateNewVoucher(dateISO)}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
            />
          )}

          {activeTab === 'payroll' && (
            <PayrollProfitView
              vouchers={vouchers}
              settings={settings}
              onEditVoucher={handleEditVoucher}
              onTogglePayoutPaid={handleTogglePayoutPaid}
              onMarkMemberPaidForPeriod={handleMarkMemberPaidForPeriod}
              onNotify={addToast}
            />
          )}

          {activeTab === 'settings' && (
            <StudioSettingsView
              key={`${settings.realtimeRoom.databaseUrl}:${settings.realtimeRoom.roomCode}:${settings.googleCalendar.clientId}:${syncMeta.settingsUpdatedAt || ''}`}
              settings={settings}
              syncMeta={syncMeta}
              isDriveSyncing={isDriveSyncing}
              realtimeStatus={displayRealtimeStatus}
              onSave={handleSaveSettings}
              onDriveSync={(mode, override, provider) =>
                void handleDriveSync(mode, override, false, provider)
              }
              onNotify={addToast}
            />
          )}
        </main>
      </div>

      {/* PWA Mobile App Install & Offline Guide Modal */}
      {pwaModalOpen && (
        <PwaInstallModal
          isStandalone={isStandalone}
          canNativeInstall={Boolean(deferredInstallPrompt)}
          isOfflineReady={isOfflineReady}
          isOnline={isOnline}
          onTriggerInstall={() => void handleTriggerNativeInstall()}
          onClose={() => setPwaModalOpen(false)}
        />
      )}

      {/* Smart Text Import Modal */}
      {smartImportOpen && (
        <SmartImportModal
          settings={settings}
          onClose={() => setSmartImportOpen(false)}
          onApplyToCurrent={handleApplySmartImportToCurrent}
          onCreateNewFromDraft={handleCreateNewFromSmartImport}
          onNotify={addToast}
        />
      )}

      {/* Google Calendar & Team Email Sync Modal */}
      {calendarModalVoucher && (
        <CalendarSyncModal
          voucher={calendarModalVoucher}
          settings={settings}
          onClose={() => setCalendarModalTargetId(null)}
          onUpdateSessions={(sessions) =>
            handleUpdateSessionsForVoucher(calendarModalVoucher.id, sessions)
          }
          onOpenSettings={() => setActiveTab('settings')}
          onNotify={addToast}
        />
      )}

      {/* Offscreen host for quick PNG export from List view */}
      {exportVoucherTarget && (
        <div className="offscreen-export-host no-print" aria-hidden="true">
          <VoucherPreview
            ref={hiddenExportRef}
            voucher={exportVoucherTarget}
            settings={settings}
          />
        </div>
      )}

      {/* Clean A4 Print / PDF output mount (visible ONLY when printing) */}
      <div className="print-only-root" aria-hidden="true">
        <VoucherPreview voucher={printVoucher} settings={settings} />
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}

export default App
