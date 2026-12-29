import { formatAsetPrintedAt } from "@/lib/aset-report-date"
import { generateAsetTablePdf, type ReportColumn } from "@/lib/aset-report-table-pdf"

export type RecapColumn = ReportColumn & { wch: number; rupiah?: boolean }
type Cells = (string | number)[]

interface Recap {
  name: string
  printedBy: string
  columns: RecapColumn[]
  data: Cells[]
  totals: Cells
  summary?: { title: string; items: [string, number][] }
}

export async function exportAsetRecap(format: "pdf" | "excel", { name, printedBy, columns, data, totals, summary }: Recap): Promise<Buffer> {
  const title = name.toUpperCase()
  if (format === "pdf") {
    const text = (value: string | number, index: number) =>
      columns[index].rupiah && typeof value === "number" ? `Rp ${value.toLocaleString("id-ID")}` : String(value)
    return generateAsetTablePdf({
      title, printedBy, columns, rows: data.map(cells => cells.map(text)), totalCells: totals.map(text),
      groups: summary ? [summary] : [],
    })
  }

  const { utils, write } = await import("xlsx")
  const sheet = utils.aoa_to_sheet([
    [title],
    ["KOPERASI KONSUMEN PEDAMI"],
    [`Dicetak pada: ${formatAsetPrintedAt()}`],
    [`Dicetak oleh: ${printedBy}`],
    columns.map(column => column.title),
    ...data,
    totals,
    ...(summary ? [[], ["", "", summary.title, "Jumlah"], ...summary.items.map(item => ["", "", ...item])] : []),
  ])
  sheet["!cols"] = columns.map(({ wch }) => ({ wch }))
  sheet["!autofilter"] = { ref: `A5:${utils.encode_col(columns.length - 1)}${5 + data.length}` }
  columns.forEach((column, index) => {
    if (!column.rupiah) return
    for (let r = 5; r <= 5 + data.length; r++) {
      const cell = sheet[utils.encode_cell({ r, c: index })]
      if (cell?.t === "n") cell.z = '_([$Rp-421]* #,##0_);_([$Rp-421]* \\(#,##0\\);_([$Rp-421]* "-"_);_(@_)'
    }
  })
  const workbook = utils.book_new()
  utils.book_append_sheet(workbook, sheet, name.replaceAll("/", " & "))
  return write(workbook, { bookType: "xlsx", type: "buffer" })
}
