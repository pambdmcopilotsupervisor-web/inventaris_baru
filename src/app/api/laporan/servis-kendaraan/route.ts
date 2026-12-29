import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getServisKendaraanRows } from "@/lib/kendaraan-history"
import { generateServisKendaraanReport } from "@/lib/kendaraan-recap"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler("servis-kendaraan", getServisKendaraanRows, generateServisKendaraanReport)
