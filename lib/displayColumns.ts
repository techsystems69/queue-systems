// The TV board's column layout, which the distributor sets per customer.
//
// Framework-free (no `server-only`, no Supabase) like lib/verticals.ts: the
// distributor editor, both boards, the counter consoles and the server actions
// all read the same rules.
//
// A column's `type` says where its values come from; its `label` is whatever
// heading that organisation wants. 'custom' is the open-ended one — staff type
// its value on the order-taking counter (hotel only, since school tickets are
// self-issued at a kiosk and nobody types anything).

export type DisplayColumnType =
  | 'serial' | 'token' | 'status' | 'bill' | 'customer' | 'counter' | 'department' | 'custom'

export interface DisplayColumn {
  /** Stable across renames — custom values on an order are keyed by it. */
  id: string
  type: DisplayColumnType
  label: string
}

export type ColumnVertical = 'business' | 'school'

export const MAX_DISPLAY_COLUMNS = 6
export const MAX_COLUMN_LABEL = 40
export const MAX_CUSTOM_VALUE = 40

export const COLUMN_TYPE_OPTIONS: Record<ColumnVertical, { type: DisplayColumnType; name: string }[]> = {
  business: [
    { type: 'serial', name: 'Serial number' },
    { type: 'token', name: 'Token number' },
    { type: 'bill', name: 'Bill number' },
    { type: 'customer', name: 'Customer name' },
    { type: 'status', name: 'Status' },
    { type: 'custom', name: 'Typed by staff' },
  ],
  school: [
    { type: 'serial', name: 'Serial number' },
    { type: 'token', name: 'Token number' },
    { type: 'counter', name: 'Counter' },
    { type: 'department', name: 'Department' },
    { type: 'status', name: 'Status' },
  ],
}

export function supportsDisplayColumns(vertical: string): vertical is ColumnVertical {
  return vertical === 'business' || vertical === 'school'
}

export function newColumnId(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0')
}

/** A starting point the distributor can then rename and reorder. */
export function exampleColumns(vertical: ColumnVertical): DisplayColumn[] {
  const col = (type: DisplayColumnType, label: string) => ({ id: newColumnId(), type, label })
  return vertical === 'business'
    ? [col('serial', 'Sr no.'), col('custom', 'Menu'), col('token', 'Token number'), col('status', 'Ready for collection')]
    : [col('serial', 'Sr no.'), col('token', 'Token number'), col('counter', 'Counter'), col('status', 'Status')]
}

/**
 * Read whatever is stored, dropping anything this product can't render. Never
 * throws: a bad row must leave the TV on its standard layout, not blank it.
 */
export function parseDisplayColumns(raw: unknown, vertical: string): DisplayColumn[] {
  if (!supportsDisplayColumns(vertical) || !Array.isArray(raw)) return []
  const allowed = new Set(COLUMN_TYPE_OPTIONS[vertical].map((o) => o.type))
  const seen = new Set<string>()
  const columns: DisplayColumn[] = []

  for (const item of raw) {
    const c = item as Partial<DisplayColumn> | null
    if (!c || typeof c.id !== 'string' || typeof c.label !== 'string') continue
    if (!c.type || !allowed.has(c.type) || seen.has(c.id)) continue
    seen.add(c.id)
    columns.push({ id: c.id, type: c.type, label: c.label.slice(0, MAX_COLUMN_LABEL) })
  }

  return columns.slice(0, MAX_DISPLAY_COLUMNS)
}

export function customColumns(columns: DisplayColumn[]): DisplayColumn[] {
  return columns.filter((c) => c.type === 'custom')
}

/** Keep only non-empty values for custom columns that exist right now. */
export function sanitizeCustomValues(raw: unknown, columns: DisplayColumn[]): Record<string, string> {
  const input = (raw ?? {}) as Record<string, unknown>
  const out: Record<string, string> = {}
  for (const c of customColumns(columns)) {
    const v = input[c.id]
    if (typeof v !== 'string') continue
    const trimmed = v.trim().slice(0, MAX_CUSTOM_VALUE)
    if (trimmed) out[c.id] = trimmed
  }
  return out
}
