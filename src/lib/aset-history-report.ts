import type { DisposalRow, ServiceAsetRow } from "@/lib/aset-history"
import { exportAsetRecap, type RecapColumn } from "@/lib/aset-recap-export"
import { countRecapAssets } from "@/lib/aset-recap-filters"
import { formatAsetReportDate } from "@/lib/aset-report-date"
import { calculateServiceDueDate } from "@/lib/service-due"

const disposalColumns: RecapColumn[] = [
  { title: "No", width: 24, align: "center", wch: 6 },
  { title: "No. Surat", width: 84, align: "left", wch: 32 },
  { title: "Tgl Pengajuan", width: 75, align: "center", wch: 22 },
  { title: "Kode dan Nama Aset", width: 114, align: "left", wch: 38 },
  { title: "Diajukan Oleh", width: 73, align: "left", wch: 25 },
  { title: "Kondisi", width: 62, align: "left", wch: 19 },
  { title: "Verif Manager", width: 78, align: "left", wch: 29 },
  { title: "Verif Akhir", width: 83, align: "left", wch: 33 },
  { title: "Status", width: 77, align: "center", wch: 24 },
  { title: "Keterangan", width: 123, align: "left", wch: 45 },
]

function verification(name: string, date: Date | null) {
  return [name === "—" ? "" : name, date && formatAsetReportDate(date)].filter(Boolean).join(" / ") || "Terverifikasi"
}

export function generateDisposalReport(rows: DisposalRow[], format: "pdf" | "excel", printedBy: string) {
  const counts = { "Menunggu Manager": 0, "Menunggu Pengurus": 0, Disetujui: 0 }
  const data = rows.map((row, index) => {
    const manager = row.verif_manager === 1
    const ketua = row.verif_ketua === 1
    const approved = ketua || row.verif_bendahara === 1
    const status = approved ? "Disetujui" : manager ? "Menunggu Pengurus" : "Menunggu Manager"
    counts[status]++
    const final = ketua
      ? `Ketua: ${verification(row.ketua_nm, row.tgl_verif_ketua)}`
      : `Pengurus: ${verification(row.bendahara_nm, row.tgl_verif_bendahara)}`
    return [
      index + 1, row.nomor || "-", formatAsetReportDate(row.tgl_pengajuan), row.nama_asset,
      row.dibuat_oleh_nm, row.kondisi || "-", manager ? verification(row.manager_nm, row.tgl_verif_manager) : "Belum",
      approved ? final : "Belum", status, row.keterangan || "-",
    ]
  })
  return exportAsetRecap(format, {
    name: "Rekap Permohonan Disposal", printedBy, columns: disposalColumns, data,
    totals: ["", "Total Permohonan", rows.length, "Aset Unik", countRecapAssets(rows), "", "", "", "", ""],
    summary: { title: "Status Permohonan", items: Object.entries(counts) },
  })
}

const serviceColumns: RecapColumn[] = [
  { title: "No", width: 24, align: "center", wch: 6 },
  { title: "Tanggal Service", width: 75, align: "center", wch: 22 },
  { title: "Kode dan Nama Aset", width: 115, align: "left", wch: 38 },
  { title: "Ruangan", width: 68, align: "left", wch: 22 },
  { title: "Penanggung Jawab", width: 78, align: "left", wch: 26 },
  { title: "Jenis Pekerjaan", width: 89, align: "left", wch: 32 },
  { title: "Teknisi / Vendor", width: 73, align: "left", wch: 26 },
  { title: "Biaya", width: 84, align: "right", wch: 23, rupiah: true },
  { title: "Jatuh Tempo", width: 75, align: "center", wch: 22 },
  { title: "Keterangan", width: 112, align: "left", wch: 45 },
]

export function generateServiceAsetReport(rows: ServiceAsetRow[], format: "pdf" | "excel", printedBy: string) {
  const data = rows.map((row, index) => [
    index + 1, formatAsetReportDate(row.tanggal_service), `${row.kode_asset} — ${row.nama_asset}`,
    row.nama_ruangan, row.nama_pj, row.jenis_pekerjaan, row.teknisi || "-", Number(row.biaya),
    formatAsetReportDate(row.jatuh_tempo_berikutnya ?? calculateServiceDueDate(row.tanggal_service)),
    row.keterangan || "-",
  ])
  const total = rows.reduce((sum, row) => sum + row.biaya, BigInt(0))
  return exportAsetRecap(format, {
    name: "Rekap Service Aset", printedBy, columns: serviceColumns, data,
    totals: ["", "Total Service", rows.length, "Aset Unik", countRecapAssets(rows), "", "Total Biaya", Number(total), "", ""],
  })
}
