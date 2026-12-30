import { prisma } from "@/lib/prisma"
import { calculateMasaSewaBulan } from "@/lib/kontrak-date"

type Range = { gte?: Date; lte?: Date }

function getStatus(tglAwal: Date, tglAkhir: Date): string {
  const now = new Date(); now.setHours(0, 0, 0, 0)
  const akhir = new Date(tglAkhir); akhir.setHours(0, 0, 0, 0)
  const awal  = new Date(tglAwal);  awal.setHours(0, 0, 0, 0)
  const diffToAkhir = Math.floor((akhir.getTime() - now.getTime()) / 86400000)

  if (now > akhir)                           return "EXPIRED"
  if (diffToAkhir >= 0 && diffToAkhir <= 30) return "SEGERA BERAKHIR"
  if (now >= awal && now <= akhir)           return "AKTIF"
  if (now < awal)                            return "AKAN DATANG"
  return "UNKNOWN"
}

export async function getKontrakRows(range: Range = {}, order: "tgl_akhir" | "id" = "tgl_akhir") {
  const contracts = await prisma.kontraks.findMany({
    where: {
      ...(range.lte && { tgl_awal: { lte: range.lte } }),
      ...(range.gte && { tgl_akhir: { gte: range.gte } }),
    },
    orderBy: order === "id" ? { id: "desc" } : [{ tgl_akhir: "desc" }, { id: "desc" }],
  })
  if (!contracts.length) return []
  const details = await prisma.kontrak_details.findMany({
    where: { kontrak_id: { in: contracts.map(contract => Number(contract.id)) } },
  })
  const vehicles = await prisma.data_r2r4s.findMany({
    select: { id: true, plat: true, nm_brg: true, jns_brg: true },
  })
  const byId = new Map(vehicles.map(v => [Number(v.id), v]))
  const byContract = new Map<number, { id: number; data_r2r4_id: number; plat: string; nm_brg: string; jns_brg: string }[]>()
  for (const detail of details) {
    if (!detail.kontrak_id || !detail.data_r2r4_id) continue
    const vehicle = byId.get(detail.data_r2r4_id)
    if (!vehicle) continue
    const group = byContract.get(detail.kontrak_id) ?? []
    group.push({ ...vehicle, id: Number(detail.id), data_r2r4_id: detail.data_r2r4_id })
    byContract.set(detail.kontrak_id, group)
  }
  return contracts.map(contract => {
    const kendaraan_list = byContract.get(Number(contract.id)) ?? []
    return {
      ...contract,
      status: getStatus(contract.tgl_awal, contract.tgl_akhir),
      masa_sewa: calculateMasaSewaBulan(contract.tgl_awal, contract.tgl_akhir),
      kendaraan_list,
      kendaraan_search: kendaraan_list.map(v => `${v.plat} ${v.nm_brg}`).join(" "),
    }
  })
}

const vehicleSelect = { kode_brg: true, plat: true, nm_brg: true } as const

export async function getMutasiKendaraanRows(range: Range = {}) {
  const rows = await prisma.mutasi_r2r4s.findMany({
    where: { tgl_mutasi: range },
    orderBy: [{ tgl_mutasi: "desc" }, { id: "desc" }],
    include: { data_r2r4s: { select: vehicleSelect } },
  })
  return rows.map(({ data_r2r4s, ...row }) => ({ ...row, ...data_r2r4s }))
}

export async function getServisKendaraanRows(range: Range = {}, kendaraanId?: bigint) {
  const rows = await prisma.riwayat_servis_r2r4s.findMany({
    where: { tanggal_servis: range, data_r2r4_id: kendaraanId },
    orderBy: [{ tanggal_servis: "desc" }, { id: "desc" }],
    include: { data_r2r4s: { select: vehicleSelect } },
  })
  return rows.map(row => ({ ...row, ...row.data_r2r4s }))
}

export async function getPembayaranKendaraanRows(range: Range = {}, kendaraanId?: bigint) {
  const rows = await prisma.riwayat_pembayaran_r2r4s.findMany({
    where: { tanggal_pembayaran: range, data_r2r4_id: kendaraanId },
    orderBy: [{ tanggal_pembayaran: "desc" }, { id: "desc" }],
    include: { data_r2r4s: { select: vehicleSelect } },
  })
  return rows.map(row => ({ ...row, ...row.data_r2r4s }))
}

export async function getPenjualanKendaraanRows(range: Range = {}) {
  const rows = await prisma.penjualan_r2r4s.findMany({
    where: range.gte || range.lte ? { tgl_jual: range } : undefined,
    orderBy: [{ tgl_jual: "desc" }, { id: "desc" }],
  })
  const vehicles = await prisma.data_r2r4s.findMany({
    select: { id: true, ...vehicleSelect, jns_brg: true },
  })
  const byId = new Map(vehicles.map(v => [Number(v.id), v]))
  return rows.map(row => {
    const vehicle = row.data_r2r4_id ? byId.get(row.data_r2r4_id) : null
    return {
      ...row,
      plat: vehicle?.plat ?? "—",
      nm_brg: vehicle?.nm_brg ?? "—",
      kode_brg: vehicle?.kode_brg ?? "—",
      jns_brg: vehicle?.jns_brg ?? "—",
    }
  })
}
