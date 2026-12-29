import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export async function getDisposalRows(where?: Prisma.permohonan_disposalWhereInput) {
  const list = await prisma.permohonan_disposal.findMany({
    where,
    orderBy: [{ tgl_pengajuan: "desc" }, { id: "desc" }],
  })
  if (!list.length) return []

  const [karyawans, assets] = await Promise.all([
    prisma.karyawans.findMany({ select: { id: true, nama_karyawan: true, jabatan: true } }),
    prisma.assets.findMany({ select: { id: true, kode_asset: true, nama_asset: true, gambar: true } }),
  ])

  const kMap = new Map(karyawans.map(k => [Number(k.id), k]))
  const aMap = new Map(assets.map(a => [Number(a.id), a]))

  return list.map(d => {
    const asset = d.asset_id ? aMap.get(d.asset_id) : null

    return {
      ...d,
      nama_asset:     asset ? `${asset.kode_asset} — ${asset.nama_asset}` : "—",
      asset_gambar:   asset?.gambar ?? null,
      dibuat_oleh_nm: d.dibuat_oleh ? kMap.get(d.dibuat_oleh)?.nama_karyawan ?? "—" : "—",
      manager_nm:     d.manager_id ? kMap.get(d.manager_id)?.nama_karyawan ?? "—" : "—",
      ketua_nm:       d.ketua_id ? kMap.get(d.ketua_id)?.nama_karyawan ?? "—" : "—",
      bendahara_nm:   d.bendahara_id ? kMap.get(d.bendahara_id)?.nama_karyawan ?? "—" : "—",
    }
  })
}

export type DisposalRow = Awaited<ReturnType<typeof getDisposalRows>>[number]

export async function getServiceAsetRows(where?: Prisma.riwayat_service_acsWhereInput) {
  const list = await prisma.riwayat_service_acs.findMany({
    where,
    orderBy: [{ tanggal_service: "desc" }, { id: "desc" }],
  })
  if (!list.length) return []

  const assets = await prisma.assets.findMany({
    select: { id: true, kode_asset: true, nama_asset: true, status_barang: true, ruangan_id: true, penanggung_jawab_id: true },
  })
  const ruangans  = await prisma.ruangans.findMany({ select: { id: true, ruangan: true } })
  const karyawans = await prisma.karyawans.findMany({ select: { id: true, nama_karyawan: true } })

  const aMap = new Map(assets.map(a => [Number(a.id), a]))
  const rMap = new Map(ruangans.map(r  => [Number(r.id), r.ruangan]))
  const kMap = new Map(karyawans.map(k => [Number(k.id), k.nama_karyawan]))

  return list.map(s => {
    const asset = aMap.get(Number(s.asset_id))
    return {
      ...s,
      kode_asset:   asset?.kode_asset   ?? "—",
      nama_asset:   asset?.nama_asset   ?? "—",
      kondisi_aset: asset?.status_barang ?? "—",
      nama_ruangan: asset?.ruangan_id          ? rMap.get(asset.ruangan_id)          ?? "—" : "—",
      nama_pj:      asset?.penanggung_jawab_id ? kMap.get(asset.penanggung_jawab_id) ?? "—" : "—",
    }
  })
}

export type ServiceAsetRow = Awaited<ReturnType<typeof getServiceAsetRows>>[number]
