import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  FileSpreadsheet,
  PenSquare,
  Settings,
} from 'lucide-react'
import { CalendarSyncModal } from './components/CalendarSyncModal'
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
  ShootSession,
  StudioSettings,
  Voucher,
  VoucherStatus,
} from './types/studio'
import { exportVoucherToPng, triggerPrintPdf } from './utils/export'
import { generateId, generateVoucherCode, getTodayISO } from './utils/format'
import {
  applyDraftToVoucher,
  type ParsedVoucherDraft,
} from './utils/smartImport'
import {
  createBlankVoucher,
  DEFAULT_STUDIO_SETTINGS,
  loadStudioSettings,
  loadVouchers,
  saveStudioSettings,
  saveVouchers,
} from './utils/storage'

const NAV_TABS: Array<{
  id: AppTab
  label: string
  icon: typeof PenSquare
}> = [
  { id: 'editor', label: 'Tạo & Sửa Phiếu', icon: PenSquare },
  { id: 'vouchers', label: 'Danh sách Phiếu', icon: FileSpreadsheet },
  { id: 'schedule', label: 'Lịch Chụp', icon: CalendarDays },
  { id: 'settings', label: 'Cài đặt Studio', icon: Settings },
]

export function App() {
  const [settings, setSettings] = useState<StudioSettings>(() =>
    loadStudioSettings()
  )
  const [vouchers, setVouchers] = useState<Voucher[]>(() =>
    loadVouchers(loadStudioSettings())
  )
  const [activeTab, setActiveTab] = useState<AppTab>('editor')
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
  const [exportVoucherTarget, setExportVoucherTarget] = useState<Voucher | null>(
    null
  )
  const [calendarModalTargetId, setCalendarModalTargetId] = useState<
    string | null
  >(null)
  const [smartImportOpen, setSmartImportOpen] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const hiddenExportRef = useRef<HTMLDivElement | null>(null)

  const addToast = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = generateId()
      setToasts((prev) => [...prev, { id, type, text }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 4200)
    },
    []
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    saveVouchers(vouchers)
  }, [vouchers])

  useEffect(() => {
    saveStudioSettings(settings)
  }, [settings])

  const isExistingActive = vouchers.some((v) => v.id === activeVoucher.id)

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

    const displayName = normalized.customerName.trim() || normalized.code
    addToast(
      isExistingActive
        ? `Đã cập nhật phiếu của ${displayName}`
        : `Đã lưu phiếu mới của ${displayName}`
    )
  }, [activeVoucher, isExistingActive, settings.codePrefix, vouchers, addToast])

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
        })),
        items: voucher.items.map((item) => ({ ...item, id: generateId() })),
        deposits: [],
      }
      setVouchers((prev) => [duplicated, ...prev])
      setActiveVoucher(duplicated)
      setActiveTab('editor')
      addToast(`Đã nhân bản thành phiếu ${nextCode}`)
    },
    [settings.codePrefix, vouchers, addToast]
  )

  const handleDeleteVoucher = useCallback(
    (id: string) => {
      const target = vouchers.find((v) => v.id === id)
      setVouchers((prev) => prev.filter((v) => v.id !== id))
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
      setSettings(next)
      addToast('Đã lưu cài đặt Studio')
    },
    [addToast]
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
              googleCalendar: {
                ...DEFAULT_STUDIO_SETTINGS.googleCalendar,
                ...(prev.googleCalendar || {}),
                ...(parsed.settings?.googleCalendar || {}),
              },
            }))
          }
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

  return (
    <>
      <div className="app-shell no-print">
        <header className="top-nav">
          <div className="top-nav-inner">
            <button
              type="button"
              className="brand-home-btn"
              onClick={() => setActiveTab('editor')}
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
          </div>
        </header>

        <main className="app-main">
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

          {activeTab === 'settings' && (
            <StudioSettingsView
              settings={settings}
              onSave={handleSaveSettings}
              onNotify={addToast}
            />
          )}
        </main>
      </div>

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
