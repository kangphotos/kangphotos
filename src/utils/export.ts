import { domToPng } from 'modern-screenshot'

function sanitizeSegment(input: string, fallback: string): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  return cleaned || fallback
}

export function buildExportBaseName(
  brandSlug: string,
  customerName: string,
  issueDate: string
): string {
  const slug = sanitizeSegment(brandSlug || 'kangphotos', 'kangphotos').toLowerCase()
  const customer = sanitizeSegment(customerName || 'KhachHang', 'KhachHang')
  const dateCompact = (issueDate || '').replace(/[^0-9]/g, '')
  return [slug, customer, dateCompact].filter(Boolean).join('_')
}

export async function exportVoucherToPng(
  element: HTMLElement,
  brandSlug: string,
  customerName: string,
  issueDate: string
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready
  }

  const naturalWidth = element.scrollWidth || 794
  const naturalHeight = element.scrollHeight || 1123

  const baseOptions = {
    scale: 2.5,
    width: naturalWidth,
    height: naturalHeight,
    backgroundColor: '#ffffff',
    timeout: 6000,
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      boxShadow: 'none',
      borderRadius: '0',
      margin: '0',
    } as Partial<CSSStyleDeclaration>,
  }

  let dataUrl: string
  try {
    dataUrl = await domToPng(element, baseOptions)
  } catch {
    // Fallback if external webfont stylesheet is unreachable offline
    dataUrl = await domToPng(element, {
      ...baseOptions,
      font: false,
    })
  }

  const fileName = `${buildExportBaseName(brandSlug, customerName, issueDate)}.png`

  const link = document.createElement('a')
  link.download = fileName
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  return fileName
}

export function triggerPrintPdf(
  brandSlug: string,
  customerName: string,
  issueDate: string
): void {
  const prevTitle = document.title
  document.title = buildExportBaseName(brandSlug, customerName, issueDate)

  window.setTimeout(() => {
    window.print()
    window.setTimeout(() => {
      document.title = prevTitle
    }, 500)
  }, 80)
}
