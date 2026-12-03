'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MAX_DEVICE_ENTITLEMENT } from '@/lib/db/types'

export function LimitInput({ id, label, value, onChange }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        max={MAX_DEVICE_ENTITLEMENT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
