const timeZone = "Asia/Makassar"
const reportDate = new Intl.DateTimeFormat("id-ID", {
  timeZone,
  day: "2-digit",
  month: "long",
  year: "numeric",
})

export function formatAsetReportDate(value: string | Date | null): string {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  return reportDate.format(date)
}

export function formatAsetPrintedAt(date = new Date()): string {
  const time = date.toLocaleTimeString("id-ID", { timeZone, timeStyle: "medium" })
  return `${formatAsetReportDate(date)}, ${time} WITA`
}
