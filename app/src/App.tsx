import { useEffect, useMemo, useRef, useState } from 'react'
import { missMemoryFromRound, recommendShot } from './caddie/engine'
import { maybeLlmAdvice } from './caddie/llm'
import { isTilted } from './caddie/tilt'
import { CourseMapper } from './components/CourseMapper'
import { TalkBar, type TalkState } from './components/TalkBar'
import { loadCourse } from './course/CourseProvider'
import { newMillsCourseProvider } from './course/NewMillsCourseProvider'
import type { CourseData, LatLng, TeeColor } from './course/types'
import { bearingDegrees, yardsBetween } from './geo/distance'
import { greenYardages } from './geo/greenYardages'
import { hazardsAlongShot } from './geo/hazards'
import { useGeolocation } from './hooks/useGeolocation'
import { detectClubTruth } from './memory/clubTruth'
import { holeMemoryLine, memoryFromRound, upsertHistory, type MemoryRound } from './memory/history'
import { emptyRound, upsertGroupScore, type RoundState } from './round/scoring'
import { BagScreen } from './screens/BagScreen'
import { CaddieScreen } from './screens/CaddieScreen'
import { ScorecardScreen } from './screens/ScorecardScreen'
import { SettingsSheet } from './screens/SettingsSheet'
import {
  applySampleHistory,
  loadBag,
  loadDismissedClubTruth,
  loadHistory,
  loadRound,
  loadSettings,
  saveBag,
  saveDismissedClubTruth,
  saveHistory,
  saveRound,
  saveSettings,
  type Settings,
} from './storage'
import type { Bag } from './bag/defaults'
import { fourballConfirm, parseVoiceIntent } from './voice/intentParser'
import { createRecognizer, speak, speechRecognitionAvailable, stopSpeaking } from './voice/speech'
import { fetchLiveWind } from './wind/openMeteo'
import { playsLike, type WindObservation } from './wind/playsLike'

type Tab = 'caddie' | 'bag' | 'card' | 'setup'

function mapperRequested(): boolean {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  const params = new URLSearchParams(window.location.search)
  return hash === 'mapper' || params.get('mapper') === '1'
}

const FAR_YARDS = 3500
const UNDO_MS = 10_000

interface UndoState {
  round: RoundState
  heard: string
}

