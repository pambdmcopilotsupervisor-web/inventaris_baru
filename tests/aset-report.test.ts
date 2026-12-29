import assert from "node:assert/strict"
import { after, before, it } from "node:test"
import { NextRequest } from "next/server"
import { formatAsetPrintedAt, formatAsetReportDate } from "../src/lib/aset-report-date"
import { asetReportParams } from "../src/lib/aset-report-filters"
import { summarizeAsetReport } from "../src/lib/aset-report-summary"
import { generateAsetReportPdf } from "../src/lib/aset-report-pdf"
import type { AsetReportRow } from "../src/lib/aset-report"

const assets = [
  { kode_asset: "A", kelompok_asset: "kantor", ruangan_id: 1, status_barang: "Baik", penanggung_jawab_id: 3 },
  { kode_asset: "B", kelompok_asset: "komputer", ruangan_id: 1, status_barang: "Rusak Ringan", penanggung_jawab_id: 2 },
  { kode_asset: "C", kelompok_asset: "kantor", ruangan_id: 2, status_barang: "Baik", penanggung_jawab_id: 1 },
  { kode_asset: "D", kelompok_asset: "kantor", ruangan_id: 3, status_barang: "Baik", penanggung_jawab_id: 1 },
  { kode_asset: "E", kelompok_asset: "komputer", ruangan_id: 2, status_barang: "Disposal", penanggung_jawab_id: 2 },
  { kode_asset: "F", kelompok_asset: "kantor", ruangan_id: null, status_barang: "Baik", penanggung_jawab_id: 0 },
].map(asset => ({ ...asset, nama_asset: "Aset", karyawan_id: 1, tgl_beli: null, hrg_beli: 1000 }))

type Where = Partial<Record<"kelompok_asset" | "ruangan_id" | "status_barang", { in: (number | string)[] }>>
let getReport: typeof import("../src/app/api/laporan/aset/route").GET
const prismaGlobal = globalThis as unknown as { prisma?: unknown }
const previousPrisma = prismaGlobal.prisma
before(async () => {
  prismaGlobal.prisma = {
    assets: { findMany: async ({ where }: { where: Where }) => assets.filter(asset =>
      (Object.keys(where) as (keyof Where)[]).every(key => where[key]?.in.includes(asset[key] ?? 0))
    ) },
    ruangans: { findMany: async () => [{ id: BigInt(1), ruangan: "Aula", lokasi: "Pusat" }] },
    karyawans: { findMany: async () => [1, 2, 3].map(id => ({ id: BigInt(id), nama_karyawan: `PJ ${id}`, subdivisi_id: id + 10 })) },
    subdivisis: { findMany: async () => [1, 2, 3].map(id => ({ id: BigInt(id + 10), divisi_id: id + 20 })) },
    divisis: { findMany: async () => ["Umum", "IT, Data & Sistem ", "Keuangan"].map((nama_divisi, i) => ({ id: BigInt(21 + i), nama_divisi })) },
  }
  getReport = (await import("../src/app/api/laporan/aset/route")).GET
})
after(() => { prismaGlobal.prisma = previousPrisma })

async function report(params: URLSearchParams): Promise<AsetReportRow[]> {
  const response = await getReport(new NextRequest(`http://localhost/api/laporan/aset?${params}`))
  assert.equal(response.status, 200)
  return response.json()
}

it("filter kosong tetap menyertakan aset tanpa ruangan dan tanpa divisi", async () => {
  const rows = await report(new URLSearchParams("ruangan_id=&divisi_pj="))
  assert.equal(rows.length, assets.length)
  assert.equal(rows.at(-1)?.divisi_pj, null)
})

it("pilihan tunggal tetap berlaku dan divisi diambil dari PJ, bukan pemakai", async () => {
  const rows = await report(asetReportParams({ kelompok_asset: "kantor", divisi_pj: "Keuangan" }))
  assert.deepEqual(rows.map(r => r.kode_asset), ["A"])
  assert.equal(rows[0].nama_pemakai, "PJ 1")
  assert.equal(rows[0].divisi_pj, "Keuangan")
  assert.deepEqual(await report(asetReportParams({ divisi_pj: "Tidak ada" })), [])
})

it("menggabungkan beberapa pilihan per filter dan menomori ulang hasil untuk Excel dan PDF", async () => {
  const params = asetReportParams({
    kelompok_asset: ["komputer", "kantor"], ruangan_id: ["1", "2"],
    status_barang: ["Baik", "Rusak Ringan"], divisi_pj: ["Umum", "IT, Data & Sistem"],
  })
  const rows = await report(params)
  assert.deepEqual(rows.map(r => [r.no, r.kode_asset, r.divisi_pj]), [[1, "B", "IT, Data & Sistem"], [2, "C", "Umum"]])
  const pdf = await generateAsetReportPdf(rows, { printedBy: "Penguji" })
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-")
})

it("menolak ID ruangan yang tidak valid meski ada pilihan lain yang valid", async () => {
  const response = await getReport(new NextRequest("http://localhost/api/laporan/aset?ruangan_id=1&ruangan_id=abc"))
  assert.equal(response.status, 400)
})

it("menampilkan tanggal beli dengan nama bulan Indonesia dan tanggal cetak sesuai WITA", () => {
  assert.equal(formatAsetReportDate("2026-09-03"), "03 September 2026")
  assert.equal(formatAsetReportDate(new Date("2026-12-29T00:00:00Z")), "29 Desember 2026")
  assert.equal(formatAsetReportDate(null), "-")
  assert.match(formatAsetPrintedAt(new Date("2026-12-31T16:05:09Z")), /^01 Januari 2027, 00[.:]05[.:]09 WITA$/)
})

it("meringkas kondisi dan kelompok hanya dari aset yang masuk laporan", async () => {
  const rows = await report(asetReportParams({ ruangan_id: ["1", "2"] }))
  assert.deepEqual(summarizeAsetReport(rows), {
    totalNilai: 4000,
    groups: [
      { title: "Kondisi Barang", items: [["Baik", 2], ["Rusak Ringan", 1], ["Disposal", 1]] },
      { title: "Kelompok Aset", items: [["Komputer", 2], ["Kantor", 2]] },
    ],
  })
  const filtered = await report(asetReportParams({ divisi_pj: "IT, Data & Sistem", status_barang: "Disposal" }))
  const summary = summarizeAsetReport(filtered)
  assert.deepEqual(summary.groups.map(group => group.items.map(([, count]) => count)), [[0, 0, 1], [1, 0]])
})

it("menampilkan semua kategori dengan jumlah nol saat laporan kosong", async () => {
  const { totalNilai, groups } = summarizeAsetReport([])
  assert.equal(totalNilai, 0)
  assert.deepEqual(groups.flatMap(group => group.items.map(([, count]) => count)), [0, 0, 0, 0, 0])
  const pdf = await generateAsetReportPdf([], { printedBy: "Penguji" })
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-")
})
