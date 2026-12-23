import type { Bag } from '../bag/defaults'
import type { ClubShot, MemoryRound } from './history'

export interface ClubTruth {
  clubName: string
  listedCarry: number
  suggestedCarry: number
  shortCount: number
  sampleCount: number
}

function shotsFor(history: MemoryRound[], clubName: string): ClubShot[] {
  return history.flatMap((round) => round.clubShots.filter((shot) => shot.clubName === clubName))
}

export function detectClubTruth(history: MemoryRound[], bag: Bag, dismissed: string[] = []): ClubTruth | null {
  for (const club of bag.clubs) {
    if (club.id === 'putter' || dismissed.includes(club.name)) continue
    const shots = shotsFor(history, club.name)
    const shorts = shots.filter((shot) => shot.outcome === 'short')
    if (shorts.length < 3) continue
    const yards = shorts
      .map((shot) => shot.yards)
      .filter((value): value is number => value != null && value <= club.carryYds + 8 && value >= club.carryYds - 40)
    const suggested =
      yards.length > 0
        ? Math.round(yards.reduce((sum, value) => sum + value, 0) / yards.length)
        : Math.max(1, club.carryYds - 11)
    if (suggested >= club.carryYds) continue
    return {
      clubName: club.name,
      listedCarry: club.carryYds,
      suggestedCarry: suggested,
      shortCount: shorts.length,
      sampleCount: shots.length,
    }
  }
  return null
}

export function clubTruthLine(truth: ClubTruth): string {
  return `${truth.clubName} came up short ${truth.shortCount} of ${truth.sampleCount} times (~${truth.suggestedCarry} yds vs ${truth.listedCarry}). Update carry to ${truth.suggestedCarry}?`
}
