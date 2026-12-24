import { describe, expect, it } from 'vitest'
import { getNewMillsCourse } from '../src/course/NewMillsCourseProvider'
import { yardsBetween } from '../src/geo/distance'
import {
  buildHoleView,
  measureFromPlayer,
  paddingForFraming,
  projectPoint,
  unprojectPoint,
} from '../src/geo/holeView'
import { lngLatToWorld, worldToLngLat } from '../src/geo/mercator'

describe('satellite hole view', () => {
  const course = getNewMillsCourse()
  const hole = course.holes[0]

  it('round-trips Web Mercator coordinates', () => {
    const world = lngLatToWorld(hole.green.center, 17)
    const back = worldToLngLat(world.x, world.y, 17)
    expect(back.lat).toBeCloseTo(hole.green.center.lat, 6)
    expect(back.lng).toBeCloseTo(hole.green.center.lng, 6)
  })

  it('projects and unprojects a tap back to the same yards', () => {
    const view = buildHoleView(course, hole, hole.tee.position, 390, 844)
    const tee = projectPoint(hole.tee.position, view)
    const green = projectPoint(hole.green.center, view)
    expect(green.y).toBeLessThan(tee.y)
    const recovered = unprojectPoint(green.x, green.y, view)
    expect(yardsBetween(recovered, hole.green.center)).toBeLessThan(1)
  })

  it('keeps tee and green inside the padded viewport', () => {
    const view = buildHoleView(course, hole, hole.tee.position, 390, 844)
    const tee = projectPoint(hole.tee.position, view)
    const green = projectPoint(hole.green.center, view)
    expect(tee.x).toBeGreaterThan(24)
    expect(tee.x).toBeLessThan(366)
    expect(green.x).toBeGreaterThan(24)
    expect(green.x).toBeLessThan(366)
    expect(green.y).toBeGreaterThan(88)
    expect(tee.y).toBeLessThan(640)
  })

  it('tightens hole framing so tee-to-green fills more of the canvas', () => {
    const holeView = buildHoleView(course, hole, hole.tee.position, 390, 844)
    const overview = buildHoleView(
      course,
      hole,
      hole.tee.position,
      390,
      844,
      paddingForFraming('overview'),
      'overview',
    )
    const holeTee = projectPoint(hole.tee.position, holeView)
    const holeGreen = projectPoint(hole.green.center, holeView)
    const overviewTee = projectPoint(hole.tee.position, overview)
    const overviewGreen = projectPoint(hole.green.center, overview)
    expect(holeTee.y - holeGreen.y).toBeGreaterThan(280)
    expect(holeTee.y - holeGreen.y).toBeGreaterThan(overviewTee.y - overviewGreen.y)
  })

  it('measures a layup target from the player and on to the green', () => {
    const target = {
      lat: (hole.tee.position.lat + hole.green.center.lat) / 2,
      lng: (hole.tee.position.lng + hole.green.center.lng) / 2,
    }
    const measured = measureFromPlayer(hole.tee.position, target, hole.green.center)
    expect(measured.toTarget).toBeGreaterThan(180)
    expect(measured.toGreen).toBeGreaterThan(180)
    expect(measured.toTarget + measured.toGreen).toBeGreaterThan(450)
  })
})
