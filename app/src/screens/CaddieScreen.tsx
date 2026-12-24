import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { SatelliteHole } from '../components/SatelliteHole'
import { TalkBar, type TalkState } from '../components/TalkBar'
import type { CourseData, LatLng } from '../course/types'
import { bearingDegrees } from '../geo/distance'
import { greenYardages } from '../geo/greenYardages'
import { hazardsAlongShot } from '../geo/hazards'
import type { HoleFraming } from '../geo/holeView'
import type { FairwayResult, HoleScore } from '../round/scoring'
import { playsLike, windArrowRotation, type WindObservation } from '../wind/playsLike'

interface CaddieScreenProps {
  course: CourseData
  holeNumber: number
  player: LatLng
  wind: WindObservation
  club: string
  adviceTarget: string
  answer: string
  heard: string
  showHeard: boolean
  memoryLine: string | null
  canUndo: boolean
  demoMode: boolean
  gpsLive: boolean
  talkState: TalkState
  typed: string
  holeScore: HoleScore
  onHole: (hole: number) => void
  onUndo: () => void
  onTyped: (value: string) => void
  onSubmitTyped: () => void
  onStartListen: () => void
  onStopListen: () => void
  onStopSpeaking: () => void
  onLogScore: (patch: Partial<HoleScore>) => void
}

function conciseMemory(line: string | null): string | null {
  if (!line) return null
  const match = line.match(/(\d+) of last (\d+) rounds missed ([^.]+?)(?: here)?\./)
  if (!match) return line.replace(/^History:\s*/, '')
  return `${match[1]} of last ${match[2]} missed ${match[3]}`
}

function shortAim(target: string): string {
  const head = target.split(/[,—]/)[0]?.trim() || target
  return head.toLowerCase().startsWith('aim ') ? head : `Aim ${head}`
}

function WindArrow({ fromDeg, mapBearing }: { fromDeg: number; mapBearing: number }) {
  const rotation = windArrowRotation(fromDeg) - mapBearing
  return (
    <svg
      className="wind-arrow"
      viewBox="0 0 24 24"
      width="14"
      height="14"
      aria-hidden="true"
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      <path d="M12 3.5 18 19.5 12 16.2 6 19.5 Z" fill="currentColor" />
    </svg>
  )
}

function LocateIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 3.5v3.2M12 17.3v3.2M3.5 12h3.2M17.3 12h3.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function OverviewIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function MeasureIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="9" y="3.5" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 17v3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function ScoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 9h8M8 13h5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

const FAIRWAYS: FairwayResult[] = ['hit', 'left', 'right']

