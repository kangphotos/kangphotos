import { useRef, useState } from 'react'
import {
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Layers,
  LogOut,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import type {
  GoogleCalendarSettings,
  ServicePreset,
  StudioSettings,
  TeamMember,
} from '../types/studio'
import { formatVND, generateId } from '../utils/format'
import {
  hasActiveGoogleSession,
  requestGoogleCalendarToken,
  signOutGoogleCalendar,
} from '../utils/googleCalendar'
import { DEFAULT_STUDIO_SETTINGS } from '../utils/storage'
import { StudioLogo } from './StudioLogo'

interface StudioSettingsViewProps {
  settings: StudioSettings
  onSave: (next: StudioSettings) => void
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
  onSave,
  onNotify,
}: StudioSettingsViewProps) {
  const [draft, setDraft] = useState<StudioSettings>(settings)
  const [showGcalGuide, setShowGcalGuide] = useState(false)
  const [isTestingGoogle, setIsTestingGoogle] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(() =>
    hasActiveGoogleSession(settings.googleCalendar.clientId)
  )
  const logoInputRef = useRef<HTMLInputElement | null>(null)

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
                    <div className="form-grid-3">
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

          {/* Google Calendar Integration */}
          <section className="form-section" id="section-google-calendar">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <CalendarCheck2 size={16} />
                <h2>Liên kết Google Calendar (Gửi lịch qua Email)</h2>
              </div>
              {googleConnected && (
                <span className="gcal-status-pill is-connected">
                  <CheckCircle2 size={12} />
                  <span>Đã kết nối</span>
                </span>
              )}
            </div>

            <p className="section-helper-text">
              <strong>Cách 1 (Mở Google Lịch / Mở Gmail / Tải .ics)</strong> luôn hoạt động ngay không cần cài đặt. Dán thêm <strong>Google OAuth Client ID</strong> bên dưới để bật <strong>Cách 2 (Đồng bộ Google Lịch 1-click, đọc trạng thái xác nhận RSVP và gửi Gmail HTML kèm .ics trực tiếp)</strong>.
            </p>

            <label className="field">
              <span>Google OAuth 2.0 Web Client ID (tuỳ chọn cho Cách 2)</span>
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
                    Vào <strong>APIs &amp; Services → Library</strong> → tìm và bấm <strong>Enable</strong> cho cả <strong>Google Calendar API</strong> và <strong>Gmail API</strong>.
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
                    Copy <strong>Client ID</strong> dán vào ô phía trên và bấm <strong>Lưu cài đặt</strong>.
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
