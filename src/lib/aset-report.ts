import { prisma, serialize } from "@/lib/prisma"
import type { AsetReportFilters } from "@/lib/aset-report-filters"

export interface AsetReportRow {
  no: number
  kode_asset: string
  nama_asset: string
  kelompok_asset: string
  tgl_beli: string | Date | null
  hrg_beli: number | null
  nama_ruangan: string | null
  lokasi: string | null
  nama_pj: string | null
  divisi_pj: string | null
  nama_pemakai: string | null
  status_barang: string
}

export async function getAsetReportRows(filters: AsetReportFilters): Promise<AsetReportRow[]> {
  const assets = await prisma.assets.findMany({
    where: {
      ...(filters.kelompok_asset.length ? { kelompok_asset: { in: filters.kelompok_asset } } : {}),
      ...(filters.ruangan_id.length ? { ruangan_id: { in: filters.ruangan_id.map(Number) } } : {}),
      ...(filters.status_barang.length ? { status_barang: { in: filters.status_barang } } : {}),
    },
    orderBy: { kode_asset: "asc" },
  })

  const ruanganIds = [...new Set(assets.map((asset) => asset.ruangan_id).filter(Boolean))] as number[]
  const karyawanIds = [...new Set([
    ...assets.map((asset) => asset.penanggung_jawab_id),
    ...assets.map((asset) => asset.karyawan_id),
  ].filter(Boolean))] as number[]

  const [ruangans, karyawans, subdivisis, divisis] = await Promise.all([
    prisma.ruangans.findMany({ where: { id: { in: ruanganIds } } }),
    prisma.karyawans.findMany({
      where: { id: { in: karyawanIds } },
      select: { id: true, nama_karyawan: true, subdivisi_id: true },
    }),
    prisma.subdivisis.findMany({ select: { id: true, divisi_id: true } }),
    prisma.divisis.findMany({ select: { id: true, nama_divisi: true } }),
  ])

  const ruanganMap = new Map(ruangans.map((ruangan) => [Number(ruangan.id), ruangan]))
  const karyawanMap = new Map(karyawans.map((karyawan) => [Number(karyawan.id), karyawan]))

  // Sama dengan daftar inventaris, divisi mengikuti subdivisi penanggung jawab.
  const divisiMap = new Map(divisis.map(d => [Number(d.id), d.nama_divisi.trim()]))
  const divisiBySub = new Map(subdivisis.map(s => [Number(s.id), divisiMap.get(s.divisi_id)]))
  const rows: AsetReportRow[] = []
  for (const asset of assets) {
    const pj = karyawanMap.get(asset.penanggung_jawab_id)
    const divisi = pj?.subdivisi_id ? divisiBySub.get(pj.subdivisi_id) : null
    if (filters.divisi_pj.length && (!divisi || !filters.divisi_pj.includes(divisi))) continue

    rows.push({
      no: rows.length + 1,
      kode_asset: asset.kode_asset,
      nama_asset: asset.nama_asset,
      kelompok_asset: asset.kelompok_asset,
      tgl_beli: asset.tgl_beli,
      hrg_beli: asset.hrg_beli === null ? null : Number(asset.hrg_beli),
      nama_ruangan: ruanganMap.get(Number(asset.ruangan_id))?.ruangan ?? null,
      lokasi: ruanganMap.get(Number(asset.ruangan_id))?.lokasi ?? null,
      nama_pj: pj?.nama_karyawan ?? null,
      divisi_pj: divisi || null,
      nama_pemakai: karyawanMap.get(Number(asset.karyawan_id))?.nama_karyawan ?? null,
      status_barang: asset.status_barang,
    })
  }
  return serialize(rows)
}
