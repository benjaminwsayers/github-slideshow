import type { CourseData, TeeColor } from '../course/types'

export type FairwayResult = 'hit' | 'left' | 'right' | 'miss'
export type ShotOutcome = 'short' | 'long' | 'left' | 'right' | 'hit'

export interface HoleScore {
  hole: number
  gross: number | null
  putts: number | null
  fairway: FairwayResult | null
  gir: boolean | null
  missSide: 'left' | 'right' | null
  pickup: boolean
  club: string | null
  outcome: ShotOutcome | null
  approachYds: number | null
}

export interface GroupHoleScore {
  hole: number
  gross: number | null
  pickup: boolean
}

export interface GroupPlayer {
  id: string
  name: string
  holes: GroupHoleScore[]
}

export interface RoundState {
  startedAt: string
  tee: TeeColor
  holes: HoleScore[]
  players: GroupPlayer[]
  finishedAt: string | null
}

export function emptyHoleScore(hole: number): HoleScore {
  return {
    hole,
    gross: null,
    putts: null,
    fairway: null,
    gir: null,
    missSide: null,
    pickup: false,
    club: null,
    outcome: null,
    approachYds: null,
  }
}

export function emptyGroupHoles(): GroupHoleScore[] {
  return Array.from({ length: 18 }, (_, i) => ({
    hole: i + 1,
    gross: null,
    pickup: false,
  }))
}

export function emptyRound(tee: TeeColor): RoundState {
  return {
    startedAt: new Date().toISOString(),
    tee,
    holes: Array.from({ length: 18 }, (_, i) => emptyHoleScore(i + 1)),
    players: [],
    finishedAt: null,
  }
}

export function normalizeRound(round: RoundState, tee: TeeColor): RoundState {
  const base = emptyRound(round.tee ?? tee)
  return {
    startedAt: round.startedAt || base.startedAt,
    tee: round.tee ?? tee,
    finishedAt: round.finishedAt ?? null,
    holes: base.holes.map((hole, index) => ({
      ...hole,
      ...(round.holes[index] ?? {}),
      hole: index + 1,
      pickup: Boolean(round.holes[index]?.pickup),
    })),
    players: Array.isArray(round.players)
      ? round.players.map((player) => ({
          id: player.id,
          name: player.name,
          holes: emptyGroupHoles().map((hole, index) => ({
            ...hole,
            ...(player.holes?.[index] ?? {}),
            hole: index + 1,
            pickup: Boolean(player.holes?.[index]?.pickup),
          })),
        }))
      : [],
  }
}

export function playerIdFromName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

export function upsertGroupScore(
  round: RoundState,
  name: string,
  holeNumber: number,
  score: { gross: number | null; pickup: boolean },
): RoundState {
  const id = playerIdFromName(name)
  const existing = round.players.find((player) => player.id === id)
  const players = existing
    ? round.players.map((player) =>
        player.id === id
          ? {
              ...player,
              name,
              holes: player.holes.map((hole) =>
                hole.hole === holeNumber ? { ...hole, gross: score.pickup ? null : score.gross, pickup: score.pickup } : hole,
              ),
            }
          : player,
      )
    : [
        ...round.players,
        {
          id,
          name,
          holes: emptyGroupHoles().map((hole) =>
            hole.hole === holeNumber ? { ...hole, gross: score.pickup ? null : score.gross, pickup: score.pickup } : hole,
          ),
        },
      ]
  return { ...round, players }
}

export function holeLogged(hole: HoleScore): boolean {
  return hole.pickup || hole.gross != null
}

export function courseHandicap(handicapIndex: number, course: CourseData, tee: TeeColor): number {
  const rating = course.ratings[tee]
  return Math.round(handicapIndex * (rating.slope / 113) + (rating.courseRating - rating.par))
}

export function strokesReceived(courseHandicapValue: number, strokeIndex: number): number {
  if (courseHandicapValue <= 0) return 0
  const base = Math.floor(courseHandicapValue / 18)
  const extra = courseHandicapValue % 18
  return base + (strokeIndex <= extra ? 1 : 0)
}

export function netScore(gross: number, strokes: number): number {
  return gross - strokes
}

export function stablefordPoints(gross: number, par: number, strokes: number): number {
  const net = netScore(gross, strokes)
  return Math.max(0, 2 + (par - net))
}

export function roundTotals(round: RoundState, course: CourseData, handicapIndex: number) {
  const ch = courseHandicap(handicapIndex, course, round.tee)
  let gross = 0
  let net = 0
  let stableford = 0
  let played = 0
  let putts = 0
  let firHit = 0
  let firPossible = 0
  let girHit = 0
  let girPossible = 0

  for (const holeScore of round.holes) {
    const hole = course.holes[holeScore.hole - 1]
    if (!holeLogged(holeScore)) continue
    played += 1
    const strokes = strokesReceived(ch, hole.si)
    if (holeScore.pickup || holeScore.gross == null) {
      stableford += 0
      continue
    }
    gross += holeScore.gross
    net += netScore(holeScore.gross, strokes)
    stableford += stablefordPoints(holeScore.gross, hole.par, strokes)
    if (holeScore.putts != null) putts += holeScore.putts
    if (hole.par > 3) {
      firPossible += 1
      if (holeScore.fairway === 'hit') firHit += 1
    }
    if (holeScore.gir != null) {
      girPossible += 1
      if (holeScore.gir) girHit += 1
    }
  }

  return { courseHandicap: ch, gross, net, stableford, played, putts, firHit, firPossible, girHit, girPossible }
}

export function groupLeaderboard(round: RoundState): Array<{ name: string; gross: number; pickups: number; played: number }> {
  return round.players.map((player) => {
    let gross = 0
    let pickups = 0
    let played = 0
    for (const hole of player.holes) {
      if (!hole.pickup && hole.gross == null) continue
      played += 1
      if (hole.pickup) pickups += 1
      else gross += hole.gross ?? 0
    }
    return { name: player.name, gross, pickups, played }
  })
}
