export const contractStatuses: Record<string, string> = {
  aktif: "AKTIF", segera: "SEGERA BERAKHIR", expired: "EXPIRED", coming: "AKAN DATANG",
}

const vehicleKeys = ["plat", "nm_brg", "kode_brg"]

export const recapOptions = {
  kontrak: {
    title: "Kontrak Sewa", unit: "kontrak", filename: "Rekap_Kontrak_Sewa",
    dateKey: "tgl_awal", searchKeys: ["no_kontrak", "judul", "kendaraan_search"],
    placeholder: "Nomor kontrak, judul, plat, atau nama kendaraan",
  },
  "mutasi-kendaraan": {
    title: "Mutasi R2/R4", unit: "mutasi", filename: "Rekap_Mutasi_R2_R4",
    dateKey: "tgl_mutasi", searchKeys: [...vehicleKeys, "pemegang_awal", "pemegang_tujuan", "departemen_awal", "departemen_tujuan", "deskripsi"],
    placeholder: "Kendaraan, pemegang, departemen, atau deskripsi",
  },
  "servis-kendaraan": {
    title: "Service Kendaraan", unit: "service", filename: "Rekap_Service_Kendaraan",
    dateKey: "tanggal_servis", searchKeys: [...vehicleKeys, "jenis_servis", "bengkel", "keterangan"],
    placeholder: "Kendaraan, pekerjaan, bengkel, atau keterangan",
  },
  "pembayaran-kendaraan": {
    title: "Pembayaran Sewa", unit: "pembayaran", filename: "Rekap_Pembayaran_Sewa",
    dateKey: "tanggal_pembayaran", searchKeys: [...vehicleKeys, "jenis_pembayaran", "keterangan"],
    placeholder: "Kendaraan, jenis pembayaran, atau catatan",
  },
  "penjualan-kendaraan": {
    title: "Penjualan R2/R4", unit: "penjualan", filename: "Rekap_Penjualan_R2_R4",
    dateKey: "tgl_jual", searchKeys: [...vehicleKeys, "jns_brg", "nm_pembeli"],
    placeholder: "Kendaraan, jenis, atau nama pembeli",
  },
  "mutasi-aset": {
    title: "Mutasi Aset", unit: "mutasi", filename: "Rekap_Mutasi_Aset",
    dateKey: "tgl_mutasi", searchKeys: [
      "nama_asset", "deskripsi", "ruangan_asal", "ruangan_tujuan",
      "pj_asal", "pj_tujuan", "pemakai_asal", "pemakai_tujuan",
    ],
    placeholder: "Aset, ruangan, PJ, pemakai, atau keterangan",
  },
  disposal: {
    title: "Permohonan Disposal", unit: "permohonan", filename: "Rekap_Permohonan_Disposal",
    dateKey: "tgl_pengajuan", searchKeys: ["nomor", "nama_asset", "keterangan", "dibuat_oleh_nm", "kondisi"],
    placeholder: "Nomor surat, aset, pengaju, kondisi, atau keterangan",
  },
  "service-ac": {
    title: "Service Aset", unit: "service", filename: "Rekap_Service_Aset",
    dateKey: "tanggal_service", searchKeys: ["nama_asset", "kode_asset", "jenis_pekerjaan", "teknisi", "nama_ruangan", "nama_pj", "keterangan"],
    placeholder: "Aset, pekerjaan, teknisi, ruangan, PJ, atau keterangan",
  },
}

export type RecapKind = keyof typeof recapOptions

export const recapCategories: Partial<Record<RecapKind, { label: string; key: string; values: string[] }>> = {
  kontrak: { label: "Status Kontrak", key: "status", values: Object.values(contractStatuses) },
  "pembayaran-kendaraan": { label: "Jenis Pembayaran", key: "jenis_pembayaran", values: ["Pajak", "STNK", "KIR"] },
}

function datePart(value: unknown) {
  return (value instanceof Date ? value.toISOString() : String(value ?? "")).slice(0, 10)
}

export function filterAsetRecap<T extends Record<string, unknown>>(kind: RecapKind, rows: T[], search: string, start = "", end = "", category = "") {
  const { dateKey, searchKeys } = recapOptions[kind]
  const query = search.toLowerCase()
  const categoryKey = recapCategories[kind]?.key
  return rows.filter(row => {
    if (category && categoryKey && row[categoryKey] !== category) return false
    if (start || end) {
      const first = datePart(row[dateKey])
      const last = kind === "kontrak" ? datePart(row.tgl_akhir) : first
      if (!first || !last || (start && last < start) || (end && first > end)) return false
    }
    return !query || searchKeys.some(key => String(row[key] ?? "").toLowerCase().includes(query))
  })
}

export function countRecapAssets(rows: { asset_id: number | bigint }[]) {
  return new Set(rows.map(row => row.asset_id)).size
}

export function countRecapVehicles(rows: Record<string, unknown>[]) {
  const ids = new Set<unknown>()
  for (const row of rows) {
    const vehicles = Array.isArray(row.kendaraan_list) ? row.kendaraan_list : [row]
    for (const vehicle of vehicles) {
      if (vehicle?.data_r2r4_id != null) ids.add(vehicle.data_r2r4_id)
    }
  }
  return ids.size
}
