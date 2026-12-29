import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getPembayaranKendaraanRows } from "@/lib/kendaraan-history"
import { generatePembayaranKendaraanReport } from "@/lib/kendaraan-recap"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler("pembayaran-kendaraan", getPembayaranKendaraanRows, generatePembayaranKendaraanReport)
