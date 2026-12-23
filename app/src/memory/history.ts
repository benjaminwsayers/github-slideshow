import type { TeeColor } from '../course/types'
import type { FairwayResult, HoleScore, RoundState, ShotOutcome } from '../round/scoring'
import { holeLogged } from '../round/scoring'

export interface MemoryHole {
  hole: number
  gross: number | null
  pickup: boolean
  putts: number | null
  fairway: FairwayResult | null
  missSide: 'left' | 'right' | null
  club: string | null
  outcome: ShotOutcome | null
}

export interface ClubShot {
  clubName: string
  outcome: ShotOutcome
  yards: number | null
  hole: number
}

export interface MemoryRound {
  id: string
  startedAt: string
  finishedAt: string
  tee: TeeColor
  holes: MemoryHole[]
  clubShots: ClubShot[]
  sample?: boolean
}

export function memoryFromRound(round: RoundState): MemoryRound {
  const holes: MemoryHole[] = round.holes.map((hole) => ({
    hole: hole.hole,
    gross: hole.pickup ? null : hole.gross,
    pickup: hole.pickup,
    putts: hole.putts,
    fairway: hole.fairway,
    missSide: hole.missSide,
    club: hole.club,
    outcome: hole.outcome,
  }))
  const clubShots: ClubShot[] = round.holes
    .filter((hole) => hole.club && hole.outcome)
    .map((hole) => ({
      clubName: hole.club as string,
      outcome: hole.outcome as ShotOutcome,
      yards: hole.approachYds,
      hole: hole.hole,
    }))
  return {
    id: round.startedAt,
    startedAt: round.startedAt,
    finishedAt: round.finishedAt ?? new Date().toISOString(),
    tee: round.tee,
    holes,
    clubShots,
  }
}

export function holeHasLog(hole: HoleScore): boolean {
  return holeLogged(hole)
}

function missLabel(hole: MemoryHole): string | null {
  if (hole.outcome === 'short' && (hole.missSide === 'right' || hole.fairway === 'right')) return 'short right'
  if (hole.outcome === 'short' && (hole.missSide === 'left' || hole.fairway === 'left')) return 'short left'
  if (hole.outcome === 'short') return 'short'
  if (hole.outcome === 'long') return 'long'
  if (hole.fairway === 'right' || hole.missSide === 'right') return 'right'
  if (hole.fairway === 'left' || hole.missSide === 'left') return 'left'
  return null
}

export function holeMemoryLine(history: MemoryRound[], holeNumber: number): string | null {
  const recent = history.slice(-4)
  if (recent.length === 0) return null
  const samples = recent
    .map((round) => round.holes.find((hole) => hole.hole === holeNumber))
    .filter((hole): hole is MemoryHole => Boolean(hole && (hole.pickup || hole.gross != null || hole.outcome || hole.fairway)))
  if (samples.length < 2) return null

  const counts = new Map<string, number>()
  for (const hole of samples) {
    const label = missLabel(hole)
    if (!label) continue
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  let best: { label: string; count: number } | null = null
  for (const [label, count] of counts) {
    if (!best || count > best.count) best = { label, count }
  }
  if (!best || best.count < 2) return null
  const extra = best.label.includes('short') ? ' Take one extra club.' : ' Aim away from that miss.'
  return `History: ${best.count} of last ${samples.length} rounds missed ${best.label} here.${extra}`
}

export function upsertHistory(history: MemoryRound[], round: MemoryRound): MemoryRound[] {
  const without = history.filter((item) => item.id !== round.id)
  return [...without, round]
}
