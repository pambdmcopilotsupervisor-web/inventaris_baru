"use client"

import React, { useState } from "react"
import { DataTable, Column } from "@/components/ui/data-table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Modal } from "@/components/ui/modal"
import { ConfirmDelete } from "@/components/ui/confirm-delete"
import { FormField, TextField } from "@/components/ui/form-field"
import { Plus, Eye, Pencil, Trash2, RefreshCw, Search, X, AlertCircle, Download, FileUp, FileText } from "lucide-react"
import { formatDate } from "@/lib/utils"
import { VehicleRecapButton } from "../aset-recap-modal"
import { contractStatuses, recapOptions } from "@/lib/aset-recap-filters"
import { useApi } from "@/hooks/useApi"
import { useAuth } from "@/contexts/AuthContext"
import { canCreateOrEditTransaksi, canDeleteTransaksi } from "@/lib/transaksi-role"
import { calculateMasaSewaBulan } from "@/lib/kontrak-date"

/* ── Types ─────────────────────────────────────────────────────── */
interface KendaraanDetail { id: number; data_r2r4_id: number | null; plat: string; nm_brg: string; jns_brg: string }
interface Kontrak {
  id: number; no_kontrak: string | null; judul: string
  tgl_awal: string; tgl_akhir: string; file: string | null
  // computed (dari API)
  status: string; masa_sewa: number; kendaraan_list?: KendaraanDetail[]
  [key: string]: unknown
}
interface Kendaraan { id: number; plat: string; nm_brg: string; jns_brg: string }

const MAX_PDF_SIZE_MB = 10

function kontrakFileUrl(kontrak: Pick<Kontrak, "id" | "file">): string | null {
  if (!kontrak.file) return null
  if (kontrak.file.startsWith("http://") || kontrak.file.startsWith("https://") || kontrak.file.startsWith("/")) return kontrak.file
  return `/api/kontrak/${kontrak.id}/file`
}

function kontrakFileName(value: string | null): string {
  if (!value) return "Belum ada file"
  const cleanValue = value.split("?")[0]
  const parts = cleanValue.split("/")
  return decodeURIComponent(parts[parts.length - 1] || "kontrak.pdf")
}

/* ── Status badge ───────────────────────────────────────────────── */
function StatusBadge({ status }: { status: string }) {
  const v = status === "AKTIF" ? "success" : status === "SEGERA BERAKHIR" ? "warning" : status === "AKAN DATANG" ? "info" : "destructive"
  return (
    <div className="flex items-center gap-1">
      {status === "SEGERA BERAKHIR" && <AlertCircle className="h-3.5 w-3.5" style={{ color: "var(--warning)" }} />}
      <Badge variant={v}>{status}</Badge>
    </div>
  )
}

