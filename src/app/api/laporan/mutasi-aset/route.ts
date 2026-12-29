import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireSession } from "@/lib/auth"
import { getMutasiAsetRows } from "@/lib/mutasi-aset"
import { filterMutasiAset } from "@/lib/mutasi-aset-filters"
import { generateMutasiAsetReport } from "@/lib/mutasi-aset-report"

export const runtime = "nodejs"

const reportParams = z.object({
  format: z.enum(["pdf", "excel"]).default("pdf"),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  search: z.string().default(""),
}).refine(({ start, end }) => !start || !end || start <= end)

export async function GET(req: NextRequest) {
  const auth = await requireSession(req)
  if ("error" in auth) return auth.error

  const params = reportParams.safeParse(Object.fromEntries(req.nextUrl.searchParams))
  if (!params.success) {
    return NextResponse.json({ error: "Format atau rentang tanggal tidak valid." }, { status: 400 })
  }

  try {
    const { format, start, end, search } = params.data
    const records = await getMutasiAsetRows({
      tgl_mutasi: {
        gte: start ? new Date(start) : undefined,
        lte: end ? new Date(end) : undefined,
      },
    })
    const rows = filterMutasiAset(records, search)
    if (!rows.length) return NextResponse.json({ error: "Tidak ada mutasi yang sesuai." }, { status: 404 })

    const printedBy = auth.user.nama_karyawan?.trim() || auth.user.name?.trim() || auth.user.email?.trim() || "Sistem"
    const report = await generateMutasiAsetReport(rows, format, printedBy)
    const pdf = format === "pdf"
    return new NextResponse(new Uint8Array(report), {
      headers: {
        "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Rekap_Mutasi_Aset.${pdf ? "pdf" : "xlsx"}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("[rekap mutasi aset]", error)
    return NextResponse.json({ error: "Gagal membuat rekapan mutasi aset." }, { status: 500 })
  }
}
