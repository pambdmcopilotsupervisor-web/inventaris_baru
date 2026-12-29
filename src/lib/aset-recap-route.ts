import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireSession } from "@/lib/auth"
import { filterAsetRecap, recapCategories, recapOptions, type RecapKind } from "@/lib/aset-recap-filters"

const reportParams = z.object({
  format: z.enum(["pdf", "excel"]).default("pdf"),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  search: z.string().default(""),
  category: z.string().default(""),
}).refine(({ start, end }) => !start || !end || start <= end)

export function createAsetRecapHandler<T extends Record<string, unknown>>(
  kind: RecapKind,
  load: (range: { gte?: Date; lte?: Date }) => Promise<T[]>,
  generate: (rows: T[], format: "pdf" | "excel", printedBy: string) => Promise<Buffer>,
) {
  return async function GET(req: NextRequest) {
    const auth = await requireSession(req)
    if ("error" in auth) return auth.error

    const params = reportParams.safeParse(Object.fromEntries(req.nextUrl.searchParams))
    if (!params.success) {
      return NextResponse.json({ error: "Format atau rentang tanggal tidak valid." }, { status: 400 })
    }

    const { format, start, end, search, category } = params.data
    if (category && !recapCategories[kind]?.values.includes(category)) {
      return NextResponse.json({ error: "Pilihan filter tidak valid." }, { status: 400 })
    }

    try {
      const records = await load({
        gte: start ? new Date(start) : undefined,
        lte: end ? new Date(end) : undefined,
      })
      const rows = filterAsetRecap(kind, records, search, start, end, category)
      if (!rows.length) return NextResponse.json({ error: "Tidak ada data yang sesuai." }, { status: 404 })

      const printedBy = auth.user.nama_karyawan?.trim() || auth.user.name?.trim() || auth.user.email?.trim() || "Sistem"
      const report = await generate(rows, format, printedBy)
      const pdf = format === "pdf"
      return new NextResponse(new Uint8Array(report), {
        headers: {
          "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${recapOptions[kind].filename}.${pdf ? "pdf" : "xlsx"}"`,
          "Cache-Control": "no-store",
        },
      })
    } catch (error) {
      console.error(`[rekap ${kind}]`, error)
      return NextResponse.json({ error: "Gagal membuat rekapan." }, { status: 500 })
    }
  }
}
