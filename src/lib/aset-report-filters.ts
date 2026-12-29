export const kelompokAsetOptions = [
  { value: "komputer", label: "Peralatan Komputer" },
  { value: "kantor", label: "Perabotan Kantor" },
]

export const statusBarangOptions = ["Baik", "Rusak Ringan", "Disposal"].map(value => ({ value, label: value }))

export interface AsetReportFilters {
  kelompok_asset: string[]
  ruangan_id: string[]
  status_barang: string[]
  divisi_pj: string[]
}

export function parseAsetReportFilters(params: URLSearchParams): AsetReportFilters | null {
  const values = (key: keyof AsetReportFilters) =>
    [...new Set(params.getAll(key).map(value => value.trim()).filter(Boolean))]
  const ruangan_id = values("ruangan_id")
  if (ruangan_id.some(id => !/^\d+$/.test(id) || Number(id) < 1 || Number(id) > 2147483647)) return null
  return {
    kelompok_asset: values("kelompok_asset"),
    ruangan_id,
    status_barang: values("status_barang"),
    divisi_pj: values("divisi_pj"),
  }
}

export function asetReportParams(filters: Partial<Record<keyof AsetReportFilters, string | string[]>>) {
  const params = new URLSearchParams()
  for (const key of ["kelompok_asset", "ruangan_id", "status_barang", "divisi_pj"] as const) {
    const values = filters[key]
    if (!values) continue
    for (const value of Array.isArray(values) ? values : [values]) params.append(key, value)
  }
  return params
}
