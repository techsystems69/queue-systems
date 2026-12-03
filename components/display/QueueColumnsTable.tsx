'use client'

import type { TVTheme } from '@/components/display/displayThemes'
import type { DisplayColumn } from '@/lib/displayColumns'
import type { QueueEntryDTO } from '@/lib/db/types'

// The hotel TV as a table, used when the distributor has set columns for this
// customer. Rows: orders being called first (newest on top), then the queue in
// number order.

const MAX_ROWS = 8

function statusText(entry: QueueEntryDTO): string {
  // "Ready" means a counter has actually called it. A branch with no kitchen
  // stage creates orders already marked kitchen-ready, so that flag can't.
  if (entry.status === 'in-progress') return 'Ready'
  return entry.kitchenStatus === 'preparing' ? 'Preparing' : 'Waiting'
}

function cell(column: DisplayColumn, entry: QueueEntryDTO, index: number): string {
  switch (column.type) {
    case 'serial': return String(index + 1)
    case 'token': return String(entry.queueNumber)
    case 'bill': return entry.billNumber
    case 'customer': return entry.customerName || '—'
    case 'status': return statusText(entry)
    case 'custom': return entry.customFields?.[column.id] || '—'
    default: return '—'
  }
}

export function QueueColumnsTable({ columns, entries, theme }: {
  columns: DisplayColumn[]
  entries: QueueEntryDTO[]
  theme: TVTheme
}) {
  const called = entries
    .filter((e) => e.status === 'in-progress')
    .sort((a, b) => new Date(b.startedAt ?? 0).getTime() - new Date(a.startedAt ?? 0).getTime())
  const waiting = entries
    .filter((e) => e.status === 'waiting')
    .sort((a, b) => a.queueNumber - b.queueNumber)
  const all = [...called, ...waiting]
  const rows = all.slice(0, MAX_ROWS)

  const template = columns
    .map((c) => (c.type === 'serial' ? 'minmax(0,0.45fr)' : c.type === 'custom' || c.type === 'customer' ? 'minmax(0,1.5fr)' : 'minmax(0,1fr)'))
    .join(' ')
  // More columns, smaller type, so a six-column board still fits a lobby TV.
  const size = columns.length > 4 ? 'clamp(0.8rem, 1.7vw, 2rem)' : 'clamp(0.9rem, 2.2vw, 2.6rem)'

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ backgroundColor: theme.nextBg }}>
      <div
        className="grid shrink-0 items-end gap-3 px-7 py-3"
        style={{ gridTemplateColumns: template, borderBottom: `1px solid ${theme.sectionBorder}` }}
      >
        {columns.map((c) => (
          <p
            key={c.id}
            dir="auto"
            className="font-black uppercase tracking-wider leading-tight break-words"
            style={{ fontSize: 'clamp(0.6rem, 1.05vw, 1.2rem)', color: theme.sectionLabel }}
          >
            {c.label}
          </p>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        {rows.map((entry, i) => {
          const isCalled = entry.status === 'in-progress'
          return (
            <div
              key={entry.id}
              className="grid min-h-0 flex-1 items-center gap-3 rounded-lg px-4"
              style={{
                gridTemplateColumns: template,
                maxHeight: '12.5%',
                backgroundColor: isCalled ? theme.servingBg : theme.rowBg,
                border: `${isCalled ? 2 : 1}px solid ${isCalled ? theme.servingNumber : theme.rowBorder}`,
              }}
            >
              {columns.map((c) => (
                <p
                  key={c.id}
                  dir="auto"
                  className={`truncate tabular-nums ${c.type === 'token' ? 'font-black' : 'font-semibold'}`}
                  style={{
                    fontSize: size,
                    color: isCalled ? theme.servingNumber : c.type === 'token' ? theme.rowNum : theme.rowBill,
                  }}
                >
                  {cell(c, entry, i)}
                </p>
              ))}
            </div>
          )
        })}
        {rows.length === 0 && (
          <p className="flex flex-1 items-center justify-center" style={{ fontSize: 'clamp(1rem, 2vw, 2rem)', color: theme.emptyText }}>
            Queue is empty
          </p>
        )}
        {all.length > rows.length && (
          <p className="shrink-0 text-center font-semibold" style={{ fontSize: 'clamp(0.7rem, 1vw, 1rem)', color: theme.emptyText }}>
            + {all.length - rows.length} more
          </p>
        )}
      </div>
    </div>
  )
}
