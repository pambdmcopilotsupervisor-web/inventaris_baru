import assert from "node:assert/strict"
import { after, before, it } from "node:test"
import { NextRequest } from "next/server"
import { read, utils } from "xlsx"
import { countMutasiAssets, filterMutasiAset } from "../src/lib/mutasi-aset-filters"
import { generateMutasiAsetReport } from "../src/lib/mutasi-aset-report"
import type { MutasiAsetRow } from "../src/lib/mutasi-aset"

const prismaGlobal = globalThis as unknown as { prisma?: unknown }
const previousPrisma = prismaGlobal.prisma
let rows: MutasiAsetRow[]

before(async () => {
  const history = [3, 2, 1].map(id => ({
    id, asset_id: id === 1 ? 2 : 1, tgl_mutasi: new Date(`2026-09-0${id}`),
    ruangan_id_a: 10, ruangan_id_t: 11, penanggung_jawab_id_a: 1, penanggung_jawab_id_t: 2,
    karyawan_id_a: 3, karyawan_id_t: 4, deskripsi: "Pindah lokasi",
  }))
  prismaGlobal.prisma = {
    mutasi_assets: { findMany: async () => history },
    assets: { findMany: async () => [
      { id: BigInt(1), kode_asset: "A01", nama_asset: "Laptop" },
      { id: BigInt(2), kode_asset: "A02", nama_asset: "Meja" },
    ] },
    karyawans: { findMany: async () => ["Ayu", "Budi", "Citra", "Deni"].map((nama_karyawan, i) => ({ id: BigInt(i + 1), nama_karyawan })) },
    ruangans: { findMany: async () => ["Keuangan", "SDM"].map((ruangan, i) => ({ id: BigInt(i + 10), ruangan, lokasi: "Pusat" })) },
  }
  const { getMutasiAsetRows } = await import("../src/lib/mutasi-aset")
  rows = await getMutasiAsetRows()
})
after(() => { prismaGlobal.prisma = previousPrisma })

it("menghitung mutasi dan aset unik dengan batas tanggal inklusif serta pencarian", () => {
  assert.equal(countMutasiAssets(rows), 2)
  const selected = filterMutasiAset(rows, "lApToP", "2026-09-02", "2026-09-03")
  assert.deepEqual(selected.map(r => r.id), [3, 2])
  assert.equal(countMutasiAssets(selected), 1)
  assert.equal(filterMutasiAset(rows, "deni", "", "2026-09-01").length, 1)
  assert.equal(filterMutasiAset(rows, "keuangan", "2026-09-03").length, 1)
  assert.deepEqual(filterMutasiAset(rows, "meja", "2026-09-02"), [])
})

it("menyimpan data asal dan tujuan serta total numerik yang sesuai di Excel", async () => {
  const file = await generateMutasiAsetReport(filterMutasiAset(rows, "A01"), "excel", "Penguji")
  const workbook = read(file, { type: "buffer" })
  const sheet = workbook.Sheets["Rekap Mutasi Aset"]
  const data = utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 })
  assert.deepEqual(data[5], [1, "03 September 2026", "A01 — Laptop", "Keuangan — Pusat", "Ayu", "Citra", "SDM — Pusat", "Budi", "Deni", "Pindah lokasi"])
  assert.deepEqual(data[7].slice(1, 5), ["Total Mutasi", 2, "Aset Unik", 1])
  assert.equal(sheet["!autofilter"]?.ref, "A5:J7")
  assert.equal(sheet.A4.v, "Dicetak oleh: Penguji")
})

it("membuat PDF lebih dari satu halaman untuk riwayat yang panjang", async () => {
  const pdf = await generateMutasiAsetReport(Array.from({ length: 60 }, (_, i) => rows[i % rows.length]), "pdf", "Penguji")
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-")
  assert.ok((pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length > 1)
})

it("memerlukan sesi untuk mengunduh rekapan", async () => {
  const { GET } = await import("../src/app/api/laporan/mutasi-aset/route")
  const response = await GET(new NextRequest("http://localhost/api/laporan/mutasi-aset?format=excel"))
  assert.equal(response.status, 401)
})
