import type { AsetReportRow } from "@/lib/aset-report"

type SummaryRow = Pick<AsetReportRow, "status_barang" | "kelompok_asset" | "hrg_beli">

export function summarizeAsetReport(rows: SummaryRow[]) {
  const kondisi = { Baik: 0, "Rusak Ringan": 0, Disposal: 0 }
  const kelompok = { Komputer: 0, Kantor: 0 }
  let totalNilai = 0

  for (const row of rows) {
    totalNilai += Number(row.hrg_beli) || 0
    const status = row.status_barang.trim().toLowerCase()
    if (status === "baik") kondisi.Baik++
    else if (status === "rusak ringan") kondisi["Rusak Ringan"]++
    else if (status === "disposal") kondisi.Disposal++

    const group = row.kelompok_asset.trim().toLowerCase()
    if (group === "komputer") kelompok.Komputer++
    else if (group === "kantor") kelompok.Kantor++
  }

  return {
    totalNilai,
    groups: [
      { title: "Kondisi Barang", items: Object.entries(kondisi) },
      { title: "Kelompok Aset", items: Object.entries(kelompok) },
    ],
  }
}
