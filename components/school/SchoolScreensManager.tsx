'use client'

import { useState, useActionState, useTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  Plus, Tv, TabletSmartphone, SlidersHorizontal, Trash2, RefreshCw, KeyRound, Armchair,
} from 'lucide-react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  createSchoolScreenAction, createSchoolKioskAction,
  setSchoolScreenScopeAction, updateSchoolKioskAction, deactivateSchoolKioskAction,
  deactivateSchoolScreenAction, regenerateSchoolKioskTokenAction,
  type SchoolKioskResult,
} from '@/lib/actions/school-admin'
import { ScopePicker } from '@/components/school/ScopePicker'
import { LimitNote } from '@/components/shared/LimitNote'
import { DeviceRow, Chip, type MenuAction } from '@/components/school/DeviceRow'
import { PairDeviceDialog, type PairTarget } from '@/components/school/PairDeviceDialog'
import type {
  SchoolCounterDTO, SchoolDepartmentDTO, SchoolDeviceScope, SchoolKioskDTO, SchoolScreenDTO,
} from '@/lib/db/school-types'

const SCREEN_INIT: { error?: string; screenToken?: string } = {}
const KIOSK_INIT: SchoolKioskResult = {}
const NO_SCOPE: SchoolDeviceScope = { departmentIds: [], counterIds: [] }

type KioskMode = 'all' | 'departments' | 'counter'

interface Props {
  branchId: string
  branchToken: string
  screens: SchoolScreenDTO[]
  kiosks: SchoolKioskDTO[]
  counters: SchoolCounterDTO[]
  departments: SchoolDepartmentDTO[]
  /** Distributor-set ceilings for this branch. */
  screenQuota: { limit: number; used: number }
  kioskQuota: { limit: number; used: number }
}

// What the manager is currently editing or removing — one dialog each at the
// root, driven from the row menus, instead of a dialog instance per row.
type Editing =
  | { type: 'screen'; screen: SchoolScreenDTO }
  | { type: 'kiosk'; kiosk: SchoolKioskDTO }
  | null
type Removing =
  | { type: 'screen'; id: string; name: string }
  | { type: 'kiosk'; id: string; name: string }
  | null

