import { createAsetRecapHandler } from "@/lib/aset-recap-route"
import { getServiceAsetRows } from "@/lib/aset-history"
import { generateServiceAsetReport } from "@/lib/aset-history-report"

export const runtime = "nodejs"

export const GET = createAsetRecapHandler(
  "service-ac",
  range => getServiceAsetRows({ tanggal_service: range }),
  generateServiceAsetReport,
)
