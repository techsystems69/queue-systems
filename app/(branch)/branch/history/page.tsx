import { notFound } from 'next/navigation'
import { requireBranchUser } from '@/lib/dal/session'
import { getAssignedBranch } from '@/lib/dal/users'
import { BusinessCounterHistory } from '@/components/admin/BusinessCounterHistory'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ from?: string; to?: string }>
}

export default async function BranchUserHistoryPage({ searchParams }: Props) {
  const profile = await requireBranchUser()
  const branch = await getAssignedBranch(profile)
  if (!branch) notFound()

  return <BusinessCounterHistory customerId={profile.customerId} branchId={branch.id} params={await searchParams} />
}
