import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getMutasiKendaraanRows } from "@/lib/kendaraan-history"
import { generateMutasiKendaraanReport } from "@/lib/kendaraan-recap"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler("mutasi-kendaraan", getMutasiKendaraanRows, generateMutasiKendaraanReport)
