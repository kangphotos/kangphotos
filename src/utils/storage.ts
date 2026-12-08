import type { ServicePreset, StudioSettings, Voucher } from '../types/studio'
import { addDaysISO, generateId, getTodayISO } from './format'

const SETTINGS_KEY = 'kangphotos_studio_settings_v1'
const VOUCHERS_KEY = 'kangphotos_studio_vouchers_v1'

export const DEFAULT_SERVICE_PRESETS: ServicePreset[] = [
  {
    id: 'preset-prewedding-studio',
    category: 'Cưới & Cặp đôi',
    name: 'Gói Chụp Pre-Wedding Studio Premium',
    description:
      '02 concept studio, 02 trang phục cưới + makeup làm tóc cô dâu chú rể, 25 ảnh chỉnh sửa chi tiết, bàn giao toàn bộ file gốc.',
    unit: 'Gói',
    unitPrice: 4800000,
  },
  {
    id: 'preset-profile-pro',
    category: 'Chân dung & Profile',
    name: 'Gói Chụp Profile Doanh Nhân / Cá Nhân',
    description:
      'Thời lượng 90 phút tại studio, 02 layout ánh sáng, hỗ trợ tạo dáng, 10 ảnh retouch cao cấp & toàn bộ file chọn lọc.',
    unit: 'Gói',
    unitPrice: 1850000,
  },
  {
    id: 'preset-family',
    category: 'Gia đình & Em bé',
    name: 'Gói Chụp Ảnh Gia Đình Hạnh Phúc',
    description:
      'Tối đa 5 thành viên, 02 phông nền tùy chọn, 18 ảnh chỉnh sửa màu mịn, tặng 01 ảnh để bàn khung gỗ 20x30cm.',
    unit: 'Gói',
    unitPrice: 2900000,
  },
  {
    id: 'preset-lookbook',
    category: 'Thương mại & Lookbook',
    name: 'Gói Chụp Lookbook Thời Trang (Nửa ngày)',
    description:
      'Thời lượng 4 giờ tại studio, bao gồm thiết bị đèn Profoto/Godox, hỗ trợ styling cơ bản, 35 ảnh chỉnh màu thương mại.',
    unit: 'Ca',
    unitPrice: 3600000,
  },
  {
    id: 'preset-makeup',
    category: 'Dịch vụ cộng thêm',
    name: 'Makeup & Làm Tóc Chuyên Nghiệp',
    description: 'Trang điểm theo tone concept và thay đổi kiểu tóc trong buổi chụp.',
    unit: 'Lượt',
    unitPrice: 650000,
  },
  {
    id: 'preset-photobook',
    category: 'In ấn & Thành phẩm',
    name: 'In Album Photobook Mở Phẳng 25x25cm (20 trang)',
    description: 'Giấy lụa cao cấp chống trầy, bìa vải linen dập nổi tên khách hàng.',
    unit: 'Cuốn',
    unitPrice: 950000,
  },
  {
    id: 'preset-frame',
    category: 'In ấn & Thành phẩm',
    name: 'Ảnh Phóng Lớn Ép Gỗ / Tráng Gương 60x90cm',
    description: 'Mực in chính hãng bền màu, tặng kèm móc treo hoàn thiện.',
    unit: 'Tấm',
    unitPrice: 550000,
  },
  {
    id: 'preset-extra-retouch',
    category: 'Dịch vụ cộng thêm',
    name: 'Chỉnh Sửa Ảnh Chi Tiết Thêm (Retouch)',
    description: 'Chỉnh sửa da, vóc dáng và màu sắc theo yêu cầu riêng.',
    unit: 'Ảnh',
    unitPrice: 80000,
  },
]

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  studioName: 'KANGPHOTOS STUDIO',
  tagline: 'PHOTOGRAPHY • PORTRAIT • COMMERCIAL VISUAL',
  hotline: '0938 686 999',
  email: 'booking@kangphotos.vn',
  address: '128 Nguyễn Thị Minh Khai, Phường Võ Thị Sáu, Quận 3, TP. HCM',
  website: 'kangphotos.vn',
  facebook: 'fb.com/kangphotos.studio',
  logoDataUrl: null,
  codePrefix: 'KP',
  defaultPhotographer: 'Khang Nguyễn (Lead Photographer)',
  defaultLocation: 'KangPhotos Studio — Phòng chụp 01, Quận 3',
  representativeName: 'Nguyễn Minh Khang',
  bankBin: '970422',
  bankName: 'MB Bank (Quân Đội)',
  bankAccountNumber: '0938686999',
  bankAccountName: 'NGUYEN MINH KHANG',
  showVietQR: true,
  showStamp: true,
  defaultTerms: [
    '1. Quý khách vui lòng đặt cọc 30% – 50% tổng giá trị gói chụp để giữ lịch và sắp xếp ekip.',
    '2. Trường hợp thay đổi lịch chụp, vui lòng thông báo trước tối thiểu 48 giờ (hỗ trợ dời lịch miễn phí 01 lần trong vòng 30 ngày).',
    '3. File gốc xem chọn ảnh được gửi qua Google Drive trong vòng 24 giờ sau buổi chụp; ảnh chỉnh sửa hoàn thiện bàn giao sau 05 – 07 ngày làm việc kể từ ngày khách chọn ảnh.',
    '4. Quý khách thanh toán phần chi phí còn lại ngay sau khi kết thúc buổi chụp hoặc trước khi nhận bộ ảnh chỉnh sửa hoàn thiện.',
  ].join('\n'),
  footerThankYou:
    'Cảm ơn Quý khách đã tin tưởng lựa chọn KangPhotos Studio — Nơi lưu giữ trọn vẹn từng khoảnh khắc đáng giá!',
  servicePresets: DEFAULT_SERVICE_PRESETS,
}

