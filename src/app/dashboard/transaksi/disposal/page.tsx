"use client"

import React, { useState } from "react"
import { DataTable, Column } from "@/components/ui/data-table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Modal } from "@/components/ui/modal"
import { ConfirmDelete } from "@/components/ui/confirm-delete"
import { TextField, SelectField, TextareaField, FormField } from "@/components/ui/form-field"
import { Plus, Eye, Pencil, Trash2, RefreshCw, Search, CheckCircle, Clock, Printer, Info, FileText, ImageIcon, ImagePlus, X } from "lucide-react"
import { formatDate, formatCurrency } from "@/lib/utils"
import { AsetRecapModal } from "../aset-recap-modal"
import { recapOptions } from "@/lib/aset-recap-filters"
import { useApi } from "@/hooks/useApi"
import { useAuth, canVerifManager, canVerifBendahara } from "@/contexts/AuthContext"
import { canCreateOrEditTransaksi, canDeleteTransaksi } from "@/lib/transaksi-role"

/* ── Types ─────────────────────────────────────────────────────── */
interface Disposal extends Record<string, unknown> {
  id: number; nomor: string | null; asset_id: number; tgl_pengajuan: string
  kondisi: string | null; keterangan: string | null
  gambar: string | null
  dibuat_oleh: number | null; verif_manager: number; verif_ketua: number; verif_bendahara: number
  tgl_verif_manager: string | null; tgl_verif_ketua: string | null; tgl_verif_bendahara: string | null
  manager_id: number | null; ketua_id: number | null; bendahara_id: number | null
  // enriched
  nama_asset?: string; dibuat_oleh_nm?: string; manager_nm?: string; ketua_nm?: string; bendahara_nm?: string
  asset_gambar?: string | null
}

interface Asset {
  id: number; kode_asset: string; nama_asset: string
  hrg_beli: number | null; ruangan_id: number | null; gambar?: string | null
  nama_ruangan?: string | null; lokasi?: string | null
}

const DISPOSAL_PHOTO_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"]
const DISPOSAL_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
const DISPOSAL_PHOTO_MAX_BYTES = 5 * 1024 * 1024

/* ── Helper: bulan romawi ───────────────────────────────────────── */
const BULAN_ROMAWI: Record<number, string> = {
  1:'I',2:'II',3:'III',4:'IV',5:'V',6:'VI',
  7:'VII',8:'VIII',9:'IX',10:'X',11:'XI',12:'XII',
}

function previewNomor(kode: string): string {
  if (!kode) return ""
  const now = new Date()
  return `${kode.toUpperCase()}.20/KK-PEDAMI/${BULAN_ROMAWI[now.getMonth()+1]}/${now.getFullYear()}`
}

/* ── Badge helper ───────────────────────────────────────────────── */
function VerifBadge({ value, tgl }: { value: number | null; tgl: string | null }) {
  return value === 1
    ? <div className="flex flex-col gap-0.5">
        <Badge variant="success" className="text-[10px]"><CheckCircle className="h-3 w-3 mr-1" />Sudah Verifikasi</Badge>
        {tgl && <span className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{formatDate(tgl)}</span>}
      </div>
    : <Badge variant="destructive" className="text-[10px]"><Clock className="h-3 w-3 mr-1" />Belum Verifikasi</Badge>
}

function isFinalVerified(row: Disposal): boolean {
  return row.verif_ketua === 1 || row.verif_bendahara === 1
}

function FinalVerifCell({ row }: { row: Disposal }) {
  const isLegacyKetua = row.verif_ketua === 1
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>
        {isLegacyKetua ? "Ketua" : "Pengurus"}
      </span>
      <VerifBadge
        value={isLegacyKetua ? row.verif_ketua : row.verif_bendahara}
        tgl={isLegacyKetua ? row.tgl_verif_ketua : row.tgl_verif_bendahara}
      />
    </div>
  )
}

function gambarSrc(assetId: number, gambar: string | null | undefined): string | null {
  if (!gambar) return null
  if (gambar.startsWith("http://") || gambar.startsWith("https://") || gambar.startsWith("/")) return gambar
  return `/api/aset/${assetId}/gambar`
}

