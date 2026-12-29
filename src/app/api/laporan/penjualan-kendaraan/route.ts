import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getPenjualanKendaraanRows } from "@/lib/kendaraan-history"
import { generatePenjualanKendaraanReport } from "@/lib/kendaraan-recap"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler("penjualan-kendaraan", getPenjualanKendaraanRows, generatePenjualanKendaraanReport)
