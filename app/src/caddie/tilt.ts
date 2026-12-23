import type { CourseData } from '../course/types'
import type { HoleScore, RoundState } from '../round/scoring'
import { holeLogged } from '../round/scoring'

function overPar(hole: HoleScore, par: number): number | null {
  if (!holeLogged(hole)) return null
  if (hole.pickup) return 3
  if (hole.gross == null) return null
  return hole.gross - par
}

export function isTilted(round: RoundState, course: CourseData, currentHole: number): boolean {
  if (currentHole <= 1) return false
  const previous = round.holes[currentHole - 2]
  const before = currentHole > 2 ? round.holes[currentHole - 3] : null
  const prevHole = course.holes[currentHole - 2]
  const beforeHole = currentHole > 2 ? course.holes[currentHole - 3] : null
  const prevOver = overPar(previous, prevHole.par)
  const beforeOver = before && beforeHole ? overPar(before, beforeHole.par) : null
  const doubleOrWorse = prevOver != null && prevOver >= 2
  const twoBogeys = prevOver != null && prevOver >= 1 && beforeOver != null && beforeOver >= 1
  if (!doubleOrWorse && !twoBogeys) return false
  const hole = course.holes[currentHole - 1]
  const tight = hole.par === 4 || hole.nearbyBunkers.length > 0
  return tight
}
