import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  ClipboardList,
  Cloud,
  CloudCheck,
  FileSpreadsheet,
  Home,
  PenSquare,
  RefreshCw,
  Search,
  Settings,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react'
import { CalendarSyncModal } from './components/CalendarSyncModal'
import { CustomerCrewLookup } from './components/CustomerCrewLookup'
import { HomeDashboard } from './components/HomeDashboard'
import { InternalCrewView } from './components/InternalCrewView'
import { PayrollProfitView } from './components/PayrollProfitView'
import { PwaInstallModal } from './components/PwaInstallModal'
import { ShootCalendar } from './components/ShootCalendar'
import { SmartImportModal } from './components/SmartImportModal'
import { StaffDirectoryView } from './components/StaffDirectoryView'
import { StudioLogo } from './components/StudioLogo'
import { StudioSettingsView } from './components/StudioSettingsView'
import { ToastContainer, type ToastMessage } from './components/Toast'
import { VoucherEditor } from './components/VoucherEditor'
import { VoucherList } from './components/VoucherList'
import { VoucherPreview } from './components/VoucherPreview'
import type {
  AppTab,
  InternalCrewLog,
  LocalSyncMeta,
  ShootSession,
  StudioSettings,
  TeamMember,
  Voucher,
  VoucherStatus,
} from './types/studio'
import { exportVoucherToPng, triggerPrintPdf } from './utils/export'
import { generateId, generateVoucherCode, getTodayISO } from './utils/format'
import {
  countGoogleCalendarSyncStatus,
  downloadAllVouchersIcs,
  syncAllVouchersToGoogleCalendar,
} from './utils/googleCalendar'
import {
  type DriveSyncMode,
  syncWithGoogleDrive,
} from './utils/googleDriveSync'
import {
  type BeforeInstallPromptEvent,
  isRunningStandalone,
  registerPwaServiceWorker,
} from './utils/pwa'
import {
  type RealtimeConnectionStatus,
  sanitizeRoomCode,
  syncWithRealtimeRoom,
} from './utils/realtimeRoomSync'
import {
  applyDraftToVoucher,
  type ParsedVoucherDraft,
} from './utils/smartImport'
import {
  createBlankVoucher,
  DEFAULT_STUDIO_SETTINGS,
  loadCrewLogs,
  loadStudioSettings,
  loadSyncMeta,
  loadVouchers,
  sanitizeCrewLogs,
  sanitizeVouchers,
  saveCrewLogs,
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
  { id: 'crew', label: 'Ekip nội bộ', icon: ClipboardList },
  { id: 'staff', label: 'Nhân sự', icon: Users },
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
        autoSync: false,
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
  const [crewLogs, setCrewLogs] = useState<InternalCrewLog[]>(() =>
    loadCrewLogs()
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
  const [isBulkCalendarSyncing, setIsBulkCalendarSyncing] = useState(false)
  const [bulkCalendarProgress, setBulkCalendarProgress] = useState<{
    done: number
    total: number
  } | null>(null)
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>('idle')
  const [exportVoucherTarget, setExportVoucherTarget] = useState<Voucher | null>(
    null
  )
  const [calendarModalTargetId, setCalendarModalTargetId] = useState<
    string | null
  >(null)
  const [smartImportOpen, setSmartImportOpen] = useState(false)
  const [crewLookupOpen, setCrewLookupOpen] = useState(false)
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
  const driveSyncingRef = useRef(false)
  const bulkCalendarSyncingRef = useRef(false)
  const clientInstanceIdRef = useRef<string>(generateId())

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
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCrewLookupOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setCrewLookupOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    saveVouchers(vouchers)
  }, [vouchers])

  useEffect(() => {
    saveCrewLogs(crewLogs)
  }, [crewLogs])

  useEffect(() => {
    saveStudioSettings(settings)
  }, [settings])

  useEffect(() => {
    saveSyncMeta(syncMeta)
  }, [syncMeta])

  const isExistingActive = vouchers.some((v) => v.id === activeVoucher.id)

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
            crewLogs,
            settings: effectiveSettings,
            meta: syncMeta,
            mode,
            clientInstanceId: clientInstanceIdRef.current,
          })
          setRealtimeStatus('connected')
          setVouchers(result.vouchers)
          setCrewLogs(result.crewLogs)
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
            crewLogs,
            settings: effectiveSettings,
            meta: syncMeta,
            mode,
            silentOnly: silent,
          })

          setVouchers(result.vouchers)
          setCrewLogs(result.crewLogs)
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
    [settings, vouchers, crewLogs, syncMeta, addToast]
  )

  // Clean ?roomdb, ?room, ?gclient query params after initial capture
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
          'Đã nhận cấu hình phòng Cloud! Bấm biểu tượng Đám mây ở góc trên để đồng bộ dữ liệu Studio.',
          'info'
        )
      } else if (incomingSync.clientId) {
        addToast(
          'Đã nhận mã Google Client ID! Bấm biểu tượng Đám mây ở góc trên để đồng bộ dữ liệu Studio.',
          'info'
        )
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [incomingSync, addToast])

  const roomDbUrl = settings.realtimeRoom.databaseUrl.trim()
  const roomCodeClean = sanitizeRoomCode(settings.realtimeRoom.roomCode)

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
          googleSyncFingerprint: undefined,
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
      setActiveTab('editor')
      addToast(`Đã nhân bản thành phiếu ${nextCode}`)
    },
    [settings.codePrefix, vouchers, addToast]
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
    [vouchers, activeVoucher.id, settings, addToast]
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
      addToast('Đã cập nhật trạng thái phiếu', 'info')
    },
    [activeVoucher.id, addToast]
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
    },
    [activeVoucher.id]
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
      addToast('Đã lưu cài đặt Studio')
    },
    [addToast]
  )

  const handleUpdateTeamMembers = useCallback(
    (teamMembers: TeamMember[], toastText?: string) => {
      const nowIso = new Date().toISOString()
      setSettings((prev) => ({ ...prev, teamMembers }))
      setSyncMeta((prev) => ({
        ...prev,
        hasUserEdited: true,
        settingsUpdatedAt: nowIso,
      }))
      if (toastText) addToast(toastText)
    },
    [addToast]
  )

  const handleSaveCrewLog = useCallback(
    (log: InternalCrewLog, isNew: boolean) => {
      setCrewLogs((prev) => {
        const exists = prev.some((item) => item.id === log.id)
        if (exists) {
          return prev.map((item) => (item.id === log.id ? log : item))
        }
        return [log, ...prev]
      })
      setSyncMeta((prev) => {
        const nextDeleted = { ...(prev.deletedCrewLogIds || {}) }
        delete nextDeleted[log.id]
        return {
          ...prev,
          hasUserEdited: true,
          deletedCrewLogIds: nextDeleted,
        }
      })
      addToast(
        isNew
          ? `Đã lưu thông tin ekip nội bộ: ${log.title}`
          : `Đã cập nhật mục ekip: ${log.title}`
      )
    },
    [addToast]
  )

  const handleDeleteCrewLog = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString()
      const target = crewLogs.find((item) => item.id === id)
      setCrewLogs((prev) => prev.filter((item) => item.id !== id))
      setSyncMeta((prev) => ({
        ...prev,
        hasUserEdited: true,
        deletedCrewLogIds: {
          ...(prev.deletedCrewLogIds || {}),
          [id]: nowIso,
        },
      }))
      if (target) {
        addToast(`Đã xoá mục ekip "${target.title}"`, 'info')
      }
    },
    [crewLogs, addToast]
  )

  const handleToggleCrewLogDone = useCallback(
    (id: string, done: boolean) => {
      const nowIso = new Date().toISOString()
      setCrewLogs((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, done, updatedAt: nowIso } : item
        )
      )
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      addToast(
        done ? 'Đã đánh dấu hoàn thành mục ekip!' : 'Đã chuyển về đang chờ',
        'info'
      )
    },
    [addToast]
  )

  const handleUpdateVoucherInternalNote = useCallback(
    (voucherId: string, internalNote: string) => {
      const nowIso = new Date().toISOString()
      setVouchers((prev) =>
        prev.map((v) =>
          v.id === voucherId ? { ...v, internalNote, updatedAt: nowIso } : v
        )
      )
      if (activeVoucher.id === voucherId) {
        setActiveVoucher((prev) => ({
          ...prev,
          internalNote,
          updatedAt: nowIso,
        }))
      }
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))
      addToast('Đã cập nhật ghi chú nội bộ cho ekip!')
    },
    [activeVoucher.id, addToast]
  )

  const handleExportBackup = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'KangPhotos',
      version: 2,
      settings,
      vouchers,
      crewLogs,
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
  }, [settings, vouchers, crewLogs, addToast])

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader()
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}')) as {
            settings?: Partial<StudioSettings>
            vouchers?: Voucher[]
            crewLogs?: InternalCrewLog[]
          }
          if (parsed.vouchers !== undefined) {
            const safeList = sanitizeVouchers(parsed.vouchers)
            setVouchers(safeList)
            if (safeList.length > 0) {
              setActiveVoucher(safeList[0])
            }
          }
          if (parsed.crewLogs !== undefined) {
            setCrewLogs(sanitizeCrewLogs(parsed.crewLogs))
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
              addToast('Đã khôi phục dữ liệu từ tệp JSON')
        } catch {
          addToast('Tệp JSON không hợp lệ', 'error')
        }
      }
      reader.readAsText(file)
    },
    [addToast]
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
      addToast(
        paid ? 'Đã đánh dấu đã thanh toán công ekip' : 'Đã chuyển về chưa thanh toán',
        'info'
      )
    },
    [activeVoucher.id, addToast]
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
      addToast(`Đã đánh dấu thanh toán công cho ${entries.length} show!`)
    },
    [activeVoucher.id, addToast]
  )

  const handleSyncAllToGoogleCalendar = useCallback(async () => {
    if (bulkCalendarSyncingRef.current) return

    const syncStatus = countGoogleCalendarSyncStatus(vouchers, settings)
    if (syncStatus.total === 0) {
      addToast(
        'Chưa có buổi chụp nào (có ngày cụ thể) trong các phiếu đang hoạt động để đồng bộ lên Google Lịch.',
        'info'
      )
      return
    }
    if (syncStatus.pendingCount === 0) {
      addToast(
        `Tất cả ${syncStatus.unchangedCount} buổi chụp đều đã đồng bộ Google Lịch và chưa có thay đổi mới!`,
        'info'
      )
      return
    }

    const clientId = settings.googleCalendar.clientId.trim()
    if (!clientId) {
      setActiveTab('settings')
      addToast(
        `Có ${syncStatus.pendingCount} buổi mới/sửa chờ đồng bộ. Nhập Google OAuth Client ID trong mục "Liên kết Google" ở Cài đặt (hoặc dùng nút "Tải .ics tất cả" trong tab Lịch chụp).`,
        'info'
      )
      return
    }

    bulkCalendarSyncingRef.current = true
    setIsBulkCalendarSyncing(true)
    setBulkCalendarProgress(null)
    try {
      const result = await syncAllVouchersToGoogleCalendar(
        vouchers,
        settings,
        (progress) => {
          setBulkCalendarProgress({
            done: progress.done,
            total: progress.total,
          })
        }
      )

      if (result.totalSessions === 0) {
        addToast(
          `Tất cả ${result.skippedUnchangedCount} buổi chụp đều đã đồng bộ Google Lịch và chưa có thay đổi mới!`,
          'info'
        )
        return
      }

      setVouchers(result.updatedVouchers)
      setActiveVoucher((curr) => {
        const updated = result.updatedVouchers.find((v) => v.id === curr.id)
        return updated ?? curr
      })
      setSyncMeta((prev) => ({ ...prev, hasUserEdited: true }))

      const detailParts: string[] = []
      if (result.createdCount > 0) {
        detailParts.push(`${result.createdCount} tạo mới`)
      }
      if (result.updatedCount > 0) {
        detailParts.push(`${result.updatedCount} ghi đè lịch cũ`)
      }
      if (result.skippedUnchangedCount > 0) {
        detailParts.push(`bỏ qua ${result.skippedUnchangedCount} không đổi`)
      }
      const emailPart =
        result.notifiedEmailCount > 0
          ? ` · gửi lời mời tới ${result.notifiedEmailCount} email ekip`
          : ''
      addToast(
        `Đã đồng bộ ${result.totalSessions} buổi mới/sửa từ ${result.voucherCount} phiếu lên Google Lịch (${detailParts.join(', ')})${emailPart}!`
      )
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể đồng bộ lịch lên Google Lịch.'
      addToast(msg, 'error')
    } finally {
      bulkCalendarSyncingRef.current = false
      setIsBulkCalendarSyncing(false)
      setBulkCalendarProgress(null)
    }
  }, [vouchers, settings, addToast])

  const handleDownloadAllIcs = useCallback(() => {
    try {
      const { fileName, sessionCount, voucherCount } = downloadAllVouchersIcs(
        vouchers,
        settings
      )
      addToast(
        `Đã tải ${fileName} (${sessionCount} buổi từ ${voucherCount} phiếu) — mở Google Calendar → Nhập tệp .ics để thêm 1 lần!`
      )
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể xuất tệp lịch .ics.'
      addToast(msg, 'error')
    }
  }, [vouchers, settings, addToast])

  const hasRoomSync = Boolean(roomDbUrl && roomCodeClean.length >= 6)
  const hasClientId = Boolean(settings.googleCalendar.clientId.trim())
  const hasCloudSync = hasRoomSync || hasClientId
  const driveSyncedTime = formatShortTime(syncMeta.lastDriveSyncAt)
  const displayRealtimeStatus: RealtimeConnectionStatus = hasRoomSync
    ? realtimeStatus === 'error'
      ? 'error'
      : realtimeStatus === 'connected' || Boolean(driveSyncedTime)
        ? 'connected'
        : 'idle'
    : 'idle'
  const topSyncLabel = isDriveSyncing
    ? 'Đang đồng bộ dữ liệu Cloud...'
    : hasRoomSync
      ? displayRealtimeStatus === 'error'
        ? 'Lỗi kết nối đồng bộ Cloud — Bấm để thử lại'
        : `Đồng bộ Cloud${driveSyncedTime ? ` (lần cuối ${driveSyncedTime})` : ''} — Bấm để đồng bộ ngay`
      : hasClientId
        ? syncMeta.lastDriveSyncAt
          ? `Đồng bộ Google Drive (lần cuối ${driveSyncedTime}) — Bấm để đồng bộ ngay`
          : 'Bấm để đồng bộ dữ liệu PC ↔ Điện thoại qua Google Drive'
        : 'Thiết lập đồng bộ Cloud không cần đăng nhập'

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
                id="btn-top-crew-lookup"
                className="top-quick-search-btn"
                onClick={() => setCrewLookupOpen(true)}
                title="Tra cứu nhanh khách — Thông tin nội bộ cho Ekip (Ctrl+K)"
                aria-label="Tra cứu nhanh khách cho Ekip"
              >
                <Search size={16} />
              </button>

              <button
                type="button"
                id="btn-top-drive-sync"
                className={`drive-nav-pill ${displayRealtimeStatus === 'error' ? 'is-error' : displayRealtimeStatus === 'connected' || (hasCloudSync && driveSyncedTime) ? 'is-synced' : hasCloudSync ? 'is-ready' : ''}`}
                disabled={isDriveSyncing}
                onClick={() => void handleDriveSync('merge')}
                title={topSyncLabel}
                aria-label={topSyncLabel}
              >
                {isDriveSyncing ? (
                  <RefreshCw size={16} className="spin-icon" />
                ) : displayRealtimeStatus === 'connected' ||
                  (hasCloudSync && driveSyncedTime) ? (
                  <CloudCheck size={16} />
                ) : (
                  <Cloud size={16} />
                )}
                {displayRealtimeStatus === 'connected' && !isDriveSyncing && (
                  <span className="sync-icon-dot" aria-hidden="true" />
                )}
                {displayRealtimeStatus === 'error' && !isDriveSyncing && (
                  <span
                    className="sync-icon-dot sync-icon-dot--error"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="offline-banner" role="status">
            <WifiOff size={14} />
            <span>
              <strong>Chế độ ngoại tuyến (Offline):</strong> Bạn vẫn xem lịch chụp, tạo/sửa phiếu, chấm công &amp; xuất PNG bình thường. Bấm biểu tượng Đám mây ở góc trên để đồng bộ khi có mạng trở lại.
            </span>
          </div>
        )}

        <main className="app-main">
          {activeTab === 'home' && (
            <HomeDashboard
              vouchers={vouchers}
              crewLogs={crewLogs}
              activeVoucher={activeVoucher}
              settings={settings}
              syncMeta={syncMeta}
              isDriveSyncing={isDriveSyncing}
              isBulkCalendarSyncing={isBulkCalendarSyncing}
              bulkCalendarProgress={bulkCalendarProgress}
              realtimeStatus={displayRealtimeStatus}
              isStandalone={isStandalone}
              canNativeInstall={Boolean(deferredInstallPrompt)}
              onNavigate={setActiveTab}
              onCreateNewVoucher={() => handleCreateNewVoucher()}
              onEditVoucher={handleEditVoucher}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
              onSyncAllToGoogleCalendar={() =>
                void handleSyncAllToGoogleCalendar()
              }
              onUpdateVoucherInternalNote={handleUpdateVoucherInternalNote}
              onDriveSync={() => void handleDriveSync('merge')}
              onOpenPwaInstall={() => setPwaModalOpen(true)}
              onNotify={addToast}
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
              settings={settings}
              isBulkCalendarSyncing={isBulkCalendarSyncing}
              bulkCalendarProgress={bulkCalendarProgress}
              onCreateNew={() => handleCreateNewVoucher()}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onEdit={handleEditVoucher}
              onDuplicate={handleDuplicateVoucher}
              onDelete={handleDeleteVoucher}
              onStatusChange={handleStatusChange}
              onQuickExportPng={handleQuickExportPng}
              onQuickPrintPdf={handlePrintPdf}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
              onSyncAllToGoogleCalendar={() =>
                void handleSyncAllToGoogleCalendar()
              }
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          )}

          {activeTab === 'schedule' && (
            <ShootCalendar
              vouchers={vouchers}
              settings={settings}
              isBulkCalendarSyncing={isBulkCalendarSyncing}
              bulkCalendarProgress={bulkCalendarProgress}
              onEditVoucher={handleEditVoucher}
              onCreateForDate={(dateISO) => handleCreateNewVoucher(dateISO)}
              onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
              onSyncAllToGoogleCalendar={() =>
                void handleSyncAllToGoogleCalendar()
              }
              onDownloadAllIcs={handleDownloadAllIcs}
            />
          )}

          {activeTab === 'crew' && (
            <InternalCrewView
              vouchers={vouchers}
              crewLogs={crewLogs}
              settings={settings}
              onSaveCrewLog={handleSaveCrewLog}
              onDeleteCrewLog={handleDeleteCrewLog}
              onToggleCrewLogDone={handleToggleCrewLogDone}
              onUpdateVoucherSessions={handleUpdateSessionsForVoucher}
              onUpdateVoucherInternalNote={handleUpdateVoucherInternalNote}
              onEditVoucher={handleEditVoucher}
              onOpenCrewLookup={() => setCrewLookupOpen(true)}
              onNotify={addToast}
            />
          )}

          {activeTab === 'staff' && (
            <StaffDirectoryView
              vouchers={vouchers}
              settings={settings}
              onUpdateTeamMembers={handleUpdateTeamMembers}
              onEditVoucher={handleEditVoucher}
              onTogglePayoutPaid={handleTogglePayoutPaid}
              onMarkMemberPaidForPeriod={handleMarkMemberPaidForPeriod}
              onNotify={addToast}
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

      {/* Quick Customer Internal Crew Lookup Modal (Ctrl+K) */}
      {crewLookupOpen && (
        <CustomerCrewLookup
          vouchers={vouchers}
          crewLogs={crewLogs}
          settings={settings}
          variant="modal"
          onClose={() => setCrewLookupOpen(false)}
          onEditVoucher={handleEditVoucher}
          onOpenCalendarSync={(v) => setCalendarModalTargetId(v.id)}
          onUpdateVoucherInternalNote={handleUpdateVoucherInternalNote}
          onNotify={addToast}
        />
      )}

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
