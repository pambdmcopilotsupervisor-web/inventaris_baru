import type { MutasiAsetRow } from "@/lib/mutasi-aset"
import { filterAsetRecap } from "@/lib/aset-recap-filters"

export { countRecapAssets as countMutasiAssets } from "@/lib/aset-recap-filters"

export function filterMutasiAset(rows: MutasiAsetRow[], search: string, start = "", end = "") {
  return filterAsetRecap("mutasi-aset", rows, search, start, end)
}
