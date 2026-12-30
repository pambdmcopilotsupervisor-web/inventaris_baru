import { NextRequest, NextResponse } from "next/server"
import { requireSession } from "@/lib/auth"
import { prisma, serialize } from "@/lib/prisma"
import { canCreateOrEditTransaksi, getTransaksiActionError } from "@/lib/transaksi-role"
import { uploadKontrakPdf, validateKontrakPdf } from "@/lib/kontrak-file"
import { getKontrakRows } from "@/lib/kendaraan-history"
import { contractStatuses } from "@/lib/aset-recap-filters"
import { syncRunningContractBilling } from "@/lib/kendaraan-rental-status"

function toNullableString(value: FormDataEntryValue | string | null | undefined): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function parseKendaraanIds(value: unknown): number[] {
  if (!value) return []

  if (Array.isArray(value)) {
    return value.map((item) => Number(item)).filter((item) => Number.isFinite(item) && item > 0)
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return []

    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => Number(item)).filter((item) => Number.isFinite(item) && item > 0)
      }
    } catch {
      return trimmed
        .split(",")
        .map((item) => Number(item.trim()))
        .filter((item) => Number.isFinite(item) && item > 0)
    }
  }

  return []
}

async function parseKontrakRequest(req: NextRequest) {
  const contentType = req.headers.get("content-type") ?? ""

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData()
    const rawFile = formData.get("file")
    const file = rawFile instanceof File && rawFile.size > 0 ? rawFile : null

    return {
      no_kontrak: toNullableString(formData.get("no_kontrak")),
      judul: toNullableString(formData.get("judul")) ?? "",
      tgl_awal: toNullableString(formData.get("tgl_awal")) ?? "",
      tgl_akhir: toNullableString(formData.get("tgl_akhir")) ?? "",
      kendaraan_ids: parseKendaraanIds(formData.get("kendaraan_ids")),
      file,
      fileValue: undefined as string | null | undefined,
    }
  }

  const body = await req.json()
  return {
    no_kontrak: toNullableString(body.no_kontrak),
    judul: toNullableString(body.judul) ?? "",
    tgl_awal: toNullableString(body.tgl_awal) ?? "",
    tgl_akhir: toNullableString(body.tgl_akhir) ?? "",
    kendaraan_ids: parseKendaraanIds(body.kendaraan_ids),
    file: null,
    fileValue: Object.prototype.hasOwnProperty.call(body, "file") ? toNullableString(body.file) : undefined,
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const statusFilter = searchParams.get("status") ?? ""

    await syncRunningContractBilling()

    const rows = await getKontrakRows({}, "id")
    const status = contractStatuses[statusFilter]
    const filtered = status ? rows.filter(row => row.status === status) : rows
    return NextResponse.json(serialize(filtered))
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(req)
  if ("error" in auth) return auth.error
  if (!canCreateOrEditTransaksi(auth.user.role)) {
    return NextResponse.json({ error: getTransaksiActionError("create") }, { status: 403 })
  }

  try {
    const { no_kontrak, judul, tgl_awal, tgl_akhir, file, fileValue, kendaraan_ids } = await parseKontrakRequest(req)

    if (!judul || !tgl_awal || !tgl_akhir) {
      return NextResponse.json({ error: "Field wajib tidak lengkap" }, { status: 400 })
    }

    if ((no_kontrak?.length ?? 0) > 50 || judul.length > 250) {
      return NextResponse.json({ error: "Nomor kontrak maksimal 50 karakter dan judul maksimal 250 karakter." }, { status: 400 })
    }

    let storedFile = fileValue ?? null
    if (file) {
      const error = validateKontrakPdf(file)
      if (error) return NextResponse.json({ error }, { status: 400 })
      try {
        storedFile = await uploadKontrakPdf(file)
      } catch (err) {
        console.error("Gagal mengunggah PDF kontrak", err)
        return NextResponse.json({ error: "PDF gagal diunggah. Kontrak belum tersimpan. Coba lagi atau simpan tanpa PDF." }, { status: 502 })
      }
    }

    const kontrak = await prisma.$transaction(async (tx) => {
      const now = new Date()
      const created = await tx.kontraks.create({
        data: {
          no_kontrak, judul, tgl_awal: new Date(tgl_awal), tgl_akhir: new Date(tgl_akhir),
          file: storedFile, created_at: now, updated_at: now,
        },
      })
      if (kendaraan_ids.length) {
        await tx.kontrak_details.createMany({
          data: kendaraan_ids.map((id) => ({
            kontrak_id: Number(created.id), data_r2r4_id: id, created_at: now, updated_at: now,
          })),
        })
        await syncRunningContractBilling(kendaraan_ids, { includeHabisKontrak: true, tx })
      }
      return created
    })

    return NextResponse.json(serialize(kontrak), { status: 201 })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Gagal menyimpan kontrak dan data kendaraan. Silakan coba lagi." }, { status: 500 })
  }
}