export function CaddieScreen({
  course,
  holeNumber,
  player,
  wind,
  club,
  adviceTarget,
  answer,
  heard,
  showHeard,
  memoryLine,
  canUndo,
  demoMode,
  gpsLive,
  talkState,
  typed,
  holeScore,
  onHole,
  onUndo,
  onTyped,
  onSubmitTyped,
  onStartListen,
  onStopListen,
  onStopSpeaking,
  onLogScore,
}: CaddieScreenProps) {
  const hole = course.holes[holeNumber - 1]
  const [target, setTarget] = useState<LatLng | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [framing, setFraming] = useState<HoleFraming>('hole')
  const [measureEnabled, setMeasureEnabled] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const dragStartY = useRef<number | null>(null)
  const yardages = useMemo(() => greenYardages(player, hole.green), [player, hole.green])
  const shotBearing = useMemo(() => bearingDegrees(player, hole.green.center), [player, hole.green.center])
  const like = useMemo(() => playsLike(yardages.middle, shotBearing, wind), [yardages.middle, shotBearing, wind])
  const hazards = useMemo(() => hazardsAlongShot(course, hole, player), [course, hole, player])
  const memory = conciseMemory(memoryLine)
  const logged = answer.startsWith('Logged')
  const windNote =
    wind.source === 'fallback'
      ? 'Wind unavailable'
      : like.deltaYards === 0
        ? 'Wind calm'
        : `Wind ${like.deltaYards > 0 ? 'hurting' : 'helping'} ${Math.abs(like.deltaYards)} yds`
  const subtitle = logged ? answer : [windNote, memory ?? shortAim(adviceTarget)].filter(Boolean).join(' · ')

  function changeHole(next: number) {
    setTarget(null)
    setPickerOpen(false)
    setFraming('hole')
    setMeasureEnabled(false)
    onHole(next)
  }

  function toggleMeasure() {
    setMeasureEnabled((on) => {
      if (on) setTarget(null)
      return !on
    })
  }

  function handleSheetPointerDown(event: PointerEvent<HTMLButtonElement>) {
    dragStartY.current = event.clientY
  }

  function handleSheetPointerUp(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStartY.current
    dragStartY.current = null
    if (start == null) {
      setSheetOpen((open) => !open)
      return
    }
    const delta = event.clientY - start
    if (delta < -24) setSheetOpen(true)
    else if (delta > 24) {
      setSheetOpen(false)
      setLogOpen(false)
    } else {
      setSheetOpen((open) => !open)
    }
  }

  function askCaddie() {
    setSheetOpen(true)
    setLogOpen(false)
    if (talkState === 'listening') {
      onStopListen()
      return
    }
    if (talkState === 'speaking') {
      onStopSpeaking()
      return
    }
    onStartListen()
  }

  function openLog() {
    setSheetOpen(true)
    setLogOpen(true)
  }

  function bumpScore(delta: number) {
    const next = Math.max(1, Math.min(15, (holeScore.gross ?? hole.par) + delta))
    onLogScore({ gross: next, pickup: false })
  }

  return (
    <section className="caddie sat-caddie">
      <SatelliteHole
        key={hole.number}
        course={course}
        hole={hole}
        player={player}
        target={target}
        bunker={hazards.bunker}
        water={hazards.water}
        framing={framing}
        measureEnabled={measureEnabled}
        onTarget={setTarget}
      />

      <div className="lg-capsule">
        <button
          type="button"
          className="lg-hole-switch"
          onClick={() => setPickerOpen((open) => !open)}
          aria-expanded={pickerOpen}
          aria-label={`Hole ${hole.number}, Par ${hole.par}`}
        >
          <span className="lg-hole-badge">{hole.number}</span>
          <span className="lg-hole-label">
            Hole {hole.number} · Par {hole.par}
            <span aria-hidden="true"> ⌄</span>
          </span>
        </button>
        <div className="lg-capsule-meta">
          <span className="lg-sub-badge lg-wind">
            {wind.source === 'fallback' ? (
              'Wind —'
            ) : (
              <>
                <WindArrow fromDeg={wind.fromDeg} mapBearing={shotBearing} />
                <span>{Math.round(wind.speedMph)} mph</span>
              </>
            )}
          </span>
          <span className="lg-sub-badge lg-plays">
            {gpsLive && !demoMode ? <i className="lg-gps-dot" aria-hidden="true" /> : null}
            {gpsLive && !demoMode ? 'GPS' : `Plays ${like.playsLikeYards}`}
          </span>
        </div>
      </div>

      {pickerOpen && (
        <div className="lg-picker" role="dialog" aria-label="Choose hole">
          <div className="lg-picker-nav">
            <button type="button" onClick={() => changeHole(Math.max(1, holeNumber - 1))} aria-label="Previous hole">
              ‹ Prev
            </button>
            <strong>
              {hole.name} · SI {hole.si}
            </strong>
            <button type="button" onClick={() => changeHole(Math.min(18, holeNumber + 1))} aria-label="Next hole">
              Next ›
            </button>
          </div>
          <div className="lg-picker-grid">
            {course.holes.map((item) => (
              <button
                key={item.number}
                type="button"
                className={item.number === holeNumber ? 'on' : ''}
                onClick={() => changeHole(item.number)}
              >
                {item.number}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="lg-map-controls">
        <button
          type="button"
          className={framing === 'player' ? 'on' : ''}
          aria-label="Re-centre on GPS"
          onClick={() => setFraming((current) => (current === 'player' ? 'hole' : 'player'))}
        >
          <LocateIcon />
        </button>
        <button
          type="button"
          className={framing === 'overview' ? 'on' : ''}
          aria-label="Full-hole overview"
          onClick={() => setFraming((current) => (current === 'overview' ? 'hole' : 'overview'))}
        >
          <OverviewIcon />
        </button>
        <button
          type="button"
          className={measureEnabled ? 'on' : ''}
          aria-label="Measure"
          aria-pressed={measureEnabled}
          onClick={toggleMeasure}
        >
          <MeasureIcon />
        </button>
      </div>

      <div className={`lg-sheet${sheetOpen ? ' open' : ''}${logOpen ? ' logging' : ''}`}>
        <button
          type="button"
          className="lg-sheet-handle"
          aria-label={sheetOpen ? 'Collapse caddie sheet' : 'Expand caddie sheet'}
          onPointerDown={handleSheetPointerDown}
          onPointerUp={handleSheetPointerUp}
        >
          <span />
        </button>

        {canUndo && (
          <div className="lg-undo">
            <span>Heard: {heard}</span>
            <button type="button" onClick={onUndo}>
              Undo
            </button>
          </div>
        )}

        <div className="lg-yardage-row">
          <p className="lg-mid">
            <strong>{yardages.middle}</strong>
            <span>Mid</span>
          </p>
          <p className="lg-front-back">
            {yardages.front} Front · {yardages.back} Back
          </p>
          <span className="lg-club-chip">{club}</span>
        </div>
        <p className="lg-note">{subtitle}</p>
        {showHeard && heard && !canUndo ? <p className="lg-heard">Heard: {heard}</p> : null}

        <div className="lg-actions">
          <button type="button" className="lg-ask" onClick={askCaddie}>
            <MicIcon />
            Ask Caddie
          </button>
          <button type="button" className="lg-log" onClick={openLog}>
            <ScoreIcon />
            Log Score
          </button>
        </div>

        {sheetOpen && (
          <div className="lg-sheet-body">
            {logOpen ? (
              <div className="lg-log-panel">
                <p className="lg-section-label">Hole {hole.number} score</p>
                <div className="lg-score-picks">
                  {[hole.par - 1, hole.par, hole.par + 1, hole.par + 2].map((score) => (
                    <button
                      key={score}
                      type="button"
                      className={holeScore.gross === score ? 'on' : ''}
                      onClick={() => onLogScore({ gross: score, pickup: false })}
                    >
                      {score}
                    </button>
                  ))}
                </div>
                <div className="lg-score-step">
                  <button type="button" aria-label="Decrease score" onClick={() => bumpScore(-1)}>
                    −
                  </button>
                  <strong>{holeScore.pickup ? 'P' : (holeScore.gross ?? '–')}</strong>
                  <button type="button" aria-label="Increase score" onClick={() => bumpScore(1)}>
                    +
                  </button>
                </div>
                <div className="lg-score-step">
                  <button
                    type="button"
                    aria-label="Decrease putts"
                    onClick={() => onLogScore({ putts: Math.max(0, (holeScore.putts ?? 2) - 1) })}
                  >
                    −
                  </button>
                  <strong>{holeScore.putts ?? '–'} putts</strong>
                  <button
                    type="button"
                    aria-label="Increase putts"
                    onClick={() => onLogScore({ putts: Math.min(6, (holeScore.putts ?? 1) + 1) })}
                  >
                    +
                  </button>
                </div>
                {hole.par > 3 && (
                  <div className="lg-fairway-row">
                    {FAIRWAYS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={holeScore.fairway === value ? 'on' : ''}
                        onClick={() =>
                          onLogScore({
                            fairway: value,
                            missSide: value === 'left' || value === 'right' ? value : holeScore.missSide,
                          })
                        }
                      >
                        {value === 'hit' ? 'Fairway' : value === 'left' ? 'Left' : 'Right'}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className="lg-pickup"
                  onClick={() => onLogScore({ pickup: true, gross: null })}
                >
                  Pickup
                </button>
              </div>
            ) : (
              <>
                <p className="lg-section-label">Course memory</p>
                <p className="lg-memory">{memory ?? 'No miss pattern saved for this hole yet.'}</p>
                <p className="lg-section-label">Hole notes</p>
                <p className="lg-memory">{hole.notes}</p>
              </>
            )}
            <p className="lg-section-label">Ask or type</p>
            <TalkBar
              state={talkState}
              heard={heard}
              typed={typed}
              onTyped={onTyped}
              onSubmitTyped={onSubmitTyped}
              onStartListen={onStartListen}
              onStopListen={onStopListen}
              onStopSpeaking={onStopSpeaking}
            />
          </div>
        )}
      </div>
    </section>
  )
}
