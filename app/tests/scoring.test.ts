import { describe, expect, it } from 'vitest'
import { getNewMillsCourse } from '../src/course/NewMillsCourseProvider'
import { emptyRound, roundTotals, upsertGroupScore } from '../src/round/scoring'

describe('UK Stableford and pickups', () => {
  const course = getNewMillsCourse()

  it('awards Stableford from net score against par', () => {
    const round = emptyRound('yellow')
    round.holes[0] = { ...round.holes[0], gross: 5, putts: 2 }
    const totals = roundTotals(round, course, 16)
    expect(totals.gross).toBe(5)
    expect(totals.played).toBe(1)
    expect(totals.stableford).toBeGreaterThan(0)
  })

  it('scores a pickup as 0 Stableford without inflating gross', () => {
    const round = emptyRound('yellow')
    round.holes[0] = { ...round.holes[0], pickup: true, gross: null }
    const totals = roundTotals(round, course, 16)
    expect(totals.played).toBe(1)
    expect(totals.gross).toBe(0)
    expect(totals.stableford).toBe(0)
  })

  it('adds named fourball players and logs a pickup', () => {
    let round = emptyRound('yellow')
    round = upsertGroupScore(round, 'Ben', 1, { gross: 5, pickup: false })
    round = upsertGroupScore(round, 'Tom', 1, { gross: 4, pickup: false })
    round = upsertGroupScore(round, 'Jack', 1, { gross: null, pickup: true })
    expect(round.players.map((player) => player.name)).toEqual(['Ben', 'Tom', 'Jack'])
    expect(round.players[2].holes[0].pickup).toBe(true)
    expect(round.players[0].holes[0].gross).toBe(5)
  })
})