/* ── Main Page ──────────────────────────────────────────────────── */
export default function KontrakPage() {
  const { user } = useAuth()
  const { data, loading, error: listError, refetch } = useApi<Kontrak[]>("/api/kontrak")
  const { data: allKendaraans }    = useApi<Kendaraan[]>("/api/kendaraan")
  const list = data ?? []
  const [tableSearch, setTableSearch] = useState("")
  const [lastCreatedId, setLastCreatedId] = useState<number>()
  const [saveMessage, setSaveMessage] = useState("")
  const canManageData = canCreateOrEditTransaksi(user?.role)
  const canDeleteData = canDeleteTransaksi(user?.role)

  const [modalOpen, setModalOpen]   = useState(false)
  const [viewOpen, setViewOpen]     = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editMode, setEditMode]     = useState(false)
  const [selected, setSelected]     = useState<Kontrak | null>(null)
  const [saving, setSaving]         = useState(false)
  const [deleting, setDeleting]     = useState(false)
  const [errors, setErrors]         = useState<Record<string, string>>({})

  // Filter
  const [statusFilter, setStatusFilter] = useState("")

  // Form
  const [form, setForm] = useState({ no_kontrak: "", judul: "", tgl_awal: "", tgl_akhir: "" })
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)
  // Repeater: daftar kendaraan dalam kontrak
  const [selectedKendaraans, setSelectedKendaraans] = useState<number[]>([])
  // Search kendaraan untuk repeater
  const [kendaraanSearch, setKendaraanSearch] = useState("")
  const [kendaraanDropdown, setKendaraanDropdown] = useState(false)

  // Auto-calculated masa sewa
  const masaSewa = calculateMasaSewaBulan(form.tgl_awal, form.tgl_akhir)

  const setF = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const filteredKendaraanOptions = (allKendaraans ?? []).filter(k =>
    kendaraanSearch.length >= 2 &&
    !selectedKendaraans.includes(k.id) &&
    (k.plat.toLowerCase().includes(kendaraanSearch.toLowerCase()) ||
     k.nm_brg.toLowerCase().includes(kendaraanSearch.toLowerCase()))
  ).slice(0, 20)

  const openAdd = () => {
    if (!canManageData) return
    setSaveMessage("")
    setEditMode(false); setSelected(null); setErrors({})
    setForm({ no_kontrak: "", judul: "", tgl_awal: "", tgl_akhir: "" })
    setPdfFile(null)
    setFileInputKey(v => v + 1)
    setSelectedKendaraans([])
    setKendaraanSearch("")
    setModalOpen(true)
  }

  const openEdit = (row: Kontrak) => {
    if (!canManageData) return
    setSaveMessage("")
    setEditMode(true); setSelected(row); setErrors({})
    setForm({ no_kontrak: row.no_kontrak ?? "", judul: row.judul, tgl_awal: row.tgl_awal?.split("T")[0] ?? "", tgl_akhir: row.tgl_akhir?.split("T")[0] ?? "" })
    setPdfFile(null)
    setFileInputKey(v => v + 1)
    setSelectedKendaraans((row.kendaraan_list ?? []).map(d => d.data_r2r4_id!).filter(Boolean))
    setKendaraanSearch("")
    setModalOpen(true)
  }

  const handlePdfChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setPdfFile(null)
      setErrors(prev => {
        const next = { ...prev }
        delete next.file
        return next
      })
      return
    }

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    if (!isPdf) {
      setPdfFile(null)
      setErrors(prev => ({ ...prev, file: "File kontrak harus berformat PDF" }))
      event.target.value = ""
      return
    }

    if (file.size > MAX_PDF_SIZE_MB * 1024 * 1024) {
      setPdfFile(null)
      setErrors(prev => ({ ...prev, file: `Ukuran file maksimal ${MAX_PDF_SIZE_MB} MB` }))
      event.target.value = ""
      return
    }

    setPdfFile(file)
    setErrors(prev => {
      const next = { ...prev }
      delete next.file
      return next
    })
  }

  const handleAddKendaraan = (k: Kendaraan) => {
    setSelectedKendaraans(prev => [...prev, k.id])
    setKendaraanSearch("")
    setKendaraanDropdown(false)
  }

  const handleRemoveKendaraan = (id: number) => {
    setSelectedKendaraans(prev => prev.filter(k => k !== id))
  }

  const getKendaraanInfo = (id: number) => (allKendaraans ?? []).find(k => k.id === id)

  const handleSubmit = async () => {
    if (!canManageData || saving) return
    const e: Record<string, string> = {}
    if (!form.judul.trim()) e.judul = "Wajib diisi"
    if (!form.tgl_awal) e.tgl_awal = "Wajib diisi"
    if (!form.tgl_akhir) e.tgl_akhir = "Wajib diisi"
    if (Object.keys(e).length) {
      setErrors({ ...e, _: "Lengkapi judul dan tanggal kontrak." })
      return
    }
    setErrors({})

    setSaving(true)
    try {
      const url    = editMode && selected ? `/api/kontrak/${selected.id}` : "/api/kontrak"
      const method = editMode ? "PUT" : "POST"
      const formData = new FormData()
      formData.append("no_kontrak", form.no_kontrak)
      formData.append("judul", form.judul)
      formData.append("tgl_awal", form.tgl_awal)
      formData.append("tgl_akhir", form.tgl_akhir)
      formData.append("kendaraan_ids", JSON.stringify(selectedKendaraans))
      if (pdfFile) formData.append("file", pdfFile)

      const res = await fetch(url, {
        method,
        body: formData,
      })
      const result = await res.json().catch(() => null)
      if (!res.ok || !result?.id) {
        const message = res.status === 413
          ? "Server menolak ukuran PDF. Kecilkan file atau simpan tanpa PDF."
          : result?.error ?? "Penyimpanan belum dapat dikonfirmasi. Periksa daftar kontrak sebelum mencoba lagi."
        setErrors({ _: message })
        return
      }
      if (!editMode) {
        setStatusFilter("")
        setTableSearch("")
        setLastCreatedId(result.id)
      }
      setSaveMessage(`Kontrak “${result.no_kontrak || result.judul}” berhasil disimpan.`)
      setModalOpen(false)
      setPdfFile(null)
      setFileInputKey(v => v + 1)
      refetch()
    } catch {
      setErrors({ _: "Koneksi terputus. Periksa daftar kontrak sebelum mencoba lagi." })
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!selected || !canDeleteData) return
    setDeleting(true)
    try {
      await fetch(`/api/kontrak/${selected.id}`, { method: "DELETE" })
      setDeleteOpen(false); refetch()
    } finally { setDeleting(false) }
  }

  /* ── Filter by status ───────────────────────────────────────── */
  const filteredList = statusFilter ? list.filter(k => k.status === contractStatuses[statusFilter]) : list

  /* ── Stats ──────────────────────────────────────────────────── */
  const statsData = [
    { label: "Total Kontrak",      value: list.length,                                     color: "var(--primary)" },
    { label: "AKTIF",              value: list.filter(k => k.status === "AKTIF").length,   color: "var(--success)" },
    { label: "SEGERA BERAKHIR",    value: list.filter(k => k.status === "SEGERA BERAKHIR").length, color: "var(--warning)" },
    { label: "EXPIRED",            value: list.filter(k => k.status === "EXPIRED").length, color: "var(--danger)" },
    { label: "AKAN DATANG",        value: list.filter(k => k.status === "AKAN DATANG").length, color: "var(--info)" },
  ]

  /* ── Columns ────────────────────────────────────────────────── */
  const columns: Column<Kontrak>[] = [
    { key: "no_kontrak", header: "No. Kontrak", cell: (r) => (
      r.no_kontrak
        ? <span className="font-mono text-xs font-semibold" style={{ color: "var(--primary)" }}>{r.no_kontrak}</span>
        : <span style={{ color: "var(--text-subtle)" }}>—</span>
    )},
    { key: "judul", header: "Judul Kontrak", cell: (r) => (
      <p className="font-semibold text-sm max-w-xs" style={{ color: "var(--text-900)", wordBreak: "break-word" }}>
        {r.judul.length > 40 ? r.judul.slice(0, 40) + "…" : r.judul}
      </p>
    )},
    { key: "tgl_awal",  header: "Tgl Awal",  cell: (r) => formatDate(r.tgl_awal) },
    { key: "tgl_akhir", header: "Tgl Akhir", cell: (r) => formatDate(r.tgl_akhir) },
    { key: "masa_sewa", header: "Masa Sewa", cell: (r) => (
      <Badge variant="info">{r.masa_sewa} Bulan</Badge>
    )},
    { key: "kendaraan_list", header: "Kendaraan", cell: (r) => (
      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
        {(r.kendaraan_list ?? []).length} unit
      </span>
    )},
    { key: "file", header: "File Kontrak", cell: (r) => {
      const fileUrl = kontrakFileUrl(r)
      if (!fileUrl) return <span className="text-xs" style={{ color: "var(--text-subtle)" }}>Belum ada PDF</span>
      return (
        <a
          href={fileUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: "var(--primary)" }}
        >
          <Download className="h-3.5 w-3.5" />
          Download PDF
        </a>
      )
    }},
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: "var(--text-900)" }}>Kontrak Sewa Kendaraan</h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-subtle)" }}>
            Kelola kontrak sewa kendaraan — status otomatis berdasarkan tanggal
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={refetch}><RefreshCw className="h-3.5 w-3.5" /></Button>
          <VehicleRecapButton kind="kontrak" rows={list} initialSearch={tableSearch} initialCategory={contractStatuses[statusFilter] ?? ""} disabled={loading || !data} />
          {canManageData && <Button size="sm" onClick={openAdd}><Plus className="h-3.5 w-3.5 mr-1.5" />Tambah Kontrak</Button>}
        </div>
      </div>

      {saveMessage && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg px-4 py-2 text-sm break-words"
          style={{ background: "var(--surface)", color: "var(--success)" }}>
          <span className="min-w-0">{saveMessage}</span>
          <Button variant="ghost" size="icon" aria-label="Tutup pesan" onClick={() => setSaveMessage("")}><X className="h-4 w-4" /></Button>
        </div>
      )}
      {listError && (
        <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>
          Daftar kontrak gagal dimuat. <button className="underline" onClick={refetch}>Muat ulang daftar</button>
        </p>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {statsData.map(s => (
          <Card key={s.label}><CardContent className="p-4">
            <p className="text-xs" style={{ color: "var(--text-subtle)" }}>{s.label}</p>
            <p className="text-xl font-bold font-mono mt-0.5" style={{ color: s.color }}>{loading ? "…" : s.value}</p>
          </CardContent></Card>
        ))}
      </div>

      {/* Filter status */}
      <div className="flex items-center gap-3 flex-wrap">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="h-8 rounded-lg px-3 text-sm cursor-pointer"
          style={{ border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text-900)" }}>
          <option value="">Semua Status</option>
          <option value="aktif">AKTIF</option>
          <option value="segera">SEGERA BERAKHIR (&lt;30 hari)</option>
          <option value="expired">EXPIRED</option>
          <option value="coming">AKAN DATANG</option>
        </select>
        {statusFilter && (
          <Button variant="ghost" size="sm" onClick={() => setStatusFilter("")}>Reset Filter</Button>
        )}
        {statusFilter && (
          <p className="text-xs" style={{ color: "var(--text-subtle)" }}>
            Menampilkan {filteredList.length} kontrak
          </p>
        )}
      </div>

      {/* Table */}
      <DataTable<Kontrak>
        key={lastCreatedId}
        data={filteredList} columns={columns}
        searchKeys={recapOptions["kontrak"].searchKeys} onSearchChange={setTableSearch} loading={loading}
        emptyMessage="Tidak ada kontrak"
        actions={(row) => (
          <div className="flex items-center justify-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--info)" }}
              onClick={() => { setSelected(row); setViewOpen(true) }}><Eye className="h-3.5 w-3.5" /></Button>
            {canManageData && <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--warning)" }}
              onClick={() => openEdit(row)}><Pencil className="h-3.5 w-3.5" /></Button>}
            {canDeleteData && <Button variant="ghost" size="icon" className="h-7 w-7" style={{ color: "var(--danger)" }}
              onClick={() => { setSelected(row); setDeleteOpen(true) }}><Trash2 className="h-3.5 w-3.5" /></Button>}
          </div>
        )}
      />

      {/* ── Create / Edit Modal ────────────────────────────────── */}
      <Modal open={modalOpen} onClose={() => { if (!saving) setModalOpen(false) }} size="lg"
        title={editMode ? "Edit Kontrak" : "Tambah Kontrak Baru"}
        footer={<>
          {errors._ && <p role="alert" className="mr-auto text-sm" style={{ color: "var(--danger)" }}>{errors._}</p>}
          <Button variant="outline" disabled={saving} onClick={() => setModalOpen(false)}>Batal</Button>
          {canManageData && <Button onClick={handleSubmit} disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button>}
        </>}
      >
        <div className="space-y-5">
          {/* Nomor & Judul */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="No. Kontrak" maxLength={50} value={form.no_kontrak} onChange={e => setF("no_kontrak", e.target.value)} placeholder="Opsional" />
            <div /> {/* spacer */}
            <TextField label="Judul Kontrak" maxLength={250} required error={errors.judul}
              value={form.judul} onChange={e => setF("judul", e.target.value)}
              className="md:col-span-2" />
          </div>

          {/* Tanggal + Masa Sewa auto-hitung */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <TextField label="Tanggal Awal Kontrak" type="date" required error={errors.tgl_awal}
              value={form.tgl_awal} onChange={e => setF("tgl_awal", e.target.value)} />
            <TextField label="Tanggal Akhir Kontrak" type="date" required error={errors.tgl_akhir}
              value={form.tgl_akhir} onChange={e => setF("tgl_akhir", e.target.value)} />
            {/* Masa Sewa — READ-ONLY, otomatis dihitung */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                Masa Sewa
              </label>
              <div className="flex h-8 items-center rounded-lg px-3 text-sm font-semibold" style={{ border: "1px solid var(--border)", background: "var(--surface-muted)", color: form.tgl_awal && form.tgl_akhir ? "var(--primary)" : "var(--text-subtle)" }}>
                {form.tgl_awal && form.tgl_akhir ? `${masaSewa} Bulan` : "Otomatis terisi..."}
              </div>
            </div>
          </div>

          <FormField label="File Kontrak (PDF)" error={errors.file}>
            <div className="space-y-2">
              <input
                key={fileInputKey}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfChange}
                className="block w-full rounded-lg border px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                style={{
                  borderColor: errors.file ? "var(--danger)" : "var(--border-strong)",
                  background: "var(--surface)",
                  color: "var(--text-900)",
                }}
              />

              <div className="rounded-lg px-3 py-2 text-xs" style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}>
                {pdfFile ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 min-w-0">
                      <FileUp className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{pdfFile.name}</span>
                    </span>
                    <button
                      type="button"
                      className="font-semibold cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      onClick={() => { setPdfFile(null); setFileInputKey(v => v + 1) }}
                    >
                      Hapus pilihan
                    </button>
                  </div>
                ) : selected?.file ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">File tersimpan: {kontrakFileName(selected.file)}</span>
                    </span>
                    {kontrakFileUrl(selected) && (
                      <a href={kontrakFileUrl(selected)!} target="_blank" rel="noreferrer" className="font-semibold" style={{ color: "var(--primary)" }}>
                        Download
                      </a>
                    )}
                  </div>
                ) : (
                  <span>Upload file PDF kontrak. Maksimal {MAX_PDF_SIZE_MB} MB.</span>
                )}
              </div>

              {editMode && selected?.file && !pdfFile && (
                <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                  Kosongkan pilihan file jika tidak ingin mengganti PDF yang sudah tersimpan.
                </p>
              )}
            </div>
          </FormField>

          {/* Repeater: Kendaraan terkait kontrak (sesuai Filament Repeater) */}
          <div className="rounded-xl" style={{ border: "1px solid var(--border)" }}>
            <div className="px-4 py-2.5" style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--border)" }}>
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Kendaraan Terkait Kontrak ({selectedKendaraans.length} unit)
              </span>
            </div>
            <div className="p-4 space-y-3">
              {/* Search untuk tambah kendaraan */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" style={{ color: "var(--text-subtle)" }} />
                <input type="text"
                  placeholder="Cari plat atau nama kendaraan untuk ditambahkan..."
                  value={kendaraanSearch}
                  onChange={e => { setKendaraanSearch(e.target.value); setKendaraanDropdown(true) }}
                  className="w-full h-8 rounded-lg pl-9 pr-3 text-sm focus:outline-none transition-all duration-150"
                  style={{ border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--text-900)" }}
                />
                {kendaraanSearch.length >= 2 && kendaraanDropdown && (
                  <div className="absolute z-50 mt-1 w-full rounded-xl shadow-xl" style={{ border: "1px solid var(--border)", background: "var(--surface)", maxHeight: 200, overflowY: "auto" }}>
                    {filteredKendaraanOptions.length === 0 ? (
                      <div className="px-4 py-3 text-xs" style={{ color: "var(--text-subtle)" }}>Tidak ada kendaraan yang cocok</div>
                    ) : (
                      filteredKendaraanOptions.map(k => (
                        <button key={k.id} type="button" onClick={() => handleAddKendaraan(k)}
                          className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm cursor-pointer transition-colors duration-100"
                          style={{ borderBottom: "1px solid var(--border)" }}
                          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = "var(--primary-light)")}
                          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                        >
                          <div>
                            <p className="font-semibold" style={{ color: "var(--text-900)" }}>{k.plat}</p>
                            <p className="text-xs" style={{ color: "var(--text-subtle)" }}>{k.nm_brg} · {k.jns_brg}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* List kendaraan yang sudah dipilih */}
              {selectedKendaraans.length === 0 ? (
                <p className="text-xs italic py-2" style={{ color: "var(--text-subtle)" }}>
                  Belum ada kendaraan terkait. Cari dan tambahkan di atas.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {selectedKendaraans.map(id => {
                    const k = getKendaraanInfo(id)
                    return (
                      <div key={id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2"
                        style={{ background: "var(--primary-light)", border: "1px solid var(--primary-mid)" }}>
                        <div>
                          <span className="text-sm font-semibold font-mono" style={{ color: "var(--primary)" }}>{k?.plat ?? `ID ${id}`}</span>
                          {k && <span className="text-xs ml-2" style={{ color: "var(--text-muted)" }}>{k.nm_brg} · {k.jns_brg}</span>}
                        </div>
                        <button type="button" onClick={() => handleRemoveKendaraan(id)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer"
                          style={{ color: "var(--danger)" }}
                          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = "var(--danger-bg)")}
                          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* ── View Detail Modal ──────────────────────────────────── */}
      <Modal open={viewOpen} onClose={() => setViewOpen(false)} title="Detail Kontrak" size="lg">
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>No. Kontrak</p>
                <p className="mt-0.5 font-mono font-semibold" style={{ color: "var(--primary)" }}>{selected.no_kontrak ?? "—"}</p>
              </div>
              <div><p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Status</p><div className="mt-1"><StatusBadge status={selected.status} /></div></div>
              <div className="col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Judul Kontrak</p>
                <p className="mt-0.5 font-semibold" style={{ color: "var(--text-900)" }}>{selected.judul}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>File Kontrak</p>
                {kontrakFileUrl(selected) ? (
                  <a
                    href={kontrakFileUrl(selected)!}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-2 text-sm font-semibold"
                    style={{ color: "var(--primary)" }}
                  >
                    <Download className="h-4 w-4" />
                    Download PDF Kontrak
                  </a>
                ) : (
                  <p className="mt-0.5 text-sm" style={{ color: "var(--text-subtle)" }}>Belum ada file PDF</p>
                )}
              </div>
              <div><p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Tgl Awal</p><p className="mt-0.5 font-medium">{formatDate(selected.tgl_awal)}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Tgl Akhir</p><p className="mt-0.5 font-medium">{formatDate(selected.tgl_akhir)}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-subtle)" }}>Masa Sewa</p><Badge variant="info" className="mt-1">{selected.masa_sewa} Bulan</Badge></div>
            </div>

            {/* Daftar kendaraan */}
            {(selected.kendaraan_list ?? []).length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-subtle)" }}>
                  Kendaraan dalam Kontrak ({(selected.kendaraan_list ?? []).length} unit)
                </p>
                <div className="space-y-1.5">
                  {(selected.kendaraan_list ?? []).map(k => (
                    <div key={k.id} className="flex items-center gap-3 px-3 py-2 rounded-lg"
                      style={{ background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
                      <span className="font-mono font-semibold text-sm" style={{ color: "var(--primary)" }}>{k.plat}</span>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>{k.nm_brg}</span>
                      <Badge variant={k.jns_brg.includes("R2") ? "success" : "default"} className="ml-auto text-[10px]">{k.jns_brg}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDelete open={deleteOpen} onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete} loading={deleting}
        title="Hapus Kontrak"
        description={`Hapus kontrak "${selected?.judul}"? Semua data kendaraan terkait dalam kontrak ini juga akan dihapus.`}
      />
    </div>
  )
}
