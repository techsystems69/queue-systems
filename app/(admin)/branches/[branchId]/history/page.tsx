import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { requireBranchManager } from '@/lib/dal/session'
import { getBranch } from '@/lib/dal/branches'
import { BranchNav } from '@/components/admin/BranchNav'
import { BusinessCounterHistory } from '@/components/admin/BusinessCounterHistory'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ branchId: string }>
  searchParams: Promise<{ from?: string; to?: string }>
}

export default async function BranchHistoryPage({ params, searchParams }: Props) {
  const { branchId } = await params
  const profile = await requireBranchManager(branchId)
  const branch = await getBranch(branchId, profile.customerId)
  if (!branch) notFound()

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <Link href="/branches" className="flex items-center gap-1 text-xs text-muted-foreground active:text-slate-700 mb-1 w-fit">
            <ChevronLeft className="size-3.5" />
            Branches
          </Link>
          <h1 className="text-xl font-semibold text-slate-800">{branch.name}</h1>
        </div>
        <BranchNav branchId={branchId} active="history" />
      </div>
      <BusinessCounterHistory customerId={profile.customerId} branchId={branchId} params={await searchParams} />
    </div>
  )
}
