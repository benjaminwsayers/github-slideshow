import { describe, expect, it } from 'vitest'
import { DEFAULT_BAG } from '../src/bag/defaults'
import { recommendShot } from '../src/caddie/engine'
import { isTilted } from '../src/caddie/tilt'
import { getNewMillsCourse } from '../src/course/NewMillsCourseProvider'
import { emptyRound } from '../src/round/scoring'

describe('tilt / momentum nudge', () => {
  const course = getNewMillsCourse()

  it('flags tilt after a double bogey on the previous hole into a par 4', () => {
    const round = emptyRound('yellow')
    round.holes[0] = { ...round.holes[0], gross: 7 }
    expect(course.holes[0].par).toBe(5)
    expect(course.holes[1].par).toBe(4)
    expect(isTilted(round, course, 2)).toBe(true)
  })

  it('flags tilt after two bogeys in a row', () => {
    const round = emptyRound('yellow')
    round.holes[0] = { ...round.holes[0], gross: 6 }
    round.holes[1] = { ...round.holes[1], gross: 5 }
    expect(isTilted(round, course, 3)).toBe(true)
  })

  it('does not flag tilt after a routine par', () => {
    const round = emptyRound('yellow')
    round.holes[0] = { ...round.holes[0], gross: 5 }
    expect(isTilted(round, course, 2)).toBe(false)
  })

  it('asks for a safe fairway-finder after a blow-up', () => {
    const advice = recommendShot({
      holeNumber: 2,
      par: 4,
      remainingYards: 340,
      playsLikeYards: 340,
      lie: 'tee',
      onGreen: false,
      clubs: DEFAULT_BAG.clubs,
      typicalMiss: 'fade',
      missMemory: { left: 0, right: 0 },
      bunker: null,
      water: null,
      playSafe: false,
      uphill: false,
      downhill: false,
      tilt: true,
    })
    expect(advice.club).toBe('3 Wood')
    expect(advice.target).toBe('middle of the fairway')
    expect(advice.spoken).toMatch(/keep this one in play/)
    expect(advice.spoken.split('.').filter(Boolean).length).toBeLessThanOrEqual(3)
  })
})
