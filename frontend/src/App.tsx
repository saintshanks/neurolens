import { lazy, Suspense, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { api, type EegModelCard, type ModelCard } from './lib/api'
import { Nav, type View } from './components/Nav'
import { Footer } from './components/Footer'
import { Ambient } from './components/Ambient'
import { ScrollProgress } from './components/ScrollProgress'
import { Home } from './views/Home'

const SpiralLab = lazy(() =>
  import('./views/SpiralLab').then((module) => ({ default: module.SpiralLab })),
)
const EegLab = lazy(() =>
  import('./views/EegLab').then((module) => ({ default: module.EegLab })),
)

function LabLoading() {
  return (
    <main className="mx-auto max-w-[1320px] px-5 md:px-8" aria-busy="true">
      <div className="pt-10">
        <div className="h-3 w-28 animate-pulse rounded-full bg-line motion-reduce:animate-none" />
        <div className="mt-6 h-10 w-72 animate-pulse rounded-md bg-line/70 motion-reduce:animate-none" />
        <div className="mt-4 h-3 w-96 max-w-full animate-pulse rounded-full bg-line/60 motion-reduce:animate-none" />
        <div className="mt-10 grid gap-4 lg:grid-cols-12">
          <div className="h-[420px] animate-pulse rounded-[14px] border border-line bg-panel/60 motion-reduce:animate-none lg:col-span-7" />
          <div className="h-[420px] animate-pulse rounded-[14px] border border-line bg-panel/40 motion-reduce:animate-none lg:col-span-5" />
        </div>
      </div>
    </main>
  )
}

function parseHash(): View {
  const raw = window.location.hash.replace(/^#\/?/, '')
  if (raw === 'spiral' || raw === 'eeg') return raw
  return 'home'
}

function scrollToMethod() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById('method')?.scrollIntoView({
    behavior: reduce ? 'auto' : 'smooth',
    block: 'start',
  })
}

function App() {
  const [view, setView] = useState<View>(() => parseHash())
  const [online, setOnline] = useState<boolean | null>(null)
  const [card, setCard] = useState<ModelCard | null>(null)
  const [eegCard, setEegCard] = useState<EegModelCard | null>(null)
  const [pendingMethod, setPendingMethod] = useState(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    const onHash = () => {
      setView(parseHash())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    let cancelled = false

    const check = () => {
      api
        .health()
        .then((health) => {
          if (!cancelled) setOnline(health.status === 'ok')
        })
        .catch(() => {
          if (!cancelled) setOnline(false)
        })
    }

    check()
    const interval = window.setInterval(check, 30000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .modelCard()
      .then((modelCard) => {
        if (!cancelled) setCard(modelCard)
      })
      .catch(() => {
        // The interface degrades to "--" markers when the API is offline.
      })
    api
      .eegModelCard()
      .then((modelCard) => {
        if (!cancelled) setEegCard(modelCard)
      })
      .catch(() => {
        // The EEG lab still runs with fallback copy when its card is unavailable.
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!pendingMethod || view !== 'home') return
    let cancelled = false
    let attempts = 0
    let timer = 0
    const tryScroll = () => {
      if (cancelled) return
      if (document.getElementById('method')) {
        scrollToMethod()
        setPendingMethod(false)
        return
      }
      attempts += 1
      if (attempts > 50) {
        setPendingMethod(false)
        return
      }
      timer = window.setTimeout(tryScroll, 50)
    }
    timer = window.setTimeout(tryScroll, 80)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [pendingMethod, view])

  const navigate = (next: View) => {
    if (next === view) {
      window.scrollTo({ top: 0 })
      return
    }
    window.location.hash = next === 'home' ? '#/' : `#/${next}`
  }

  const handleMethod = () => {
    if (view === 'home') {
      scrollToMethod()
      return
    }
    setPendingMethod(true)
    navigate('home')
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col">
      <Ambient />
      <ScrollProgress />

      <a
        href="#main"
        className="sr-only z-50 rounded-[4px] bg-signal px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="relative z-10 flex min-h-[100dvh] flex-col">
        <Nav view={view} online={online} onNavigate={navigate} onMethod={handleMethod} />

        <div id="main" className="flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === 'home' ? (
                <Home
                  card={card}
                  eegCard={eegCard}
                  online={online}
                  onNavigate={navigate}
                  onMethod={handleMethod}
                />
              ) : null}
              {view === 'spiral' ? (
                <Suspense fallback={<LabLoading />}>
                  <SpiralLab card={card} onNavigate={navigate} />
                </Suspense>
              ) : null}
              {view === 'eeg' ? (
                <Suspense fallback={<LabLoading />}>
                  <EegLab card={eegCard} onNavigate={navigate} />
                </Suspense>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <Footer onNavigate={navigate} onMethod={handleMethod} />
      </div>
    </div>
  )
}

export default App
