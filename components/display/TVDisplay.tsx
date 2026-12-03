"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { DisplayClock } from "@/components/display/DisplayClock"
import { AdPanel } from "@/components/display/AdPanel"
import { AdTicker } from "@/components/display/AdTicker"
import { useSupabaseQueue } from "@/lib/useSupabaseQueue"
import { flipNumber } from "@/lib/animations"
import { createSupabaseBrowserClient } from "@/lib/db/browser"
import { useFitScale } from "@/lib/hooks/useFitScale"
import type { TVTheme } from "@/components/display/displayThemes"
import type { AnnouncementLang, AdDTO, TickerMessageDTO } from "@/lib/db/types"
import { QueueColumnsTable } from "@/components/display/QueueColumnsTable"
import { useDisplayColumns } from "@/lib/hooks/useDisplayColumns"
import type { DisplayColumn } from "@/lib/displayColumns"

// TTS engines read a plain number as a cardinal ("5397845" → "five million,
// three hundred ninety-seven thousand..."), which is slow and easy to
// mishear at a counter. Three digits or more gets read out one at a time
// instead ("5, 3, 9, 7, 8, 4, 5") — short queue numbers are unaffected.
function formatForSpeech(value: number | string): string {
  const str = String(value)
  return str.length >= 3 ? str.split("").join(", ") : str
}

interface CalledInfo {
  queueNumber: number
  billNumber: string
  callCount: number
  announceBillNumber: boolean
  key: number
}

interface Props {
  theme: TVTheme
  businessName: string
  businessType: string
  tickerText?: string
  branchId: string
  announcementLang?: AnnouncementLang
  ads?: AdDTO[]
  tickers?: TickerMessageDTO[]
  /** Distributor-set table layout; empty keeps the standard board. */
  columns?: DisplayColumn[]
  screenToken?: string
}

