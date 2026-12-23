import { describe, expect, it } from 'vitest'
import { playsLike, relativeWind, windYardageDelta } from '../src/wind/playsLike'

describe('wind relative to bearing / plays-like', () => {
  it('treats wind from the shot direction as a headwind', () => {
    const rel = relativeWind({ speedMph: 12, fromDeg: 40, source: 'manual' }, 40)
    expect(rel.headwindMph).toBeCloseTo(12, 5)
    expect(rel.headLabel).toBe('into')
  })

  it('treats wind from behind as downwind', () => {
    const rel = relativeWind({ speedMph: 10, fromDeg: 220, source: 'manual' }, 40)
    expect(rel.headwindMph).toBeCloseTo(-10, 5)
    expect(rel.headLabel).toBe('down')
  })

  it('labels a left-to-right crosswind', () => {
    // Shot north, wind from the west blows toward the east: L→R.
    const rel = relativeWind({ speedMph: 12, fromDeg: 270, source: 'manual' }, 0)
    expect(rel.crossLabel).toBe('L→R')
    expect(rel.summary).toContain('hurting L→R')
  })

  it('adds yards into the wind and subtracts downwind', () => {
    const into = playsLike(150, 0, { speedMph: 10, fromDeg: 0, source: 'manual' })
    const down = playsLike(150, 0, { speedMph: 10, fromDeg: 180, source: 'manual' })
    expect(into.playsLikeYards).toBeGreaterThan(150)
    expect(down.playsLikeYards).toBeLessThan(150)
    expect(into.deltaYards).toBeGreaterThan(0)
    expect(windYardageDelta(150, 10)).toBeCloseTo(7.5, 5)
  })
})
