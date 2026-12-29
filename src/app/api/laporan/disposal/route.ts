import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getDisposalRows } from "@/lib/aset-history"
import { generateDisposalReport } from "@/lib/aset-history-report"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler(
  "disposal",
  range => getDisposalRows({ tgl_pengajuan: range }),
  generateDisposalReport,
)