export default function App() {
  const [course, setCourse] = useState<CourseData | null>(null)
  const [tab, setTab] = useState<Tab>('caddie')
  const [mapperOpen, setMapperOpen] = useState(() => mapperRequested())
  const [holeNumber, setHoleNumber] = useState(1)
  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const [bag, setBag] = useState<Bag>(() => loadBag())
  const [round, setRound] = useState<RoundState>(() => loadRound(loadSettings().tee))
  const [history, setHistory] = useState<MemoryRound[]>(() =>
    applySampleHistory(loadSettings().sampleHistory, loadHistory()),
  )
  const [dismissedTruth, setDismissedTruth] = useState<string[]>(() => loadDismissedClubTruth())
  const [demoPlayer, setDemoPlayer] = useState<LatLng | null>(null)
  const [wind, setWind] = useState<WindObservation>({ speedMph: 0, fromDeg: 0, source: 'fallback' })
  const [talkState, setTalkState] = useState<TalkState>('idle')
  const [heard, setHeard] = useState('')
  const [showHeard, setShowHeard] = useState(false)
  const [answer, setAnswer] = useState('')
  const [club, setClub] = useState('Driver')
  const [adviceTarget, setAdviceTarget] = useState('middle of the green')
  const [typed, setTyped] = useState('')
  const [undo, setUndo] = useState<UndoState | null>(null)
  const [lie, setLie] = useState<'fairway' | 'rough' | 'bunker' | 'trees' | 'green' | 'tee' | 'unknown'>('unknown')
  const gps = useGeolocation(!settings.demoMode)
  const recognizerRef = useRef<SpeechRecognition | null>(null)
  const heardRef = useRef('')
  const holdingRef = useRef(false)
  const handledRef = useRef(false)
  const askedRef = useRef(false)
  const undoTimerRef = useRef<number | null>(null)
  const roundRef = useRef(round)
  roundRef.current = round

  useEffect(() => {
    void loadCourse(newMillsCourseProvider).then(setCourse)
  }, [])

  useEffect(() => {
    const sync = () => setMapperOpen(mapperRequested())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  useEffect(() => {
    saveBag(bag)
  }, [bag])

  useEffect(() => {
    saveRound(round)
  }, [round])

  useEffect(() => {
    saveHistory(history)
  }, [history])

  useEffect(() => {
    saveDismissedClubTruth(dismissedTruth)
  }, [dismissedTruth])

  useEffect(() => {
    setHistory((prev) => applySampleHistory(settings.sampleHistory, prev))
  }, [settings.sampleHistory])

  useEffect(() => {
    const root = document.documentElement
    root.removeAttribute('data-mode')
    root.removeAttribute('data-theme')
    if (settings.display === 'outdoor') root.setAttribute('data-mode', 'outdoor')
    if (settings.display === 'dark') root.setAttribute('data-theme', 'dark')
    const theme = document.querySelector('meta[name="theme-color"]')
    if (theme) {
      theme.setAttribute(
        'content',
        tab === 'caddie'
          ? '#141815'
          : settings.display === 'dark'
            ? '#121513'
            : settings.display === 'outdoor'
              ? '#FFFFFF'
              : '#F5F3EE',
      )
    }
  }, [settings.display, tab])

  useEffect(() => {
    if (!course) return
    let cancelled = false
    const pull = () => {
      void fetchLiveWind(course.clubhouse).then((live) => {
        if (!cancelled && wind.source !== 'manual') setWind(live)
      })
    }
    pull()
    const id = window.setInterval(pull, 15 * 60 * 1000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [course, wind.source])

  const hole = course?.holes[holeNumber - 1]
  const gpsFar = Boolean(
    course && gps.position && yardsBetween(gps.position, course.clubhouse) > FAR_YARDS,
  )

  useEffect(() => {
    if (!course || !hole) return
    if (settings.demoMode && !demoPlayer) setDemoPlayer(hole.tee.position)
  }, [course, hole, settings.demoMode, demoPlayer])

  useEffect(() => {
    if (!settings.demoMode && (gps.error || gpsFar)) {
      setSettings((prev) => ({ ...prev, demoMode: true }))
    }
  }, [settings.demoMode, gps.error, gpsFar])

  const player = useMemo(() => {
    if (!hole) return { lat: 53.3753, lng: -2.0093 }
    if (settings.demoMode) return demoPlayer ?? hole.tee.position
    return gps.position ?? hole.tee.position
  }, [settings.demoMode, demoPlayer, gps.position, hole])

  const yardages = useMemo(() => (hole ? greenYardages(player, hole.green) : null), [player, hole])
  const shotBearing = useMemo(
    () => (hole ? bearingDegrees(player, hole.green.center) : 0),
    [player, hole],
  )
  const like = useMemo(
    () => (yardages ? playsLike(yardages.middle, shotBearing, wind) : null),
    [yardages, shotBearing, wind],
  )
  const hazards = useMemo(
    () => (course && hole ? hazardsAlongShot(course, hole, player) : null),
    [course, hole, player],
  )
  const memory = useMemo(() => missMemoryFromRound(round.holes), [round.holes])
  const driverMiss = bag.clubs.find((club) => club.id === 'driver')?.miss ?? 'straight'
  const tilt = Boolean(course && isTilted(round, course, holeNumber))
  const memoryLine = holeMemoryLine(history, holeNumber)
  const truth = detectClubTruth(history, bag, dismissedTruth)

  useEffect(() => {
    if (!hole || !yardages || !like || !hazards || askedRef.current) return
    const advice = recommendShot({
      holeNumber: hole.number,
      par: hole.par,
      remainingYards: yardages.middle,
      playsLikeYards: like.playsLikeYards,
      lie: yardages.onGreen ? 'green' : lie,
      onGreen: yardages.onGreen,
      clubs: bag.clubs,
      typicalMiss: driverMiss,
      missMemory: memory,
      bunker: hazards.bunker,
      water: hazards.water,
      playSafe: false,
      uphill: false,
      downhill: false,
      tilt,
    })
    const weakGps = !settings.demoMode && gps.accuracyM != null && gps.accuracyM > 25
    setClub(advice.club)
    setAdviceTarget(advice.target)
    setAnswer(weakGps ? `${advice.spoken} GPS is weak here, so check your watch.` : advice.spoken)
  }, [
    hole,
    yardages,
    like,
    hazards,
    bag.clubs,
    driverMiss,
    memory,
    lie,
    tilt,
    settings.demoMode,
    gps.accuracyM,
  ])

  useEffect(() => {
    return () => {
      if (undoTimerRef.current != null) window.clearTimeout(undoTimerRef.current)
      recognizerRef.current?.abort()
      stopSpeaking()
    }
  }, [])

  if (mapperOpen) {
    return (
      <div className="app mapper-mode">
        <CourseMapper
          onClose={() => {
            const url = new URL(window.location.href)
            url.searchParams.delete('mapper')
            url.hash = ''
            window.history.replaceState(null, '', `${url.pathname}${url.search}`)
            setMapperOpen(false)
            setTab('setup')
          }}
        />
      </div>
    )
  }

  if (!course || !hole || !yardages || !like || !hazards) {
    return <div className="boot">Loading New Mills…</div>
  }

  const loaded = course
  const activeHole = hole
  const activeYardages = yardages
  const activeHazards = hazards

  function changeHole(next: number) {
    askedRef.current = false
    setLie('unknown')
    setHeard('')
    setShowHeard(false)
    setHoleNumber(next)
    if (settings.demoMode) setDemoPlayer(loaded.holes[next - 1].tee.position)
  }

  function changeTee(tee: TeeColor) {
    setSettings((prev) => ({ ...prev, tee }))
    setRound((prev) => ({ ...prev, tee }))
  }

  function armUndo(previous: RoundState, transcript: string) {
    setUndo({ round: previous, heard: transcript })
    if (undoTimerRef.current != null) window.clearTimeout(undoTimerRef.current)
    undoTimerRef.current = window.setTimeout(() => {
      setUndo(null)
      setShowHeard(false)
      undoTimerRef.current = null
    }, UNDO_MS)
  }

  function applyUndo() {
    if (!undo) return
    setRound(undo.round)
    setUndo(null)
    askedRef.current = false
    setHeard('')
    setShowHeard(false)
    if (undoTimerRef.current != null) {
      window.clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
  }

  function finishSpeaking() {
    setTalkState('idle')
  }

  function replyWith(text: string) {
    askedRef.current = true
    setAnswer(text)
    if (settings.muted) {
      setTalkState('idle')
      return
    }
    setTalkState('speaking')
    speak(text, false, finishSpeaking)
  }

  function finishRound() {
    const finished: RoundState = {
      ...roundRef.current,
      finishedAt: roundRef.current.finishedAt ?? new Date().toISOString(),
    }
    setRound(finished)
    setHistory((prev) => upsertHistory(prev, memoryFromRound(finished)))
  }

  async function handleUtterance(text: string) {
    const trimmed = text.trim()
    if (!trimmed) {
      setTalkState('error')
      return
    }
    heardRef.current = trimmed
    setHeard(trimmed)
    setShowHeard(true)
    setTalkState('thinking')
    const intent = parseVoiceIntent(trimmed, activeHole.par)
    if (intent.kind === 'fourball') {
      const previous = roundRef.current
      let next = previous
      for (const item of intent.scores) {
        next = upsertGroupScore(next, item.name, holeNumber, {
          gross: item.pickup ? null : (item.score ?? null),
          pickup: item.pickup,
        })
      }
      setRound(next)
      armUndo(previous, trimmed)
      replyWith(fourballConfirm(holeNumber, intent.scores))
      return
    }

    if (intent.kind === 'posthole') {
      const previous = roundRef.current
      setRound({
        ...previous,
        holes: previous.holes.map((item) =>
          item.hole === holeNumber
            ? {
                ...item,
                pickup: intent.pickup ? true : intent.score != null ? false : item.pickup,
                gross: intent.pickup ? null : (intent.score ?? item.gross),
                putts: intent.putts ?? item.putts,
                fairway: intent.fairway ?? item.fairway,
                gir: intent.gir ?? item.gir,
                missSide: intent.missSide ?? item.missSide,
                club: intent.club ?? item.club,
                outcome: intent.outcome ?? item.outcome,
                approachYds:
                  intent.club && intent.outcome && activeYardages.middle <= 220
                    ? activeYardages.middle
                    : item.approachYds,
              }
            : item,
        ),
      })
      armUndo(previous, trimmed)
      if (intent.pickup) {
        replyWith('Logged pickup. 0 Stableford.')
        return
      }
      const bits = [
        intent.score != null ? `Logged ${intent.score}` : 'Logged the hole',
        intent.putts != null ? `${intent.putts} putts` : null,
        intent.fairway ? `fairway ${intent.fairway}` : null,
        intent.missSide ? `missed ${intent.missSide}` : null,
        intent.club ? intent.club : null,
        intent.outcome ?? null,
      ].filter(Boolean)
      replyWith(`${bits.join(', ')}.`)
      return
    }

    if (intent.kind === 'unknown') {
      replyWith('Say the club question, or log the hole with a score and putts.')
      return
    }

    const nextLie = intent.lie !== 'unknown' ? intent.lie : lie
    if (intent.lie !== 'unknown') setLie(intent.lie)
    const remaining = intent.distanceYds ?? activeYardages.middle
    const adjusted = playsLike(remaining, shotBearing, wind, {
      uphill: intent.uphill,
      downhill: intent.downhill,
    })
    const input = {
      holeNumber: activeHole.number,
      par: activeHole.par,
      remainingYards: remaining,
      playsLikeYards: adjusted.playsLikeYards,
      lie: activeYardages.onGreen ? 'green' : nextLie,
      onGreen: activeYardages.onGreen,
      clubs: bag.clubs,
      typicalMiss: driverMiss,
      missMemory: memory,
      bunker: activeHazards.bunker,
      water: activeHazards.water,
      playSafe: intent.playSafe,
      uphill: intent.uphill,
      downhill: intent.downhill,
      tilt,
    }
    const local = recommendShot(input)
    const advice = await maybeLlmAdvice(settings.apiKey, input, local)
    setClub(local.club)
    setAdviceTarget(local.target)
    replyWith(advice.spoken)
  }

  function startListen() {
    if (talkState === 'speaking') {
      stopSpeaking()
      setTalkState('idle')
      return
    }
    if (!speechRecognitionAvailable()) {
      setTalkState('error')
      setAnswer('Speech recognition is not in this browser. Type the call instead.')
      return
    }
    const recognition = createRecognizer()
    if (!recognition) {
      setTalkState('error')
      return
    }
    holdingRef.current = true
    handledRef.current = false
    heardRef.current = ''
    setHeard('')
    setShowHeard(false)
    recognizerRef.current = recognition
    setTalkState('listening')
    recognition.onresult = (event) => {
      let transcript = ''
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i]?.[0]?.transcript ?? ''
      }
      heardRef.current = transcript
      setHeard(transcript)
      const last = event.results[event.results.length - 1]
      if (last?.isFinal && transcript.trim()) {
        handledRef.current = true
        void handleUtterance(transcript)
      }
    }
    recognition.onerror = () => {
      holdingRef.current = false
      if (!handledRef.current) setTalkState('error')
    }
    recognition.onend = () => {
      holdingRef.current = false
      if (handledRef.current) return
      if (heardRef.current.trim()) {
        handledRef.current = true
        void handleUtterance(heardRef.current)
        return
      }
      setTalkState((prev) => (prev === 'listening' ? 'error' : prev))
    }
    try {
      recognition.start()
    } catch {
      setTalkState('error')
    }
  }

  function stopListen() {
    if (!holdingRef.current) return
    holdingRef.current = false
    recognizerRef.current?.stop()
  }

  function submitTyped() {
    const text = typed.trim()
    if (!text) return
    setTyped('')
    void handleUtterance(text)
  }

  return (
    <div className={`app${tab === 'caddie' ? ' caddie-mode' : ''}`}>
      <main>
        {tab === 'caddie' && (
          <CaddieScreen
            course={course}
            holeNumber={holeNumber}
            player={player}
            wind={wind}
            club={club}
            adviceTarget={adviceTarget}
            answer={answer}
            heard={undo?.heard ?? heard}
            showHeard={showHeard}
            memoryLine={memoryLine}
            canUndo={Boolean(undo)}
            demoMode={settings.demoMode}
            gpsLive={Boolean(gps.position) && !gps.error}
            talkState={talkState}
            typed={typed}
            holeScore={round.holes[holeNumber - 1]}
            onHole={changeHole}
            onUndo={applyUndo}
            onTyped={setTyped}
            onSubmitTyped={submitTyped}
            onStartListen={startListen}
            onStopListen={stopListen}
            onStopSpeaking={() => {
              stopSpeaking()
              setTalkState('idle')
            }}
            onLogScore={(patch) => {
              setRound((prev) => ({
                ...prev,
                holes: prev.holes.map((item) => (item.hole === holeNumber ? { ...item, ...patch } : item)),
              }))
            }}
          />
        )}
        {tab === 'bag' && (
          <BagScreen
            bag={bag}
            truth={truth}
            onChange={setBag}
            onUpdateTruth={() => {
              if (!truth) return
              setBag((prev) => ({
                ...prev,
                clubs: prev.clubs.map((club) =>
                  club.name === truth.clubName ? { ...club, carryYds: truth.suggestedCarry } : club,
                ),
              }))
              setDismissedTruth((prev) => [...prev, truth.clubName])
            }}
            onDismissTruth={() => {
              if (!truth) return
              setDismissedTruth((prev) => [...prev, truth.clubName])
            }}
          />
        )}
        {tab === 'setup' && (
          <SettingsSheet
            embedded
            course={course}
            holeNumber={holeNumber}
            settings={settings}
            wind={wind}
            onChange={setSettings}
            onTee={changeTee}
            onDemoMode={(on) => {
              setSettings((prev) => ({ ...prev, demoMode: on }))
              if (on) setDemoPlayer(hole.tee.position)
            }}
            onPlayer={setDemoPlayer}
            onWindManual={setWind}
            onClose={() => setTab('caddie')}
            onOpenMapper={() => {
              window.location.hash = 'mapper'
              setMapperOpen(true)
            }}
          />
        )}
        {tab === 'card' && (
          <ScorecardScreen
            course={course}
            round={round}
            handicap={bag.handicap}
            currentHole={holeNumber}
            heard={undo?.heard ?? heard}
            canUndo={Boolean(undo)}
            truth={truth}
            onUndo={applyUndo}
            onChange={setRound}
            onFinish={finishRound}
            onReset={() => {
              setRound(emptyRound(settings.tee))
              setUndo(null)
            }}
          />
        )}
      </main>

      {tab !== 'caddie' && (
        <div className="dock">
          <TalkBar
            state={talkState}
            heard={heard}
            typed={typed}
            onTyped={setTyped}
            onSubmitTyped={submitTyped}
            onStartListen={startListen}
            onStopListen={stopListen}
            onStopSpeaking={() => {
              stopSpeaking()
              setTalkState('idle')
            }}
          />
        </div>
      )}

      <nav className="lg-tabbar" aria-label="Main">
        <button type="button" className={tab === 'caddie' ? 'on' : ''} onClick={() => setTab('caddie')}>
          <TabIcon name="caddie" />
          Caddie
        </button>
        <button type="button" className={tab === 'bag' ? 'on' : ''} onClick={() => setTab('bag')}>
          <TabIcon name="bag" />
          Bag
        </button>
        <button type="button" className={tab === 'card' ? 'on' : ''} onClick={() => setTab('card')}>
          <TabIcon name="card" />
          Card
        </button>
        <button type="button" className={tab === 'setup' ? 'on' : ''} onClick={() => setTab('setup')}>
          <TabIcon name="setup" />
          Setup
        </button>
      </nav>
    </div>
  )
}

function TabIcon({ name }: { name: Tab }) {
  switch (name) {
    case 'caddie':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        </svg>
      )
    case 'bag':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M8 8V6.5A4 4 0 0 1 16 6.5V8" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <rect x="5" y="8" width="14" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      )
    case 'card':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M8 9h8M8 13h8M8 17h5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      )
    case 'setup':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="9" cy="7" r="1.6" fill="currentColor" />
          <circle cx="15" cy="12" r="1.6" fill="currentColor" />
          <circle cx="11" cy="17" r="1.6" fill="currentColor" />
        </svg>
      )
    default: {
      const exhaustive: never = name
      return exhaustive
    }
  }
}
