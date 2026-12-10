import { useRef, useState } from 'react'
import {
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Dices,
  Eye,
  EyeOff,
  FileText,
  Layers,
  LogOut,
  Palette,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import type {
  GoogleCalendarSettings,
  LocalSyncMeta,
  RealtimeRoomSettings,
  ServicePreset,
  StudioSettings,
  TeamMember,
} from '../types/studio'
import { formatVND, generateId } from '../utils/format'
import {
  GOOGLE_CALENDAR_COLORS,
  hasActiveGoogleSession,
  requestGoogleCalendarToken,
  signOutGoogleCalendar,
} from '../utils/googleCalendar'
import {
  buildMobileSyncLink,
  type DriveSyncMode,
} from '../utils/googleDriveSync'
import {
  buildRealtimeMobileLink,
  FIREBASE_RULES_SNIPPET,
  generateRandomRoomCode,
  type RealtimeConnectionStatus,
  sanitizeRoomCode,
} from '../utils/realtimeRoomSync'
import { DEFAULT_STUDIO_SETTINGS } from '../utils/storage'
import { StudioLogo } from './StudioLogo'

interface StudioSettingsViewProps {
  settings: StudioSettings
  syncMeta: LocalSyncMeta
  isDriveSyncing: boolean
  realtimeStatus: RealtimeConnectionStatus
  onSave: (next: StudioSettings) => void
  onDriveSync: (
    mode: DriveSyncMode,
    settingsOverride?: StudioSettings,
    provider?: 'auto' | 'room' | 'drive'
  ) => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

const ACCENT_SWATCHES = [
  { label: 'KangPhotos Magenta', hex: '#9B2D9E' },
  { label: 'Rose Berry', hex: '#BE185D' },
  { label: 'Classic Charcoal', hex: '#18181B' },
  { label: 'Royal Indigo', hex: '#4338CA' },
  { label: 'Studio Teal', hex: '#0F766E' },
]

export function StudioSettingsView({
  settings,
  syncMeta,
  isDriveSyncing,
  realtimeStatus,
  onSave,
  onDriveSync,
  onNotify,
}: StudioSettingsViewProps) {
  const [draft, setDraft] = useState<StudioSettings>(settings)
  const [showGcalGuide, setShowGcalGuide] = useState(false)
  const [showFirebaseGuide, setShowFirebaseGuide] = useState(false)
  const [showRoomCode, setShowRoomCode] = useState(false)
  const [isTestingGoogle, setIsTestingGoogle] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(() =>
    hasActiveGoogleSession(settings.googleCalendar.clientId)
  )
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  const formatSyncTimestamp = (iso: string | null) => {
    if (!iso) return 'Chưa đồng bộ lần nào'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return 'Chưa đồng bộ'
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const mo = String(d.getMonth() + 1).padStart(2, '0')
    return `${hh}:${mm} · ${dd}/${mo}/${d.getFullYear()}`
  }

  const currentOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://kangphotos.github.io'

  const updateField = <K extends keyof StudioSettings>(
    field: K,
    value: StudioSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
  }

  const updateGoogleField = <K extends keyof GoogleCalendarSettings>(
    field: K,
    value: GoogleCalendarSettings[K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      googleCalendar: {
        ...prev.googleCalendar,
        [field]: value,
      },
    }))
  }

  const updateRoomField = <K extends keyof RealtimeRoomSettings>(
    field: K,
    value: RealtimeRoomSettings[K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      realtimeRoom: {
        ...prev.realtimeRoom,
        [field]: value,
      },
    }))
  }

  const roomReady =
    Boolean(draft.realtimeRoom.databaseUrl.trim()) &&
    sanitizeRoomCode(draft.realtimeRoom.roomCode).length >= 6

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField('logoDataUrl', reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  // --- Team Members ---
  const addTeamMember = () => {
    const next: TeamMember = {
      id: generateId(),
      name: '',
      role: 'Photographer',
      email: '',
      phone: '',
    }
    updateField('teamMembers', [...draft.teamMembers, next])
  }

  const updateTeamMember = (id: string, patch: Partial<TeamMember>) => {
    updateField(
      'teamMembers',
      draft.teamMembers.map((m) => (m.id === id ? { ...m, ...patch } : m))
    )
  }

  const removeTeamMember = (id: string) => {
    updateField(
      'teamMembers',
      draft.teamMembers.filter((m) => m.id !== id)
    )
  }

  // --- Service Presets ---
  const updatePreset = (id: string, patch: Partial<ServicePreset>) => {
    updateField(
      'servicePresets',
      draft.servicePresets.map((p) => (p.id === id ? { ...p, ...patch } : p))
    )
  }

  const addPreset = () => {
    const next: ServicePreset = {
      id: generateId(),
      category: 'Dịch vụ mới',
      description: 'Tên dịch vụ mới',
      unitPrice: 3000000,
      defaultQuantity: 1,
      detailLine: '',
    }
    updateField('servicePresets', [...draft.servicePresets, next])
  }

  const removePreset = (id: string) => {
    updateField(
      'servicePresets',
      draft.servicePresets.filter((p) => p.id !== id)
    )
  }

  const handleResetDefaults = () => {
    setDraft(DEFAULT_STUDIO_SETTINGS)
    onSave(DEFAULT_STUDIO_SETTINGS)
  }

  const handleTestGoogleConnect = async () => {
    const clientId = draft.googleCalendar.clientId.trim()
    if (!clientId) {
      onNotify('Vui lòng nhập Google OAuth Client ID trước.', 'info')
      return
    }
    setIsTestingGoogle(true)
    try {
      await requestGoogleCalendarToken(clientId, true)
      setGoogleConnected(true)
      onSave(draft)
      onNotify('Kết nối Google Calendar thành công!', 'success')
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Kết nối Google thất bại.'
      onNotify(msg, 'error')
    } finally {
      setIsTestingGoogle(false)
    }
  }

  const handleDisconnectGoogle = () => {
    signOutGoogleCalendar()
    setGoogleConnected(false)
    onNotify('Đã ngắt phiên đăng nhập Google Calendar.', 'info')
  }

  const copyOrigin = (originText: string) => {
    navigator.clipboard?.writeText(originText).then(
      () => onNotify(`Đã sao chép: ${originText}`, 'info'),
      () => onNotify(originText, 'info')
    )
  }

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Cài đặt Studio</h1>
          <p className="page-subtitle">
            Tuỳ chỉnh thông tin KangPhotos, đội ngũ thành viên team, liên kết Google Lịch và bảng giá dịch vụ.
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleResetDefaults}
          >
            <RotateCcw size={15} />
            <span>Khôi phục mặc định</span>
          </button>
          <button
            type="button"
            id="btn-save-settings"
            className="btn btn-primary"
            onClick={() => onSave(draft)}
          >
            <Save size={16} />
            <span>Lưu cài đặt</span>
          </button>
        </div>
      </div>

      <div className="settings-grid">
        {/* Left column: Studio Identity, Theme, Terms */}
        <div className="settings-col">
          <section className="form-section">
            <div className="form-section-head">
              <Building2 size={16} />
              <h2>Thông tin Studio trên phiếu</h2>
            </div>

            <div className="logo-upload-row">
              <StudioLogo
                logoDataUrl={draft.logoDataUrl}
                studioName={draft.studioName}
                size={60}
              />
              <div className="logo-upload-controls">
                <div className="logo-upload-title">Logo hiển thị góc trái phiếu</div>
                <div className="logo-upload-hint">
                  Mặc định dùng logo vuông đen “Taken by Kangphotos”. Có thể tải ảnh PNG/JPG vuông.
                </div>
                <div className="logo-upload-buttons">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <Upload size={14} />
                    <span>Tải logo lên</span>
                  </button>
                  {draft.logoDataUrl && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => updateField('logoDataUrl', null)}
                    >
                      Dùng logo mặc định
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleLogoUpload(file)
                      e.target.value = ''
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Tên Studio</span>
                <input
                  id="input-studio-name"
                  type="text"
                  value={draft.studioName}
                  onChange={(e) => updateField('studioName', e.target.value)}
                />
              </label>
              <label className="field">
                <span>Định danh (tên file xuất PNG)</span>
                <input
                  type="text"
                  value={draft.brandSlug}
                  onChange={(e) => updateField('brandSlug', e.target.value)}
                  placeholder="kangphotos"
                />
              </label>
            </div>

            <label className="field">
              <span>Địa chỉ Studio</span>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="435 Ngô Gia Tự - Hải An - Hải Phòng"
              />
            </label>

            <div className="form-grid-2">
              <label className="field">
                <span>Số điện thoại</span>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                />
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </label>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Địa điểm mặc định khi thêm buổi</span>
                <input
                  type="text"
                  value={draft.defaultLocation}
                  onChange={(e) =>
                    updateField('defaultLocation', e.target.value)
                  }
                />
              </label>
              <label className="field">
                <span>Tiền tố mã phiếu nội bộ</span>
                <input
                  type="text"
                  value={draft.codePrefix}
                  onChange={(e) => updateField('codePrefix', e.target.value)}
                  placeholder="KP"
                />
              </label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-head">
              <Palette size={16} />
              <h2>Màu nhấn &amp; Chân trang phiếu</h2>
            </div>

            <div className="swatch-row">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  className={`swatch-btn ${draft.accentColor.toLowerCase() === sw.hex.toLowerCase() ? 'is-active' : ''}`}
                  onClick={() => updateField('accentColor', sw.hex)}
                  title={sw.label}
                >
                  <span
                    className="swatch-dot"
                    style={{ background: sw.hex }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
              <label className="color-picker-chip" title="Chọn màu tuỳ chỉnh">
                <input
                  type="color"
                  value={draft.accentColor}
                  onChange={(e) => updateField('accentColor', e.target.value)}
                />
                <span>{draft.accentColor.toUpperCase()}</span>
              </label>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Chân trang trái</span>
                <input
                  type="text"
                  value={draft.footerLeftText}
                  onChange={(e) =>
                    updateField('footerLeftText', e.target.value)
                  }
                />
              </label>
              <label className="field">
                <span>Chân trang phải</span>
                <input
                  type="text"
                  value={draft.footerRightText}
                  onChange={(e) =>
                    updateField('footerRightText', e.target.value)
                  }
                />
              </label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-head">
              <FileText size={16} />
              <h2>Điều khoản &amp; Nội dung xác nhận mặc định</h2>
            </div>

            <label className="field">
              <span>Điều khoản mặc định (mỗi dòng 1 mục)</span>
              <textarea
                rows={4}
                value={draft.defaultTerms}
                onChange={(e) => updateField('defaultTerms', e.target.value)}
              />
            </label>

            <label className="field">
              <span>Đoạn xác nhận phía trên khung chữ ký khách hàng</span>
              <textarea
                rows={2}
                value={draft.confirmationNote}
                onChange={(e) =>
                  updateField('confirmationNote', e.target.value)
                }
              />
            </label>
          </section>
        </div>

        {/* Right column: Team Members, Google Calendar API, Service Presets */}
        <div className="settings-col">
          {/* Team Members Roster */}
          <section className="form-section">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <Users size={16} />
                <h2>Thành viên Team nhận lịch qua Email ({draft.teamMembers.length})</h2>
              </div>
              <button
                type="button"
                id="btn-add-team-member"
                className="btn btn-outline btn-sm"
                onClick={addTeamMember}
              >
                <Plus size={14} />
                <span>Thêm thành viên</span>
              </button>
            </div>

            <p className="section-helper-text">
              Thêm email các Photographer, Videographer, Makeup... để phân công cho từng buổi chụp và tự động mời qua Google Lịch.
            </p>

            <div className="preset-editor-list">
              {draft.teamMembers.length === 0 ? (
                <div className="inline-empty">
                  Chưa có thành viên nào. Nhấn “Thêm thành viên” để tạo danh sách ekip.
                </div>
              ) : (
                draft.teamMembers.map((member) => (
                  <div key={member.id} className="preset-editor-item">
                    <div className="preset-editor-top">
                      <input
                        type="text"
                        value={member.name}
                        onChange={(e) =>
                          updateTeamMember(member.id, { name: e.target.value })
                        }
                        placeholder="Tên thành viên (VD: Quang Hưng)"
                      />
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => removeTeamMember(member.id)}
                        aria-label="Xoá thành viên"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="form-grid-2">
                      <label className="field field--compact">
                        <span>Vai trò</span>
                        <input
                          type="text"
                          value={member.role}
                          onChange={(e) =>
                            updateTeamMember(member.id, {
                              role: e.target.value,
                            })
                          }
                          placeholder="Photo / Video / Flycam"
                        />
                      </label>
                      <label className="field field--compact">
                        <span>Cát-xê mặc định / show (VNĐ)</span>
                        <input
                          type="number"
                          min={0}
                          step={100000}
                          value={member.defaultFee ?? 0}
                          onChange={(e) =>
                            updateTeamMember(member.id, {
                              defaultFee: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          placeholder="1500000"
                        />
                      </label>
                      <label className="field field--compact">
                        <span>Email nhận lịch *</span>
                        <input
                          type="email"
                          value={member.email}
                          onChange={(e) =>
                            updateTeamMember(member.id, {
                              email: e.target.value,
                            })
                          }
                          placeholder="ten@gmail.com"
                        />
                      </label>
                      <label className="field field--compact">
                        <span>Số điện thoại</span>
                        <input
                          type="tel"
                          value={member.phone || ''}
                          onChange={(e) =>
                            updateTeamMember(member.id, {
                              phone: e.target.value,
                            })
                          }
                          placeholder="Tuỳ chọn"
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Realtime Cloud Room Sync (Firebase RTDB + Room Code, No Login) */}
          <section className="form-section" id="section-realtime-room">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <Radio size={16} />
                <h2>Đồng bộ Realtime PC ↔ Điện thoại (Mã phòng Cloud)</h2>
              </div>
              <span
                className={`gcal-status-pill ${realtimeStatus === 'connected' ? 'is-connected' : realtimeStatus === 'error' ? 'is-error' : ''}`}
              >
                {realtimeStatus === 'connected' && (
                  <span className="realtime-dot" aria-hidden="true" />
                )}
                <span>
                  {realtimeStatus === 'connected'
                    ? 'Đã kết nối · Bấm nút để đồng bộ'
                    : realtimeStatus === 'error'
                      ? 'Lỗi kết nối'
                      : 'Không cần đăng nhập mail'}
                </span>
              </span>
            </div>

            <p className="section-helper-text">
              Dùng <strong>Firebase Realtime Database</strong> miễn phí kết hợp <strong>Mã phòng Studio</strong> bí mật. <strong>Không cần đăng nhập Gmail</strong> — chỉ đồng bộ 2 chiều khi bạn bấm biểu tượng Đám mây ở góc trên hoặc nút đồng bộ bên dưới (không tự chạy ngầm).
            </p>

            <div className="drive-sync-panel">
              <div className="drive-sync-panel-head">
                <div className="drive-sync-title">
                  <Cloud size={15} />
                  <span>Phòng đồng bộ Cloud (thủ công)</span>
                </div>
                <span className="drive-sync-time">
                  {formatSyncTimestamp(syncMeta.lastDriveSyncAt)}
                </span>
              </div>

              <label className="field field--compact">
                <span>Firebase Realtime Database URL</span>
                <input
                  id="input-room-db-url"
                  type="url"
                  value={draft.realtimeRoom.databaseUrl}
                  onChange={(e) =>
                    updateRoomField('databaseUrl', e.target.value.trim())
                  }
                  placeholder="https://kangphotos-sync-default-rtdb.asia-southeast1.firebasedatabase.app"
                />
              </label>

              <label className="field field--compact">
                <span>Mã phòng Studio bí mật (tối thiểu 6 ký tự)</span>
                <div className="pin-input-wrap">
                  <input
                    id="input-room-code"
                    type={showRoomCode ? 'text' : 'password'}
                    value={draft.realtimeRoom.roomCode}
                    onChange={(e) =>
                      updateRoomField('roomCode', e.target.value)
                    }
                    placeholder="vd: kangphotos-2026"
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setShowRoomCode((p) => !p)}
                    title={showRoomCode ? 'Ẩn mã phòng' : 'Hiện mã phòng'}
                    aria-label={showRoomCode ? 'Ẩn mã phòng' : 'Hiện mã phòng'}
                  >
                    {showRoomCode ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button
                    type="button"
                    id="btn-generate-room-code"
                    className="icon-btn"
                    onClick={() => {
                      const code = generateRandomRoomCode()
                      updateRoomField('roomCode', code)
                      setShowRoomCode(true)
                      onNotify(`Đã tạo mã phòng mới: ${code}`, 'info')
                    }}
                    title="Tạo mã phòng ngẫu nhiên khó đoán"
                    aria-label="Tạo mã phòng ngẫu nhiên"
                  >
                    <Dices size={14} />
                  </button>
                </div>
              </label>

              <div className="drive-sync-buttons">
                <button
                  type="button"
                  id="btn-room-merge"
                  className="btn btn-accent btn-sm"
                  disabled={isDriveSyncing || !roomReady}
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('merge', draft, 'room')
                  }}
                >
                  <RefreshCw
                    size={14}
                    className={isDriveSyncing ? 'spin-icon' : ''}
                  />
                  <span>
                    {isDriveSyncing
                      ? 'Đang đồng bộ...'
                      : 'Đồng bộ ngay (2 chiều)'}
                  </span>
                </button>
                <button
                  type="button"
                  id="btn-room-pull"
                  className="btn btn-outline btn-sm"
                  disabled={isDriveSyncing || !roomReady}
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('pull', draft, 'room')
                  }}
                >
                  <CloudDownload size={14} />
                  <span>Tải từ phòng về máy</span>
                </button>
                <button
                  type="button"
                  id="btn-room-push"
                  className="btn btn-outline btn-sm"
                  disabled={isDriveSyncing || !roomReady}
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('push', draft, 'room')
                  }}
                >
                  <CloudUpload size={14} />
                  <span>Đẩy máy này lên phòng</span>
                </button>
              </div>

              {roomReady && (
                <div className="mobile-link-box">
                  <div className="mobile-link-info">
                    <Smartphone size={14} />
                    <span>
                      <strong>Kết nối 1 chạm cho điện thoại:</strong> Gửi link này qua Zalo → mở trên iPhone/Android là tự vào đúng phòng Studio &amp; đồng bộ Realtime, <strong>không cần đăng nhập mail</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    id="btn-copy-room-link"
                    className="btn btn-soft btn-xs"
                    onClick={() => copyOrigin(buildRealtimeMobileLink(draft))}
                  >
                    <Copy size={12} />
                    <span>Copy link phòng</span>
                  </button>
                </div>
              )}
            </div>

            <div className="gcal-settings-actions">
              <button
                type="button"
                id="btn-toggle-firebase-guide"
                className="btn btn-soft btn-sm"
                onClick={() => setShowFirebaseGuide((prev) => !prev)}
              >
                <ShieldCheck size={14} />
                <span>
                  {showFirebaseGuide
                    ? 'Ẩn hướng dẫn tạo Firebase (60 giây)'
                    : 'Xem hướng dẫn tạo Firebase miễn phí (60 giây, không cần viết code)'}
                </span>
                {showFirebaseGuide ? (
                  <ChevronUp size={14} />
                ) : (
                  <ChevronDown size={14} />
                )}
              </button>
            </div>

            {showFirebaseGuide && (
              <div className="gcal-guide-box apps-script-guide">
                <ol>
                  <li>
                    Mở <strong>console.firebase.google.com</strong> → bấm <strong>Create a project</strong> (đặt tên <code>kangphotos-sync</code>, tắt Google Analytics cho nhanh).
                  </li>
                  <li>
                    Ở menu trái chọn <strong>Build → Realtime Database → Create Database</strong> → chọn khu vực <strong>Singapore (asia-southeast1)</strong> → chọn <strong>Start in test mode</strong> → <strong>Enable</strong>.
                  </li>
                  <li>
                    Copy đường dẫn <strong>Database URL</strong> ở ngay đầu bảng (dạng <code>https://...firebasedatabase.app</code>) dán vào ô phía trên, đặt <strong>Mã phòng bí mật</strong> rồi bấm <strong>Đồng bộ ngay</strong>!
                  </li>
                  <li>
                    <em>Khuyên dùng (để không bao giờ hết hạn sau 30 ngày &amp; bảo mật tuyệt đối):</em> Sang tab <strong>Rules</strong> trong Firebase Realtime Database, dán đoạn Rules bên dưới rồi bấm <strong>Publish</strong>.
                  </li>
                </ol>

                <div className="code-snippet-box">
                  <div className="code-snippet-bar">
                    <span>Firebase Realtime Database · Rules (không hết hạn)</span>
                    <button
                      type="button"
                      id="btn-copy-firebase-rules"
                      className="btn btn-primary btn-xs"
                      onClick={() => {
                        navigator.clipboard?.writeText(FIREBASE_RULES_SNIPPET).then(
                          () =>
                            onNotify(
                              'Đã sao chép Firebase Rules! Dán vào tab Rules và bấm Publish.'
                            ),
                          () => onNotify('Không thể copy tự động', 'error')
                        )
                      }}
                    >
                      <Copy size={12} />
                      <span>Copy Rules</span>
                    </button>
                  </div>
                  <pre className="code-snippet-pre">
                    <code>{FIREBASE_RULES_SNIPPET}</code>
                  </pre>
                </div>
              </div>
            )}
          </section>

          {/* Google Integration: Calendar + Gmail + Drive OAuth (Optional) */}
          <section className="form-section" id="section-google-calendar">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <CalendarCheck2 size={16} />
                <h2>Liên kết Google (Lịch · Gmail · Đồng bộ Drive PC ↔ Điện thoại)</h2>
              </div>
              {googleConnected && (
                <span className="gcal-status-pill is-connected">
                  <CheckCircle2 size={12} />
                  <span>Đã kết nối</span>
                </span>
              )}
            </div>

            <p className="section-helper-text">
              Dùng <strong>chung 1 Google OAuth Client ID</strong> (miễn phí) cho cả 3 tính năng: <strong>Đồng bộ dữ liệu PC ↔ Điện thoại qua Google Drive</strong>, <strong>Google Calendar API + RSVP</strong> và <strong>Gmail API</strong>.
            </p>

            <label className="field">
              <span>Google OAuth 2.0 Web Client ID</span>
              <input
                id="input-gcal-client-id"
                type="text"
                value={draft.googleCalendar.clientId}
                onChange={(e) =>
                  updateGoogleField('clientId', e.target.value.trim())
                }
                placeholder="1234567890-xxxx.apps.googleusercontent.com"
              />
            </label>

            {/* Google Drive Cross-Device Sync Box */}
            <div className="drive-sync-panel">
              <div className="drive-sync-panel-head">
                <div className="drive-sync-title">
                  <Cloud size={15} />
                  <span>Đồng bộ đám mây Google Drive (PC ↔ Điện thoại)</span>
                </div>
                <span className="drive-sync-time">
                  {formatSyncTimestamp(syncMeta.lastDriveSyncAt)}
                </span>
              </div>
              <p className="drive-sync-desc">
                Lưu an toàn vào thư mục ứng dụng riêng trên Google Drive của bạn (<code>appDataFolder</code>). Gộp thông minh phiếu &amp; cài đặt mới nhất giữa PC và điện thoại khi bạn bấm nút đồng bộ.
              </p>

              <div className="drive-sync-buttons">
                <button
                  type="button"
                  id="btn-settings-drive-merge"
                  className="btn btn-accent btn-sm"
                  disabled={
                    isDriveSyncing || !draft.googleCalendar.clientId.trim()
                  }
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('merge', draft, 'drive')
                  }}
                >
                  <RefreshCw
                    size={14}
                    className={isDriveSyncing ? 'spin-icon' : ''}
                  />
                  <span>
                    {isDriveSyncing
                      ? 'Đang đồng bộ...'
                      : 'Đồng bộ ngay (2 chiều)'}
                  </span>
                </button>
                <button
                  type="button"
                  id="btn-settings-drive-pull"
                  className="btn btn-outline btn-sm"
                  disabled={
                    isDriveSyncing || !draft.googleCalendar.clientId.trim()
                  }
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('pull', draft, 'drive')
                  }}
                  title="Tải dữ liệu từ Google Drive về máy này"
                >
                  <CloudDownload size={14} />
                  <span>Tải từ Drive</span>
                </button>
                <button
                  type="button"
                  id="btn-settings-drive-push"
                  className="btn btn-outline btn-sm"
                  disabled={
                    isDriveSyncing || !draft.googleCalendar.clientId.trim()
                  }
                  onClick={() => {
                    onSave(draft)
                    onDriveSync('push', draft, 'drive')
                  }}
                  title="Đẩy dữ liệu máy này lên ghi đè Google Drive"
                >
                  <CloudUpload size={14} />
                  <span>Đẩy lên Drive</span>
                </button>
              </div>

              {draft.googleCalendar.clientId.trim() && (
                <div className="mobile-link-box">
                  <div className="mobile-link-info">
                    <Smartphone size={14} />
                    <span>
                      <strong>Mở nhanh trên điện thoại:</strong> Gửi link này qua Zalo để tự điền sẵn Client ID trên điện thoại (không cần gõ tay).
                    </span>
                  </div>
                  <button
                    type="button"
                    id="btn-copy-mobile-link"
                    className="btn btn-soft btn-xs"
                    onClick={() =>
                      copyOrigin(
                        buildMobileSyncLink(draft.googleCalendar.clientId)
                      )
                    }
                  >
                    <Copy size={12} />
                    <span>Copy link điện thoại</span>
                  </button>
                </div>
              )}
            </div>

            <div className="form-grid-3">
              <label className="field field--compact">
                <span>Calendar ID</span>
                <input
                  type="text"
                  value={draft.googleCalendar.calendarId}
                  onChange={(e) =>
                    updateGoogleField('calendarId', e.target.value)
                  }
                  placeholder="primary"
                />
              </label>
              <label className="field field--compact">
                <span>Gửi email thông báo</span>
                <select
                  value={draft.googleCalendar.sendUpdates}
                  onChange={(e) =>
                    updateGoogleField(
                      'sendUpdates',
                      e.target.value as GoogleCalendarSettings['sendUpdates']
                    )
                  }
                >
                  <option value="all">Gửi tất cả thành viên</option>
                  <option value="externalOnly">Chỉ email ngoài tổ chức</option>
                  <option value="none">Không gửi email</option>
                </select>
              </label>
              <label className="field field--compact">
                <span>Nhắc lịch trước (phút)</span>
                <input
                  type="number"
                  min={5}
                  step={15}
                  value={draft.googleCalendar.reminderMinutes}
                  onChange={(e) =>
                    updateGoogleField(
                      'reminderMinutes',
                      Math.max(5, Number(e.target.value) || 60)
                    )
                  }
                />
              </label>
            </div>

            <div className="gcal-color-rules-box" id="box-gcal-color-rules">
              <label className="checkbox-row">
                <input
                  id="checkbox-gcal-auto-color"
                  type="checkbox"
                  checked={draft.googleCalendar.autoColorByTime}
                  onChange={(e) =>
                    updateGoogleField('autoColorByTime', e.target.checked)
                  }
                />
                <span>
                  <strong>Tự động đổi màu Google Lịch theo giờ bắt đầu</strong> (ví dụ: từ 12:00 dùng màu Cà chua, trước 12:00 để màu mặc định)
                </span>
              </label>

              {draft.googleCalendar.autoColorByTime && (
                <div className="form-grid-3">
                  <label className="field field--compact">
                    <span>Mốc giờ đổi màu</span>
                    <input
                      id="input-gcal-split-time"
                      type="time"
                      value={draft.googleCalendar.afternoonSplitTime || '12:00'}
                      onChange={(e) =>
                        updateGoogleField(
                          'afternoonSplitTime',
                          e.target.value || '12:00'
                        )
                      }
                    />
                  </label>

                  <label className="field field--compact">
                    <span>
                      Trước {draft.googleCalendar.afternoonSplitTime || '12:00'} (Ca sáng)
                    </span>
                    <div className="gcal-color-select-wrap">
                      <span
                        className="gcal-color-dot"
                        style={{
                          background:
                            GOOGLE_CALENDAR_COLORS.find(
                              (c) => c.id === draft.googleCalendar.morningColorId
                            )?.hex || '#4285F4',
                        }}
                        aria-hidden="true"
                      />
                      <select
                        id="select-gcal-morning-color"
                        value={draft.googleCalendar.morningColorId}
                        onChange={(e) =>
                          updateGoogleField('morningColorId', e.target.value)
                        }
                      >
                        {GOOGLE_CALENDAR_COLORS.map((c) => (
                          <option key={c.id || 'default'} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>

                  <label className="field field--compact">
                    <span>
                      Từ {draft.googleCalendar.afternoonSplitTime || '12:00'} trở đi
                    </span>
                    <div className="gcal-color-select-wrap">
                      <span
                        className="gcal-color-dot"
                        style={{
                          background:
                            GOOGLE_CALENDAR_COLORS.find(
                              (c) =>
                                c.id === draft.googleCalendar.afternoonColorId
                            )?.hex || '#D50000',
                        }}
                        aria-hidden="true"
                      />
                      <select
                        id="select-gcal-afternoon-color"
                        value={draft.googleCalendar.afternoonColorId}
                        onChange={(e) =>
                          updateGoogleField('afternoonColorId', e.target.value)
                        }
                      >
                        {GOOGLE_CALENDAR_COLORS.map((c) => (
                          <option key={c.id || 'default'} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                </div>
              )}
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.googleCalendar.includeCustomerEmail}
                onChange={(e) =>
                  updateGoogleField('includeCustomerEmail', e.target.checked)
                }
              />
              <span>
                Mời thêm cả <strong>email khách hàng</strong> (nếu có) vào sự kiện Google Calendar
              </span>
            </label>

            <div className="gcal-settings-actions">
              <button
                type="button"
                id="btn-test-gcal-connect"
                className="btn btn-soft btn-sm"
                disabled={isTestingGoogle || !draft.googleCalendar.clientId.trim()}
                onClick={handleTestGoogleConnect}
              >
                <CalendarCheck2 size={14} />
                <span>
                  {isTestingGoogle
                    ? 'Đang kết nối Google...'
                    : googleConnected
                      ? 'Kết nối lại Google'
                      : 'Kết nối & Kiểm tra Google'}
                </span>
              </button>
              {googleConnected && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleDisconnectGoogle}
                >
                  <LogOut size={14} />
                  <span>Ngắt kết nối</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowGcalGuide((prev) => !prev)}
              >
                {showGcalGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>Hướng dẫn lấy Client ID (3 phút)</span>
              </button>
            </div>

            {showGcalGuide && (
              <div className="gcal-guide-box">
                <ol>
                  <li>
                    Mở <strong>Google Cloud Console</strong> → Tạo project mới (VD: <code>KangPhotos</code>).
                  </li>
                  <li>
                    Vào <strong>APIs &amp; Services → Library</strong> → bật (<strong>Enable</strong>) cả 3 API: <strong>Google Drive API</strong> (đồng bộ PC ↔ điện thoại), <strong>Google Calendar API</strong> và <strong>Gmail API</strong>.
                  </li>
                  <li>
                    Vào <strong>OAuth consent screen</strong> → chọn <strong>External</strong> → thêm email của bạn vào mục <strong>Test users</strong>.
                  </li>
                  <li>
                    Vào <strong>Credentials → Create Credentials → OAuth client ID</strong> → chọn <strong>Web application</strong>.
                  </li>
                  <li>
                    Ở mục <strong>Authorized JavaScript origins</strong>, thêm domain sau:
                    <div className="origin-copy-row">
                      <code>https://kangphotos.github.io</code>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Sao chép"
                        onClick={() => copyOrigin('https://kangphotos.github.io')}
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                    {currentOrigin !== 'https://kangphotos.github.io' && (
                      <div className="origin-copy-row">
                        <code>{currentOrigin}</code>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Sao chép"
                          onClick={() => copyOrigin(currentOrigin)}
                        >
                          <Copy size={13} />
                        </button>
                      </div>
                    )}
                  </li>
                  <li>
                    Copy <strong>Client ID</strong> dán vào ô phía trên, bấm <strong>Lưu cài đặt</strong> → dùng nút <strong>Copy link điện thoại</strong> gửi sang điện thoại để đăng nhập &amp; đồng bộ 2 máy!
                  </li>
                </ol>
              </div>
            )}
          </section>

          {/* Service Presets */}
          <section className="form-section">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <Layers size={16} />
                <h2>Bảng giá dịch vụ mẫu ({draft.servicePresets.length})</h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={addPreset}
              >
                <Plus size={14} />
                <span>Thêm dịch vụ</span>
              </button>
            </div>

            <div className="preset-editor-list">
              {draft.servicePresets.map((preset) => (
                <div key={preset.id} className="preset-editor-item">
                  <div className="preset-editor-top">
                    <input
                      type="text"
                      value={preset.description}
                      onChange={(e) =>
                        updatePreset(preset.id, { description: e.target.value })
                      }
                      placeholder="Tên hạng mục (VD: Photo, Video)"
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => removePreset(preset.id)}
                      aria-label="Xoá dịch vụ"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid-3">
                    <label className="field field--compact">
                      <span>Nhóm</span>
                      <input
                        type="text"
                        value={preset.category}
                        onChange={(e) =>
                          updatePreset(preset.id, { category: e.target.value })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>SL mặc định</span>
                      <input
                        type="number"
                        min={1}
                        value={preset.defaultQuantity}
                        onChange={(e) =>
                          updatePreset(preset.id, {
                            defaultQuantity: Math.max(
                              1,
                              Number(e.target.value) || 1
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Đơn giá ({formatVND(preset.unitPrice)})</span>
                      <input
                        type="number"
                        step={100000}
                        min={0}
                        value={preset.unitPrice}
                        onChange={(e) =>
                          updatePreset(preset.id, {
                            unitPrice: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </label>
                  </div>
                  <label className="field field--compact">
                    <span>Dòng tự chèn vào NỘI DUNG DỊCH VỤ (tuỳ chọn)</span>
                    <input
                      type="text"
                      value={preset.detailLine || ''}
                      onChange={(e) =>
                        updatePreset(preset.id, { detailLine: e.target.value })
                      }
                      placeholder="VD: 1 Chụp truyền thống"
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
