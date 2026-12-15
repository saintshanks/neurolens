import { lazy, Suspense, useEffect, useState } from 'react'
import { api, type EegModelCard, type ModelCard } from './lib/api'
import { Nav, type View } from './components/Nav'
import { Footer } from './components/Footer'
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
        <p className="label-mono animate-pulse text-[10px] text-dim motion-reduce:animate-none">
          Loading lab
        </p>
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
    const timer = window.setTimeout(() => {
      scrollToMethod()
      setPendingMethod(false)
    }, 80)
    return () => window.clearTimeout(timer)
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
    <div className="flex min-h-[100dvh] flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-[3px] bg-signal px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <Nav view={view} online={online} onNavigate={navigate} onMethod={handleMethod} />

      <div id="main" className="flex-1">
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
      </div>

      <Footer onNavigate={navigate} onMethod={handleMethod} />
    </div>
  )
}

export default App
