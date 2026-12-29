"use client"

import { useState } from "react"
import { Download, FileSpreadsheet, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SelectField, TextField } from "@/components/ui/form-field"
import { Modal } from "@/components/ui/modal"
import { countRecapVehicles, filterAsetRecap, recapCategories, recapOptions, type RecapKind } from "@/lib/aset-recap-filters"

interface Props {
  kind: RecapKind
  rows: Record<string, unknown>[]
  initialCategory?: string
  initialSearch: string
  onClose: () => void
}

export function VehicleRecapButton({ disabled, ...props }: Omit<Props, "onClose"> & { disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        <FileText className="h-3.5 w-3.5" /> Cetak Rekapan
      </Button>
      {open && <AsetRecapModal {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

export function AsetRecapModal({ kind, rows, initialSearch, initialCategory = "", onClose }: Props) {
  const options = recapOptions[kind]
  const categoryOptions = recapCategories[kind]
  const [category, setCategory] = useState(initialCategory)
  const [search, setSearch] = useState(initialSearch)
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [format, setFormat] = useState<"pdf" | "excel">("pdf")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const invalidDates = Boolean(start && end && start > end)
  const matches = filterAsetRecap(kind, rows, search, start, end, category)
  const vehicleReport = kind === "kontrak" || kind.endsWith("-kendaraan")
  const uniqueCount = vehicleReport ? countRecapVehicles(matches) : new Set(matches.map(row => row.asset_id)).size

  async function download() {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams({ format })
      if (start) params.set("start", start)
      if (end) params.set("end", end)
      if (search) params.set("search", search)
      if (category) params.set("category", category)
      const response = await fetch(`/api/laporan/${kind}?${params}`)
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || "Gagal mengunduh rekapan.")
      }
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = `${options.filename}.${format === "pdf" ? "pdf" : "xlsx"}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyiapkan rekapan.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={`Cetak Rekapan ${options.title}`}
      description={kind === "kontrak"
        ? "Mencakup kontrak yang berlaku selama sebagian atau seluruh periode pilihan. Kosongkan tanggal untuk semua periode."
        : "Kosongkan tanggal untuk menyertakan seluruh periode."}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button onClick={download} disabled={loading || invalidDates || !matches.length}>
            <Download className="h-4 w-4" />
            {loading ? "Menyiapkan..." : "Unduh Rekapan"}
          </Button>
        </>
      }>
      <fieldset disabled={loading} className="min-w-0 space-y-4" onChange={() => setError("")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Tanggal Awal" aria-label="Tanggal Awal" type="date" max={end || undefined}
            value={start} onChange={e => setStart(e.target.value)} />
          <TextField label="Tanggal Akhir" aria-label="Tanggal Akhir" type="date" min={start || undefined}
            value={end} onChange={e => setEnd(e.target.value)} />
        </div>
        {categoryOptions && (
          <SelectField label={categoryOptions.label} aria-label={categoryOptions.label} value={category}
            placeholder={`Semua ${categoryOptions.label}`} onChange={e => setCategory(e.target.value)}
            options={categoryOptions.values.map(value => ({ value, label: value }))} />
        )}
        <TextField label="Pencarian" aria-label="Pencarian" type="search" placeholder={options.placeholder}
          value={search} onChange={e => setSearch(e.target.value)} />
        <fieldset className="flex gap-3">
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>Format Rekapan</legend>
          {(["pdf", "excel"] as const).map(value => (
            <label key={value} className="flex flex-1 items-center justify-center gap-2 rounded-lg border px-2 py-2.5 text-sm font-medium cursor-pointer"
              style={{
                borderColor: format === value ? "var(--primary)" : "var(--border)",
                background: format === value ? "var(--primary-light)" : "var(--surface)",
                color: "var(--text-900)",
              }}>
              <input type="radio" name="format" checked={format === value} onChange={() => setFormat(value)}
                className="accent-[var(--primary)]" />
              {value === "pdf" ? <FileText className="size-4" /> : <FileSpreadsheet className="size-4" />}
              {value === "pdf" ? "PDF" : "Excel"}
            </label>
          ))}
        </fieldset>
        <p role="status" className="rounded-lg px-3 py-2.5 text-sm" style={{
          color: error || !matches.length ? "var(--danger)" : "var(--text-900)", background: "var(--surface-muted)",
        }}>
          {error || (invalidDates ? "Tanggal akhir harus sama dengan atau setelah tanggal awal."
            : matches.length ? `${matches.length} ${options.unit} dari ${uniqueCount} ${vehicleReport ? "kendaraan" : "aset"} unik`
            : "Tidak ada data yang sesuai.")}
        </p>
      </fieldset>
    </Modal>
  )
}
