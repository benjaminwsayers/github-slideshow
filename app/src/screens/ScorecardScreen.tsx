import { useMemo, useState } from 'react'
import type { CourseData } from '../course/types'
import type { ClubTruth } from '../memory/clubTruth'
import { buildDebrief, cardSummary } from '../round/debrief'
import { renderShareCard, shareCardText } from '../round/shareCard'
import {
  groupLeaderboard,
  holeLogged,
  roundTotals,
  type FairwayResult,
  type GroupPlayer,
  type HoleScore,
  type RoundState,
} from '../round/scoring'

interface ScorecardScreenProps {
  course: CourseData
  round: RoundState
  handicap: number
  currentHole: number
  heard: string
  canUndo: boolean
  truth: ClubTruth | null
  onUndo: () => void
  onChange: (round: RoundState) => void
  onReset: () => void
  onFinish: () => void
}

const FAIRWAYS: Array<FairwayResult | ''> = ['', 'hit', 'left', 'right', 'miss']

function fairwayLabel(value: FairwayResult | ''): string {
  switch (value) {
    case '':
      return '—'
    case 'hit':
      return 'Hit'
    case 'left':
      return 'Left'
    case 'right':
      return 'Right'
    case 'miss':
      return 'Miss'
    default: {
      const exhaustive: never = value
      return exhaustive
    }
  }
}

