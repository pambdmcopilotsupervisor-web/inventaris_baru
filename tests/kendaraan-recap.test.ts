import assert from "node:assert/strict"
import { after, before, it } from "node:test"
import { NextRequest } from "next/server"
import { read } from "xlsx"
import { countRecapVehicles, filterAsetRecap } from "../src/lib/aset-recap-filters"

const prismaGlobal = globalThis as unknown as { prisma?: unknown }
const previous = prismaGlobal.prisma
let history: typeof import("../src/lib/kendaraan-history")
let report: typeof import("../src/lib/kendaraan-recap")

const date = new Date("2026-09-03")
const vehicles = [1, 2].map(i => ({
  id: BigInt(i), kode_brg: `K0${i}`, plat: `KT ${i} ABC`, nm_brg: `Mobil ${i}`, jns_brg: "R4",
}))
const records = [1, 1, 2].map((id, i) => ({
  id: BigInt(i + 1), data_r2r4_id: BigInt(id), data_r2r4s: vehicles[id - 1],
  tgl_mutasi: date, pemegang_awal: "Budi", pemegang_tujuan: "Ayu", departemen_awal: "Umum", departemen_tujuan: "SDM",
  tanggal_servis: date, jenis_servis: "Ganti oli", bengkel: "Bengkel Jaya", biaya: BigInt(i * 125000),
  tanggal_pembayaran: date, jenis_pembayaran: ["Pajak", "STNK", "KIR"][i], jatuh_tempo_berikutnya: null,
}))
before(async () => {
  prismaGlobal.prisma = {
    data_r2r4s: { findMany: async () => vehicles },
    kontraks: { findMany: async () => [
      { id: BigInt(1), no_kontrak: "K-1", judul: "Sewa", tgl_awal: new Date("2026-01-01"), tgl_akhir: new Date("2026-12-31") },
      { id: BigInt(2), no_kontrak: "K-2", judul: "Sewa II", tgl_awal: new Date("2027-01-01"), tgl_akhir: new Date("2027-06-30") },
    ] },
    kontrak_details: { findMany: async () => [1, 1, 2, 1].map((id, i) => ({ id: BigInt(i + 1), kontrak_id: i === 3 ? 2 : 1, data_r2r4_id: id })) },
    mutasi_r2r4s: { findMany: async () => records },
    riwayat_servis_r2r4s: { findMany: async () => records },
    riwayat_pembayaran_r2r4s: { findMany: async () => records },
    penjualan_r2r4s: { findMany: async () => [
      { data_r2r4_id: 1, tgl_jual: date, hrg_jual: 90000000, nm_pembeli: "Citra" },
      { data_r2r4_id: null, tgl_jual: null, hrg_jual: null, nm_pembeli: null },
    ] },
  }
  history = await import("../src/lib/kendaraan-history")
  report = await import("../src/lib/kendaraan-recap")
})
after(() => { prismaGlobal.prisma = previous })

function sheet(file: Buffer) {
  const workbook = read(file, { cellNF: true })
  return workbook.Sheets[workbook.SheetNames[0]]
}

it("kontrak mencakup periode yang beririsan dan setiap kendaraan dihitung sekali", async () => {
  const rows = await history.getKontrakRows()
  assert.equal(countRecapVehicles(rows), 2)
  assert.equal(filterAsetRecap("kontrak", rows, "", "2026-12-31", "2027-01-01").length, 2)
  const selection = filterAsetRecap("kontrak", rows, "kt 2", "2026-03-01", "2026-03-31", rows[0].status)
  assert.equal(selection.length, 1)
  const ws = sheet(await report.generateKontrakReport(selection, "excel", "Penguji"))
  assert.deepEqual([ws.B6.v, ws.F6.v, ws.H6.v, ws.I6.v], ["K-1", 12, 2, "KT 1 ABC, KT 2 ABC"])
  assert.deepEqual([ws.C7.v, ws.E7.v], [1, 2])
})

it("mutasi mempertahankan data pemegang dan departemen awal serta tujuan", async () => {
  const rows = filterAsetRecap("mutasi-kendaraan", await history.getMutasiKendaraanRows(), "KT 1")
  const ws = sheet(await report.generateMutasiKendaraanReport(rows, "excel", "Penguji"))
  assert.deepEqual([ws.B6.v, ws.F6.v, ws.G6.v, ws.H6.v, ws.I6.v], ["03 September 2026", "Budi", "Umum", "Ayu", "SDM"])
  assert.deepEqual([ws.C8.v, ws.E8.v], [2, 1])
})

it("biaya servis dan pembayaran mengikuti kendaraan dan jenis yang dipilih", async () => {
  const services = filterAsetRecap("servis-kendaraan", await history.getServisKendaraanRows(), "K01")
  const payments = filterAsetRecap("pembayaran-kendaraan", await history.getPembayaranKendaraanRows(), "", "", "", "KIR")
  const service = sheet(await report.generateServisKendaraanReport(services, "excel", "Penguji"))
  const payment = sheet(await report.generatePembayaranKendaraanReport(payments, "excel", "Penguji"))
  assert.deepEqual([service.I6.v, service.H6.v, service.H8.v], ["03 Maret 2027", 0, 125000])
  assert.deepEqual([payment.F6.v, payment.G7.v, payment.C7.v], ["KIR", 250000, 1])
  for (const cell of [service.H6, service.H8, payment.G6, payment.G7]) {
    assert.equal(cell.t, "n")
    assert.match(String(cell.z), /Rp-421.*#,##0_/)
  }
})

it("penjualan tanpa tanggal hanya disertakan saat periode kosong", async () => {
  const rows = await history.getPenjualanKendaraanRows()
  assert.equal(filterAsetRecap("penjualan-kendaraan", rows, "", "2026-09-03").length, 1)
  assert.equal(filterAsetRecap("penjualan-kendaraan", rows, "", "", "2026-09-03").length, 1)
  const ws = sheet(await report.generatePenjualanKendaraanReport(rows, "excel", "Penguji"))
  assert.deepEqual([ws.G6.v, ws.H7.v, ws.C8.v, ws.E8.v, ws.H8.v], ["Citra", "-", 2, 1, 90000000])
  assert.match(String(ws.H8.z), /Rp-421/)
})

it("kelima rekapan menghasilkan PDF dan membutuhkan sesi pengguna", async () => {
  const files = await Promise.all([
    report.generateKontrakReport(await history.getKontrakRows(), "pdf", "Penguji"),
    report.generateMutasiKendaraanReport(await history.getMutasiKendaraanRows(), "pdf", "Penguji"),
    report.generateServisKendaraanReport(await history.getServisKendaraanRows(), "pdf", "Penguji"),
    report.generatePembayaranKendaraanReport(await history.getPembayaranKendaraanRows(), "pdf", "Penguji"),
    report.generatePenjualanKendaraanReport(await history.getPenjualanKendaraanRows(), "pdf", "Penguji"),
  ])
  for (const file of files) assert.equal(file.subarray(0, 5).toString(), "%PDF-")
  const routes = await Promise.all([
    import("../src/app/api/laporan/kontrak/route"),
    import("../src/app/api/laporan/mutasi-kendaraan/route"),
    import("../src/app/api/laporan/servis-kendaraan/route"),
    import("../src/app/api/laporan/pembayaran-kendaraan/route"),
    import("../src/app/api/laporan/penjualan-kendaraan/route"),
  ])
  for (const route of routes) assert.equal((await route.GET(new NextRequest("http://localhost/"))).status, 401)
})
