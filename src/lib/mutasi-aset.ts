import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export async function getMutasiAsetRows(where?: Prisma.mutasi_assetsWhereInput) {
  const mutasiList = await prisma.mutasi_assets.findMany({
    where,
    orderBy: [{ tgl_mutasi: "desc" }, { id: "desc" }],
  })

  if (!mutasiList.length) return []

  // Manual enrichment — join dengan karyawans dan ruangans
  const [karyawans, ruangans, assets] = await Promise.all([
    prisma.karyawans.findMany({ select: { id: true, nama_karyawan: true } }),
    prisma.ruangans.findMany({ select: { id: true, ruangan: true, lokasi: true } }),
    prisma.assets.findMany({ select: { id: true, kode_asset: true, nama_asset: true } }),
  ])

  // Konversi BigInt ke number untuk Map keys
  const kMap = new Map(karyawans.map(k => [Number(k.id), k.nama_karyawan]))
  const rMap = new Map(ruangans.map(r => [Number(r.id), `${r.ruangan} — ${r.lokasi}`]))
  const aMap = new Map(assets.map(a => [Number(a.id), `${a.kode_asset} — ${a.nama_asset}`]))

  return mutasiList.map(m => ({
    ...m,
    tgl_mutasi: m.tgl_mutasi.toISOString(),
    nama_asset:           aMap.get(m.asset_id) ?? "—",
    ruangan_asal:         rMap.get(m.ruangan_id_a) ?? "—",
    ruangan_tujuan:       rMap.get(m.ruangan_id_t) ?? "—",
    pj_asal:              kMap.get(m.penanggung_jawab_id_a) ?? "—",
    pj_tujuan:            kMap.get(m.penanggung_jawab_id_t) ?? "—",
    pemakai_asal:         kMap.get(m.karyawan_id_a) ?? "—",
    pemakai_tujuan:       kMap.get(m.karyawan_id_t) ?? "—",
  }))
}

export type MutasiAsetRow = Awaited<ReturnType<typeof getMutasiAsetRows>>[number]