function isPdfFileName(value: string | null | undefined): boolean {
  return Boolean(value?.toLowerCase().endsWith(".pdf"))
}

function disposalGambarSrc(disposalId: number, gambar: string | null | undefined): string | null {
  if (!gambar) return null
  if (gambar.startsWith("http://") || gambar.startsWith("https://") || gambar.startsWith("/")) return gambar
  return `/api/disposal/${disposalId}/gambar`
}

function validateDisposalPhoto(file: File): string | null {
  const allowedByName = /\.(jpe?g|png|webp)$/i.test(file.name)
  if (!DISPOSAL_PHOTO_TYPES.includes(file.type) && !allowedByName) return "Foto harus berupa JPG, PNG, atau WEBP"
  if (file.size > DISPOSAL_PHOTO_MAX_BYTES) return "Ukuran foto maksimal 5 MB"
  return null
}

function AssetPhotoPreview({ assetId, gambar, nama, compact = false }: { assetId: number; gambar?: string | null; nama: string; compact?: boolean }) {
  const src = gambarSrc(assetId, gambar)
  const isPdf = isPdfFileName(gambar)

  if (!src) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg ${compact ? "h-11 w-14" : "h-40 w-full"}`}
        style={{ background: "var(--surface-muted)", border: "1px solid var(--border)" }}
      >
        <ImageIcon className={compact ? "h-4 w-4" : "h-8 w-8"} style={{ color: "var(--text-subtle)" }} />
      </div>
    )
  }

  if (isPdf) {
    if (compact) {
      return (
        <div
          className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg"
          style={{ background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--danger)" }}
          title="Dokumen aset"
        >
          <FileText className="h-4 w-4" />
        </div>
      )
    }

    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="flex h-40 w-full shrink-0 items-center justify-center rounded-lg"
        style={{ background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--danger)" }}
        title="Buka dokumen aset"
      >
        <FileText className="h-8 w-8" />
      </a>
    )
  }

  return (
    <div className={`shrink-0 overflow-hidden rounded-lg ${compact ? "h-11 w-14" : "h-40 w-full"}`} style={{ border: "1px solid var(--border)", background: "var(--surface-muted)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={nama} className="h-full w-full object-cover" />
    </div>
  )
}

function PhotoPreviewBox({ src, alt }: { src: string | null; alt: string }) {
  if (!src) {
    return (
      <div className="flex h-40 w-full items-center justify-center rounded-lg" style={{ background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
        <ImageIcon className="h-8 w-8" style={{ color: "var(--text-subtle)" }} />
      </div>
    )
  }

  return (
    <div className="h-40 w-full overflow-hidden rounded-lg" style={{ background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-full w-full object-cover" />
    </div>
  )
}

/* ── Main Page ──────────────────────────────────────────────────── */
export default function DisposalPage() {
  const { data, loading, refetch } = useApi<Disposal[]>("/api/disposal")
  const { data: allAssets }    = useApi<Asset[]>("/api/aset")
  const { user: authUser }     = useAuth()
  const list = data ?? []
  const [tableSearch, setTableSearch] = useState("")
  const [reportOpen, setReportOpen] = useState(false)
  const canManageData = canCreateOrEditTransaksi(authUser?.role)
  const canDeleteData = canDeleteTransaksi(authUser?.role)

  const [modalOpen, setModalOpen]     = useState(false)
  const [viewOpen, setViewOpen]       = useState(false)
  const [deleteOpen, setDeleteOpen]   = useState(false)
  const [verifOpen, setVerifOpen]     = useState(false)
  const [selected, setSelected]       = useState<Disposal | null>(null)
  const [saving, setSaving]           = useState(false)
  const [deleting, setDeleting]       = useState(false)
  const [printingId, setPrintingId]   = useState<number | null>(null)
  const [verifAction, setVerifAction] = useState<"verif_manager" | "verif_bendahara" | null>(null)
  const [errors, setErrors]           = useState<Record<string, string>>({})
  const [disposalFile, setDisposalFile] = useState<File | null>(null)
  const [disposalPreview, setDisposalPreview] = useState<string | null>(null)
  const [disposalPhotoRemoved, setDisposalPhotoRemoved] = useState(false)

  // Form state
  const [form, setForm] = useState({
    nomor: "", asset_id: "", tgl_pengajuan: "", kondisi: "", keterangan: "",
  })

  // Info aset auto-fill (read-only)
  const [assetInfo, setAssetInfo] = useState<{
    id: number; kode: string; nama: string; hrg_beli: string; lokasi: string; gambar?: string | null
  } | null>(null)

  // Asset search
  const [assetSearch, setAssetSearch] = useState("")
  const [assetDropdown, setAssetDropdown] = useState(false)

  const filteredAssets = (allAssets ?? []).filter(a =>
    assetSearch.length >= 2 &&
    (a.kode_asset.toLowerCase().includes(assetSearch.toLowerCase()) ||
     a.nama_asset.toLowerCase().includes(assetSearch.toLowerCase()))
  ).slice(0, 20)

  const resetDisposalPhoto = (markRemoved = false) => {
    if (disposalPreview?.startsWith("blob:")) URL.revokeObjectURL(disposalPreview)
    setDisposalFile(null)
    setDisposalPreview(null)
    setDisposalPhotoRemoved(markRemoved)
  }

  const setExistingDisposalPhoto = (row: Disposal | null) => {
    if (disposalPreview?.startsWith("blob:")) URL.revokeObjectURL(disposalPreview)
    setDisposalFile(null)
    setDisposalPreview(row ? disposalGambarSrc(row.id, row.gambar) : null)
    setDisposalPhotoRemoved(false)
  }

  const handleSelectDisposalPhoto = (file: File) => {
    const validationError = validateDisposalPhoto(file)
    if (validationError) {
      setErrors(prev => ({ ...prev, gambar: validationError }))
      return
    }

    if (disposalPreview?.startsWith("blob:")) URL.revokeObjectURL(disposalPreview)
    setDisposalFile(file)
    setDisposalPreview(URL.createObjectURL(file))
    setDisposalPhotoRemoved(false)
    setErrors(prev => {
      const next = { ...prev }
      delete next.gambar
      return next
    })
  }

  // Saat pilih aset → auto-fill info aset (READ-ONLY sesuai Filament afterStateUpdated)
  const handleSelectAsset = async (asset: Asset) => {
    setAssetSearch(`${asset.kode_asset} — ${asset.nama_asset}`)
    setAssetDropdown(false)
    setForm(f => ({ ...f, asset_id: String(asset.id) }))

    setAssetInfo({
      id:      asset.id,
      kode:    asset.kode_asset,
      nama:    asset.nama_asset,
      hrg_beli: asset.hrg_beli ? formatCurrency(asset.hrg_beli) : "—",
      lokasi:  asset.nama_ruangan
        ? `${asset.nama_ruangan}${asset.lokasi ? ` — ${asset.lokasi}` : ""}`
        : "—",
      gambar:  asset.gambar ?? null,
    })
  }

  const openAdd = () => {
    if (!canManageData) return
    setSelected(null); setErrors({})
    setForm({ nomor: "", asset_id: "", tgl_pengajuan: new Date().toISOString().split("T")[0], kondisi: "", keterangan: "" })
    setAssetSearch(""); setAssetInfo(null)
    resetDisposalPhoto()
    setModalOpen(true)
  }

  const openEdit = (row: Disposal) => {
    if (!canManageData) return
    // Edit hanya boleh jika KEDUA verifikasi = 0
    if ((row.verif_manager ?? 0) !== 0 || (row.verif_ketua ?? 0) !== 0 || (row.verif_bendahara ?? 0) !== 0) return
    setSelected(row)
    const a = allAssets?.find(a => a.id === row.asset_id)
    setAssetSearch(a ? `${a.kode_asset} — ${a.nama_asset}` : `ID ${row.asset_id}`)
    if (a) {
      setAssetInfo({
        id:       a.id,
        kode:     a.kode_asset,
        nama:     a.nama_asset,
        hrg_beli: a.hrg_beli ? formatCurrency(a.hrg_beli) : "—",
        lokasi:   a.nama_ruangan
          ? `${a.nama_ruangan}${a.lokasi ? ` — ${a.lokasi}` : ""}`
          : "—",
        gambar:   a.gambar ?? null,
      })
    }
    // Tampilkan hanya kode awal dari nomor surat (strip suffix)
    const nomorKode = row.nomor?.split(".")[0] ?? ""
    setForm({
      nomor:        nomorKode,
      asset_id:     String(row.asset_id),
      tgl_pengajuan: row.tgl_pengajuan?.split("T")[0] ?? "",
      kondisi:      row.kondisi ?? "",
      keterangan:   row.keterangan ?? "",
    })
    setExistingDisposalPhoto(row)
    setErrors({})
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    if (!canManageData) return
    const e: Record<string, string> = {}
    if (!form.asset_id)      e.asset_id      = "Pilih aset"
    if (!form.tgl_pengajuan) e.tgl_pengajuan = "Isi tanggal pengajuan"
    if (!form.kondisi)       e.kondisi       = "Pilih kondisi"
    if (!form.keterangan)    e.keterangan    = "Isi keterangan"
    setErrors(e); if (Object.keys(e).length) return

    setSaving(true)
    try {
      const url    = selected ? `/api/disposal/${selected.id}` : "/api/disposal"
      const method = selected ? "PUT" : "POST"
      const body = new FormData()
      body.append("nomor", form.nomor || "")
      body.append("asset_id", form.asset_id)
      body.append("tgl_pengajuan", form.tgl_pengajuan)
      body.append("kondisi", form.kondisi)
      body.append("keterangan", form.keterangan)
      if (disposalFile) body.append("foto", disposalFile)
      if (!disposalFile && disposalPhotoRemoved) body.append("gambar", "")

      const res = await fetch(url, {
        method,
        body,
      })
      if (!res.ok) { const j = await res.json(); setErrors({ _: j.error ?? "Gagal" }); return }
      resetDisposalPhoto()
      setModalOpen(false); refetch()
    } finally { setSaving(false) }
  }

  // Verifikasi Manager atau Pengurus
  const handleVerifikasi = async () => {
    if (!selected || !verifAction) return
    setSaving(true)
    try {
      const res = await fetch(`/api/disposal/${selected.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: verifAction }),
      })
      if (!res.ok) { const j = await res.json(); alert(j.error ?? "Gagal verifikasi"); return }
      setVerifOpen(false); refetch()
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!selected || !canDeleteData) return
    setDeleting(true)
    try {
      await fetch(`/api/disposal/${selected.id}`, { method: "DELETE" })
      setDeleteOpen(false); refetch()
    } finally { setDeleting(false) }
  }

  const handleDownloadPdf = async (row: Disposal) => {
    setPrintingId(row.id)
    try {
      const res = await fetch(`/api/disposal/${row.id}/pdf`)
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error ?? "Gagal membuat PDF")
      }

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `Permohonan_Disposal_${(row.nomor ?? row.nama_asset ?? row.id).toString().replace(/[^a-z0-9_-]+/gi, "_")}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Gagal mengunduh PDF")
    } finally {
      setPrintingId(null)
    }
  }

  /* ── Status disposal overall ──────────────────────────────────── */
  const getStatusBadge = (row: Disposal) => {
    if (isFinalVerified(row)) return <Badge variant="success">Disetujui</Badge>
    if (row.verif_manager === 1) return <Badge variant="info">Menunggu Pengurus</Badge>
    return <Badge variant="warning">Menunggu Manager</Badge>
  }

  /* ── Columns ──────────────────────────────────────────────────── */
  const columns: Column<Disposal>[] = [
    { key: "nomor",        header: "No. Surat",    cell: (r) => r.nomor ? <span className="font-mono text-xs font-medium" style={{ color: "var(--primary)" }}>{r.nomor}</span> : "—" },
    { key: "nama_asset",   header: "Aset",         cell: (r) => <span className="font-semibold">{r.nama_asset}</span> },
    { key: "tgl_pengajuan",header: "Tgl Pengajuan",cell: (r) => formatDate(r.tgl_pengajuan) },
    { key: "dibuat_oleh_nm",header:"Diajukan Oleh",cell: (r) => r.dibuat_oleh_nm ?? "—" },
    { key: "kondisi",      header: "Kondisi",      cell: (r) => r.kondisi ? <Badge variant="warning" className="text-xs">{r.kondisi}</Badge> : "—" },
    { key: "verif_manager",header: "Verif Manager",cell: (r) => <VerifBadge value={r.verif_manager} tgl={r.tgl_verif_manager} /> },
    { key: "verif_final", header: "Verif Akhir", cell: (r) => <FinalVerifCell row={r} /> },
    { key: "status",       header: "Status",       cell: (r) => getStatusBadge(r) },
  ]

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: "var(--text-900)" }}>Permohonan Disposal Aset</h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-subtle)" }}>
            Proses penghapusan aset — membutuhkan verifikasi 2 tahap (Manager → Pengurus)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={refetch}><RefreshCw className="h-3.5 w-3.5" /></Button>
          <Button variant="outline" size="sm" disabled={loading || !data} onClick={() => setReportOpen(true)}>
            <FileText className="h-3.5 w-3.5" /> Cetak Rekapan
          </Button>
          {canManageData && <Button size="sm" onClick={openAdd}><Plus className="h-3.5 w-3.5 mr-1.5" />Buat Permohonan</Button>}
        </div>
      </div>

      {/* Info alur verifikasi */}
      <div className="flex items-start gap-3 rounded-xl p-4" style={{ background: "var(--warning-bg)", border: "1px solid #FDE68A" }}>
        <Info className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />
        <p className="text-xs" style={{ color: "#92400E" }}>
          <strong>Alur Disposal:</strong> Buat permohonan → <strong>Verifikasi Manager</strong> (set status Disetujui Manager) → <strong>Verif Pengurus</strong> oleh Bendahara (set status Disposal &amp; ubah kondisi aset menjadi &quot;Disposal&quot;) → Cetak PDF
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Permohonan",     value: list.length,                                            color: "var(--primary)" },
          { label: "Menunggu Manager",     value: list.filter(d => d.verif_manager === 0).length,        color: "var(--warning)" },
          { label: "Menunggu Pengurus",    value: list.filter(d => d.verif_manager === 1 && !isFinalVerified(d)).length, color: "var(--info)" },
          { label: "Disetujui (Disposal)", value: list.filter(isFinalVerified).length,                   color: "var(--success)" },
        ].map(s => (
          <Card key={s.label}><CardContent className="p-4">
            <p className="text-xs" style={{ color: "var(--text-subtle)" }}>{s.label}</p>
            <p className="text-2xl font-bold font-mono mt-0.5" style={{ color: s.color }}>{loading ? "…" : s.value}</p>
          </CardContent></Card>
        ))}
      </div>

      {reportOpen && (
        <AsetRecapModal kind="disposal" rows={list} initialSearch={tableSearch} onClose={() => setReportOpen(false)} />
      )}

      {/* Table */}
      <DataTable
        data={list} columns={columns}
        searchKeys={recapOptions["disposal"].searchKeys} onSearchChange={setTableSearch} loading={loading}
        actions={(row) => (
          <div className="flex items-center justify-center gap-0.5 flex-nowrap">
            {/* View */}
            <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--info)" }}
              title="Detail" onClick={() => { setSelected(row); setViewOpen(true) }}>
              <Eye className="h-3.5 w-3.5" />
            </Button>
            {/* Edit — hanya jika belum ada verifikasi DAN user adalah admin/operator */}
            {row.verif_manager === 0 && row.verif_ketua === 0 && row.verif_bendahara === 0 && canManageData && (
              <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--warning)" }}
                title="Edit" onClick={() => openEdit(row)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            {/* Verifikasi Manager — hanya tampil jika user punya jabatan Manager */}
            {row.verif_manager === 0 && canVerifManager(authUser) && (
              <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--success)" }}
                title="Verifikasi Manager — klik untuk menyetujui sebagai Manager"
                onClick={() => { setSelected(row); setVerifAction("verif_manager"); setVerifOpen(true) }}>
                <CheckCircle className="h-3.5 w-3.5" />
              </Button>
            )}
            {/* Verif Pengurus — hanya tampil jika Manager sudah verif DAN user punya jabatan Bendahara */}
            {row.verif_manager === 1 && !isFinalVerified(row) && canVerifBendahara(authUser) && (
              <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--primary)" }}
                title="Verif Pengurus — klik untuk menyetujui (aset akan jadi Disposal)"
                onClick={() => { setSelected(row); setVerifAction("verif_bendahara"); setVerifOpen(true) }}>
                <CheckCircle className="h-3.5 w-3.5" />
              </Button>
            )}
            {/* Cetak PDF — hanya setelah KEDUA verifikasi selesai */}
            {row.verif_manager === 1 && isFinalVerified(row) && (
              <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--primary)" }}
                title="Unduh PDF" disabled={printingId === row.id} onClick={() => handleDownloadPdf(row)}>
                <Printer className={`h-3.5 w-3.5 ${printingId === row.id ? "animate-spin" : ""}`} />
              </Button>
            )}
            {/* Delete */}
            {canDeleteData && (
              <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--danger)" }}
                title="Hapus" onClick={() => { setSelected(row); setDeleteOpen(true) }}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      />

      {/* ── Create / Edit Modal ──────────────────────────────────── */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} size="lg"
        title={selected ? "Edit Permohonan Disposal" : "Buat Permohonan Disposal"}
        description={selected ? "Edit hanya bisa dilakukan sebelum verifikasi dimulai" : "Isi detail permohonan penghapusan aset"}
        footer={<>
          <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
          {canManageData && <Button onClick={handleSubmit} disabled={saving}>{saving ? "Menyimpan..." : "Simpan Permohonan"}</Button>}
        </>}
      >
        <div className="space-y-4">
          {errors._ && <div className="rounded-lg px-4 py-3 text-sm" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>{errors._}</div>}

          {/* Nomor surat */}
          <div className="space-y-1.5">
            <FormField label="Kode Nomor Surat" error={errors.nomor}>
              <TextField label="" placeholder="Contoh: 001"
                value={form.nomor}
                onChange={e => setForm(f => ({ ...f, nomor: e.target.value }))} />
            </FormField>
            {form.nomor && (
              <p className="text-xs px-2" style={{ color: "var(--text-subtle)" }}>
                Format tersimpan: <strong className="font-mono" style={{ color: "var(--primary)" }}>{previewNomor(form.nomor)}</strong>
              </p>
            )}
          </div>

          {/* Pilih Aset */}
          <FormField label="Pilih Aset" required error={errors.asset_id}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" style={{ color: "var(--text-subtle)" }} />
              <input type="text"
                placeholder={selected ? "Aset terkunci (tidak dapat diubah)" : "Cari kode atau nama aset..."}
                value={assetSearch}
                disabled={!!selected}
                onChange={e => { if (selected) return; setAssetSearch(e.target.value); setAssetDropdown(true) }}
                className="w-full h-8 rounded-lg pl-9 pr-3 text-sm focus:outline-none transition-all duration-150"
                style={{
                  border: `1px solid ${errors.asset_id ? "var(--danger)" : "var(--border-strong)"}`,
                  background: selected ? "var(--surface-muted)" : "var(--surface)",
                  color: "var(--text-900)",
                }}
              />
              {assetDropdown && filteredAssets.length > 0 && (
                <div className="absolute z-[300] mt-1 w-full rounded-xl shadow-xl" style={{ border: "1px solid var(--border)", background: "var(--surface)", maxHeight: 200, overflowY: "auto" }}>
                  {filteredAssets.map(a => (
                    <button key={a.id} type="button" onClick={() => handleSelectAsset(a)}
                      className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm cursor-pointer transition-colors duration-100"
                      style={{ borderBottom: "1px solid var(--border)" }}
                      onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = "var(--primary-light)")}
                      onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                    >
                      <AssetPhotoPreview assetId={a.id} gambar={a.gambar} nama={a.nama_asset} compact />
                      <div>
                        <p className="font-semibold" style={{ color: "var(--text-900)" }}>{a.kode_asset}</p>
                        <p className="text-xs" style={{ color: "var(--text-subtle)" }}>{a.nama_asset}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </FormField>

          {/* Info Aset — READ-ONLY (sesuai Section 'Informasi Aset' di Filament) */}
          {assetInfo && (
            <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
              <div className="px-4 py-2.5 flex items-center gap-2" style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--border)" }}>
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Informasi Aset</span>
                <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "var(--surface-hover)", color: "var(--text-subtle)" }}>Read-only · Otomatis diisi</span>
              </div>
              <div className="p-4 grid gap-4 md:grid-cols-[180px_1fr] text-sm">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-subtle)" }}>Foto Barang</p>
                  <AssetPhotoPreview assetId={assetInfo.id} gambar={assetInfo.gambar} nama={assetInfo.nama} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    ["Kode Aset",   assetInfo.kode],
                    ["Nama Aset",   assetInfo.nama],
                    ["Harga Beli",  assetInfo.hrg_beli],
                    ["Lokasi Aset", assetInfo.lokasi],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>{k}</p>
                      <p className="mt-0.5 font-medium" style={{ color: "var(--text-900)" }}>{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!assetInfo && selected?.asset_gambar && (
            <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
              <div className="px-4 py-2.5 flex items-center gap-2" style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--border)" }}>
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Informasi Aset</span>
              </div>
              <div className="p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-subtle)" }}>Foto Barang</p>
                <AssetPhotoPreview assetId={selected.asset_id} gambar={selected.asset_gambar} nama={selected.nama_asset ?? "Foto barang"} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Diajukan Oleh</p>
              <p className="mt-1 rounded-lg px-3 py-2 text-sm font-medium" style={{ background: "var(--surface-muted)", border: "1px solid var(--border)", color: "var(--text-900)" }}>
                {selected?.dibuat_oleh_nm ?? authUser?.nama_karyawan ?? "—"}
              </p>
            </div>
            <TextField label="Tanggal Pengajuan" type="date" required error={errors.tgl_pengajuan}
              value={form.tgl_pengajuan} onChange={e => setForm(f => ({ ...f, tgl_pengajuan: e.target.value }))} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <SelectField label="Kondisi Aset" required error={errors.kondisi}
              value={form.kondisi} onChange={e => setForm(f => ({ ...f, kondisi: e.target.value }))}
              placeholder="— Pilih Kondisi —"
              options={[{ value: "Rusak Sebagian", label: "Rusak Sebagian" }, { value: "Rusak Total", label: "Rusak Total" }]} />
          </div>

          <FormField label="Foto Kondisi Terakhir" error={errors.gambar}>
            <div className="space-y-3">
              <div className="relative max-w-sm">
                <PhotoPreviewBox src={disposalPreview} alt="Foto kondisi terakhir" />
                {disposalPreview && (
                  <button
                    type="button"
                    onClick={() => resetDisposalPhoto(true)}
                    className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full text-white transition-opacity hover:opacity-80"
                    style={{ background: "var(--danger)" }}
                    title="Hapus foto"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {canManageData && (
                <label
                  className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
                  style={{ border: "1px dashed var(--border-strong)", background: "var(--surface-muted)", color: "var(--text-700)" }}
                >
                  <ImagePlus className="h-4 w-4" />
                  {disposalPreview ? "Ganti Foto" : "Upload Foto"}
                  <input
                    type="file"
                    accept={DISPOSAL_PHOTO_ACCEPT}
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0]
                      if (file) handleSelectDisposalPhoto(file)
                      e.target.value = ""
                    }}
                  />
                </label>
              )}
            </div>
          </FormField>

          <TextareaField label="Keterangan / Alasan Disposal" required error={errors.keterangan}
            value={form.keterangan} onChange={e => setForm(f => ({ ...f, keterangan: e.target.value }))}
            placeholder="Jelaskan alasan pengajuan disposal aset..." />
        </div>
      </Modal>

      {/* ── Konfirmasi Verifikasi Modal ───────────────────────────── */}
      <Modal
        open={verifOpen} onClose={() => setVerifOpen(false)} size="sm"
        title={verifAction === "verif_manager" ? "Verifikasi Manager" : "Verif Pengurus"}
        footer={<>
          <Button variant="outline" onClick={() => setVerifOpen(false)}>Batal</Button>
          <Button onClick={handleVerifikasi} disabled={saving}
            style={{ background: verifAction === "verif_bendahara" ? "var(--primary)" : "var(--success)", color: "#fff" }}>
            {saving ? "Memproses..." : "Ya, Verifikasi"}
          </Button>
        </>}
      >
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: verifAction === "verif_bendahara" ? "var(--primary-light)" : "var(--success-bg)" }}>
            <CheckCircle className="h-5 w-5" style={{ color: verifAction === "verif_bendahara" ? "var(--primary)" : "var(--success)" }} />
          </div>
          <div className="pt-1">
            <p className="text-sm font-semibold" style={{ color: "var(--text-900)" }}>
              {verifAction === "verif_manager"
                ? "Verifikasi sebagai Manager"
                : "Verif Pengurus sebagai Bendahara"}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--text-subtle)" }}>
              Aset: <strong>{selected?.nama_asset}</strong>
            </p>
            {verifAction === "verif_bendahara" && (
              <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>
                <strong>Perhatian:</strong> Setelah Verif Pengurus, status aset akan <strong>berubah menjadi &quot;Disposal&quot;</strong> secara permanen.
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* ── View Detail Modal ──────────────────────────────────────── */}
      <Modal open={viewOpen} onClose={() => setViewOpen(false)} title="Detail Permohonan Disposal" size="lg">
        {selected && (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-[240px_1fr] text-sm">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-subtle)" }}>Foto Aset</p>
                  <AssetPhotoPreview assetId={selected.asset_id} gambar={selected.asset_gambar} nama={selected.nama_asset ?? "Foto barang"} />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-subtle)" }}>Foto Kondisi Terakhir</p>
                  <PhotoPreviewBox src={disposalGambarSrc(selected.id, selected.gambar)} alt="Foto kondisi terakhir" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  ["No. Surat",      selected.nomor ?? "—"],
                  ["Aset",           selected.nama_asset ?? "—"],
                  ["Tgl Pengajuan",  formatDate(selected.tgl_pengajuan)],
                  ["Kondisi",        selected.kondisi ?? "—"],
                  ["Diajukan Oleh",  selected.dibuat_oleh_nm ?? "—"],
                  ["Keterangan",     selected.keterangan ?? "—"],
                ].map(([k, v]) => (
                  <div key={String(k)}>
                    <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>{k}</p>
                    <p className="mt-0.5 font-medium" style={{ color: "var(--text-900)" }}>{v}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Verifikasi status */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl p-4 space-y-2" style={{ background: selected.verif_manager === 1 ? "var(--success-bg)" : "var(--danger-bg)", border: `1px solid ${selected.verif_manager === 1 ? "#A7F3D0" : "#FECACA"}` }}>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: selected.verif_manager === 1 ? "var(--success)" : "var(--danger)" }}>Verifikasi Manager</p>
                <p className="font-semibold text-sm">{selected.manager_nm ?? "—"}</p>
                <VerifBadge value={selected.verif_manager} tgl={selected.tgl_verif_manager} />
              </div>
              <div className="rounded-xl p-4 space-y-2" style={{ background: isFinalVerified(selected) ? "var(--success-bg)" : "var(--primary-light)", border: `1px solid ${isFinalVerified(selected) ? "#A7F3D0" : "var(--primary-mid)"}` }}>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: isFinalVerified(selected) ? "var(--success)" : "var(--primary)" }}>
                  {selected.verif_ketua === 1 ? "Verifikasi Ketua" : "Verif Pengurus"}
                </p>
                <p className="font-semibold text-sm">{selected.verif_ketua === 1 ? (selected.ketua_nm ?? "—") : (selected.bendahara_nm ?? "—")}</p>
                <VerifBadge
                  value={selected.verif_ketua === 1 ? selected.verif_ketua : selected.verif_bendahara}
                  tgl={selected.verif_ketua === 1 ? selected.tgl_verif_ketua : selected.tgl_verif_bendahara}
                />
              </div>
            </div>

            {/* Overall status */}
            <div className="flex items-center justify-between p-4 rounded-xl" style={{ background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
              <span className="text-sm font-semibold" style={{ color: "var(--text-900)" }}>Status Permohonan</span>
              {getStatusBadge(selected)}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirm */}
      <ConfirmDelete open={deleteOpen} onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete} loading={deleting}
        title="Hapus Permohonan Disposal"
        description={`Hapus permohonan disposal untuk aset "${selected?.nama_asset}"? ${selected && isFinalVerified(selected) ? "Status aset akan dikembalikan ke 'Baik'." : ""}`}
      />
    </div>
  )
}
