'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { addDays, MAX_HISTORY_DAYS, type HistoryRow } from '@/lib/counterHistory'
import { cn } from '@/lib/utils'

interface Props {
  from: string
  to: string
  today: string
  /** Column headings, in the order of HistoryRow.values. The first is the headline. */
  metrics: string[]
  /** Every counter that exists now, so an idle one shows as 0 and not as missing. */
  counters: { id: string; name: string }[]
  rows: HistoryRow[]
  failed: boolean
  note?: string
}

function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
}

// A leading =, +, - or @ is a formula to Excel; counter names are user-typed.
function csvCell(value: string | number): string {
  const s = String(value)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function CounterHistory({ from, to, today, metrics, counters, rows, failed, note }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const singleDay = from === to

  const totals = useMemo(() => {
    const byCounter = new Map<string, { name: string; values: number[] }>()
    for (const c of counters) byCounter.set(c.id, { name: c.name, values: metrics.map(() => 0) })
    for (const r of rows) {
      const key = r.counterId ?? 'none'
      const acc = byCounter.get(key) ?? { name: r.counterName, values: metrics.map(() => 0) }
      r.values.forEach((v, i) => { acc.values[i] += v })
      byCounter.set(key, acc)
    }
    return [...byCounter.entries()].map(([id, t]) => ({ id, ...t }))
  }, [counters, rows, metrics])

  const grand = metrics.map((_, i) => totals.reduce((sum, t) => sum + t.values[i], 0))

  const go = (nextFrom: string, nextTo: string) => router.push(`${pathname}?from=${nextFrom}&to=${nextTo}`)

  const presets = [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
    { label: 'Last 7 days', from: addDays(today, -6), to: today },
    { label: 'Last 30 days', from: addDays(today, -29), to: today },
  ]

  function exportCsv() {
    const lines = [
      ['Date', 'Counter', ...metrics],
      ...rows.map((r) => [r.date, r.counterName, ...r.values]),
    ]
    const blob = new Blob(['﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `counter-history-${from}-to-${to}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Counter history</h2>
          <p className="text-sm text-muted-foreground">
            {singleDay ? longDate(from) : `${longDate(from)} – ${longDate(to)}`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="size-3.5" />
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <Link
            key={p.label}
            href={`${pathname}?from=${p.from}&to=${p.to}`}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium',
              p.from === from && p.to === to
                ? 'bg-accent-600 text-white'
                : 'border border-border bg-white text-slate-600 active:bg-slate-50'
            )}
          >
            {p.label}
          </Link>
        ))}
        <div className="flex items-center gap-1.5">
          <Input
            type="date" aria-label="From date" value={from} max={today} className="w-40"
            onChange={(e) => e.target.value && go(e.target.value, e.target.value > to ? e.target.value : to)}
          />
          <span className="text-sm text-muted-foreground">to</span>
          <Input
            type="date" aria-label="To date" value={to} max={today} className="w-40"
            onChange={(e) => e.target.value && go(e.target.value < from ? e.target.value : from, e.target.value)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Up to {MAX_HISTORY_DAYS} days at a time.{note ? ` ${note}` : ''}
      </p>

      {failed ? (
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          The history could not be loaded. Please try again, or contact your provider.
        </p>
      ) : (
        <>
          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{singleDay ? 'Counter' : 'Counter (period total)'}</TableHead>
                  {metrics.map((m) => <TableHead key={m} className="text-right">{m}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {totals.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-slate-800">{t.name}</TableCell>
                    {t.values.map((v, i) => (
                      <TableCell key={metrics[i]} className={cn('text-right tabular-nums', i === 0 && 'text-base font-bold')}>
                        {v}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
                {totals.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={metrics.length + 1} className="py-8 text-center text-muted-foreground">
                      No counters yet.
                    </TableCell>
                  </TableRow>
                )}
                {totals.length > 0 && (
                  <TableRow className="bg-slate-50 font-bold">
                    <TableCell>Total</TableCell>
                    {grand.map((v, i) => <TableCell key={metrics[i]} className="text-right tabular-nums">{v}</TableCell>)}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </section>

          {!singleDay && rows.length > 0 && (
            <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Counter</TableHead>
                    {metrics.map((m) => <TableHead key={m} className="text-right">{m}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow
                      key={`${r.date}-${r.counterId ?? 'none'}`}
                      className={cn(i > 0 && rows[i - 1].date !== r.date && 'border-t-2 border-t-slate-300')}
                    >
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {i === 0 || rows[i - 1].date !== r.date ? longDate(r.date) : ''}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800">{r.counterName}</TableCell>
                      {r.values.map((v, k) => (
                        <TableCell key={metrics[k]} className={cn('text-right tabular-nums', k === 0 && 'font-bold')}>
                          {v}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          )}
        </>
      )}
    </div>
  )
}
