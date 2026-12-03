// "2 of 3 used", and who to ask once it's full. The ceiling is set by the
// provider, so there is nothing here to click.
export function LimitNote({ used, limit, noun }: { used: number; limit: number; noun: string }) {
  const full = used >= limit
  return (
    <span className={`text-xs ${full ? 'font-medium text-amber-700' : 'text-muted-foreground'}`}>
      {used} of {limit} {noun} used
      {full && ' · ask your provider for more'}
    </span>
  )
}
