import { summarizeAsetReport } from "@/lib/aset-report-summary"
import { formatAsetReportDate } from "@/lib/aset-report-date"
import type { AsetReportRow } from "@/lib/aset-report"
import { generateAsetTablePdf, type ReportColumn } from "@/lib/aset-report-table-pdf"

const columns: ReportColumn[] = [
  { title: "No", width: 24, align: "center" },
  { title: "Kode Aset", width: 55, align: "center" },
  { title: "Nama Aset", width: 108, align: "left" },
  { title: "Kelompok", width: 51, align: "center" },
  { title: "Tgl Beli", width: 76, align: "center" },
  { title: "Harga Beli", width: 76, align: "right" },
  { title: "Lokasi / Ruangan", width: 89, align: "left" },
  { title: "Penanggung Jawab", width: 88, align: "left" },
  { title: "Divisi PJ", width: 79, align: "left" },
  { title: "Pemakai", width: 82, align: "left" },
  { title: "Kondisi", width: 65, align: "center" },
]

function fmtNumber(value: number | null): string {
  return (Number(value) || 0).toLocaleString("id-ID")
}

function formatGroup(value: string): string {
  return value === "komputer" ? "Komputer" : "Kantor"
}

export function generateAsetReportPdf(rows: AsetReportRow[], { printedBy }: { printedBy?: string | null }): Promise<Buffer> {
  const { totalNilai, groups } = summarizeAsetReport(rows)
  const totalCells = columns.map(() => "")
  totalCells[4] = `Total (${rows.length} item):`
  totalCells[5] = `Rp. ${fmtNumber(totalNilai)}`
  return generateAsetTablePdf({
    title: "LAPORAN INVENTARIS ASET",
    printedBy,
    columns,
    groups,
    totalCells,
    rows: rows.map(row => [
      String(row.no),
      row.kode_asset,
      row.nama_asset,
      formatGroup(row.kelompok_asset),
      formatAsetReportDate(row.tgl_beli),
      `Rp. ${fmtNumber(row.hrg_beli)}`,
      row.nama_ruangan ? `${row.nama_ruangan} - ${row.lokasi ?? ""}` : "-",
      row.nama_pj ?? "-",
      row.divisi_pj ?? "-",
      row.nama_pemakai ?? "-",
      row.status_barang,
    ]),
  })
}
