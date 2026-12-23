import { describe, expect, it } from 'vitest'
import { fourballConfirm, parseVoiceIntent } from '../src/voice/intentParser'

describe('voice intent parser', () => {
  it('reads a pre-shot play call', () => {
    const intent = parseVoiceIntent("What's the play?", 5)
    expect(intent.kind).toBe('preshot')
  })

  it('reads distance, lie, and uphill', () => {
    const intent = parseVoiceIntent("155 uphill, I'm in the right rough", 4)
    expect(intent.kind).toBe('preshot')
    if (intent.kind !== 'preshot') return
    expect(intent.distanceYds).toBe(155)
    expect(intent.uphill).toBe(true)
    expect(intent.lie).toBe('rough')
    expect(intent.missSide).toBe('right')
  })

  it('reads a safe bunker call', () => {
    const intent = parseVoiceIntent('Bunker short left, play it safe', 4)
    expect(intent.kind).toBe('preshot')
    if (intent.kind !== 'preshot') return
    expect(intent.lie).toBe('bunker')
    expect(intent.playSafe).toBe(true)
    expect(intent.missSide).toBe('left')
  })

  it('logs a post-hole score with miss and putts', () => {
    const intent = parseVoiceIntent('Made 5, missed right off the tee, two putts', 4)
    expect(intent.kind).toBe('posthole')
    if (intent.kind !== 'posthole') return
    expect(intent.score).toBe(5)
    expect(intent.fairway).toBe('right')
    expect(intent.putts).toBe(2)
    expect(intent.missSide).toBe('right')
  })

  it('logs a par with fairway and one putt', () => {
    const intent = parseVoiceIntent('Par, hit the fairway, one putt', 4)
    expect(intent.kind).toBe('posthole')
    if (intent.kind !== 'posthole') return
    expect(intent.score).toBe(4)
    expect(intent.fairway).toBe('hit')
    expect(intent.putts).toBe(1)
    expect(intent.gir).toBe(false)
  })

  it('logs a natural sentence with score, putts, tee miss, club, and outcome', () => {
    const intent = parseVoiceIntent('5, two putts, blocked drive right, 7 iron came up short', 5)
    expect(intent.kind).toBe('posthole')
    if (intent.kind !== 'posthole') return
    expect(intent.score).toBe(5)
    expect(intent.putts).toBe(2)
    expect(intent.fairway).toBe('right')
    expect(intent.missSide).toBe('right')
    expect(intent.club).toBe('7 Iron')
    expect(intent.outcome).toBe('short')
  })

  it('treats picked up and blob as a pickup with no gross score', () => {
    const pickup = parseVoiceIntent('picked up', 4)
    expect(pickup.kind).toBe('posthole')
    if (pickup.kind !== 'posthole') return
    expect(pickup.pickup).toBe(true)
    expect(pickup.score).toBeUndefined()

    const blob = parseVoiceIntent('blob', 4)
    expect(blob.kind).toBe('posthole')
    if (blob.kind !== 'posthole') return
    expect(blob.pickup).toBe(true)
    expect(blob.score).toBeUndefined()
  })

  it('reads a fourball sentence with named scores and a pickup', () => {
    const intent = parseVoiceIntent('Ben 5, Tom 4, Jack picked up', 5)
    expect(intent.kind).toBe('fourball')
    if (intent.kind !== 'fourball') return
    expect(intent.scores).toEqual([
      { name: 'Ben', score: 5, pickup: false },
      { name: 'Tom', score: 4, pickup: false },
      { name: 'Jack', pickup: true },
    ])
    expect(fourballConfirm(1, intent.scores)).toBe('Logged Hole 1: Ben 5, Tom 4, Jack pickup.')
  })
})