export function createSampleVouchers(settings: StudioSettings): Voucher[] {
  const today = getTodayISO()
  const ym = today.slice(0, 7).replace('-', '')
  const nowIso = new Date().toISOString()

  return [
    {
      id: generateId(),
      code: `${settings.codePrefix}-${ym}-001`,
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: today,
      status: 'deposited',
      customerName: 'Trần Ngọc Minh Anh & Lê Quốc Bảo',
      customerPhone: '0909 452 818',
      customerEmail: 'minhanh.tran@gmail.com',
      customerAddress: 'Quận Bình Thạnh, TP. HCM',
      shootDate: addDaysISO(today, 2),
      shootStartTime: '09:00',
      shootEndTime: '12:30',
      shootLocation: 'KangPhotos Studio — Phòng chụp 01 (Concept Hàn Quốc tối giản)',
      photographer: 'Khang Nguyễn & Ekip Makeup Linh Chi',
      conceptNote: 'Concept trắng kem tối giản + ánh sáng cửa sổ tự nhiên, chuẩn bị hoa tươi tulip trắng.',
      items: [
        {
          id: generateId(),
          name: 'Gói Chụp Pre-Wedding Studio Premium',
          description:
            '02 concept studio, 02 bộ váy/vest cao cấp, makeup & làm tóc, 25 ảnh retouch chi tiết + toàn bộ file gốc.',
          unit: 'Gói',
          quantity: 1,
          unitPrice: 4800000,
        },
        {
          id: generateId(),
          name: 'In Album Photobook Mở Phẳng 25x25cm (20 trang)',
          description: 'Bìa vải linen kem ép kim tên cô dâu chú rể, giấy lụa cao cấp.',
          unit: 'Cuốn',
          quantity: 1,
          unitPrice: 950000,
        },
        {
          id: generateId(),
          name: 'Ảnh Phóng Lớn Tráng Gương 60x90cm',
          description: 'Ép khung viền mảnh màu champagne đặt cổng tiệc.',
          unit: 'Tấm',
          quantity: 1,
          unitPrice: 550000,
        },
      ],
      discountType: 'amount',
      discountValue: 300000,
      depositAmount: 2500000,
      depositMethod: 'transfer',
      depositDate: today,
      deliveryDate: addDaysISO(today, 9),
      terms: settings.defaultTerms,
      internalNote: 'Khách hẹn thử váy trước 1 ngày lúc 15:00.',
    },
    {
      id: generateId(),
      code: `${settings.codePrefix}-${ym}-002`,
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: addDaysISO(today, -1),
      status: 'pending',
      customerName: 'Nguyễn Hoàng Nam',
      customerPhone: '0918 773 204',
      customerEmail: 'hoangnam.ceo@novacorp.vn',
      customerAddress: 'Quận 1, TP. HCM',
      shootDate: addDaysISO(today, 4),
      shootStartTime: '14:00',
      shootEndTime: '16:00',
      shootLocation: 'KangPhotos Studio — Phòng chụp 02',
      photographer: 'Khang Nguyễn',
      conceptNote: 'Profile doanh nhân LinkedIn & báo chí, phông xám đậm + phông trắng sáng.',
      items: [
        {
          id: generateId(),
          name: 'Gói Chụp Profile Doanh Nhân / Cá Nhân',
          description:
            '90 phút chụp studio, 02 layout ánh sáng, 10 ảnh retouch cao cấp & toàn bộ file gốc.',
          unit: 'Gói',
          quantity: 1,
          unitPrice: 1850000,
        },
        {
          id: generateId(),
          name: 'Makeup & Tạo Kiểu Tóc Nam Tự Nhiên',
          description: 'Che khuyết điểm nhẹ và tạo kiểu tóc gọn gàng trước khi lên đèn.',
          unit: 'Lượt',
          quantity: 1,
          unitPrice: 450000,
        },
      ],
      discountType: 'percent',
      discountValue: 0,
      depositAmount: 0,
      depositMethod: 'transfer',
      depositDate: '',
      deliveryDate: addDaysISO(today, 8),
      terms: settings.defaultTerms,
      internalNote: 'Đã gửi phiếu chờ khách chuyển cọc 1.000.000đ.',
    },
    {
      id: generateId(),
      code: `${settings.codePrefix}-${ym}-003`,
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: addDaysISO(today, -3),
      status: 'shot',
      customerName: 'Gia đình chị Phạm Thu Hà',
      customerPhone: '0983 221 906',
      customerEmail: 'thuha.pham@gmail.com',
      customerAddress: 'TP. Thủ Đức, TP. HCM',
      shootDate: today,
      shootStartTime: '09:30',
      shootEndTime: '11:30',
      shootLocation: 'KangPhotos Studio — Phòng chụp 01',
      photographer: 'Tuấn Kiệt & Trợ lý Ánh Sáng',
      conceptNote: 'Gia đình 4 người (2 bé 3 tuổi & 6 tuổi), tone trang phục màu be & denim.',
      items: [
        {
          id: generateId(),
          name: 'Gói Chụp Ảnh Gia Đình Hạnh Phúc',
          description: '02 phông nền ấm áp, 18 ảnh retouch, tặng 01 ảnh để bàn khung gỗ 20x30cm.',
          unit: 'Gói',
          quantity: 1,
          unitPrice: 2900000,
        },
        {
          id: generateId(),
          name: 'Chỉnh Sửa Ảnh Chi Tiết Thêm (Retouch)',
          description: 'Khách chọn thêm 05 ảnh gia đình mở rộng.',
          unit: 'Ảnh',
          quantity: 5,
          unitPrice: 80000,
        },
      ],
      discountType: 'amount',
      discountValue: 0,
      depositAmount: 1500000,
      depositMethod: 'transfer',
      depositDate: addDaysISO(today, -3),
      deliveryDate: addDaysISO(today, 6),
      terms: settings.defaultTerms,
      internalNote: 'Đã chụp xong sáng nay, khách rất ưng ý. Đang gửi link chọn ảnh.',
    },
    {
      id: generateId(),
      code: `${settings.codePrefix}-${ym}-004`,
      createdAt: nowIso,
      updatedAt: nowIso,
      issueDate: addDaysISO(today, -7),
      status: 'completed',
      customerName: 'Thương hiệu Thời Trang SORA Atelier',
      customerPhone: '0902 558 391',
      customerEmail: 'creative@sora-atelier.vn',
      customerAddress: 'Quận 3, TP. HCM',
      shootDate: addDaysISO(today, -4),
      shootStartTime: '13:00',
      shootEndTime: '17:30',
      shootLocation: 'KangPhotos Studio — Sảnh lớn (Cyclorama)',
      photographer: 'Khang Nguyễn',
      conceptNote: 'Bộ sưu tập Thu Đông 2026 — 12 look, ánh sáng editorial tương phản mềm.',
      items: [
        {
          id: generateId(),
          name: 'Gói Chụp Lookbook Thời Trang (Nửa ngày)',
          description: '4 giờ studio, đèn Profoto, 35 ảnh chỉnh màu thương mại chuẩn in ấn & social.',
          unit: 'Ca',
          quantity: 1,
          unitPrice: 3600000,
        },
        {
          id: generateId(),
          name: 'Makeup & Làm Tóc Người Mẫu (2 layout)',
          description: 'Makeup tone editorial + đổi kiểu tóc giữa ca.',
          unit: 'Lượt',
          quantity: 1,
          unitPrice: 950000,
        },
      ],
      discountType: 'percent',
      discountValue: 5,
      depositAmount: 4322500,
      depositMethod: 'transfer',
      depositDate: addDaysISO(today, -4),
      deliveryDate: addDaysISO(today, -1),
      terms: settings.defaultTerms,
      internalNote: 'Đã bàn giao đủ file high-res & xuất biên nhận hoàn tất.',
    },
  ]
}

