import 'server-only'
import { createSupabaseServiceClient } from '@/lib/db/server'
import { parseDisplayColumns, type DisplayColumn } from '@/lib/displayColumns'

export async function getDisplayColumns(customerId: string): Promise<DisplayColumn[]> {
  const { data } = await createSupabaseServiceClient()
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .maybeSingle()

  const row = data as { display_columns?: unknown; vertical?: string } | null
  return parseDisplayColumns(row?.display_columns, row?.vertical ?? 'business')
}
