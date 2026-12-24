import { describe, expect, it } from 'vitest'
import { getNewMillsCourse } from '../src/course/NewMillsCourseProvider'
import { bearingDegrees, pointInPolygon, yardsBetween } from '../src/geo/distance'
import { greenFrontBack, greenYardages, positionYardsOut } from '../src/geo/greenYardages'
import { hazardsAlongShot } from '../src/geo/hazards'

describe('geometry / yardage math', () => {
  const course = getNewMillsCourse()
  const hole1 = course.holes[0]

  it('measures hole 1 tee to green close to the white-tee card', () => {
    const yards = yardsBetween(hole1.tee.position, hole1.green.center)
    expect(yards).toBeGreaterThan(450)
    expect(yards).toBeLessThan(490)
    expect(Math.abs(yards - hole1.yards.white)).toBeLessThan(20)
  })

  it('returns front < middle < back from the hole 1 tee', () => {
    const y = greenYardages(hole1.tee.position, hole1.green)
    expect(y.front).toBeLessThan(y.middle)
    expect(y.middle).toBeLessThan(y.back)
    expect(y.onGreen).toBe(false)
    expect(y.middle).toBeGreaterThan(450)
  })

  it('reports hole 1 green depth from front to back', () => {
    const depth = greenFrontBack(hole1.tee.position, hole1.green)
    const y = greenYardages(hole1.tee.position, hole1.green)
    expect(depth.depthYds).toBe(y.back - y.front)
    expect(depth.depthYds).toBeGreaterThan(12)
    expect(depth.depthYds).toBeLessThan(50)
  })

  it('marks a point on the green as onGreen with front 0', () => {
    const y = greenYardages(hole1.green.center, hole1.green)
    expect(pointInPolygon(hole1.green.center, hole1.green.polygon)).toBe(true)
    expect(y.onGreen).toBe(true)
    expect(y.front).toBe(0)
    expect(y.middle).toBeLessThan(8)
  })

  it('places a 150-out demo point about 150 yards from the middle', () => {
    const pos = positionYardsOut(hole1.tee.position, hole1.green.center, 150)
    const yards = yardsBetween(pos, hole1.green.center)
    expect(yards).toBeGreaterThan(145)
    expect(yards).toBeLessThan(155)
  })

  it('computes a north-east shot bearing from hole 1 tee to green', () => {
    const bearing = bearingDegrees(hole1.tee.position, hole1.green.center)
    expect(bearing).toBeGreaterThan(20)
    expect(bearing).toBeLessThan(80)
  })

  it('finds a bunker carry from the hole 1 tee', () => {
    const hazards = hazardsAlongShot(course, hole1, hole1.tee.position)
    expect(hazards.bunkers.length).toBeGreaterThan(0)
    expect(hazards.bunker?.carryYds).toBeGreaterThan(50)
  })
})
