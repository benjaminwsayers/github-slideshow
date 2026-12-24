import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { yardsBetween } from '../src/geo/distance'
import {
  auditCourse,
  classifyHole,
  greenDepthYards,
  haversineYards,
  holeLengthYards,
  mapperCourseToJson,
  parseMapperCourse,
  serializeMapperCourse,
  yardageDelta,
  type MapperHole,
} from '../src/lib/courseMapper'

const here = dirname(fileURLToPath(import.meta.url))
const newMillsRaw = JSON.parse(readFileSync(join(here, '../src/data/new-mills.json'), 'utf8')) as unknown

const tee = { lat: 53.3755551, lng: -2.0092347 }
const green = { lat: 53.3782799, lng: -2.0046202 }

function hole(partial: Partial<MapperHole> = {}): MapperHole {
  return {
    number: 1,
    name: 'Test',
    par: 4,
    si: 1,
    cardYards: 350,
    tee,
    fairway: { lat: 53.3769, lng: -2.0071 },
    greenFront: { lat: 53.37815, lng: -2.00472 },
    greenCenter: green,
    greenBack: { lat: 53.3784, lng: -2.0045 },
    ...partial,
  }
}

describe('courseMapper geometry', () => {
  it('matches the existing Haversine yardage helper', () => {
    expect(haversineYards(tee, green)).toBeCloseTo(yardsBetween(tee, green), 8)
    expect(haversineYards(tee, green)).toBeGreaterThan(450)
    expect(haversineYards(tee, green)).toBeLessThan(490)
  })

  it('uses dogleg length when a fairway point exists', () => {
    const straight = hole({ par: 3, fairway: undefined, cardYards: 470 })
    const dogleg = hole({
      par: 4,
      fairway: { lat: 53.3762, lng: -2.0062 },
    })
    const straightYards = holeLengthYards(straight)
    const doglegYards = holeLengthYards(dogleg)
    expect(straightYards).toBeCloseTo(haversineYards(tee, green), 8)
    expect(doglegYards).toBeGreaterThan(straightYards ?? 0)
    expect(doglegYards).toBeCloseTo(
      haversineYards(tee, dogleg.fairway!) + haversineYards(dogleg.fairway!, green),
      8,
    )
  })

  it('measures green depth from front to back', () => {
    const mapped = hole()
    const depth = greenDepthYards(mapped)
    expect(depth).toBeCloseTo(haversineYards(mapped.greenFront!, mapped.greenBack!), 8)
    expect(depth).toBeGreaterThan(10)
    expect(depth).toBeLessThan(65)
  })

  it('classifies verified, check, and missing holes', () => {
    const verified = hole({
      par: 3,
      fairway: undefined,
      cardYards: Math.round(haversineYards(tee, green)),
      greenFront: { lat: 53.37818, lng: -2.0047 },
      greenBack: { lat: 53.37838, lng: -2.00452 },
    })
    expect(classifyHole(verified).status).toBe('verified')

    const long = hole({
      par: 3,
      fairway: undefined,
      cardYards: 300,
    })
    const longAudit = classifyHole(long)
    expect(longAudit.status).toBe('check')
    expect(longAudit.reason).toMatch(/Yardage/)
    expect(Math.abs(yardageDelta(longAudit.mappedYards ?? 0, 300))).toBeGreaterThan(15)

    const shallow = hole({
      par: 3,
      fairway: undefined,
      cardYards: Math.round(haversineYards(tee, green)),
      greenFront: green,
      greenBack: { lat: green.lat + 0.00002, lng: green.lng },
    })
    expect(classifyHole(shallow).status).toBe('check')
    expect(classifyHole(shallow).reason).toMatch(/Green depth/)

    const missing = hole({ tee: undefined, fairway: undefined })
    expect(classifyHole(missing).status).toBe('missing')
    expect(classifyHole(missing).reason).toMatch(/tee/)
  })

  it('round-trips mapper JSON and parses New Mills course data', () => {
    const parsed = parseMapperCourse(newMillsRaw)
    expect(parsed.name).toBe('New Mills Golf Club')
    expect(parsed.holes).toHaveLength(18)
    expect(parsed.holes[1]?.number).toBe(2)
    expect(parsed.holes[0]?.tee).toBeTruthy()
    expect(parsed.holes[0]?.greenCenter).toBeTruthy()
    expect(parsed.holes[0]?.greenFront).toBeTruthy()
    expect(parsed.holes[0]?.greenBack).toBeTruthy()
    expect(parsed.holes[0]?.fairway).toBeTruthy()
    expect(parsed.holes[3]?.par).toBe(3)
    expect(parsed.holes[3]?.fairway).toBeUndefined()

    const json = mapperCourseToJson(parsed)
    const roundTrip = parseMapperCourse(JSON.parse(json) as unknown)
    expect(roundTrip.holes).toHaveLength(18)
    expect(roundTrip.holes[0]?.cardYards).toBe(parsed.holes[0]?.cardYards)
    expect(roundTrip.holes[0]?.tee?.lat).toBeCloseTo(parsed.holes[0]!.tee!.lat, 7)
    expect(roundTrip.holes[1]?.greenCenter?.lng).toBeCloseTo(parsed.holes[1]!.greenCenter!.lng, 7)
    expect(serializeMapperCourse(roundTrip).holes[0]?.signedOff).toBeFalsy()

    const audit = auditCourse(parsed)
    expect(audit.holes).toHaveLength(18)
    expect(audit.verified + audit.check + audit.missing).toBe(18)
  })
})
