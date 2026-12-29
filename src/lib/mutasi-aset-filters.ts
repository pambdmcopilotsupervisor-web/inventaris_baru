import type { MutasiAsetRow } from "@/lib/mutasi-aset"

export const mutasiSearchKeys = [
  "nama_asset", "deskripsi", "ruangan_asal", "ruangan_tujuan",
  "pj_asal", "pj_tujuan", "pemakai_asal", "pemakai_tujuan",
] satisfies (keyof MutasiAsetRow)[]

export function filterMutasiAset(rows: MutasiAsetRow[], search: string, start = "", end = "") {
  const query = search.toLowerCase()
  return rows.filter(row => {
    const date = row.tgl_mutasi.slice(0, 10)
    if ((start && date < start) || (end && date > end)) return false
    return !query || mutasiSearchKeys.some(key => row[key].toLowerCase().includes(query))
  })
}

export function countMutasiAssets(rows: MutasiAsetRow[]) {
  return new Set(rows.map(row => row.asset_id)).size
}
