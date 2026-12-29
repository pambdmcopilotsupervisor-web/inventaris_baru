import { existsSync } from "fs"
import path from "path"
import PDFDocument from "pdfkit"
import { formatAsetPrintedAt } from "@/lib/aset-report-date"

export type ReportColumn = { title: string; width: number; align: "left" | "center" | "right" }
type SummaryGroup = { title: string; items: [string, number][] }

const PAGE_H = 595.28
const PAGE_W = 841.89
const MARGIN = 24
const CONTENT_W = PAGE_W - MARGIN * 2
const LOGO_SIZE = 42
const APP_LOGO_PATH = path.join(process.cwd(), "public", "pedami-logo.png")
const HAS_APP_LOGO = existsSync(APP_LOGO_PATH)

interface AsetReportPdfHeader {
  title: string
  columns: ReportColumn[]
  printedAt: string
  printedBy?: string | null
}

function drawAppLogo(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  if (!HAS_APP_LOGO) return

  doc.save()
  doc.roundedRect(x, y, size, size, 6).clip()
  doc.image(APP_LOGO_PATH, x, y, {
    cover: [size, size],
    align: "center",
    valign: "center",
  })
  doc.restore()
}

function drawAsetReportHeader(doc: PDFKit.PDFDocument, options: AsetReportPdfHeader): number {
  const y = MARGIN
  drawAppLogo(doc, MARGIN, y, LOGO_SIZE)

  const titleX = MARGIN + LOGO_SIZE + 12
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#000000").text(options.title, titleX, y + 5, {
    width: CONTENT_W - LOGO_SIZE - 12,
  })
  doc.font("Helvetica-Bold").fontSize(11).text("KOPERASI KONSUMEN PEDAMI", titleX, y + 24, {
    width: CONTENT_W - LOGO_SIZE - 12,
  })

  const metaY = y + LOGO_SIZE + 8
  doc.font("Helvetica").fontSize(8).fillColor("#475569")
  doc.text(`Dicetak pada: ${options.printedAt}`, MARGIN, metaY, {
    width: CONTENT_W / 2,
  })
  doc.text(`Dicetak oleh: ${options.printedBy ?? "Sistem"}`, MARGIN, metaY, {
    width: CONTENT_W,
    align: "right",
  })

  return metaY + 16
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number, columns: ReportColumn[]): number {
  let x = MARGIN
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#111827")
  columns.forEach((column) => {
    doc.rect(x, y, column.width, 18).fillAndStroke("#e5e7eb", "#111827")
    doc.fillColor("#111827").text(column.title, x + 3, y + 5, {
      width: column.width - 6,
      align: "center",
    })
    x += column.width
  })
  return y + 18
}

function ensureRowPage(doc: PDFKit.PDFDocument, y: number, rowHeight: number, options: AsetReportPdfHeader): number {
  if (y + rowHeight <= PAGE_H - MARGIN) return y
  doc.addPage({ size: "A4", layout: "landscape", margin: MARGIN })
  return drawTableHeader(doc, drawAsetReportHeader(doc, options), options.columns)
}

function measureRow(doc: PDFKit.PDFDocument, columns: ReportColumn[], cells: string[], bold = false): number {
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(7)
  const heights = cells.map((cell, index) => {
    const column = columns[index]
    return doc.heightOfString(cell, { width: column.width - 6, align: column.align }) + 8
  })
  return Math.max(18, ...heights)
}

function drawRow(doc: PDFKit.PDFDocument, columns: ReportColumn[], y: number, cells: string[], rowHeight: number, bold = false) {
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(7)
  let x = MARGIN
  cells.forEach((cell, index) => {
    const column = columns[index]
    doc.rect(x, y, column.width, rowHeight).strokeColor("#111827").stroke()
    doc.fillColor("#111827").text(cell, x + 3, y + 5, {
      width: column.width - 6,
      align: column.align,
    })
    x += column.width
  })
}

const SUMMARY_GAP = 10
const SUMMARY_ROW_HEIGHT = 15

function drawSummary(doc: PDFKit.PDFDocument, y: number, groups: SummaryGroup[]) {
  const width = (CONTENT_W - SUMMARY_GAP) / 2
  const countWidth = 76
  groups.forEach(({ title, items }, index) => {
    const x = MARGIN + index * (width + SUMMARY_GAP)
    const lines = [[title, "Jumlah"], ...items]
    lines.forEach(([label, count], i) => {
      const top = y + i * SUMMARY_ROW_HEIGHT
      doc.rect(x, top, width, SUMMARY_ROW_HEIGHT).fillAndStroke(i === 0 ? "#e5e7eb" : "#ffffff", "#111827")
      doc.moveTo(x + width - countWidth, top).lineTo(x + width - countWidth, top + SUMMARY_ROW_HEIGHT).stroke()
      doc.font(i === 0 ? "Helvetica-Bold" : "Helvetica").fontSize(8).fillColor("#111827")
      doc.text(String(label), x + 5, top + 4, { width: width - countWidth - 10 })
      doc.text(String(count), x + width - countWidth, top + 4, { width: countWidth, align: "center" })
    })
  })
}

interface ReportTable {
  title: string
  printedBy?: string | null
  columns: ReportColumn[]
  rows: string[][]
  totalCells: string[]
  groups?: SummaryGroup[]
}

export function generateAsetTablePdf({ title, printedBy, columns, rows, totalCells, groups = [] }: ReportTable): Promise<Buffer> {
  const options = { title, printedBy, columns, printedAt: formatAsetPrintedAt() }
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: MARGIN })
    const chunks: Buffer[] = []
    doc.on("data", (chunk: Buffer) => chunks.push(chunk))
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    doc.on("error", reject)

    let y = drawTableHeader(doc, drawAsetReportHeader(doc, options), columns)

    const totalHeight = measureRow(doc, columns, totalCells, true)
    const summaryHeight = groups.length ? SUMMARY_GAP + SUMMARY_ROW_HEIGHT * (1 + Math.max(...groups.map(group => group.items.length))) : 0
    const footerHeight = totalHeight + summaryHeight

    rows.forEach((cells, index) => {
      const height = measureRow(doc, columns, cells)
      // Sisakan ruang untuk total dan ringkasan bersama aset terakhir.
      const required = index === rows.length - 1 ? height + footerHeight : height
      y = ensureRowPage(doc, y, required, options)
      drawRow(doc, columns, y, cells, height)
      y += height
    })

    y = ensureRowPage(doc, y, footerHeight, options)
    drawRow(doc, columns, y, totalCells, totalHeight, true)
    drawSummary(doc, y + totalHeight + SUMMARY_GAP, groups)

    doc.end()
  })
}

