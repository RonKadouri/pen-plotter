/** Up to `digits` decimals, without zeros at the end. */
export const formatNumber = (value: number, digits = 2): string => String(Number(value.toFixed(digits)))

const PLAIN_NUMBER = /^-?(\d+[.,]?\d*|[.,]\d+)$/

/** What a person typed, with a point or a comma. Null when it is not a plain number. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim()
  return PLAIN_NUMBER.test(trimmed) ? Number(trimmed.replace(',', '.')) : null
}

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/** Minutes and seconds, with hours in front when there are any. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(rest)}` : `${minutes}:${twoDigits(rest)}`
}

/** The day on the person's own calendar, as year-month-day. */
export const dateToday = (now: Date = new Date()): string => `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`
