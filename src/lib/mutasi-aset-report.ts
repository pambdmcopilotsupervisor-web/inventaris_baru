import type { MutasiAsetRow } from "@/lib/mutasi-aset"
import { countMutasiAssets } from "@/lib/mutasi-aset-filters"
import { formatAsetReportDate } from "@/lib/aset-report-date"
import { exportAsetRecap, type RecapColumn } from "@/lib/aset-recap-export"

const columns: RecapColumn[] = [
  { title: "No", width: 24, align: "center", wch: 6 },
  { title: "Tanggal Mutasi", width: 74, align: "center", wch: 22 },
  { title: "Kode dan Nama Aset", width: 119, align: "left", wch: 38 },
  { title: "Ruangan Asal", width: 85, align: "left", wch: 30 },
  { title: "PJ Asal", width: 76, align: "left", wch: 24 },
  { title: "Pemakai Asal", width: 76, align: "left", wch: 24 },
  { title: "Ruangan Tujuan", width: 85, align: "left", wch: 30 },
  { title: "PJ Tujuan", width: 76, align: "left", wch: 24 },
  { title: "Pemakai Tujuan", width: 76, align: "left", wch: 24 },
  { title: "Keterangan", width: 102, align: "left", wch: 45 },
]

export async function generateMutasiAsetReport(rows: MutasiAsetRow[], format: "pdf" | "excel", printedBy: string): Promise<Buffer> {
  const data = rows.map((row, index) => [
    index + 1, formatAsetReportDate(row.tgl_mutasi), row.nama_asset,
    row.ruangan_asal, row.pj_asal, row.pemakai_asal,
    row.ruangan_tujuan, row.pj_tujuan, row.pemakai_tujuan, row.deskripsi,
  ])
  const totals = ["", "Total Mutasi", rows.length, "Aset Unik", countMutasiAssets(rows), "", "", "", "", ""]

  return exportAsetRecap(format, { name: "Rekap Mutasi Aset", printedBy, columns, data, totals })
}
