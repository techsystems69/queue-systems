import 'server-only'
import { createSupabaseServiceClient } from '@/lib/db/server'
import { deviceQuotaError } from '@/lib/dal/limits'
import { displayKindFor, displayService, type AppService } from '@/lib/dal/app-services'
import type { ProfileDTO } from '@/lib/db/types'

// Lets the native app create a TV screen itself, so turning a device into an
// announcement display never needs a trip to the web dashboard.
//
// The web has three create-screen server actions (business, school, hospital),
// all FormData + cookie-guarded and so unusable from the app. They share the
// screen limit (lib/dal/limits.ts) and differ only in `kind`, taken here from
// the operator's product. The caller
// (app/api/app/screens) has already verified the Bearer token and that the
// operator manages `branchId`.
export async function createAppScreen(
  profile: ProfileDTO,
  branchId: string,
  rawName: string
): Promise<{ service?: AppService; error?: string }> {
  const name = rawName.trim().slice(0, 100)
  if (!name) return { error: 'Give the screen a name.' }

  const supabase = createSupabaseServiceClient()

  const quotaError = await deviceQuotaError(profile.customerId, branchId, 'screen')
  if (quotaError) return { error: quotaError }

  const { data, error } = await supabase
    .from('screens')
    .insert({
      customer_id: profile.customerId,
      branch_id: branchId,
      name,
      kind: displayKindFor(profile.vertical ?? 'business'),
      orientation: 'landscape',
    })
    .select('id, name, screen_token')
    .single()

  if (error || !data) return { error: 'Could not create the screen.' }

  const row = data as { id: string; name: string; screen_token: string }
  return {
    service: displayService({
      id: row.id,
      name: row.name,
      branchId,
      screenToken: row.screen_token,
    }),
  }
}
