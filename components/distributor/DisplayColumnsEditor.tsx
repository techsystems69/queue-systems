'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { setCustomerDisplayColumnsAction } from '@/lib/actions/distributor'
import {
  COLUMN_TYPE_OPTIONS, MAX_COLUMN_LABEL, MAX_DISPLAY_COLUMNS, exampleColumns, newColumnId,
  type ColumnVertical, type DisplayColumn, type DisplayColumnType,
} from '@/lib/displayColumns'

// The TV board's columns for one customer. Distributor panel only.
export function DisplayColumnsEditor({ customerId, vertical, initial }: {
  customerId: string
  vertical: ColumnVertical
  initial: DisplayColumn[]
}) {
  const [columns, setColumns] = useState<DisplayColumn[]>(initial)
  const [saving, setSaving] = useState(false)
  const options = COLUMN_TYPE_OPTIONS[vertical]
  const typeName = (t: DisplayColumnType) => options.find((o) => o.type === t)?.name ?? t

  function patch(id: string, change: Partial<DisplayColumn>) {
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, ...change } : c)))
  }

  function move(index: number, by: -1 | 1) {
    setColumns((prev) => {
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(index + by, 0, item)
      return next
    })
  }

  function add() {
    const unused = options.find((o) => !columns.some((c) => c.type === o.type)) ?? options[0]
    setColumns((prev) => [...prev, { id: newColumnId(), type: unused.type, label: unused.name }])
  }

  async function save(next: DisplayColumn[]) {
    setSaving(true)
    const r = await setCustomerDisplayColumnsAction(customerId, next)
    setSaving(false)
    if (r.error) toast.error(r.error)
    else {
      setColumns(next)
      toast.success(next.length ? 'TV columns saved' : 'TV is back on the standard layout')
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">TV screen columns</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Applies to every TV of this customer. Only you can change it.
          {vertical === 'business' &&
            ' A “Typed by staff” column adds a text box to the order counter.'}
        </p>
      </div>

      {columns.length === 0 ? (
        <div className="space-y-2 rounded-lg border border-dashed border-border p-3 text-center">
          <p className="text-xs text-muted-foreground">Using the standard TV layout.</p>
          <Button size="sm" variant="outline" onClick={() => setColumns(exampleColumns(vertical))}>
            Start from an example
          </Button>
        </div>
      ) : (
        <ol className="space-y-2">
          {columns.map((c, i) => (
            <li key={c.id} className="space-y-1.5 rounded-lg border border-border p-2">
              <div className="flex items-center gap-1.5">
                <Input
                  aria-label={`Column ${i + 1} name`}
                  value={c.label}
                  maxLength={MAX_COLUMN_LABEL}
                  placeholder="Column name"
                  className="h-8 flex-1 text-sm"
                  onChange={(e) => patch(c.id, { label: e.target.value })}
                />
                <Button variant="outline" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button variant="outline" size="icon-sm" aria-label="Move down" disabled={i === columns.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Remove ${c.label || 'column'}`}
                  className="text-red-500"
                  onClick={() => setColumns((prev) => prev.filter((x) => x.id !== c.id))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <select
                aria-label={`What ${c.label || 'this column'} shows`}
                value={c.type}
                onChange={(e) => patch(c.id, { type: e.target.value as DisplayColumnType })}
                className="h-8 w-full rounded-md border border-border bg-white px-2 text-xs text-slate-700"
              >
                {options.map((o) => (
                  <option key={o.type} value={o.type}>Shows: {typeName(o.type)}</option>
                ))}
              </select>
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap gap-2">
        {columns.length > 0 && (
          <Button size="sm" variant="outline" onClick={add} disabled={columns.length >= MAX_DISPLAY_COLUMNS}>
            <Plus className="size-3.5" />
            Add column
          </Button>
        )}
        <Button size="sm" onClick={() => save(columns)} disabled={saving}>
          {saving ? 'Saving…' : 'Save Columns'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => save([])} disabled={saving}>
          Use standard layout
        </Button>
      </div>
    </section>
  )
}
