import { useRef, useState } from 'react'
import {
  Building2,
  FileText,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import type { ServicePreset, StudioSettings } from '../types/studio'
import { formatVND, generateId } from '../utils/format'
import { DEFAULT_STUDIO_SETTINGS } from '../utils/storage'
import { StudioLogo } from './StudioLogo'

interface StudioSettingsViewProps {
  settings: StudioSettings
  onSave: (next: StudioSettings) => void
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
}: StudioSettingsViewProps) {
  const [draft, setDraft] = useState<StudioSettings>(settings)
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  const updateField = <K extends keyof StudioSettings>(
    field: K,
    value: StudioSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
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

  return (
    <div className="page-container no-print">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Cài đặt Studio</h1>
          <p className="page-subtitle">
            Tuỳ chỉnh thông tin KangPhotos, logo, màu nhấn phiếu, điều khoản mặc định và bảng giá nhanh.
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
        {/* Left column: Studio Identity & Theme */}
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

        {/* Right column: Service Presets */}
        <div className="settings-col">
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
