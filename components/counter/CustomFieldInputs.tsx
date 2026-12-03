'use client'

import { MAX_CUSTOM_VALUE, type DisplayColumn } from '@/lib/displayColumns'

// One optional text box per custom TV column (e.g. "Menu"). What is typed here
// is what the board shows beside the token.
export function CustomFieldInputs({ fields, values, onChange, onSubmit }: {
  fields: DisplayColumn[]
  values: Record<string, string>
  onChange: (values: Record<string, string>) => void
  onSubmit: () => void
}) {
  if (fields.length === 0) return null
  return (
    <div className={`grid w-full shrink-0 gap-2 ${fields.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {fields.map((f) => (
        <input
          key={f.id}
          type="text"
          aria-label={f.label}
          placeholder={f.label}
          maxLength={MAX_CUSTOM_VALUE}
          value={values[f.id] ?? ''}
          onChange={(e) => onChange({ ...values, [f.id]: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
          className="h-11 w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-accent-400 focus:outline-none focus:ring-4 focus:ring-accent-600/10"
        />
      ))}
    </div>
  )
}
