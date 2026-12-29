import { exportAsetRecap, type RecapColumn } from "@/lib/aset-recap-export"
import { contractStatuses, countRecapVehicles } from "@/lib/aset-recap-filters"
import { formatAsetReportDate as date } from "@/lib/aset-report-date"
import { calculateServiceDueDate } from "@/lib/service-due"
import type {
  getKontrakRows, getMutasiKendaraanRows, getServisKendaraanRows,
  getPembayaranKendaraanRows, getPenjualanKendaraanRows,
} from "@/lib/kendaraan-history"

type Format = "pdf" | "excel"
type Contracts = Awaited<ReturnType<typeof getKontrakRows>>
type Transfers = Awaited<ReturnType<typeof getMutasiKendaraanRows>>
type Services = Awaited<ReturnType<typeof getServisKendaraanRows>>
type Payments = Awaited<ReturnType<typeof getPembayaranKendaraanRows>>
type Sales = Awaited<ReturnType<typeof getPenjualanKendaraanRows>>

function column(title: string, width: number, wch: number, align: RecapColumn["align"] = "left"): RecapColumn {
  return { title, width, wch, align }
}

const no = column("No", 24, 6, "center")
const vehicleColumns = [
  column("Kode", 66, 18), column("Plat", 75, 18), column("Kendaraan", 105, 32),
]
const cost = { ...column("Biaya", 87, 23, "right"), rupiah: true }
const due = column("Jatuh Tempo", 78, 22, "center")

function totals(label: string, rows: Record<string, unknown>[]) {
  return ["", label, rows.length, "Kendaraan Unik", countRecapVehicles(rows)]
}

export function generateKontrakReport(rows: Contracts, format: Format, printedBy: string) {
  const columns = [
    no, column("No. Kontrak", 95, 30), column("Judul Kontrak", 149, 45),
    column("Tgl Awal", 76, 22, "center"), column("Tgl Akhir", 76, 22, "center"),
    column("Masa (Bulan)", 74, 16, "center"), column("Status", 88, 23, "center"),
    column("Unit", 50, 10, "center"), column("Plat Kendaraan", 161, 55),
  ]
  const data = rows.flatMap((row, index) => {
    const vehicles = new Map(row.kendaraan_list.map(v => [v.data_r2r4_id, v.plat]))
    const plates = [...vehicles.values()]
    const cells = [
      index + 1, row.no_kontrak || "-", row.judul, date(row.tgl_awal), date(row.tgl_akhir),
      row.masa_sewa, row.status, vehicles.size,
    ]
    // Daftar plat yang panjang dilanjutkan tanpa menambah jumlah kontrak.
    const limit = format === "pdf" ? 30 : Math.max(1, plates.length)
    const lines = [[...cells, plates.slice(0, limit).join(", ") || "-"]]
    for (let i = limit; i < plates.length; i += limit) {
      lines.push(["", row.no_kontrak || "-", "Lanjutan", "", "", "", "", "", plates.slice(i, i + limit).join(", ")])
    }
    return lines
  })
  return exportAsetRecap(format, {
    name: "Rekap Kontrak Sewa", printedBy, columns, data,
    totals: [...totals("Total Kontrak", rows), "", "", "", ""],
    summary: {
      title: "Status Kontrak",
      items: Object.values(contractStatuses).map(status => [status, rows.filter(r => r.status === status).length]),
    },
  })
}

export function generateMutasiKendaraanReport(rows: Transfers, format: Format, printedBy: string) {
  const columns = [
    no, column("Tanggal Mutasi", 78, 22, "center"), ...vehicleColumns,
    column("Pemegang Awal", 83, 26), column("Departemen Awal", 83, 26),
    column("Pemegang Baru", 83, 26), column("Departemen Baru", 83, 26), column("Deskripsi", 113, 45),
  ]
  const data = rows.map((r, i) => [
    i + 1, date(r.tgl_mutasi), r.kode_brg, r.plat, r.nm_brg, r.pemegang_awal || "-", r.departemen_awal || "-",
    r.pemegang_tujuan, r.departemen_tujuan, r.deskripsi || "-",
  ])
  return exportAsetRecap(format, {
    name: "Rekap Mutasi R2/R4", printedBy, columns, data,
    totals: [...totals("Total Mutasi", rows), "", "", "", "", ""],
  })
}

export function generateServisKendaraanReport(rows: Services, format: Format, printedBy: string) {
  const columns = [
    no, column("Tanggal Service", 78, 22, "center"), ...vehicleColumns,
    column("Pekerjaan", 94, 34), column("Bengkel", 80, 26), cost, due, column("Keterangan", 106, 45),
  ]
  const data = rows.map((r, i) => [
    i + 1, date(r.tanggal_servis), r.kode_brg, r.plat, r.nm_brg, r.jenis_servis, r.bengkel || "-", Number(r.biaya),
    date(r.jatuh_tempo_berikutnya ?? calculateServiceDueDate(r.tanggal_servis)), r.keterangan || "-",
  ])
  const total = rows.reduce((sum, r) => sum + r.biaya, BigInt(0))
  return exportAsetRecap(format, {
    name: "Rekap Service Kendaraan", printedBy, columns, data,
    totals: [...totals("Total Service", rows), "", "Total Biaya", Number(total), "", ""],
  })
}

export function generatePembayaranKendaraanReport(rows: Payments, format: Format, printedBy: string) {
  const columns = [
    no, column("Tanggal Bayar", 78, 22, "center"), ...vehicleColumns,
    column("Jenis Pembayaran", 94, 24), cost, due, column("Catatan", 186, 50),
  ]
  const data = rows.map((r, i) => [
    i + 1, date(r.tanggal_pembayaran), r.kode_brg, r.plat, r.nm_brg, r.jenis_pembayaran,
    Number(r.biaya), date(r.jatuh_tempo_berikutnya), r.keterangan || "-",
  ])
  const total = rows.reduce((sum, r) => sum + r.biaya, BigInt(0))
  return exportAsetRecap(format, {
    name: "Rekap Pembayaran Sewa", printedBy, columns, data,
    totals: [...totals("Total Pembayaran", rows), "Total Biaya", Number(total), "", ""],
    summary: {
      title: "Jenis Pembayaran",
      items: ["Pajak", "STNK", "KIR"].map(type => [type, rows.filter(r => r.jenis_pembayaran === type).length]),
    },
  })
}

export function generatePenjualanKendaraanReport(rows: Sales, format: Format, printedBy: string) {
  const columns = [
    no, column("Tanggal Jual", 76, 22, "center"), column("Kode", 77, 18), column("Plat", 89, 18),
    column("Kendaraan", 145, 35), column("Jenis", 120, 25), column("Nama Pembeli", 148, 35),
    { ...column("Harga Jual", 114, 25, "right"), rupiah: true },
  ]
  const data = rows.map((r, i) => [
    i + 1, date(r.tgl_jual), r.kode_brg, r.plat, r.nm_brg, r.jns_brg, r.nm_pembeli || "-", r.hrg_jual ?? "-",
  ])
  const total = rows.reduce((sum, r) => sum + (r.hrg_jual ?? 0), 0)
  return exportAsetRecap(format, {
    name: "Rekap Penjualan R2/R4", printedBy, columns, data,
    totals: [...totals("Total Penjualan", rows), "", "Total Pendapatan", total],
  })
}