export function ScorecardScreen({
  course,
  round,
  handicap,
  currentHole,
  heard,
  canUndo,
  truth,
  onUndo,
  onChange,
  onReset,
  onFinish,
}: ScorecardScreenProps) {
  const [openHole, setOpenHole] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const [shared, setShared] = useState(false)
  const totals = useMemo(() => roundTotals(round, course, handicap), [round, course, handicap])
  const debrief = useMemo(() => buildDebrief(round, course, handicap, truth), [round, course, handicap, truth])
  const board = useMemo(() => groupLeaderboard(round), [round])
  const played = round.holes.some((hole) => holeLogged(hole)) || round.players.length > 0
  const current = round.holes[currentHole - 1]
  const currentPar = course.holes[currentHole - 1].par

  function updateHole(holeNumber: number, patch: Partial<HoleScore>) {
    onChange({
      ...round,
      holes: round.holes.map((hole) => (hole.hole === holeNumber ? { ...hole, ...patch } : hole)),
    })
  }

  function bumpScore(delta: number) {
    const next = Math.max(1, Math.min(15, (current.gross ?? currentPar) + delta))
    updateHole(currentHole, { gross: next, pickup: false })
  }

  async function copySummary() {
    const text = cardSummary(round, course, handicap)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      window.prompt('Copy summary', text)
    }
  }

  async function shareCard() {
    const text = shareCardText(round, course, handicap)
    try {
      const blob = await renderShareCard(round, course, handicap)
      const file = new File([blob], 'new-mills-round.png', { type: 'image/png' })
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, title: 'New Mills round' })
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'new-mills-round.png'
        link.click()
        URL.revokeObjectURL(url)
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          // Image download is enough when clipboard is blocked.
        }
      }
      setShared(true)
      window.setTimeout(() => setShared(false), 1600)
    } catch {
      window.prompt('Copy round card', text)
    }
  }

  return (
    <section className="panel">
      <div className="card-sticky">
        <h1>Card</h1>
        <p className="meta-line">
          Gross {totals.gross} · Net {totals.net} · Stb {totals.stableford} · CH {totals.courseHandicap}
        </p>
        {canUndo && (
          <div className="undo-bar">
            <span>Heard: {heard}</span>
            <button type="button" className="pill" onClick={onUndo}>
              Undo
            </button>
          </div>
        )}
        {board.length > 0 && (
          <p className="group-line">
            {board
              .map((player) =>
                player.gross === 0 && player.pickups > 0 && player.played === player.pickups
                  ? `${player.name} pickup`
                  : `${player.name} ${player.gross}${player.pickups ? ` · ${player.pickups} pickup` : ''}`,
              )
              .join(' · ')}
          </p>
        )}
        <div className="quick-log">
          <span>Hole {currentHole}</span>
          <div className="quiet-stepper">
            <button type="button" aria-label="Decrease current hole score" onClick={() => bumpScore(-1)}>
              −
            </button>
            <strong>{current.pickup ? 'P' : (current.gross ?? '–')}</strong>
            <button type="button" aria-label="Increase current hole score" onClick={() => bumpScore(1)}>
              +
            </button>
          </div>
        </div>
      </div>
      <table className="card-table">
        <thead>
          <tr>
            <th>Hole</th>
            <th>Par</th>
            <th>SI</th>
            <th>Score</th>
            <th>Putts</th>
            <th>Stb</th>
          </tr>
        </thead>
        <tbody>
          {round.holes.map((holeScore) => {
            const hole = course.holes[holeScore.hole - 1]
            const strokes = Math.max(
              0,
              Math.floor(totals.courseHandicap / 18) + (hole.si <= totals.courseHandicap % 18 ? 1 : 0),
            )
            const stb =
              holeScore.pickup
                ? 0
                : holeScore.gross == null
                  ? null
                  : Math.max(0, 2 + (hole.par - (holeScore.gross - strokes)))
            return (
              <tr key={hole.number} className={hole.number === currentHole ? 'current' : ''}>
                <td>
                  <button type="button" onClick={() => setOpenHole(hole.number)}>
                    {hole.number} {hole.name}
                  </button>
                </td>
                <td>{hole.par}</td>
                <td>{hole.si}</td>
                <td>
                  {hole.number === currentHole ? (
                    <div className="row-stepper">
                      <button type="button" aria-label={`Decrease hole ${hole.number} score`} onClick={() => bumpScore(-1)}>
                        −
                      </button>
                      <span>{holeScore.pickup ? 'P' : (holeScore.gross ?? '–')}</span>
                      <button type="button" aria-label={`Increase hole ${hole.number} score`} onClick={() => bumpScore(1)}>
                        +
                      </button>
                    </div>
                  ) : holeScore.pickup ? (
                    'P'
                  ) : (
                    (holeScore.gross ?? '–')
                  )}
                </td>
                <td>{holeScore.putts ?? '–'}</td>
                <td>{stb == null ? '–' : stb}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td>{course.par}</td>
            <td></td>
            <td>{totals.gross || '–'}</td>
            <td>{totals.putts || '–'}</td>
            <td>{totals.stableford || '–'}</td>
          </tr>
        </tfoot>
      </table>
      {round.players.length > 0 && <GroupCard players={round.players} currentHole={currentHole} />}
      {openHole != null && (
        <div className="sheet-backdrop" onClick={() => setOpenHole(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <h2>
                {openHole} {course.holes[openHole - 1].name}
              </h2>
              <button type="button" className="pill" onClick={() => setOpenHole(null)}>
                Done
              </button>
            </div>
            <HoleEditor
              hole={round.holes[openHole - 1]}
              par={course.holes[openHole - 1].par}
              onChange={(patch) => updateHole(openHole, patch)}
            />
          </div>
        </div>
      )}
      {played && (
        <div className="debrief">
          <p className="eyebrow">Car-park debrief</p>
          {debrief.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <div className="share-card" aria-label="Shareable round card">
            <strong className="share-course">New Mills</strong>
            <p className="share-scores">
              Gross {totals.gross} · Net {totals.net} · Stableford {totals.stableford}
            </p>
            {board.length > 0 && (
              <p>
                {board
                  .map((player) =>
                    player.gross === 0 && player.pickups > 0 && player.played === player.pickups
                      ? `${player.name} pickup`
                      : `${player.name} ${player.gross}${player.pickups ? ` · ${player.pickups} pickup` : ''}`,
                  )
                  .join(' · ')}
              </p>
            )}
            <p>{debrief[0]}</p>
          </div>
          <div className="row-actions">
            <button type="button" className="pill primary" onClick={onFinish}>
              {round.finishedAt ? 'Round saved' : 'Finish round'}
            </button>
            <button type="button" className="pill" onClick={() => void shareCard()}>
              {shared ? 'Shared' : 'Share card'}
            </button>
          </div>
        </div>
      )}
      <div className="row-actions">
        <button type="button" className="pill" onClick={copySummary}>
          {copied ? 'Copied' : 'Copy summary'}
        </button>
        <button type="button" className="pill" onClick={onReset}>
          New round
        </button>
      </div>
    </section>
  )
}

function GroupCard({ players, currentHole }: { players: GroupPlayer[]; currentHole: number }) {
  return (
    <div className="group-card">
      <p className="eyebrow">Fourball · hole {currentHole}</p>
      {players.map((player) => {
        const hole = player.holes[currentHole - 1]
        return (
          <div key={player.id} className="ruled-row">
            <span>{player.name}</span>
            <span>{hole.pickup ? 'Pickup' : (hole.gross ?? '–')}</span>
          </div>
        )
      })}
    </div>
  )
}

function HoleEditor({
  hole,
  par,
  onChange,
}: {
  hole: HoleScore
  par: number
  onChange: (patch: Partial<HoleScore>) => void
}) {
  return (
    <>
      <div className="stepper">
        <button
          type="button"
          aria-label="Decrease score"
          onClick={() => onChange({ gross: Math.max(1, (hole.gross ?? par) - 1), pickup: false })}
        >
          −
        </button>
        <strong>{hole.pickup ? 'P' : (hole.gross ?? '–')}</strong>
        <button
          type="button"
          aria-label="Increase score"
          onClick={() => onChange({ gross: Math.min(15, (hole.gross ?? par - 1) + 1), pickup: false })}
        >
          +
        </button>
      </div>
      <div className="stepper">
        <button
          type="button"
          aria-label="Decrease putts"
          onClick={() => onChange({ putts: Math.max(0, (hole.putts ?? 2) - 1) })}
        >
          −
        </button>
        <strong>{hole.putts ?? '–'}</strong>
        <button
          type="button"
          aria-label="Increase putts"
          onClick={() => onChange({ putts: Math.min(6, (hole.putts ?? 1) + 1) })}
        >
          +
        </button>
      </div>
      {par > 3 && (
        <label className="field">
          <span>Fairway</span>
          <select
            value={hole.fairway ?? ''}
            onChange={(event) =>
              onChange({
                fairway: (event.target.value || null) as FairwayResult | null,
                missSide:
                  event.target.value === 'left' || event.target.value === 'right'
                    ? event.target.value
                    : hole.missSide,
              })
            }
          >
            {FAIRWAYS.map((value) => (
              <option key={value || 'blank'} value={value}>
                {fairwayLabel(value)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={hole.pickup}
          onChange={(event) => onChange({ pickup: event.target.checked, gross: event.target.checked ? null : hole.gross })}
        />
        Picked up
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={hole.gir === true}
          onChange={(event) => onChange({ gir: event.target.checked })}
        />
        Green in regulation
      </label>
    </>
  )
}
