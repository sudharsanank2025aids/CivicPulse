const PDFDocument = require('pdfkit')

const PDF_REPORT_ROW_LIMIT = 10000
const TAMIL_RANGE = /[\u0B80-\u0BFF]/

const formatPdfText = (value) =>
  TAMIL_RANGE.test(String(value ?? ''))
    ? '[Tamil text unavailable in PDF]'
    : String(value ?? '')

const formatDate = (value) => {
  if (!value) return 'Not selected'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not selected' : date.toISOString().slice(0, 10)
}

const formatReportTitle = (type) =>
  `${type.charAt(0).toUpperCase()}${type.slice(1)} report`

const createReportPdf = async ({ type, headers, rows, dateRange, generatedAt }) => {
  const selectedRows = rows.slice(0, PDF_REPORT_ROW_LIMIT)
  const doc = new PDFDocument({
    autoFirstPage: true,
    bufferPages: true,
    margins: { top: 48, bottom: 48, left: 36, right: 36 },
    size: 'A4',
    layout: 'landscape',
  })
  const chunks = []

  const pdfBuffer = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const columnWidth = pageWidth / headers.length
  const startX = doc.page.margins.left
  const bottomY = doc.page.height - doc.page.margins.bottom
  const title = formatReportTitle(type)

  doc.info.Title = `CivicPulse ${title}`
  doc.info.Author = 'CivicPulse'
  doc.info.Subject = `CivicPulse ${type} report`
  doc.font('Helvetica')

  const drawHeader = () => {
    doc.fontSize(18).fillColor('#0f766e').text(title, startX, 36, {
      width: pageWidth,
    })
    doc.fontSize(9).fillColor('#475569')
    doc.text(`Generated: ${generatedAt.toISOString()}`, startX, doc.y, { width: pageWidth })
    doc.text(
      `Selected date range: ${formatDate(dateRange.from)} to ${formatDate(dateRange.to)}`,
      startX,
      doc.y,
      { width: pageWidth },
    )
    doc.moveDown()
  }

  const drawTableHeader = () => {
    const y = doc.y
    doc.rect(startX, y, pageWidth, 26).fill('#0f766e')
    doc.fillColor('#ffffff').fontSize(8)
    headers.forEach((header, index) => {
      doc.text(formatPdfText(header), startX + index * columnWidth + 4, y + 7, {
        width: columnWidth - 8,
        height: 16,
        ellipsis: true,
      })
    })
    doc.y = y + 26
  }

  drawHeader()
  drawTableHeader()

  selectedRows.forEach((row) => {
    const rowHeight = 28
    if (doc.y + rowHeight > bottomY) {
      doc.addPage()
      drawHeader()
      drawTableHeader()
    }

    const y = doc.y
    doc.rect(startX, y, pageWidth, rowHeight).fill('#f8fafc')
    doc.fillColor('#334155').fontSize(7)
    row.forEach((value, index) => {
      doc.text(formatPdfText(value), startX + index * columnWidth + 4, y + 6, {
        width: columnWidth - 8,
        height: rowHeight - 12,
        ellipsis: true,
      })
    })
    doc.y = y + rowHeight
  })

  if (!selectedRows.length) {
    doc.fillColor('#64748b').fontSize(10).text('No records for this period.', startX, doc.y)
  }

  const range = doc.bufferedPageRange()
  for (let page = range.start; page < range.start + range.count; page += 1) {
    doc.switchToPage(page)
    doc.fillColor('#64748b').fontSize(8)
    doc.text(
      `Page ${page - range.start + 1} of ${range.count}`,
      startX,
      doc.page.height - doc.page.margins.bottom + 18,
      { align: 'right', width: pageWidth },
    )
  }

  doc.end()
  const buffer = await pdfBuffer
  return buffer
}

module.exports = { createReportPdf, PDF_REPORT_ROW_LIMIT }
