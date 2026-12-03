'use client'

import { useEffect, useState } from 'react'
import { fetchDisplayColumnsAction } from '@/lib/actions/display'
import type { DisplayColumn } from '@/lib/displayColumns'

const REFRESH_MS = 2 * 60_000

// Deliberately not router.refresh(): on a flaky network that can turn into a
// full page load, which leaves a wall-mounted TV on the browser's offline page.
export function useDisplayColumns(screenToken: string | undefined, initial: DisplayColumn[]) {
  const [columns, setColumns] = useState(initial)

  useEffect(() => {
    if (!screenToken) return
    const id = setInterval(async () => {
      try {
        const next = await fetchDisplayColumnsAction(screenToken)
        if (next) setColumns((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
      } catch {
        // Offline: keep showing the layout we have.
      }
    }, REFRESH_MS)
    return () => clearInterval(id)
  }, [screenToken])

  return columns
}
