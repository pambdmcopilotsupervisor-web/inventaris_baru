"use client"

import { useEffect, useState, useRef } from "react"
import { asetReportParams, type AsetReportFilters } from "@/lib/aset-report-filters"
import type { AsetReportRow } from "@/lib/aset-report"
import { summarizeAsetReport } from "@/lib/aset-report-summary"
import { formatAsetPrintedAt, formatAsetReportDate } from "@/lib/aset-report-date"

type FilterParams = Partial<Record<keyof AsetReportFilters, string | string[]>> & { printed_by?: string }

export default function CetakLaporanAsetPage() {
  const [rows, setRows]       = useState<AsetReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [printedAt] = useState(() => formatAsetPrintedAt())
  const [printedBy, setPrintedBy] = useState("Sistem")
  const didPrint              = useRef(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = sessionStorage.getItem("cetak-laporan-aset-params")
        const p: FilterParams = stored ? JSON.parse(stored) : {}
        const qs = asetReportParams(p)
        setPrintedBy(p.printed_by ?? "Sistem")

        fetch(`/api/laporan/aset?${qs.toString()}`)
          .then(r => r.json())
          .then(d => { setRows(Array.isArray(d) ? d : []); setLoading(false) })
          .catch(() => setLoading(false))
      } catch { setLoading(false) }
    }, 0)

    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!loading && rows.length > 0 && !didPrint.current) {
      didPrint.current = true
      setTimeout(() => window.print(), 400)
    }
  }, [loading, rows])

  const { totalNilai, groups } = summarizeAsetReport(rows)

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "sans-serif", color: "#666" }}>
        Memuat data laporan...
      </div>
    )
  }

  return (
    <>
      <style>{`
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: sans-serif; font-size: 7.5pt; color: #333; background: #fff; }
        .header { display: flex; align-items: center; justify-content: center; gap: 12px; text-align: left; margin-bottom: 16px; padding-bottom: 8px; }
        .header-logo { width: 44px; height: 44px; object-fit: contain; flex: 0 0 auto; }
        .header h1 { font-size: 13pt; font-weight: bold; color: #000; }
        .header h2 { font-size: 11pt; font-weight: bold; color: #000; margin-top: 4px; }
        .header p  { font-size: 8.5pt; margin-top: 4px; color: #555; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; table-layout: fixed; }
        th, td { border: 1px solid #000; padding: 3px 2px; text-align: left; font-size: 7.5pt; word-wrap: break-word; overflow-wrap: break-word; }
        th { background-color: #E5E7EB; font-weight: bold; text-align: center; }
        .text-center { text-align: center; }
        .text-right  { text-align: right; }
        tfoot td, tfoot th { background-color: #f9fafb; font-weight: bold; }
        .summary { display: flex; gap: 16px; align-items: flex-start; break-inside: avoid; }
        .summary table { flex: 1; width: 0; }
        .no-print { margin: 20px; display: flex; gap: 10px; }
        @media print {
          .no-print { display: none !important; }
          @page { margin: 8mm; size: A4 landscape; }
        }
      `}</style>

      {/* Print controls (hidden on print) */}
      <div className="no-print">
        <button
          onClick={() => window.print()}
          style={{ padding: "8px 20px", background: "#1E40AF", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}
        >
          🖨️ Cetak / Simpan PDF
        </button>
        <button
          onClick={() => window.close()}
          style={{ padding: "8px 16px", background: "#f1f5f9", color: "#333", border: "1px solid #cbd5e1", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
        >
          Tutup
        </button>
      </div>

      <div style={{ padding: "8mm 12mm" }}>
        {/* Header */}
        <div className="header">
          <img className="header-logo" src="/pedami-logo.png" alt="Logo Pedami" />
          <div>
            <h1>LAPORAN INVENTARIS ASET</h1>
            <h2>KOPERASI KONSUMEN PEDAMI</h2>
            <p>Dicetak pada: {printedAt}</p>
            <p>Dicetak oleh: {printedBy}</p>
          </div>
        </div>

        {/* Table */}
        <table>
          <thead>
            <tr>
              <th style={{ width: "3%"  }}>No</th>
              <th style={{ width: "7%"  }}>Kode Aset</th>
              <th style={{ width: "13%" }}>Nama Aset</th>
              <th style={{ width: "7%"  }}>Kelompok</th>
              <th style={{ width: "11%" }}>Tgl Beli</th>
              <th style={{ width: "10%" }}>Harga Beli</th>
              <th style={{ width: "11%" }}>Lokasi / Ruangan</th>
              <th style={{ width: "11%" }}>Penanggung Jawab</th>
              <th style={{ width: "10%" }}>Divisi PJ</th>
              <th style={{ width: "10%" }}>Pemakai</th>
              <th style={{ width: "7%"  }}>Kondisi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.kode_asset + i}>
                <td className="text-center">{i + 1}</td>
                <td className="text-center">{row.kode_asset}</td>
                <td>{row.nama_asset}</td>
                <td className="text-center">{row.kelompok_asset === "komputer" ? "Komputer" : "Kantor"}</td>
                <td className="text-center">{formatAsetReportDate(row.tgl_beli)}</td>
                <td className="text-right">Rp. {row.hrg_beli ? Number(row.hrg_beli).toLocaleString("id-ID") : "0"}</td>
                <td>{row.nama_ruangan ? `${row.nama_ruangan} — ${row.lokasi ?? ""}` : "—"}</td>
                <td>{row.nama_pj ?? "—"}</td>
                <td>{row.divisi_pj ?? "—"}</td>
                <td>{row.nama_pemakai ?? "—"}</td>
                <td className="text-center">{row.status_barang}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} style={{ textAlign: "right" }}>Total Nilai Aset ({rows.length} item):</td>
              <td colSpan={6}>Rp. {totalNilai.toLocaleString("id-ID")}</td>
            </tr>
          </tfoot>
        </table>
        <div className="summary">
          {groups.map(({ title, items }) => (
            <table key={title}>
              <thead>
                <tr><th>{title}</th><th style={{ width: "25%" }}>Jumlah</th></tr>
              </thead>
              <tbody>
                {items.map(([label, count]) => (
                  <tr key={label}><td>{label}</td><td className="text-center">{count}</td></tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      </div>
    </>
  )
}