export function loadStudioSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_STUDIO_SETTINGS
    const parsed = JSON.parse(raw) as Partial<StudioSettings>
    return {
      ...DEFAULT_STUDIO_SETTINGS,
      ...parsed,
      servicePresets:
        Array.isArray(parsed.servicePresets) && parsed.servicePresets.length > 0
          ? parsed.servicePresets
          : DEFAULT_SERVICE_PRESETS,
    }
  } catch {
    return DEFAULT_STUDIO_SETTINGS
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadVouchers(settings: StudioSettings): Voucher[] {
  try {
    const raw = localStorage.getItem(VOUCHERS_KEY)
    if (!raw) {
      const samples = createSampleVouchers(settings)
      localStorage.setItem(VOUCHERS_KEY, JSON.stringify(samples))
      return samples
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed as Voucher[]
  } catch {
    return []
  }
}

export function saveVouchers(vouchers: Voucher[]): void {
  localStorage.setItem(VOUCHERS_KEY, JSON.stringify(vouchers))
}

export function createBlankVoucher(
  settings: StudioSettings,
  code: string,
  shootDate?: string
): Voucher {
  const today = getTodayISO()
  const nowIso = new Date().toISOString()
  const defaultPreset = settings.servicePresets[0]

  return {
    id: generateId(),
    code,
    createdAt: nowIso,
    updatedAt: nowIso,
    issueDate: today,
    status: 'pending',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    customerAddress: '',
    shootDate: shootDate || addDaysISO(today, 3),
    shootStartTime: '09:00',
    shootEndTime: '11:30',
    shootLocation: settings.defaultLocation,
    photographer: settings.defaultPhotographer,
    conceptNote: '',
    items: defaultPreset
      ? [
          {
            id: generateId(),
            name: defaultPreset.name,
            description: defaultPreset.description,
            unit: defaultPreset.unit,
            quantity: 1,
            unitPrice: defaultPreset.unitPrice,
          },
        ]
      : [
          {
            id: generateId(),
            name: 'Gói Chụp Ảnh Studio',
            description: '',
            unit: 'Gói',
            quantity: 1,
            unitPrice: 2000000,
          },
        ],
    discountType: 'amount',
    discountValue: 0,
    depositAmount: 0,
    depositMethod: 'transfer',
    depositDate: today,
    deliveryDate: addDaysISO(shootDate || addDaysISO(today, 3), 7),
    terms: settings.defaultTerms,
    internalNote: '',
  }
}
