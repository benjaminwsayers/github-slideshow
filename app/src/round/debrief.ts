import type { CourseData } from '../course/types'
import type { ClubTruth } from '../memory/clubTruth'
import type { RoundState } from './scoring'
import { groupLeaderboard, holeLogged, roundTotals, strokesReceived } from './scoring'

export function buildDebrief(
  round: RoundState,
  course: CourseData,
  handicapIndex: number,
  truth?: ClubTruth | null,
): string[] {
  const totals = roundTotals(round, course, handicapIndex)
  const played = round.holes.filter((hole) => holeLogged(hole))
  if (played.length === 0) {
    return [
      'No holes logged yet. Play a hole, then say the score out loud.',
      'Miss pattern will show once tee shots are logged.',
      'Best stretch appears after a few holes are in.',
    ]
  }

  const losses = played
    .map((holeScore) => {
      const hole = course.holes[holeScore.hole - 1]
      const gross = holeScore.pickup ? hole.par + 2 : (holeScore.gross ?? hole.par)
      const over = holeScore.pickup ? 2 : gross - hole.par
      return { hole: hole.number, name: hole.name, over, gross, pickup: holeScore.pickup }
    })
    .filter((item) => item.over > 0)
    .sort((a, b) => b.over - a.over)

  const lost =
    losses.length === 0
      ? `No dropped shots against par through ${played.length} hole${played.length === 1 ? '' : 's'}. Gross ${totals.gross}.`
      : `Shots were lost mainly on ${losses
          .slice(0, 3)
          .map((item) => `${item.hole} ${item.name} (${item.pickup ? 'pickup' : item.gross})`)
          .join(', ')}.`

  let bestStart = 1
  let bestLen = 0
  let runStart = 1
  let runLen = 0
  for (const holeScore of round.holes) {
    const hole = course.holes[holeScore.hole - 1]
    const madePar = holeScore.pickup ? false : holeScore.gross != null && holeScore.gross <= hole.par
    if (madePar) {
      if (runLen === 0) runStart = hole.number
      runLen += 1
      if (runLen > bestLen) {
        bestLen = runLen
        bestStart = runStart
      }
    } else {
      runLen = 0
    }
  }
  const best =
    bestLen === 0
      ? `Best stretch is still to come. Stableford ${totals.stableford} from ${played.length} hole${played.length === 1 ? '' : 's'}.`
      : `Best stretch: holes ${bestStart}–${bestStart + bestLen - 1}, ${bestLen} hole${bestLen === 1 ? '' : 's'} at par or better.`

  let right = 0
  let left = 0
  let short = 0
  for (const holeScore of played) {
    if (holeScore.fairway === 'right' || holeScore.missSide === 'right') right += 1
    if (holeScore.fairway === 'left' || holeScore.missSide === 'left') left += 1
    if (holeScore.outcome === 'short') short += 1
  }
  const practice = truth
    ? `${truth.clubName} came up short ${truth.shortCount} of ${truth.sampleCount} times. Update the bag carry to ${truth.suggestedCarry} yards.`
    : short >= 2
      ? 'This week at the range, practice leaving approach shots pin-high rather than short.'
      : right > left
        ? 'This week at the range, practice a start line that holds against the right miss.'
        : left > right
          ? 'This week at the range, practice a start line that holds against the left miss.'
          : 'This week at the range, practice one stock yardage until the strike stays centred.'

  return [lost, best, practice]
}

export function cardSummary(round: RoundState, course: CourseData, handicapIndex: number): string {
  const totals = roundTotals(round, course, handicapIndex)
  const date = new Date(round.startedAt).toLocaleDateString('en-GB')
  const lines = [
    `${course.name} — ${date}`,
    `Tees ${round.tee} · Gross ${totals.gross} · Net ${totals.net} · Stableford ${totals.stableford} · CH ${totals.courseHandicap}`,
  ]
  for (const holeScore of round.holes) {
    const hole = course.holes[holeScore.hole - 1]
    const strokes = strokesReceived(totals.courseHandicap, hole.si)
    const gross = holeScore.pickup ? 'P' : holeScore.gross == null ? '-' : String(holeScore.gross)
    const putts = holeScore.putts == null ? '-' : String(holeScore.putts)
    const fir = hole.par === 3 ? 'n/a' : (holeScore.fairway ?? '-')
    const gir = holeScore.gir == null ? '-' : holeScore.gir ? 'Y' : 'N'
    lines.push(
      `H${hole.number} ${hole.name} Par ${hole.par} SI ${hole.si}: ${gross} (net ${
        holeScore.gross == null || holeScore.pickup ? '-' : holeScore.gross - strokes
      }) putts ${putts} FIR ${fir} GIR ${gir}`,
    )
  }
  const board = groupLeaderboard(round)
  if (board.length > 0) {
    lines.push(
      `Fourball: ${board
        .map((player) => `${player.name} ${player.gross}${player.pickups ? ` +${player.pickups} pickup` : ''}`)
        .join(', ')}`,
    )
  }
  return lines.join('\n')
}

export function shareVerdict(round: RoundState, course: CourseData, handicapIndex: number): string {
  return buildDebrief(round, course, handicapIndex)[0]
}
