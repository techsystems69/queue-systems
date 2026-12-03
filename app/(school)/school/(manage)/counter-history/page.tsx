import { requireSchoolContext } from '@/lib/dal/school-context'
import { getSchoolCounters, getSchoolServiceDate } from '@/lib/dal/school'
import { getSchoolCounterHistory } from '@/lib/dal/counter-history'
import { historyRange } from '@/lib/counterHistory'
import { CounterHistory } from '@/components/shared/CounterHistory'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ from?: string; to?: string }>
}

export default async function SchoolCounterHistoryPage({ searchParams }: Props) {
  const { branch } = await requireSchoolContext()
  // "Today" is the school's service day, which rolls over at its own start time.
  const [today, counters, params] = await Promise.all([
    getSchoolServiceDate(branch.id),
    getSchoolCounters(branch.id),
    searchParams,
  ])
  const { from, to } = historyRange(params, today)
  const history = await getSchoolCounterHistory(
    branch.id, from, to, new Map(counters.map((c) => [c.id, c.nameEn]))
  )

  return (
    <div className="mx-auto w-full max-w-4xl">
      <CounterHistory
        from={from}
        to={to}
        today={today}
        metrics={['Served', 'No-shows', 'Transferred']}
        counters={counters.filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.nameEn }))}
        rows={history.rows}
        failed={history.failed}
        note="A visitor still at the window is counted once their service is closed."
      />
    </div>
  )
}
