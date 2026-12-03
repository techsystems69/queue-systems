'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { setCustomerBusinessLimitsAction } from '@/lib/actions/distributor'
import { LimitInput } from '@/components/distributor/LimitInput'
import { DisplayColumnsEditor } from '@/components/distributor/DisplayColumnsEditor'
import type { CustomerDTO } from '@/lib/db/types'

// What a hotel tenant may not change for itself: how many counters and TV
// screens it runs, and what its TV board shows.
export function BusinessSetupDialog({ customer, planScreens, onClose }: {
  customer: CustomerDTO | null
  planScreens: number
  onClose: () => void
}) {
  return (
    <Dialog open={!!customer} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{customer?.name} — hotel setup</DialogTitle>
        </DialogHeader>
        {customer && (
          <>
            <Limits key={customer.id} customer={customer} planScreens={planScreens} />
            <DisplayColumnsEditor customerId={customer.id} vertical="business" initial={customer.displayColumns} />
          </>
        )}
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Limits({ customer, planScreens }: { customer: CustomerDTO; planScreens: number }) {
  const [counters, setCounters] = useState(String(customer.maxBusinessCounters))
  const [screens, setScreens] = useState(String(customer.maxScreens ?? planScreens))
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    const r = await setCustomerBusinessLimitsAction(customer.id, {
      maxBusinessCounters: Number(counters),
      maxScreens: Number(screens),
    })
    setSaving(false)
    if (r.error) toast.error(r.error)
    else toast.success('Limits updated')
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Limits</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          The most this hotel can add at each branch. Lowering a number never removes anything.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <LimitInput id="maxBusinessCounters" label="Counters" value={counters} onChange={setCounters} />
        <LimitInput id="maxScreens" label="TV screens" value={screens} onChange={setScreens} />
      </div>
      <Button size="sm" onClick={save} disabled={saving}>
        {saving ? 'Saving…' : 'Save Limits'}
      </Button>
    </section>
  )
}
