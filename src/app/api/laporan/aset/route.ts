import { NextRequest, NextResponse } from "next/server"
import { parseAsetReportFilters } from "@/lib/aset-report-filters"
import { getAsetReportRows } from "@/lib/aset-report"

export async function GET(req: NextRequest) {
  try {
    const filters = parseAsetReportFilters(req.nextUrl.searchParams)
    if (!filters) {
      return NextResponse.json({ error: "ID ruangan tidak valid" }, { status: 400 })
    }
    const rows = await getAsetReportRows(filters)
    return NextResponse.json(rows)
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}
