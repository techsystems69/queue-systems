import 'server-only'
import { createSupabaseServiceClient } from '@/lib/db/server'
import { DEFAULT_BUSINESS_COUNTER_LIMIT, DEFAULT_SCHOOL_KIOSK_LIMIT } from '@/lib/db/types'

// TV screens, hotel counters and school kiosks are sold capacity, on the same
// terms as school departments and counters (lib/dal/school-limits.ts): the
// distributor sets the ceiling on the customer row, the tenant spends it.
// Counted per branch over ACTIVE rows.
//
// Not react-cache'd: a server action reads this immediately before inserting.

export interface Quota {
  limit: number
  used: number
  remaining: number
}

export type LimitedDevice = 'screen' | 'counter' | 'kiosk'

const TABLE: Record<LimitedDevice, 'screens' | 'counters' | 'school_kiosks'> = {
  screen: 'screens',
  counter: 'counters',
  kiosk: 'school_kiosks',
}

async function readLimit(customerId: string, kind: LimitedDevice): Promise<number> {
  const { data } = await createSupabaseServiceClient()
    .from('customers')
    .select('*, plans(max_screens_per_branch)')
    .eq('id', customerId)
    .maybeSingle()

  const row = data as {
    max_screens?: number | null
    max_business_counters?: number | null
    max_school_kiosks?: number | null
    plans?: { max_screens_per_branch?: number | null } | null
  } | null

  if (kind === 'screen') return row?.max_screens ?? row?.plans?.max_screens_per_branch ?? 2
  if (kind === 'counter') return row?.max_business_counters ?? DEFAULT_BUSINESS_COUNTER_LIMIT
  return row?.max_school_kiosks ?? DEFAULT_SCHOOL_KIOSK_LIMIT
}

export async function getDeviceQuota(
  customerId: string,
  branchId: string,
  kind: LimitedDevice
): Promise<Quota> {
  const [limit, { count }] = await Promise.all([
    readLimit(customerId, kind),
    createSupabaseServiceClient()
      .from(TABLE[kind])
      .select('*', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('is_active', true),
  ])
  const used = count ?? 0
  return { limit, used, remaining: Math.max(0, limit - used) }
}

/** The message to show when there's no room for one more, otherwise null. */
export async function deviceQuotaError(
  customerId: string,
  branchId: string,
  kind: LimitedDevice
): Promise<string | null> {
  const { limit, remaining } = await getDeviceQuota(customerId, branchId, kind)
  if (remaining > 0) return null
  const plural = `${kind}s`
  return limit === 0
    ? `No ${plural} are included for this branch. Ask your provider to assign some.`
    : `You've used all ${limit} ${limit === 1 ? kind : plural} included for this branch. ` +
      `Ask your provider to assign more, or remove one you no longer use.`
}
