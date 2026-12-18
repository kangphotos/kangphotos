import { useMemo } from 'react'
import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  Cloud,
  CloudCheck,
  FilePlus2,
  FileSpreadsheet,
  PenSquare,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import type {
  AppTab,
  InternalCrewLog,
  LocalSyncMeta,
  ShootSession,
  StudioSettings,
  Voucher,
} from '../types/studio'
import {
  calculateShowFinance,
  calculateTotals,
  formatDateVN,
  formatFullDateVN,
  formatTimeRange,
  formatVND,
  getTodayISO,
  STATUS_META,
} from '../utils/format'

import { countGoogleCalendarSyncStatus } from '../utils/googleCalendar'
import {
  type RealtimeConnectionStatus,
  sanitizeRoomCode,
} from '../utils/realtimeRoomSync'
import { CustomerCrewLookup } from './CustomerCrewLookup'

interface HomeDashboardProps {
  vouchers: Voucher[]
  crewLogs: InternalCrewLog[]
  activeVoucher: Voucher
  settings: StudioSettings
  syncMeta: LocalSyncMeta
  isDriveSyncing: boolean
  isBulkCalendarSyncing: boolean
  bulkCalendarProgress: { done: number; total: number } | null
  realtimeStatus: RealtimeConnectionStatus
  isStandalone: boolean
  canNativeInstall: boolean
  onNavigate: (tab: AppTab) => void
  onCreateNewVoucher: () => void
  onEditVoucher: (voucher: Voucher) => void
  onOpenSmartImport: () => void
  onOpenCalendarSync: (voucher: Voucher) => void
  onSyncAllToGoogleCalendar: () => void
  onUpdateVoucherInternalNote: (voucherId: string, internalNote: string) => void
  onDriveSync: () => void
  onOpenPwaInstall: () => void
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void
}

function formatSyncShort(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  return `${hh}:${mm} · ${dd}/${mo}`
}

