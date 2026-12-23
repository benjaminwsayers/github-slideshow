import { describe, expect, it } from 'vitest'
import { DEFAULT_BAG } from '../src/bag/defaults'
import { detectClubTruth, clubTruthLine } from '../src/memory/clubTruth'
import { holeMemoryLine } from '../src/memory/history'
import { sampleNewMillsHistory } from '../src/memory/sampleHistory'

describe('course memory aggregation', () => {
  it('surfaces one factual hole line from the last rounds', () => {
    const line = holeMemoryLine(sampleNewMillsHistory(), 1)
    expect(line).toBe('History: 3 of last 4 rounds missed short right here. Take one extra club.')
  })

  it('stays quiet when a hole has too little history', () => {
    expect(holeMemoryLine(sampleNewMillsHistory().slice(0, 1), 1)).toBeNull()
  })
})

describe('club-distance truth detector', () => {
  it('flags a club that keeps coming up short', () => {
    const truth = detectClubTruth(sampleNewMillsHistory(), DEFAULT_BAG)
    expect(truth).not.toBeNull()
    expect(truth?.clubName).toBe('7 Iron')
    expect(truth?.shortCount).toBe(3)
    expect(truth?.sampleCount).toBe(4)
    expect(truth?.suggestedCarry).toBe(144)
    expect(truth?.listedCarry).toBe(155)
    expect(clubTruthLine(truth!)).toBe(
      '7 Iron came up short 3 of 4 times (~144 yds vs 155). Update carry to 144?',
    )
  })

  it('honours a dismissed club', () => {
    expect(detectClubTruth(sampleNewMillsHistory(), DEFAULT_BAG, ['7 Iron'])).toBeNull()
  })

  it('ignores implausible tee yardages when suggesting a new carry', () => {
    const history = sampleNewMillsHistory()
    history[0].clubShots.push({ clubName: '7 Iron', outcome: 'short', yards: 471, hole: 1 })
    const truth = detectClubTruth(history, DEFAULT_BAG)
    expect(truth?.suggestedCarry).toBe(144)
  })
})
