import 'server-only'
import { createSupabaseServiceClient } from '@/lib/db/server'
import type { HistoryRow } from '@/lib/counterHistory'
import { region } from '@/lib/region'

export interface CounterHistory {
  rows: HistoryRow[]
  /** True when the query failed — the page must say so rather than show zeros. */
  failed: boolean
}

const UNATTRIBUTED = 'No counter recorded'

export async function getBusinessCounterHistory(
  branchId: string,
  from: string,
  to: string
): Promise<CounterHistory> {
  const { data, error } = await createSupabaseServiceClient().rpc('get_counter_history', {
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
    p_timezone: region().defaultTimezone,
  })

  if (error) {
    console.error('[counter-history] hotel', error.code, error.message)
    return { rows: [], failed: true }
  }

  const rows = (data ?? []) as {
    service_date: string; counter_id: string | null; counter_name: string | null
    orders: number; prepared: number; served: number
  }[]

  return {
    failed: false,
    rows: rows.map((r) => ({
      date: r.service_date,
      counterId: r.counter_id,
      counterName: r.counter_id ? r.counter_name ?? 'Removed counter' : UNATTRIBUTED,
      values: [r.served, r.orders, r.prepared],
    })),
  }
}

export async function getSchoolCounterHistory(
  branchId: string,
  from: string,
  to: string,
  counterNames: Map<string, string>
): Promise<CounterHistory> {
  const { data, error } = await createSupabaseServiceClient().rpc('get_school_counter_history', {
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  })

  if (error) {
    console.error('[counter-history] school', error.code, error.message)
    return { rows: [], failed: true }
  }

  const rows = (data ?? []) as {
    service_date: string; counter_id: string; served: number; no_show: number; transferred: number
  }[]

  return {
    failed: false,
    rows: rows.map((r) => ({
      date: r.service_date,
      counterId: r.counter_id,
      counterName: counterNames.get(r.counter_id) ?? 'Removed counter',
      values: [r.served, r.no_show, r.transferred],
    })),
  }
}
