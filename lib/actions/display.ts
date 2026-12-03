'use server'

import { createSupabaseServiceClient } from '@/lib/db/server'
import { getDisplayColumns } from '@/lib/dal/display-columns'
import type { DisplayColumn } from '@/lib/displayColumns'

/**
 * The column layout for a TV, by its screen token. The hotel board re-asks
 * every few minutes so a layout change reaches a TV nobody reloads. Returns
 * null for an unknown token, which the board treats as "keep what you have".
 */
export async function fetchDisplayColumnsAction(screenToken: string): Promise<DisplayColumn[] | null> {
  const { data } = await createSupabaseServiceClient()
    .from('screens')
    .select('customer_id')
    .eq('screen_token', screenToken)
    .maybeSingle()

  const row = data as { customer_id: string } | null
  return row ? getDisplayColumns(row.customer_id) : null
}
