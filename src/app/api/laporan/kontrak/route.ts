import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getKontrakRows } from "@/lib/kendaraan-history"
import { generateKontrakReport } from "@/lib/kendaraan-recap"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler("kontrak", getKontrakRows, generateKontrakReport)
