'use client'

import type { ReactNode } from 'react'
import { ExternalLink, Copy, MoreHorizontal, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatRelativeTime } from '@/lib/queueUtils'

// One row for every kind of device on the Devices page, so a kiosk, a desk
// kiosk and a calling display read as the same kind of thing: what it is, what
// it covers, whether it is alive, and the one or two things you do with it.
// Everything occasional lives in the overflow menu.

// Boards poll every ~8s and kiosks every ~20s; presence is written at most once
// per 45s. Three minutes of silence is a device that has really stopped.
const ONLINE_WINDOW_MS = 3 * 60_000

function isOnline(lastSeenAt: string | null): boolean {
  return !!lastSeenAt && Date.now() - new Date(lastSeenAt).getTime() < ONLINE_WINDOW_MS
}

export function StatusPill({ lastSeenAt }: { lastSeenAt: string | null }) {
  if (!lastSeenAt) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
        <span className="size-1.5 rounded-full bg-slate-300" />
        Never opened
      </span>
    )
  }
  const online = isOnline(lastSeenAt)
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
        online ? 'text-emerald-700' : 'text-amber-700'
      }`}
    >
      <span className={`size-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-400'}`} />
      {online ? 'Online' : `Offline · seen ${formatRelativeTime(lastSeenAt)}`}
    </span>
  )
}

export function Chip({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      {color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
      <span className="truncate">{children}</span>
    </span>
  )
}

export interface MenuAction {
  label: string
  icon: ReactNode
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

export function DeviceRow({
  icon, name, badge, chips, lastSeenAt, openHref, onCopy, onPair, menu,
}: {
  icon: ReactNode
  name: string
  badge?: string
  chips: ReactNode
  lastSeenAt: string | null
  openHref: string
  onCopy: () => void
  onPair: () => void
  menu: MenuAction[]
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        {icon}
      </div>

      <div className="min-w-0 flex-1 basis-48">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <p className="truncate text-sm font-semibold text-slate-800">{name}</p>
          {badge && (
            <span className="rounded-md bg-slate-900 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
              {badge}
            </span>
          )}
          <StatusPill lastSeenAt={lastSeenAt} />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">{chips}</div>
      </div>

      <div className="ms-auto flex items-center gap-1.5">
        <Button variant="outline" size="sm" onClick={onPair}>
          <Link2 className="size-3.5" />
          Connect
        </Button>
        <Button variant="outline" size="sm" asChild>
          <a href={openHref} target="_blank" rel="noreferrer">
            <ExternalLink className="size-3.5" />
            Open
          </a>
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={`Copy link for ${name}`} onClick={onCopy}>
          <Copy className="size-3.5" />
        </Button>
        {menu.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label={`More actions for ${name}`}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menu.map((m) => (
                <DropdownMenuItem
                  key={m.label}
                  disabled={m.disabled}
                  onSelect={m.onSelect}
                  className={m.destructive ? 'text-red-600 focus:text-red-700' : undefined}
                >
                  {m.icon}
                  {m.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  )
}
