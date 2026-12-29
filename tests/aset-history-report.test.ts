import assert from "node:assert/strict"
import { after, before, it } from "node:test"
import { NextRequest } from "next/server"
import { read, utils } from "xlsx"
import { filterAsetRecap } from "../src/lib/aset-recap-filters"
import type { DisposalRow, ServiceAsetRow } from "../src/lib/aset-history"

const prismaGlobal = globalThis as unknown as { prisma?: unknown }
const previous = prismaGlobal.prisma
let disposals: DisposalRow[]
let services: ServiceAsetRow[]
let report: typeof import("../src/lib/aset-history-report")
const date = (day: number) => new Date(`2026-09-0${day}T00:00:00Z`)

before(async () => {
  prismaGlobal.prisma = {
    assets: { findMany: async () => [
      { id: BigInt(1), kode_asset: "A01", nama_asset: "Laptop", ruangan_id: 1, penanggung_jawab_id: 1 },
      { id: BigInt(2), kode_asset: "A02", nama_asset: "AC" },
    ] },
    karyawans: { findMany: async () => ["Ayu", "Budi", "Citra"].map((nama_karyawan, i) => ({ id: BigInt(i + 1), nama_karyawan })) },
    ruangans: { findMany: async () => [{ id: BigInt(1), ruangan: "Pusat" }] },
    permohonan_disposal: { findMany: async () => [4, 3, 2, 1].map(id => ({
      id: BigInt(id), asset_id: id % 2 + 1, tgl_pengajuan: date(id), nomor: `D-${id}`, dibuat_oleh: 1,
      kondisi: "Rusak", keterangan: null, manager_id: 2, ketua_id: 3, bendahara_id: 3,
      verif_manager: id > 1 ? 1 : 0, verif_ketua: id === 3 ? 1 : 0, verif_bendahara: id === 4 ? 1 : 0,
      tgl_verif_manager: date(5), tgl_verif_ketua: date(6), tgl_verif_bendahara: date(7),
    })) },
    riwayat_service_acs: { findMany: async () => [3, 2, 1].map(id => ({
      id: BigInt(id), asset_id: BigInt(id === 1 ? 2 : 1), tanggal_service: date(id),
      jatuh_tempo_berikutnya: id === 3 ? new Date("2027-02-01") : null,
      biaya: BigInt(id === 2 ? 0 : 100000 * id), jenis_pekerjaan: "Pemeriksaan",
      teknisi: id === 1 ? null : "Budi", keterangan: null,
    })) },
  }
  const history = await import("../src/lib/aset-history")
  report = await import("../src/lib/aset-history-report")
  disposals = await history.getDisposalRows()
  services = await history.getServiceAsetRows()
})
after(() => { prismaGlobal.prisma = previous })

it("memilih rentang tanggal pengajuan dan tanggal service secara inklusif", () => {
  assert.equal(filterAsetRecap("disposal", disposals, "ayu", "2026-09-02", "2026-09-03").length, 2)
  assert.equal(filterAsetRecap("service-ac", services, "PUSAT", "", "2026-09-02").length, 1)
  assert.equal(filterAsetRecap("service-ac", services, "budi", "2026-09-04").length, 0)
  assert.equal(filterAsetRecap("disposal", disposals, "D-3")[0].nama_asset, "A02 — AC")
})

it("merekap persetujuan Ketua dan Pengurus serta masing-masing tahap yang tertunda", async () => {
  const file = await report.generateDisposalReport(disposals, "excel", "Penguji")
  const sheet = read(file).Sheets["Rekap Permohonan Disposal"]
  const data = utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 })
  assert.deepEqual(data.slice(5, 9).map(row => row[8]), ["Disetujui", "Disetujui", "Menunggu Pengurus", "Menunggu Manager"])
  assert.match(sheet.H6.v, /Pengurus: Citra.*07 September 2026/)
  assert.match(sheet.H7.v, /Ketua: Citra.*06 September 2026/)
  assert.deepEqual(data[9].slice(1, 5), ["Total Permohonan", 4, "Aset Unik", 2])
  assert.deepEqual(data.slice(-3).map(row => row.slice(2)), [["Menunggu Manager", 1], ["Menunggu Pengurus", 1], ["Disetujui", 2]])
})

it("mempertahankan biaya rupiah numerik dan menjumlahkan hanya service terpilih", async () => {
  const rows = filterAsetRecap("service-ac", services, "Laptop")
  const file = await report.generateServiceAsetReport(rows, "excel", "Penguji")
  const sheet = read(file, { cellNF: true }).Sheets["Rekap Service Aset"]
  assert.equal(sheet.I6.v, "01 Februari 2027")
  assert.equal(sheet.I7.v, "02 Maret 2027")
  assert.deepEqual([sheet.C8.v, sheet.E8.v], [2, 1])
  assert.deepEqual([sheet.H6.v, sheet.H7.v, sheet.H8.v], [300000, 0, 300000])
  for (const cell of [sheet.H6, sheet.H7, sheet.H8]) {
    assert.equal(cell.t, "n")
    assert.match(String(cell.z), /Rp-421.*#,##0_/)
  }
})

it("membuat PDF beberapa halaman dan membatasi unduhan untuk sesi aktif", async () => {
  const files = await Promise.all([
    report.generateDisposalReport(Array(15).fill(disposals).flat(), "pdf", "Penguji"),
    report.generateServiceAsetReport(Array(20).fill(services).flat(), "pdf", "Penguji"),
  ])
  for (const file of files) {
    assert.equal(file.subarray(0, 5).toString(), "%PDF-")
    assert.ok((file.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length > 1)
  }
  const disposal = await import("../src/app/api/laporan/disposal/route")
  const service = await import("../src/app/api/laporan/service-ac/route")
  for (const route of [disposal, service]) {
    const response = await route.GET(new NextRequest("http://localhost/api/laporan/"))
    assert.equal(response.status, 401)
  }
})
