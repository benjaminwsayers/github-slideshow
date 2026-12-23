import { useMemo, useState } from 'react'
import { SatelliteHole } from '../components/SatelliteHole'
import type { CourseData, LatLng } from '../course/types'
import { bearingDegrees } from '../geo/distance'
import { greenYardages } from '../geo/greenYardages'
import { hazardsAlongShot } from '../geo/hazards'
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
  onHole: (hole: number) => void
  onSetup: () => void
  onUndo: () => void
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

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="9" cy="7" r="1.7" fill="currentColor" />
      <circle cx="15" cy="12" r="1.7" fill="currentColor" />
      <circle cx="11" cy="17" r="1.7" fill="currentColor" />
    </svg>
  )
}

function WindArrow({ fromDeg, mapBearing }: { fromDeg: number; mapBearing: number }) {
  const rotation = windArrowRotation(fromDeg) - mapBearing
  return (
    <svg
      className="wind-arrow"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      <path d="M12 3.5 18 19.5 12 16.2 6 19.5 Z" fill="currentColor" />
    </svg>
  )
}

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
  onHole,
  onSetup,
  onUndo,
}: CaddieScreenProps) {
  const hole = course.holes[holeNumber - 1]
  const [target, setTarget] = useState<LatLng | null>(null)
  const yardages = useMemo(() => greenYardages(player, hole.green), [player, hole.green])
  const shotBearing = useMemo(() => bearingDegrees(player, hole.green.center), [player, hole.green.center])
  const like = useMemo(() => playsLike(yardages.middle, shotBearing, wind), [yardages.middle, shotBearing, wind])
  const hazards = useMemo(() => hazardsAlongShot(course, hole, player), [course, hole, player])
  const memory = conciseMemory(memoryLine)
  const logged = answer.startsWith('Logged')
  const line = logged
    ? answer
    : [shortAim(adviceTarget), memory].filter(Boolean).join(' · ')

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
        onTarget={setTarget}
      />

      <div className="sat-top">
        <div className="sat-hole-pill">
          <button
            type="button"
            className="sat-nav"
            onClick={() => onHole(Math.max(1, holeNumber - 1))}
            aria-label="Previous hole"
          >
            ‹
          </button>
          <div className="sat-hole-id">
            <strong>
              Hole {hole.number} · {hole.name}
            </strong>
            <span>
              Par {hole.par} · SI {hole.si}
            </span>
          </div>
          <button
            type="button"
            className="sat-nav"
            onClick={() => onHole(Math.min(18, holeNumber + 1))}
            aria-label="Next hole"
          >
            ›
          </button>
        </div>
        <button type="button" className="sat-setup" onClick={onSetup} aria-label="Setup">
          <GearIcon />
        </button>
      </div>

      <div className="sat-yardage">
        <div className="sat-yardage-card">
          <p>
            <span>BACK</span>
            <strong>{yardages.back}</strong>
          </p>
          <p className="mid">
            <strong>{yardages.middle}</strong>
          </p>
          <p>
            <span>FRONT</span>
            <strong>{yardages.front}</strong>
          </p>
        </div>
        <div className="sat-wind-pill">
          <strong>{like.playsLikeYards}</strong>
          {wind.source === 'fallback' ? (
            <span>Wind unavailable</span>
          ) : (
            <>
              <WindArrow fromDeg={wind.fromDeg} mapBearing={shotBearing} />
              <span>{Math.round(wind.speedMph)} mph</span>
            </>
          )}
        </div>
      </div>

      <div className="sat-bottom-hud">
        {canUndo && (
          <div className="sat-undo">
            <span>Heard: {heard}</span>
            <button type="button" onClick={onUndo}>
              Undo
            </button>
          </div>
        )}
        <div className="sat-club-pill">
          <span className="sat-club-badge">{club}</span>
          <div>
            <p>{line}</p>
            {showHeard && heard ? <p className="sat-heard">Heard: {heard}</p> : null}
          </div>
        </div>
      </div>
    </section>
  )
}
