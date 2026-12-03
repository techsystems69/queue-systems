// Shapes and date handling for the counter-wise daily history, shared by the
// hotel and school pages. Framework-free: the client table imports it too.

export interface HistoryRow {
  date: string
  /** null = completed without a counter (from the dashboard, or before counters
   *  were being recorded). */
  counterId: string | null
  counterName: string
  /** One number per metric column, in the page's order. */
  values: number[]
}

export const MAX_HISTORY_DAYS = 92

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Today's calendar date in a timezone, as YYYY-MM-DD. */
export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date())
}

function validDate(value: string | undefined): value is string {
  return !!value && ISO_DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && addDays(value, 0) === value
}

/** Sanitise the URL's date range: defaults to today, ordered, and bounded. */
export function historyRange(
  params: { from?: string; to?: string },
  today: string
): { from: string; to: string } {
  let from = validDate(params.from) ? params.from : today
  let to = validDate(params.to) ? params.to : today
  if (from > to) [from, to] = [to, from]
  const earliest = addDays(to, -(MAX_HISTORY_DAYS - 1))
  if (from < earliest) from = earliest
  return { from, to }
}
