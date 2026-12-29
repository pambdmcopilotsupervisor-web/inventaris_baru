import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getMutasiAsetRows } from "@/lib/mutasi-aset"
import { generateMutasiAsetReport } from "@/lib/mutasi-aset-report"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler(
  "mutasi-aset",
  range => getMutasiAsetRows({ tgl_mutasi: range }),
  generateMutasiAsetReport,
)
