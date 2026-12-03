'use client'

import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { RefreshCw } from 'lucide-react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { createDevicePairingCodeAction } from '@/lib/actions/school-admin'

// One place to connect a tablet or TV: a 6-digit code to type, or a QR to scan.
// Replaces two separate buttons per device row. Same wire formats as
// DevicePairingDialog / ProvisioningQrDialog (kept for hospital), so the app
// side is untouched.
export interface PairTarget {
  name: string
  role: 'kiosk' | 'display'
  /** The credential the QR encodes. */
  token: string
  screenId?: string
  kioskId?: string
}

export function PairDeviceDialog({ branchId, target, onClose }: {
  branchId: string
  target: PairTarget | null
  onClose: () => void
}) {
  const [code, setCode] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const generate = useCallback(async () => {
    if (!target) return
    setLoading(true)
    setError(null)
    const res = await createDevicePairingCodeAction({
      branchId, role: target.role, screenId: target.screenId, kioskId: target.kioskId,
    })
    setLoading(false)
    if (res.error || !res.code) {
      setError(res.error ?? 'Could not create a code')
      setCode(null)
      return
    }
    setCode(res.code)
    setExpiresAt(res.expiresAt ? new Date(res.expiresAt).getTime() : null)
  }, [branchId, target])

  // A fresh code each time the dialog opens for a device.
  useEffect(() => {
    if (!target) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    generate()
    return () => { setCode(null); setExpiresAt(null); setError(null) }
  }, [target, generate])

  useEffect(() => {
    if (!expiresAt) return
    const tick = () => setRemaining(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt])

  const expired = expiresAt != null && remaining === 0
  const mmss = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
  const payload = target
    ? JSON.stringify({ v: 1, baseUrl: window.location.origin, role: target.role, token: target.token, vertical: 'school' })
    : ''

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Connect “{target?.name}”</DialogTitle>
          <DialogDescription>
            Open the app&apos;s setup wizard on the {target?.role === 'kiosk' ? 'tablet' : 'TV'},
            go to the Pair step, then use either option.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="code">
          <TabsList className="w-full">
            <TabsTrigger value="code">Type a code</TabsTrigger>
            <TabsTrigger value="qr">Scan a QR</TabsTrigger>
          </TabsList>

          <TabsContent value="code" className="flex flex-col items-center gap-3 py-4">
            {error ? (
              <p className="text-center text-sm text-red-600">{error}</p>
            ) : code ? (
              <>
                <div
                  className={`font-mono text-4xl font-bold tabular-nums tracking-[0.25em] ${
                    expired ? 'text-slate-300 line-through' : 'text-slate-900'
                  }`}
                >
                  {code}
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  {expired ? 'This code has expired.' : `Expires in ${mmss}. Single use.`}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Generating…</p>
            )}
            <Button variant="outline" size="sm" onClick={generate} disabled={loading}>
              <RefreshCw className="size-3.5" />
              New code
            </Button>
          </TabsContent>

          <TabsContent value="qr" className="flex flex-col items-center gap-3 py-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <QRCodeSVG value={payload} size={200} level="M" fgColor="#0f172a" bgColor="#ffffff" />
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Fills in the server, role and token in one step. Keep it private — it&apos;s this
              device&apos;s login.
            </p>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
