import { describe, expect, it } from 'vitest'
import { DEFAULT_BAG } from '../src/bag/defaults'
import { missMemoryFromRound, recommendShot, selectClub } from '../src/caddie/engine'

const base = {
  holeNumber: 1,
  par: 5,
  remainingYards: 155,
  playsLikeYards: 155,
  lie: 'fairway' as const,
  onGreen: false,
  clubs: DEFAULT_BAG.clubs,
  typicalMiss: 'fade' as const,
  missMemory: { left: 0, right: 0 },
  bunker: null,
  water: null,
  playSafe: false,
  uphill: false,
  downhill: false,
}

describe('caddie club / target recommendation', () => {
  it('covers 155 yards with a 7 iron from the default bag', () => {
    const club = selectClub(DEFAULT_BAG.clubs, 155, 'fairway')
    expect(club.name).toBe('7 Iron')
  })

  it('takes more club when the number sits between clubs', () => {
    const club = selectClub(DEFAULT_BAG.clubs, 158, 'fairway')
    expect(club.name).toBe('6 Iron')
  })

  it('aims away from a fade / right miss', () => {
    const advice = recommendShot(base)
    expect(advice.club).toBe('7 Iron')
    expect(advice.target).toMatch(/left-centre/)
    expect(advice.spoken.split('.').filter(Boolean).length).toBeLessThanOrEqual(3)
  })

  it('adapts the target after two right misses today', () => {
    const advice = recommendShot({
      ...base,
      typicalMiss: 'straight',
      missMemory: { left: 0, right: 2 },
    })
    expect(advice.target).toMatch(/missed right twice/)
  })

  it('recommends a sand wedge from a bunker', () => {
    const advice = recommendShot({ ...base, lie: 'bunker', remainingYards: 22, playsLikeYards: 22 })
    expect(advice.club).toBe('56°')
    expect(advice.spoken.toLowerCase()).toContain('sand')
  })

  it('counts right misses from the round card', () => {
    const memory = missMemoryFromRound([
      { fairway: 'right' },
      { fairway: 'hit' },
      { missSide: 'right' },
    ])
    expect(memory.right).toBe(2)
  })
})
