import { CounterHistory } from '@/components/shared/CounterHistory'
import { getCounters } from '@/lib/dal/counters'
import { getBusinessCounterHistory } from '@/lib/dal/counter-history'
import { historyRange, todayIn } from '@/lib/counterHistory'
import { region } from '@/lib/region'

// The hotel history body, shared by the admin's branch tab and the branch
// user's own page. The caller has already authorised the branch.
export async function BusinessCounterHistory({ customerId, branchId, params }: {
  customerId: string
  branchId: string
  params: { from?: string; to?: string }
}) {
  const today = todayIn(region().defaultTimezone)
  const { from, to } = historyRange(params, today)
  const [counters, history] = await Promise.all([
    getCounters(customerId, branchId),
    getBusinessCounterHistory(branchId, from, to),
  ])

  return (
    <CounterHistory
      from={from}
      to={to}
      today={today}
      metrics={['Served', 'Orders taken', 'Prepared']}
      counters={counters.map((c) => ({ id: c.id, name: c.name }))}
      rows={history.rows}
      failed={history.failed}
      note="Counter figures are recorded from when this feature was switched on."
    />
  )
}