export function SchoolScreensManager({
  branchId, branchToken, screens, kiosks, counters, departments, screenQuota, kioskQuota,
}: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [pairing, setPairing] = useState<PairTarget | null>(null)
  const [editing, setEditing] = useState<Editing>(null)
  const [removing, setRemoving] = useState<Removing>(null)

  function copy(text: string, what: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`))
  }
  const link = (path: string) => `${window.location.origin}${path}`

  // The lists are server-rendered, so a mutation re-fetches them rather than
  // half-syncing local state.
  function run(fn: () => Promise<{ error?: string }>, success: string, done?: () => void) {
    startTransition(async () => {
      const result = await fn()
      if (result.error) toast.error(result.error)
      else {
        toast.success(success)
        done?.()
        router.refresh()
      }
    })
  }

  const deptChips = (ids: string[]) =>
    ids.map((id) => departments.find((d) => d.id === id)).filter((d) => !!d)
      .map((d) => <Chip key={d.id} color={d.color}>{d.nameEn}</Chip>)
  const counterChips = (ids: string[]) =>
    ids.map((id) => counters.find((c) => c.id === id)).filter((c) => !!c)
      .map((c) => <Chip key={c.id}>{c.nameEn}</Chip>)

  const kioskIcon = <TabletSmartphone className="size-5" />
  const screenIcon = <Tv className="size-5" />

  return (
    <div className="space-y-8">
      {/* ── Ticket kiosks ─────────────────────────────────────── */}
      <section className="space-y-3">
        <SectionHeader
          title="Ticket kiosks"
          hint="Where visitors take a ticket. Give a department, or a single desk, its own."
          note={<LimitNote used={kioskQuota.used} limit={kioskQuota.limit} noun="extra kiosks" />}
          action={
            <AddKioskDialog
              full={kioskQuota.used >= kioskQuota.limit}
              branchId={branchId}
              departments={departments}
              counters={counters}
              onCreated={() => router.refresh()}
            />
          }
        />
        <ul className="space-y-2">
          <DeviceRow
            icon={kioskIcon}
            name="Main kiosk"
            badge="Main"
            chips={<Chip>Every department</Chip>}
            lastSeenAt={null}
            openHref={`/school/kiosk/${branchToken}`}
            onCopy={() => copy(link(`/school/kiosk/${branchToken}`), 'Kiosk link')}
            onPair={() => setPairing({ name: 'Main kiosk', role: 'kiosk', token: branchToken })}
            menu={[
              {
                label: 'Copy app token',
                icon: <KeyRound className="size-4" />,
                onSelect: () => copy(branchToken, 'App token'),
              },
            ]}
          />
          {kiosks.map((kiosk) => {
            const desk = kiosk.counterId ? counters.find((c) => c.id === kiosk.counterId) : null
            const menu: MenuAction[] = [
              ...(kiosk.counterId
                ? []
                : [{
                    label: 'Choose departments',
                    icon: <SlidersHorizontal className="size-4" />,
                    onSelect: () => setEditing({ type: 'kiosk', kiosk }),
                  }]),
              {
                label: 'Generate new link',
                icon: <RefreshCw className="size-4" />,
                disabled: pending,
                onSelect: () => run(async () => {
                  const r = await regenerateSchoolKioskTokenAction(kiosk.id, branchId)
                  return { error: r.error }
                }, 'New link generated — the old one no longer works'),
              },
              {
                label: 'Remove kiosk',
                icon: <Trash2 className="size-4" />,
                destructive: true,
                onSelect: () => setRemoving({ type: 'kiosk', id: kiosk.id, name: kiosk.name }),
              },
            ]
            return (
              <DeviceRow
                key={kiosk.id}
                icon={desk ? <Armchair className="size-5" /> : kioskIcon}
                name={kiosk.name}
                badge={desk ? 'Desk' : undefined}
                chips={
                  desk ? (
                    <>
                      <Chip>Tickets go to {desk.nameEn}</Chip>
                      {deptChips(desk.departmentIds ?? [])}
                    </>
                  ) : kiosk.departmentIds.length > 0 ? (
                    deptChips(kiosk.departmentIds)
                  ) : (
                    <Chip>Every department</Chip>
                  )
                }
                lastSeenAt={kiosk.lastSeenAt}
                openHref={`/school/kiosk/${kiosk.token}`}
                onCopy={() => copy(link(`/school/kiosk/${kiosk.token}`), 'Kiosk link')}
                onPair={() => setPairing({ name: kiosk.name, role: 'kiosk', token: kiosk.token, kioskId: kiosk.id })}
                menu={menu}
              />
            )
          })}
        </ul>
      </section>

      {/* ── Calling displays ──────────────────────────────────── */}
      <section className="space-y-3">
        <SectionHeader
          title="Calling displays"
          hint="TVs that show who is being called. Show the whole school, or only the departments and counters you pick."
          note={<LimitNote used={screenQuota.used} limit={screenQuota.limit} noun="displays" />}
          action={
            <AddScreenDialog
              full={screenQuota.used >= screenQuota.limit}
              branchId={branchId}
              departments={departments}
              counters={counters}
              onCreated={() => router.refresh()}
            />
          }
        />
        {screens.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Tv className="mx-auto size-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No displays yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Add one, then open its link on the TV&apos;s browser or connect the display app.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {screens.map((screen) => {
              const whole = screen.scope.departmentIds.length + screen.scope.counterIds.length === 0
              return (
                <DeviceRow
                  key={screen.id}
                  icon={screenIcon}
                  name={screen.name}
                  chips={
                    whole ? (
                      <Chip>Whole school</Chip>
                    ) : (
                      <>
                        {deptChips(screen.scope.departmentIds)}
                        {counterChips(screen.scope.counterIds)}
                      </>
                    )
                  }
                  lastSeenAt={screen.lastSeenAt}
                  openHref={`/school/display/${screen.token}`}
                  onCopy={() => copy(link(`/school/display/${screen.token}`), 'Display link')}
                  onPair={() => setPairing({ name: screen.name, role: 'display', token: screen.token, screenId: screen.id })}
                  menu={[
                    {
                      label: 'Choose what it shows',
                      icon: <SlidersHorizontal className="size-4" />,
                      onSelect: () => setEditing({ type: 'screen', screen }),
                    },
                    {
                      label: 'Remove display',
                      icon: <Trash2 className="size-4" />,
                      destructive: true,
                      onSelect: () => setRemoving({ type: 'screen', id: screen.id, name: screen.name }),
                    },
                  ]}
                />
              )
            })}
          </ul>
        )}
      </section>

      <PairDeviceDialog branchId={branchId} target={pairing} onClose={() => setPairing(null)} />

      <ScopeDialog
        key={editing ? (editing.type === 'screen' ? editing.screen.id : editing.kiosk.id) : 'none'}
        open={!!editing}
        title={
          editing?.type === 'screen' ? `${editing.screen.name} — what it shows`
          : editing?.type === 'kiosk' ? `${editing.kiosk.name} — departments` : ''
        }
        description={
          editing?.type === 'screen'
            ? 'Tick the departments and counters this display should list. Leave everything unticked to show the whole school.'
            : 'Tick the departments this kiosk offers. Leave everything unticked to offer every department.'
        }
        departments={departments}
        counters={editing?.type === 'screen' ? counters : undefined}
        initial={
          editing?.type === 'screen' ? editing.screen.scope
          : editing?.type === 'kiosk' ? { departmentIds: editing.kiosk.departmentIds, counterIds: [] }
          : NO_SCOPE
        }
        pending={pending}
        onClose={() => setEditing(null)}
        onSave={(scope) => {
          if (!editing) return
          const current = editing
          run(
            () => current.type === 'screen'
              ? setSchoolScreenScopeAction(current.screen.id, branchId, scope)
              : updateSchoolKioskAction(current.kiosk.id, branchId, { departmentIds: scope.departmentIds }),
            'Saved',
            () => setEditing(null)
          )
        }}
      />

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove “{removing?.name}”?</DialogTitle>
            <DialogDescription>
              Its link stops working straight away, and the device showing it will go blank. This
              can&apos;t be undone — you&apos;d need to add it again and reconnect the device.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              disabled={pending}
              onClick={() => {
                if (!removing) return
                const target = removing
                run(
                  () => target.type === 'screen'
                    ? deactivateSchoolScreenAction(target.id, branchId)
                    : deactivateSchoolKioskAction(target.id, branchId),
                  `${target.name} removed`,
                  () => setRemoving(null)
                )
              }}
            >
              {pending ? 'Removing…' : 'Remove'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SectionHeader({ title, hint, note, action }: {
  title: string; hint: string; note: React.ReactNode; action: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        <p className="mt-1">{note}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

// Shared by "what a display shows" and "which departments a kiosk offers".
// Remounted per target (key) so its draft always starts from the saved scope.
function ScopeDialog({ open, title, description, departments, counters, initial, pending, onClose, onSave }: {
  open: boolean
  title: string
  description: string
  departments: SchoolDepartmentDTO[]
  counters?: SchoolCounterDTO[]
  initial: SchoolDeviceScope
  pending: boolean
  onClose: () => void
  onSave: (scope: SchoolDeviceScope) => void
}) {
  const [scope, setScope] = useState(initial)

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ScopePicker departments={departments} counters={counters} value={scope} onChange={setScope} />
        <Button disabled={pending} onClick={() => onSave(scope)}
          className="w-full bg-accent-600 hover:bg-accent-700 text-white">
          {pending ? 'Saving…' : 'Save'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function AddKioskDialog({ branchId, departments, counters, onCreated, full }: {
  full: boolean
  branchId: string
  departments: SchoolDepartmentDTO[]
  counters: SchoolCounterDTO[]
  onCreated: () => void
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<KioskMode>('departments')
  const [scope, setScope] = useState<SchoolDeviceScope>(NO_SCOPE)
  const [counterId, setCounterId] = useState('')
  const [state, action, pending] = useActionState(createSchoolKioskAction, KIOSK_INIT)
  const [seen, setSeen] = useState<string | null>(null)

  if (state.kioskToken && state.kioskToken !== seen) {
    setSeen(state.kioskToken)
    setOpen(false)
    setScope(NO_SCOPE)
    setCounterId('')
  }
  // Side effects stay out of render; keyed on the new token so it fires once.
  useEffect(() => {
    if (!seen) return
    toast.success('Kiosk added')
    onCreated()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen])

  const activeCounters = counters.filter((c) => c.isActive)
  const modes: { id: KioskMode; label: string; hint: string }[] = [
    { id: 'departments', label: 'Some departments', hint: 'Only the departments you tick' },
    { id: 'counter', label: 'One desk', hint: "That desk's departments; only it calls the ticket" },
    { id: 'all', label: 'Everything', hint: 'A second, separately revocable main kiosk' },
  ]

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" disabled={full} className="bg-accent-600 hover:bg-accent-700 text-white">
          <Plus className="size-4" />
          Add Kiosk
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Kiosk</DialogTitle>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="branchId" value={branchId} />
          <input type="hidden" name="mode" value={mode} />
          <div className="space-y-1.5">
            <Label htmlFor="kiosk-name">Kiosk name</Label>
            <Input id="kiosk-name" name="name" required maxLength={100} placeholder="Admissions wing kiosk" />
          </div>

          <div className="space-y-1.5">
            <Label>This kiosk is for</Label>
            <div className="grid gap-1.5">
              {modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className={
                    mode === m.id
                      ? 'rounded-xl border-2 border-accent-400 bg-accent-50 px-3 py-2 text-start'
                      : 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-start active:bg-slate-50'
                  }
                >
                  <p className="text-sm font-medium text-slate-800">{m.label}</p>
                  <p className="text-[11px] text-muted-foreground">{m.hint}</p>
                </button>
              ))}
            </div>
          </div>

          {mode === 'departments' && (
            <ScopePicker
              departments={departments}
              value={scope}
              onChange={setScope}
              emitFormFields
            />
          )}

          {mode === 'counter' && (
            <div className="space-y-1.5">
              <Label htmlFor="kiosk-counter">Desk</Label>
              <select
                id="kiosk-counter"
                name="counterId"
                value={counterId}
                onChange={(e) => setCounterId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">Choose a counter…</option>
                {activeCounters.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameEn}</option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                The kiosk offers whatever departments that counter serves. Assign them on the
                Counters page.
              </p>
            </div>
          )}

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" disabled={pending}
            className="w-full bg-accent-600 hover:bg-accent-700 text-white">
            {pending ? 'Adding…' : 'Add Kiosk'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AddScreenDialog({ branchId, departments, counters, onCreated, full }: {
  full: boolean
  branchId: string
  departments: SchoolDepartmentDTO[]
  counters: SchoolCounterDTO[]
  onCreated: () => void
}) {
  const [open, setOpen] = useState(false)
  const [scoped, setScoped] = useState(false)
  const [scope, setScope] = useState<SchoolDeviceScope>(NO_SCOPE)
  const [state, action, pending] = useActionState(createSchoolScreenAction, SCREEN_INIT)
  const [seen, setSeen] = useState<string | null>(null)

  if (state.screenToken && state.screenToken !== seen) {
    setSeen(state.screenToken)
    setOpen(false)
    setScoped(false)
    setScope(NO_SCOPE)
  }
  useEffect(() => {
    if (!seen) return
    toast.success('Display added')
    onCreated()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" disabled={full} className="bg-accent-600 hover:bg-accent-700 text-white">
          <Plus className="size-4" />
          Add Display
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Calling Display</DialogTitle>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="branchId" value={branchId} />
          <div className="space-y-1.5">
            <Label htmlFor="screen-name">Screen name</Label>
            <Input id="screen-name" name="name" required maxLength={100} placeholder="Admissions wing TV" />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {([
              [false, 'Whole school', 'Every counter'],
              [true, 'Only some', 'Pick departments / counters'],
            ] as const).map(([value, label, hint]) => (
              <button
                key={label}
                type="button"
                aria-pressed={scoped === value}
                onClick={() => setScoped(value)}
                className={
                  scoped === value
                    ? 'rounded-xl border-2 border-accent-400 bg-accent-50 px-3 py-2 text-start'
                    : 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-start active:bg-slate-50'
                }
              >
                <p className="text-sm font-medium text-slate-800">{label}</p>
                <p className="text-[11px] text-muted-foreground">{hint}</p>
              </button>
            ))}
          </div>

          {scoped && (
            <ScopePicker
              departments={departments}
              counters={counters}
              value={scope}
              onChange={setScope}
              emitFormFields
            />
          )}

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" disabled={pending || (scoped && scope.departmentIds.length + scope.counterIds.length === 0)}
            className="w-full bg-accent-600 hover:bg-accent-700 text-white">
            {pending ? 'Adding…' : 'Add Display'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

