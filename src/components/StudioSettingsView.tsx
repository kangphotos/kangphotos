import { useRef, useState } from 'react'
import {
  Building2,
  Landmark,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import type { ServicePreset, StudioSettings } from '../types/studio'
import { formatVND, generateId, VIETNAM_BANKS } from '../utils/format'
import { DEFAULT_STUDIO_SETTINGS } from '../utils/storage'
import { StudioLogo } from './StudioLogo'

interface StudioSettingsViewProps {
  settings: StudioSettings
  onSave: (next: StudioSettings) => void
}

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
      category: 'Gói chụp mới',
      name: 'Tên gói dịch vụ mới',
      description: 'Mô tả quyền lợi gói chụp...',
      unit: 'Gói',
      unitPrice: 1500000,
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
          <h1 className="page-title">Cài đặt KangPhotos Studio</h1>
          <p className="page-subtitle">
            Tuỳ chỉnh thông tin thương hiệu, tài khoản VietQR, quy định mặc định và bảng giá gói chụp.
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
        {/* Left column: Studio Identity + Bank & VietQR */}
        <div className="settings-col">
          <section className="form-section">
            <div className="form-section-head">
              <Building2 size={16} />
              <h2>Thương hiệu &amp; Liên hệ Studio</h2>
            </div>

            <div className="logo-upload-row">
              <StudioLogo
                logoDataUrl={draft.logoDataUrl}
                studioName={draft.studioName}
                size={64}
              />
              <div className="logo-upload-controls">
                <div className="logo-upload-title">Logo hiển thị trên phiếu</div>
                <div className="logo-upload-hint">
                  Khuyên dùng ảnh PNG nền trong hoặc vuông (tỉ lệ 1:1).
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
                <span>Tiền tố mã phiếu</span>
                <input
                  type="text"
                  value={draft.codePrefix}
                  onChange={(e) => updateField('codePrefix', e.target.value)}
                  placeholder="KP"
                />
              </label>
            </div>

            <label className="field">
              <span>Slogan / Tagline</span>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
              />
            </label>

            <div className="form-grid-2">
              <label className="field">
                <span>Hotline</span>
                <input
                  type="text"
                  value={draft.hotline}
                  onChange={(e) => updateField('hotline', e.target.value)}
                />
              </label>
              <label className="field">
                <span>Email booking</span>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Địa chỉ Studio</span>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => updateField('address', e.target.value)}
              />
            </label>

            <div className="form-grid-2">
              <label className="field">
                <span>Website</span>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => updateField('website', e.target.value)}
                />
              </label>
              <label className="field">
                <span>Người đại diện ký phiếu</span>
                <input
                  type="text"
                  value={draft.representativeName}
                  onChange={(e) =>
                    updateField('representativeName', e.target.value)
                  }
                />
              </label>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Ekip / Photographer mặc định</span>
                <input
                  type="text"
                  value={draft.defaultPhotographer}
                  onChange={(e) =>
                    updateField('defaultPhotographer', e.target.value)
                  }
                />
              </label>
              <label className="field">
                <span>Địa điểm chụp mặc định</span>
                <input
                  type="text"
                  value={draft.defaultLocation}
                  onChange={(e) =>
                    updateField('defaultLocation', e.target.value)
                  }
                />
              </label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-head">
              <Landmark size={16} />
              <h2>Ngân hàng &amp; Mã VietQR thanh toán</h2>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Ngân hàng</span>
                <select
                  value={draft.bankBin}
                  onChange={(e) => {
                    const selected = VIETNAM_BANKS.find(
                      (b) => b.bin === e.target.value
                    )
                    updateField('bankBin', e.target.value)
                    if (selected) updateField('bankName', selected.name)
                  }}
                >
                  {VIETNAM_BANKS.map((bank) => (
                    <option key={bank.bin} value={bank.bin}>
                      {bank.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Số tài khoản</span>
                <input
                  type="text"
                  value={draft.bankAccountNumber}
                  onChange={(e) =>
                    updateField('bankAccountNumber', e.target.value)
                  }
                />
              </label>
            </div>

            <label className="field">
              <span>Tên chủ tài khoản (IN HOA KHÔNG DẤU)</span>
              <input
                type="text"
                value={draft.bankAccountName}
                onChange={(e) =>
                  updateField('bankAccountName', e.target.value.toUpperCase())
                }
              />
            </label>

            <div className="checkbox-stack">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.showVietQR}
                  onChange={(e) => updateField('showVietQR', e.target.checked)}
                />
                <span>
                  Tự động tạo mã <strong>VietQR</strong> kèm số tiền &amp; mã phiếu trên Phiếu Xác Nhận
                </span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.showStamp}
                  onChange={(e) => updateField('showStamp', e.target.checked)}
                />
                <span>
                  Hiển thị <strong>dấu xác nhận trạng thái</strong> tại mục chữ ký Studio
                </span>
              </label>
            </div>
          </section>
        </div>

        {/* Right column: Default Terms + Service Price Catalog */}
        <div className="settings-col">
          <section className="form-section">
            <div className="form-section-head">
              <Building2 size={16} />
              <h2>Quy định mặc định &amp; Lời cảm ơn cuối phiếu</h2>
            </div>

            <label className="field">
              <span>Lưu ý &amp; Quy định dịch vụ mặc định (mỗi dòng 1 mục)</span>
              <textarea
                rows={6}
                value={draft.defaultTerms}
                onChange={(e) => updateField('defaultTerms', e.target.value)}
              />
            </label>

            <label className="field">
              <span>Lời cảm ơn cuối phiếu</span>
              <input
                type="text"
                value={draft.footerThankYou}
                onChange={(e) => updateField('footerThankYou', e.target.value)}
              />
            </label>
          </section>

          <section className="form-section">
            <div className="form-section-head form-section-head--between">
              <div className="form-section-head-title">
                <Layers size={16} />
                <h2>Bảng giá Gói dịch vụ mẫu ({draft.servicePresets.length})</h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={addPreset}
              >
                <Plus size={14} />
                <span>Thêm gói</span>
              </button>
            </div>

            <div className="preset-editor-list">
              {draft.servicePresets.map((preset) => (
                <div key={preset.id} className="preset-editor-item">
                  <div className="preset-editor-top">
                    <input
                      type="text"
                      value={preset.name}
                      onChange={(e) =>
                        updatePreset(preset.id, { name: e.target.value })
                      }
                      placeholder="Tên gói chụp"
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => removePreset(preset.id)}
                      aria-label="Xoá gói dịch vụ"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={preset.description}
                    onChange={(e) =>
                      updatePreset(preset.id, { description: e.target.value })
                    }
                    placeholder="Mô tả chi tiết quyền lợi gói"
                  />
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
                      <span>ĐVT</span>
                      <input
                        type="text"
                        value={preset.unit}
                        onChange={(e) =>
                          updatePreset(preset.id, { unit: e.target.value })
                        }
                      />
                    </label>
                    <label className="field field--compact">
                      <span>Đơn giá ({formatVND(preset.unitPrice)})</span>
                      <input
                        type="number"
                        step={50000}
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
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