export function HomeDashboard({
  vouchers,
  crewLogs,
  activeVoucher,
  settings,
  syncMeta,
  isDriveSyncing,
  isBulkCalendarSyncing,
  bulkCalendarProgress,
  realtimeStatus,
  isStandalone,
  canNativeInstall,
  onNavigate,
  onCreateNewVoucher,
  onEditVoucher,
  onOpenSmartImport,
  onOpenCalendarSync,
  onSyncAllToGoogleCalendar,
  onUpdateVoucherInternalNote,
  onDriveSync,
  onOpenPwaInstall,
  onNotify,
}: HomeDashboardProps) {
  const todayISO = getTodayISO()
  const currentMonthPrefix = todayISO.slice(0, 7)

  const overview = useMemo(() => {
    let activeCount = 0
    let totalRemaining = 0
    let monthNetProfit = 0
    let monthCrewUnpaid = 0
    let totalActiveSessions = 0

    const upcomingSessions: Array<{
      voucher: Voucher
      session: ShootSession
    }> = []

    for (const v of vouchers) {
      if (v.status === 'cancelled') continue
      activeCount += 1
      const fin = calculateShowFinance(v)
      totalRemaining += fin.remaining

      const firstSessionDate =
        v.sessions
          .map((s) => s.date)
          .filter(Boolean)
          .sort()[0] || v.issueDate

      if (firstSessionDate.startsWith(currentMonthPrefix)) {
        monthNetProfit += fin.netProfit
        monthCrewUnpaid += fin.crewUnpaid
      }

      for (const s of v.sessions) {
        if (s.date) {
          totalActiveSessions += 1
          if (s.date >= todayISO) {
            upcomingSessions.push({ voucher: v, session: s })
          }
        }
      }
    }

    upcomingSessions.sort(
      (a, b) =>
        a.session.date.localeCompare(b.session.date) ||
        a.session.startTime.localeCompare(b.session.startTime)
    )

    const recentVouchers = vouchers
      .slice()
      .sort(
        (a, b) =>
          b.issueDate.localeCompare(a.issueDate) ||
          b.updatedAt.localeCompare(a.updatedAt)
      )
      .slice(0, 4)

    return {
      activeCount,
      totalRemaining,
      monthNetProfit,
      monthCrewUnpaid,
      totalActiveSessions,
      upcomingSessions,
      recentVouchers,
    }
  }, [vouchers, todayISO, currentMonthPrefix])

  const gcalSyncStatus = useMemo(
    () => countGoogleCalendarSyncStatus(vouchers, settings),
    [vouchers, settings]
  )

  const hasRoomSync = Boolean(
    settings.realtimeRoom.databaseUrl.trim() &&
      sanitizeRoomCode(settings.realtimeRoom.roomCode).length >= 6
  )
  const hasClientId = Boolean(settings.googleCalendar.clientId.trim())
  const hasAnySync = hasRoomSync || hasClientId
  const lastSyncLabel = formatSyncShort(syncMeta.lastDriveSyncAt)
  const nextCalendarVoucher =
    overview.upcomingSessions[0]?.voucher ?? activeVoucher

  return (
    <div className="page-container home-dashboard no-print">
      {/* Compact Command Header */}
      <section className="home-hero">
        <div className="home-hero-text">
          <div className="home-hero-date">{formatFullDateVN(todayISO)}</div>
          <h1 className="home-hero-title">
            Không gian làm việc {settings.studioName || 'KangPhotos'}
          </h1>
          <p className="home-hero-summary">
            <strong>{overview.activeCount}</strong> phiếu hoạt động ·{' '}
            <strong>{overview.upcomingSessions.length}</strong> buổi chụp sắp tới ·{' '}
            Còn phải thu{' '}
            <strong className="text-remaining tabular-nums">
              {formatVND(overview.totalRemaining)}
            </strong>
          </p>
        </div>

        <div className="home-hero-actions">
          <button
            type="button"
            id="btn-home-create-voucher"
            className="btn btn-primary"
            onClick={onCreateNewVoucher}
          >
            <FilePlus2 size={16} />
            <span>Tạo phiếu mới</span>
          </button>
          <button
            type="button"
            id="btn-home-smart-import"
            className="btn btn-accent"
            onClick={onOpenSmartImport}
          >
            <Sparkles size={16} />
            <span>Nhập nhanh từ Zalo</span>
          </button>
          <button
            type="button"
            id="btn-home-sync-all-gcal"
            className="btn btn-outline"
            disabled={isBulkCalendarSyncing || gcalSyncStatus.total === 0}
            onClick={onSyncAllToGoogleCalendar}
            title={
              gcalSyncStatus.total === 0
                ? 'Chưa có buổi chụp nào có ngày cụ thể'
                : gcalSyncStatus.pendingCount === 0
                  ? `Tất cả ${gcalSyncStatus.unchangedCount} buổi chụp đều đã đồng bộ Google Lịch và chưa có thay đổi mới`
                  : `Chỉ đồng bộ ${gcalSyncStatus.pendingCount} buổi mới hoặc vừa sửa (${gcalSyncStatus.newCount} mới, ${gcalSyncStatus.changedCount} thay đổi · bỏ qua ${gcalSyncStatus.unchangedCount} buổi không đổi)`
            }
          >
            {isBulkCalendarSyncing ? (
              <RefreshCw size={15} className="spin-icon" />
            ) : (
              <CalendarCheck2 size={15} />
            )}
            <span>
              {isBulkCalendarSyncing
                ? bulkCalendarProgress
                  ? `Đang đồng bộ ${bulkCalendarProgress.done}/${bulkCalendarProgress.total}...`
                  : 'Đang đồng bộ...'
                : gcalSyncStatus.pendingCount > 0
                  ? `Đồng bộ GG Lịch (${gcalSyncStatus.pendingCount} mới/sửa)`
                  : gcalSyncStatus.total > 0
                    ? 'Đã đồng bộ đủ GG Lịch ✓'
                    : 'Đồng bộ GG Lịch'}
            </span>
          </button>
        </div>
      </section>

      {/* Dedicated Quick Customer Lookup for Internal Crew */}
      <CustomerCrewLookup
        vouchers={vouchers}
        crewLogs={crewLogs}
        settings={settings}
        variant="inline"
        onEditVoucher={onEditVoucher}
        onOpenCalendarSync={onOpenCalendarSync}
        onUpdateVoucherInternalNote={onUpdateVoucherInternalNote}
        onNotify={onNotify}
      />

      {/* Group 01: Phiếu Xác Nhận & Khách Hàng */}
      <section className="home-group">
        <div className="home-group-head">
          <span className="home-group-index">01</span>
          <div>
            <h2 className="home-group-title">Phiếu Xác Nhận &amp; Khách hàng</h2>
            <p className="home-group-desc">
              Lập phiếu dịch vụ chuẩn A4, xuất ảnh PNG/PDF gửi khách và quản lý công nợ.
            </p>
          </div>
        </div>

        <div className="home-cards-grid home-cards-grid--3">
          <button
            type="button"
            id="home-card-editor"
            className="home-module-card"
            onClick={() => onNavigate('editor')}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--primary">
                <PenSquare size={19} />
              </div>
              <span className="home-module-badge">
                Đang mở: {activeVoucher.customerName || activeVoucher.code}
              </span>
            </div>
            <h3 className="home-module-title">Tạo &amp; Sửa Phiếu Dịch Vụ</h3>
            <p className="home-module-desc">
              Soạn phiếu xác nhận nhiều buổi chụp, nhiều đợt cọc, xem trước A4 trực tiếp, xuất PNG &amp; in PDF.
            </p>
            <span className="home-module-cta">
              Mở trình soạn phiếu <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-smart-import"
            className="home-module-card"
            onClick={onOpenSmartImport}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--accent">
                <Sparkles size={19} />
              </div>
              <span className="home-module-badge home-module-badge--accent">
                Tự điền trong 5 giây
              </span>
            </div>
            <h3 className="home-module-title">Nhập nhanh từ văn bản</h3>
            <p className="home-module-desc">
              Dán tin nhắn chốt lịch Zalo/Messenger để tự nhận diện khách hàng, buổi chụp, giá viết tắt (3tr, 500k) và cọc.
            </p>
            <span className="home-module-cta">
              Dán nội dung tổng hợp <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-vouchers"
            className="home-module-card"
            onClick={() => onNavigate('vouchers')}
          >
            <div className="home-module-top">
              <div className="home-module-icon">
                <FileSpreadsheet size={19} />
              </div>
              <span className="home-module-badge tabular-nums">
                {vouchers.length} phiếu
              </span>
            </div>
            <h3 className="home-module-title">Danh sách Phiếu &amp; Công nợ</h3>
            <p className="home-module-desc">
              Tra cứu nhanh theo tên khách/SĐT, lọc trạng thái cọc, xuất PNG/PDF hàng loạt và sao lưu tệp JSON.
            </p>
            <span className="home-module-cta">
              Xem tất cả phiếu <ArrowRight size={14} />
            </span>
          </button>
        </div>
      </section>

      {/* Group 02: Lịch Chụp, Ekip & Tài chính */}
      <section className="home-group">
        <div className="home-group-head">
          <span className="home-group-index">02</span>
          <div>
            <h2 className="home-group-title">Lịch Chụp, Điều phối Ekip &amp; Tài chính</h2>
            <p className="home-group-desc">
              Quản lý lịch đa buổi, gửi lời mời Google Lịch / Gmail cho thợ và tổng kết bảng công cuối tháng.
            </p>
          </div>
        </div>

        <div className="home-cards-grid home-cards-grid--2">
          <button
            type="button"
            id="home-card-schedule"
            className="home-module-card"
            onClick={() => onNavigate('schedule')}
          >
            <div className="home-module-top">
              <div className="home-module-icon">
                <CalendarDays size={19} />
              </div>
              <span className="home-module-badge tabular-nums">
                {overview.upcomingSessions.length} buổi sắp tới
              </span>
            </div>
            <h3 className="home-module-title">Lịch Chụp Studio</h3>
            <p className="home-module-desc">
              Lịch tháng hiển thị từng buổi chụp (Nhà Gái, Nhà Trai, Tiệc cưới...), xem địa điểm, khung giờ và ekip phụ trách.
            </p>
            <span className="home-module-cta">
              Mở lịch tháng <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-crew"
            className="home-module-card"
            onClick={() => onNavigate('crew')}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--accent">
                <ClipboardList size={19} />
              </div>
              <span className="home-module-badge home-module-badge--accent tabular-nums">
                {crewLogs.length > 0 ? `${crewLogs.length} lưu riêng` : 'Theo tháng & ngày'}
              </span>
            </div>
            <h3 className="home-module-title">Ekip Nội Bộ (Theo tháng &amp; ngày)</h3>
            <p className="home-module-desc">
              Lưu riêng thông tin phân công ekip, ghi chú hậu trường, thiết bị &amp; điều phối từng buổi — sắp xếp rõ ràng theo từng tháng và từng ngày riêng.
            </p>
            <span className="home-module-cta">
              Mở mục Ekip nội bộ <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-staff"
            className="home-module-card"
            onClick={() => onNavigate('staff')}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--primary">
                <Users size={19} />
              </div>
              <span className="home-module-badge tabular-nums">
                {settings.teamMembers.length} nhân sự
              </span>
            </div>
            <h3 className="home-module-title">Quản lý Nhân sự &amp; Mã QR</h3>
            <p className="home-module-desc">
              Danh sách ekip đầy đủ — bấm từng nhân sự để xem SĐT, Gmail, bảng lương chi tiết theo từng tháng và mã QR chuyển khoản.
            </p>
            <span className="home-module-cta">
              Mở danh sách nhân sự <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-gcal"
            className="home-module-card"
            onClick={() => onOpenCalendarSync(nextCalendarVoucher)}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--accent">
                <CalendarCheck2 size={19} />
              </div>
              <span className="home-module-badge tabular-nums">
                {gcalSyncStatus.pendingCount > 0
                  ? `${gcalSyncStatus.pendingCount} buổi mới/sửa`
                  : 'Đã đồng bộ đủ ✓'}
              </span>
            </div>
            <h3 className="home-module-title">Gửi Google Lịch &amp; Gmail Team</h3>
            <p className="home-module-desc">
              Mời thợ qua Google Calendar (tự ghi lịch khi xác nhận), gửi Gmail kèm file .ics và kiểm tra ai đã xác nhận.
            </p>
            <span className="home-module-cta">
              Gửi lịch cho phiếu {nextCalendarVoucher.customerName || nextCalendarVoucher.code}{' '}
              <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-payroll"
            className="home-module-card"
            onClick={() => onNavigate('payroll')}
          >
            <div className="home-module-top">
              <div className="home-module-icon home-module-icon--green">
                <Wallet size={19} />
              </div>
              <span className="home-module-badge home-module-badge--green tabular-nums">
                Lãi tháng này: {formatVND(overview.monthNetProfit)}
              </span>
            </div>
            <h3 className="home-module-title">Chấm công Ekip &amp; Lợi nhuận</h3>
            <p className="home-module-desc">
              Tính cát-xê từng show, chi phí phát sinh, biểu đồ 12 tháng, tổng kết bảng công cuối tháng &amp; xuất CSV/Excel.
            </p>
            <span className="home-module-cta">
              {overview.monthCrewUnpaid > 0
                ? `Còn nợ công ekip ${formatVND(overview.monthCrewUnpaid)}`
                : 'Mở bảng công & lợi nhuận'}{' '}
              <ArrowRight size={14} />
            </span>
          </button>
        </div>
      </section>

      {/* Group 03: Cài đặt Studio & Đồng bộ PC ↔ Điện thoại */}
      <section className="home-group">
        <div className="home-group-head">
          <span className="home-group-index">03</span>
          <div>
            <h2 className="home-group-title">Cấu hình Studio &amp; Đồng bộ Thiết bị</h2>
            <p className="home-group-desc">
              Tuỳ chỉnh thương hiệu, bảng giá, đội ngũ ekip và giữ dữ liệu luôn đồng nhất giữa PC và điện thoại.
            </p>
          </div>
        </div>

        <div className="home-cards-grid home-cards-grid--3">
          <button
            type="button"
            id="home-card-settings"
            className="home-module-card home-module-card--compact"
            onClick={() => onNavigate('settings')}
          >
            <div className="home-module-top">
              <div className="home-module-icon">
                <Settings size={18} />
              </div>
              <span className="home-module-badge">
                {settings.servicePresets.length} gói mẫu · {settings.teamMembers.length} ekip
              </span>
            </div>
            <h3 className="home-module-title">Cài đặt Studio &amp; Bảng giá</h3>
            <p className="home-module-desc">
              Chỉnh tên Studio, địa chỉ, logo, màu nhấn phiếu, điều khoản mặc định, bảng giá mẫu và cát-xê mặc định của team.
            </p>
            <span className="home-module-cta">
              Mở cài đặt Studio <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-drive-sync"
            className="home-module-card home-module-card--compact"
            onClick={() =>
              hasAnySync ? onDriveSync() : onNavigate('settings')
            }
            disabled={isDriveSyncing}
          >
            <div className="home-module-top">
              <div
                className={`home-module-icon ${realtimeStatus === 'connected' || lastSyncLabel || hasRoomSync ? 'home-module-icon--green' : 'home-module-icon--accent'}`}
              >
                {realtimeStatus === 'connected' || lastSyncLabel ? (
                  <CloudCheck size={18} />
                ) : (
                  <Cloud size={18} />
                )}
              </div>
              <span
                className={`home-module-badge ${realtimeStatus === 'connected' || lastSyncLabel || hasRoomSync ? 'home-module-badge--green' : ''}`}
              >
                {isDriveSyncing
                  ? 'Đang đồng bộ...'
                  : hasRoomSync
                    ? lastSyncLabel
                      ? `Đã đồng bộ · ${lastSyncLabel}`
                      : realtimeStatus === 'connected'
                        ? 'Đã kết nối Cloud ✓'
                        : 'Mã phòng Cloud · Sẵn sàng'
                    : lastSyncLabel
                      ? `Đã đồng bộ · ${lastSyncLabel}`
                      : hasClientId
                        ? 'Sẵn sàng đồng bộ'
                        : 'Chưa cấu hình'}
              </span>
            </div>
            <h3 className="home-module-title">
              Đồng bộ PC ↔ Điện thoại (Cloud)
            </h3>
            <p className="home-module-desc">
              {hasRoomSync
                ? 'Đồng bộ 2 chiều qua Mã phòng Cloud khi bạn bấm nút (không chạy ngầm, không cần đăng nhập mail).'
                : 'Đồng bộ dữ liệu bằng Mã phòng Cloud (không cần đăng nhập Gmail) hoặc Google Drive khi bạn bấm nút.'}
            </p>
            <span className="home-module-cta">
              {hasRoomSync
                ? 'Đồng bộ phòng ngay'
                : hasClientId
                  ? 'Đồng bộ ngay với Google Drive'
                  : 'Thiết lập Mã phòng Cloud'}{' '}
              <ArrowRight size={14} />
            </span>
          </button>

          <button
            type="button"
            id="home-card-pwa"
            className="home-module-card home-module-card--compact"
            onClick={onOpenPwaInstall}
          >
            <div className="home-module-top">
              <div
                className={`home-module-icon ${isStandalone ? 'home-module-icon--green' : 'home-module-icon--primary'}`}
              >
                <Smartphone size={18} />
              </div>
              <span
                className={`home-module-badge ${isStandalone ? 'home-module-badge--green' : canNativeInstall ? 'home-module-badge--accent' : ''}`}
              >
                {isStandalone
                  ? 'Đang chạy chế độ App ✓'
                  : canNativeInstall
                    ? 'Cài đặt 1 chạm'
                    : 'iPhone & Android · Offline'}
              </span>
            </div>
            <h3 className="home-module-title">Cài App điện thoại (PWA Offline)</h3>
            <p className="home-module-desc">
              Cài trực tiếp lên màn hình chính iPhone/Android để mở toàn màn hình và xem lịch, tạo phiếu ngay cả khi mất mạng lúc đi show.
            </p>
            <span className="home-module-cta">
              {isStandalone
                ? 'Xem trạng thái Offline'
                : canNativeInstall
                  ? 'Cài App KangPhotos ngay'
                  : 'Xem hướng dẫn cài đặt'}{' '}
              <ArrowRight size={14} />
            </span>
          </button>
        </div>
      </section>

      {/* Bottom Live Snapshot: Upcoming Sessions & Recent Vouchers */}
      <section className="home-snapshot-grid">
        <div className="home-snapshot-card">
          <div className="home-snapshot-head">
            <h3>Lịch chụp sắp tới</h3>
            <button
              type="button"
              className="btn-link-sm"
              onClick={() => onNavigate('schedule')}
            >
              Xem lịch tháng →
            </button>
          </div>
          {overview.upcomingSessions.length === 0 ? (
            <div className="agenda-empty">
              Chưa có buổi chụp sắp tới. Bấm “Tạo phiếu mới” để đặt lịch.
            </div>
          ) : (
            <div className="upcoming-list">
              {overview.upcomingSessions.slice(0, 4).map(({ voucher, session }) => (
                <button
                  key={session.id}
                  type="button"
                  className="upcoming-row"
                  onClick={() => onEditVoucher(voucher)}
                >
                  <div className="upcoming-date-col">
                    <span className="tabular-nums">
                      {formatDateVN(session.date).slice(0, 5)}
                    </span>
                    <small className="tabular-nums">{session.startTime}</small>
                  </div>
                  <div className="upcoming-info-col">
                    <div className="upcoming-name">
                      {voucher.customerName || voucher.code} · {session.title}
                    </div>
                    <div className="upcoming-service">
                      {formatTimeRange(session.startTime, session.endTime)}
                      {session.location ? ` · ${session.location}` : ''}
                    </div>
                  </div>
                  <span
                    className={`status-badge ${STATUS_META[voucher.status].badgeClass}`}
                  >
                    {STATUS_META[voucher.status].label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="home-snapshot-card">
          <div className="home-snapshot-head">
            <h3>Phiếu gần đây</h3>
            <button
              type="button"
              className="btn-link-sm"
              onClick={() => onNavigate('vouchers')}
            >
              Xem danh sách ({vouchers.length}) →
            </button>
          </div>
          {overview.recentVouchers.length === 0 ? (
            <div className="agenda-empty">Chưa có phiếu xác nhận nào.</div>
          ) : (
            <div className="upcoming-list">
              {overview.recentVouchers.map((v) => {
                const totals = calculateTotals(v)
                return (
                  <button
                    key={v.id}
                    type="button"
                    className="upcoming-row"
                    onClick={() => onEditVoucher(v)}
                  >
                    <div className="upcoming-info-col">
                      <div className="upcoming-name">
                        {v.customerName || 'Khách lẻ'}
                      </div>
                      <div className="upcoming-service tabular-nums">
                        {v.sessions.length} buổi · Lập {formatDateVN(v.issueDate)}
                        {v.customerPhone ? ` · ${v.customerPhone}` : ''}
                      </div>
                    </div>
                    <div className="home-recent-right">
                      <strong className="tabular-nums">
                        {formatVND(totals.grandTotal)}
                      </strong>
                      <span
                        className={`home-recent-rem tabular-nums ${totals.remaining === 0 ? 'text-paid' : 'text-remaining'}`}
                      >
                        {totals.remaining === 0
                          ? 'Đã thanh toán đủ'
                          : `Còn ${formatVND(totals.remaining)}`}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