export function TVDisplay({ theme, businessName, businessType, tickerText, branchId, announcementLang = 'en', ads, tickers, columns: initialColumns = [], screenToken }: Props) {
  const { entries, currentServingNumber } = useSupabaseQueue(branchId)
  const columns = useDisplayColumns(screenToken, initialColumns)
  const hasAds = (ads ?? []).some((a) => a.isActive)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [calledInfo, setCalledInfo] = useState<CalledInfo | null>(null)
  const [audioReady, setAudioReady] = useState(false)
  const audioCtxRef = useRef<AudioContext | null>(null)

  // Shrink-to-fit sizing for the two giant numbers — queue numbers are
  // short, but bill numbers (Call page) can run much longer, so the visible
  // size is measured against the real container instead of trusting a fixed
  // vw-based clamp() to always be small enough.
  const servingWrapRef = useRef<HTMLDivElement>(null)
  const servingTextRef = useRef<HTMLParagraphElement>(null)
  const servingScale = useFitScale(servingWrapRef, servingTextRef, currentServingNumber || "—")

  const callingWrapRef = useRef<HTMLDivElement>(null)
  const callingTextRef = useRef<HTMLParagraphElement>(null)
  const callingValue = calledInfo
    ? (calledInfo.announceBillNumber ? calledInfo.billNumber : calledInfo.queueNumber)
    : ""
  const callingScale = useFitScale(callingWrapRef, callingTextRef, callingValue)

  useEffect(() => {
    if (typeof window !== "undefined" && "AndroidTTS" in window) {
      setAudioReady(true)
    }
  }, [])

  const unlockAudio = useCallback(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext
      if (Ctx) audioCtxRef.current = new Ctx()
    } catch {}

    if ("speechSynthesis" in window) {
      const silent = new SpeechSynthesisUtterance(" ")
      silent.volume = 0
      window.speechSynthesis.speak(silent)
      setTimeout(() => window.speechSynthesis.cancel(), 200)
    }
    setAudioReady(true)
  }, [])

  const playChime = useCallback(() => {
    const ctx = audioCtxRef.current
    if (!ctx) return
    try {
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = "sine"
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.55, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4)
      osc.start(t)
      osc.stop(t + 1.4)
    } catch {}
  }, [])

  const announce = useCallback((value: number | string, announceBillNumber = false) => {
    if (typeof window === "undefined") return

    const spoken = formatForSpeech(value)
    const enLabel = announceBillNumber ? "Bill Number" : "Token Number"
    const arLabel = announceBillNumber ? "رقم الفاتورة" : "رقم التذكرة"
    const enText = `${enLabel} ${spoken}, please proceed to the counter.`
    const arText = `${arLabel} ${spoken}، يرجى التوجه إلى المنضدة.`

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ("AndroidTTS" in window) {
      const text = announcementLang === 'ar' ? arText
        : announcementLang === 'both' ? `${enText} ${arText}`
        : enText
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(window as any).AndroidTTS.speak(text)
      return
    }

    playChime()
    if (!("speechSynthesis" in window)) return

    const findVoice = (lang: string): SpeechSynthesisVoice | null => {
      const voices = window.speechSynthesis.getVoices()
      const prefix = lang.split('-')[0]
      return voices.find(v => v.lang === lang)
        ?? voices.find(v => v.lang.startsWith(prefix))
        ?? null
    }

    const speakOne = (text: string, lang: string): Promise<void> =>
      new Promise((resolve) => {
        window.speechSynthesis.cancel()
        const u = new SpeechSynthesisUtterance(text)
        u.lang = lang
        u.rate = 0.82
        u.pitch = 1.0
        u.volume = 1.0
        const voice = findVoice(lang)
        if (voice) u.voice = voice
        u.onend = () => resolve()
        u.onerror = () => resolve()
        window.speechSynthesis.speak(u)
      })

    const doSpeak = async () => {
      const hasArabicVoice = !!findVoice('ar-SA')

      if (announcementLang === 'ar') {
        // Fall back to English if no Arabic voice is installed on this device
        await speakOne(hasArabicVoice ? arText : enText, hasArabicVoice ? 'ar-SA' : 'en-US')
      } else if (announcementLang === 'both') {
        await speakOne(enText, 'en-US')
        if (hasArabicVoice) await speakOne(arText, 'ar-SA')
      } else {
        await speakOne(enText, 'en-US')
      }
    }

    if (window.speechSynthesis.getVoices().length > 0) {
      doSpeak()
    } else {
      const onReady = () => {
        window.speechSynthesis.removeEventListener("voiceschanged", onReady)
        doSpeak()
      }
      window.speechSynthesis.addEventListener("voiceschanged", onReady)
    }
  }, [playChime, announcementLang])

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()
    const ch = supabase
      .channel(`queue-display-signals-${branchId}`)
      .on("broadcast", { event: "customer-called" }, ({ payload }) => {
        const announceBillNumber = !!payload.announceBillNumber
        setCalledInfo((prev) => ({
          queueNumber: payload.queueNumber as number,
          billNumber: payload.billNumber as string,
          callCount: payload.callCount as number,
          announceBillNumber,
          key: (prev?.key ?? 0) + 1,
        }))
        announce(announceBillNumber ? payload.billNumber as string : payload.queueNumber as number, announceBillNumber)
      })
      .on("broadcast", { event: "customer-recalled" }, ({ payload }) => {
        const announceBillNumber = !!payload.announceBillNumber
        setCalledInfo((prev) => ({
          queueNumber: payload.queueNumber as number,
          billNumber: payload.billNumber as string,
          callCount: prev?.callCount ?? 0,
          announceBillNumber,
          key: (prev?.key ?? 0) + 1,
        }))
        announce(announceBillNumber ? payload.billNumber as string : payload.queueNumber as number, announceBillNumber)
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [announce])

  useEffect(() => {
    if (!calledInfo) return
    const t = setTimeout(() => setCalledInfo(null), 7000)
    return () => clearTimeout(t)
  }, [calledInfo?.key])

  const nextWaiting = entries
    .filter((e) => e.status === "waiting")
    .sort((a, b) => a.queueNumber - b.queueNumber)
    .slice(0, 3)

  const recentCompleted = entries
    .filter((e) => e.status === "completed")
    .sort((a, b) => new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime())
    .slice(0, 3)

  const currentEntry = entries.find(
    (e) => e.queueNumber === currentServingNumber && e.status === "in-progress"
  )

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
      setIsFullscreen(true)
    } else {
      await document.exitFullscreen()
      setIsFullscreen(false)
    }
  }, [])

  // One-shot "now calling" cover, over whichever layout is showing.
  const callingOverlay = (
    <AnimatePresence>
      {calledInfo && (
        <motion.div
          key={calledInfo.key}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.6 } }}
          transition={{ duration: 0.25 }}
          className="absolute inset-0 flex flex-col items-center justify-center z-10"
          style={{ backgroundColor: theme.callingBg }}
        >
          <div className="flex flex-col items-center gap-1">
            <p dir="rtl" className="font-medium" style={{ fontSize: "clamp(0.9rem, 1.4vw, 1.3rem)", color: theme.callingLabel }}>
              جاري النداء
            </p>
            <p className="font-black uppercase tracking-[0.6em]" style={{ fontSize: "clamp(0.55rem, 0.9vw, 0.8rem)", color: theme.callingLabel }}>
              Now Calling
            </p>
          </div>
          {/* One-shot flash on call, per design-system v5 §5.5 — no loops. */}
          <div ref={callingWrapRef} className="w-full px-6 flex justify-center overflow-hidden mt-6">
            <div style={{ transform: `scale(${callingScale})`, transformOrigin: "center" }}>
              <motion.p
                ref={callingTextRef}
                initial={{ scale: 0.92 }}
                animate={{ scale: [0.92, 1.04, 1] }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                dir="ltr"
                className="font-black tabular-nums"
                style={{ fontSize: "clamp(6rem, 16vw, 16rem)", lineHeight: 0.9, whiteSpace: "nowrap", color: theme.callingNum }}
              >
                {callingValue}
              </motion.p>
            </div>
          </div>
          <div className="mt-8 flex flex-col items-center gap-1">
            <p dir="rtl" className="font-medium" style={{ fontSize: "clamp(0.9rem, 1.6vw, 1.4rem)", color: theme.callingSub }}>
              يرجى التوجه إلى المنضدة
            </p>
            <p className="font-medium" style={{ fontSize: "clamp(0.75rem, 1.3vw, 1.1rem)", color: theme.callingSub }}>
              Please proceed to the counter
            </p>
          </div>
          {calledInfo.callCount > 1 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5 flex items-center gap-2 rounded-full px-5 py-2"
              style={{ backgroundColor: theme.callingRecallBg, border: `1px solid ${theme.callingRecallBorder}` }}
            >
              <span className="size-2 rounded-full animate-pulse" style={{ backgroundColor: theme.callingRecallDot }} />
              <span className="font-semibold uppercase tracking-widest" style={{ fontSize: "clamp(0.6rem, 0.9vw, 0.8rem)", color: theme.callingRecallText }}>
                Recalled ×{calledInfo.callCount}
              </span>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col select-none"
      style={{ backgroundColor: theme.pageBg }}
    >
      {/* Audio unlock overlay */}
      <AnimatePresence>
        {!audioReady && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 z-50 flex flex-col items-center justify-center cursor-pointer"
            style={{ backgroundColor: "rgba(0,0,0,0.92)" }}
            onClick={unlockAudio}
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") unlockAudio() }}
          >
            <p className="font-black text-white text-center" style={{ fontSize: "clamp(1.8rem, 4vw, 4rem)", letterSpacing: "-0.02em" }}>
              Tap anywhere to enable audio
            </p>
            <p className="mt-4 text-slate-400 text-center" style={{ fontSize: "clamp(0.9rem, 1.6vw, 1.4rem)" }}>
              One-time setup — browsers require a tap before playing sound
            </p>
            <div
              className="mt-10 rounded-full font-black uppercase tracking-widest"
              style={{ fontSize: "clamp(0.6rem, 1vw, 0.9rem)", padding: "0.75em 2.5em", backgroundColor: theme.tickerChipBg, color: theme.tickerChipText }}
            >
              Enable Audio
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* NAVBAR */}
      <header
        className="flex items-center justify-between shrink-0 px-10"
        style={{ height: "clamp(60px, 7vh, 88px)", backgroundColor: theme.navBg, borderBottom: `1px solid ${theme.navBorder}` }}
      >
        <div>
          <h1 className="font-black tracking-tight leading-none" style={{ fontSize: "clamp(1.1rem, 1.8vw, 1.9rem)", color: theme.navTitle }}>
            {businessName}
          </h1>
          <p className="uppercase tracking-widest font-semibold mt-1" style={{ fontSize: "clamp(0.5rem, 0.8vw, 0.75rem)", color: theme.navSub }}>
            {businessType} Queue
          </p>
        </div>
        <div className="flex items-center gap-8">
          <DisplayClock timeColor={theme.navTitle} dateColor={theme.navSub} />
          <button
            onClick={toggleFullscreen}
            className="font-semibold uppercase tracking-widest transition-opacity hover:opacity-70"
            style={{ fontSize: "clamp(0.5rem, 0.75vw, 0.7rem)", color: theme.navBtn }}
          >
            {isFullscreen ? "Exit" : "Fullscreen"}
          </button>
        </div>
      </header>

      {/* MAIN */}
      {columns.length > 0 ? (
        <div className="flex flex-1 overflow-hidden">
          <div className="relative min-w-0 overflow-hidden" style={{ flex: 62 }}>
            <QueueColumnsTable columns={columns} entries={entries} theme={theme} />
            {callingOverlay}
          </div>
          {hasAds && (
            <div className="min-w-0 overflow-hidden" style={{ flex: 38, borderLeft: `1px solid ${theme.sectionBorder}` }}>
              <AdPanel ads={ads} />
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* LEFT — 40% */}
          <div className="flex flex-col overflow-hidden" style={{ width: "40%", borderRight: `1px solid ${theme.sectionBorder}` }}>
            {/* NOW SERVING */}
            <div
              className="relative flex flex-col items-center justify-center overflow-hidden"
              style={{ flex: 3, backgroundColor: theme.servingBg, borderBottom: `1px solid ${theme.servingBorder}` }}
            >
              <div className="flex flex-col items-center gap-1">
                <p dir="rtl" className="font-medium" style={{ fontSize: "clamp(0.7rem, 1.1vw, 1rem)", color: theme.servingLabel }}>
                  يتم الخدمة الآن
                </p>
                <p className="font-black uppercase tracking-[0.5em]" style={{ fontSize: "clamp(0.55rem, 0.9vw, 0.8rem)", color: theme.servingLabel }}>
                  Now Serving
                </p>
              </div>
              <div ref={servingWrapRef} className="w-full px-6 flex justify-center overflow-hidden mt-4">
                <div style={{ transform: `scale(${servingScale})`, transformOrigin: "center" }}>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={currentServingNumber}
                      ref={servingTextRef}
                      variants={flipNumber}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      dir="ltr"
                      className="font-black tabular-nums"
                      style={{ fontSize: "clamp(6rem, 16vw, 16rem)", lineHeight: 0.9, whiteSpace: "nowrap", color: theme.servingNumber }}
                    >
                      {currentServingNumber || "—"}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>
              <div className="flex flex-col items-center">
                {currentEntry ? (
                  <motion.p
                    key={currentEntry.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-5 font-mono font-semibold"
                    style={{ fontSize: "clamp(0.9rem, 1.8vw, 1.6rem)", color: theme.servingBill }}
                  >
                    Bill {currentEntry.billNumber}
                  </motion.p>
                ) : (
                  <p className="mt-5" style={{ fontSize: "clamp(0.8rem, 1.3vw, 1.1rem)", color: theme.servingEmpty }}>
                    Waiting for next customer
                  </p>
                )}
              </div>

              {callingOverlay}
            </div>

            {/* NEXT IN LINE + RECENTLY SERVED */}
            <div className="flex overflow-hidden" style={{ flex: 2 }}>
              <div
                className="flex flex-1 flex-col overflow-hidden px-4 py-3"
                style={{ backgroundColor: theme.nextBg, borderRight: `1px solid ${theme.sectionBorder}` }}
              >
                <p className="shrink-0 font-black uppercase tracking-[0.4em] mb-2" style={{ fontSize: "clamp(0.5rem, 0.8vw, 0.7rem)", color: theme.sectionLabel }}>
                  Next in Line
                </p>
                <div className="flex-1 overflow-hidden flex flex-col gap-1.5">
                  <AnimatePresence>
                    {nextWaiting.map((entry, i) => (
                      <motion.div
                        key={entry.id}
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        transition={{ delay: i * 0.04 }}
                        className="flex flex-1 items-center gap-3 rounded-lg px-4"
                        style={{ backgroundColor: theme.rowBg, border: `1px solid ${theme.rowBorder}` }}
                      >
                        <p dir="ltr" className="font-black tabular-nums shrink-0" style={{ fontSize: "clamp(1.1rem, 2.2vw, 2rem)", width: "clamp(2rem, 3vw, 3rem)", color: theme.rowNum }}>
                          {entry.queueNumber}
                        </p>
                        <p className="font-mono font-semibold truncate" style={{ fontSize: "clamp(0.65rem, 1.1vw, 1rem)", color: theme.rowBill }}>
                          Bill {entry.billNumber}
                        </p>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {nextWaiting.length === 0 && (
                    <p className="text-center py-6" style={{ fontSize: "clamp(0.7rem, 1vw, 0.9rem)", color: theme.emptyText }}>
                      Queue is empty
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-1 flex-col overflow-hidden px-4 py-3" style={{ backgroundColor: theme.recentBg }}>
                <p className="shrink-0 font-black uppercase tracking-[0.4em] mb-2" style={{ fontSize: "clamp(0.5rem, 0.8vw, 0.7rem)", color: theme.sectionLabel }}>
                  Recently Served
                </p>
                <div className="flex-1 overflow-hidden flex flex-col gap-1.5">
                  <AnimatePresence>
                    {recentCompleted.map((entry, i) => (
                      <motion.div
                        key={entry.id}
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        transition={{ delay: i * 0.04 }}
                        className="flex flex-1 items-center gap-3 rounded-lg px-4"
                        style={{ backgroundColor: theme.rowBg, border: `1px solid ${theme.rowBorder}` }}
                      >
                        <p dir="ltr" className="font-black tabular-nums shrink-0" style={{ fontSize: "clamp(1.1rem, 2.2vw, 2rem)", width: "clamp(2rem, 3vw, 3rem)", color: theme.rowNumDone }}>
                          {entry.queueNumber}
                        </p>
                        <p className="font-mono font-medium truncate" style={{ fontSize: "clamp(0.65rem, 1.1vw, 1rem)", color: theme.rowBillDone }}>
                          {entry.billNumber}
                        </p>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {recentCompleted.length === 0 && (
                    <p className="text-center py-6" style={{ fontSize: "clamp(0.7rem, 1vw, 0.9rem)", color: theme.emptyText }}>
                      No recent entries
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT — 60% AD PANEL */}
          <div className="overflow-hidden" style={{ flex: 1 }}>
            <AdPanel ads={ads} />
          </div>
        </div>
      )}

      {/* FOOTER TICKER */}
      <AdTicker
        bg={theme.tickerBg}
        border={theme.tickerBorder}
        chipBg={theme.tickerChipBg}
        chipText={theme.tickerChipText}
        textColor={theme.tickerText}
        customText={tickerText}
        tickers={tickers}
      />
    </div>
  )
}
