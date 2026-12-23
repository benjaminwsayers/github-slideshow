import raw from '../data/new-mills.json'
import type {
  CourseData,
  CourseProvider,
  LatLng,
  MappingConfidence,
  NearbyBunker,
  PolygonFeature,
} from './types'

type Pair = [number, number]

interface RawPolygon {
  osmId: number
  center: Pair
  polygon: Pair[]
}

interface RawHole {
  number: number
  name: string
  par: number
  si: number
  yards: { white: number; yellow: number; red: number }
  notes: string
  tee: {
    backTeeApprox: Pair
    backTeeSource: string
    osmTeeId?: number
  }
  green: RawPolygon & { osmTag?: string }
  mappingConfidence: MappingConfidence
  mappingNote?: string
  nearbyBunkers: Array<RawPolygon & { distanceToGreenCenterYds: number }>
}

interface RawCourseFile {
  course: {
    name: string
    location: string
    clubhouse: Pair
    holes: number
    par: number
    tees: {
      white: { yards: number; par: number; sss: number; courseRating: number; slope: number }
      yellow: { yards: number; par: number; sss: number; courseRating: number; slope: number }
      red: {
        yards: number
        par: number
        sss: number
        courseRatingMen: number
        slopeMen: number
      }
    }
    attribution: string
  }
  holes: RawHole[]
  features: {
    boundary: Pair[]
    greens: RawPolygon[]
    bunkers: RawPolygon[]
    fairways: RawPolygon[]
    tees: RawPolygon[]
    water: RawPolygon[]
    streams: Pair[][]
    probablePracticeGreen?: RawPolygon
  }
}

function ll(pair: Pair): LatLng {
  return { lat: pair[0], lng: pair[1] }
}

function polygon(feature: RawPolygon): PolygonFeature {
  return {
    osmId: feature.osmId,
    center: ll(feature.center),
    polygon: feature.polygon.map(ll),
  }
}

function bunker(feature: RawPolygon & { distanceToGreenCenterYds: number }): NearbyBunker {
  return {
    ...polygon(feature),
    distanceToGreenCenterYds: feature.distanceToGreenCenterYds,
  }
}

function toCourseData(file: RawCourseFile): CourseData {
  const red = file.course.tees.red
  return {
    id: 'new-mills',
    name: file.course.name,
    location: file.course.location,
    clubhouse: ll(file.course.clubhouse),
    holesCount: file.course.holes,
    par: file.course.par,
    ratings: {
      white: {
        yards: file.course.tees.white.yards,
        par: file.course.tees.white.par,
        sss: file.course.tees.white.sss,
        courseRating: file.course.tees.white.courseRating,
        slope: file.course.tees.white.slope,
      },
      yellow: {
        yards: file.course.tees.yellow.yards,
        par: file.course.tees.yellow.par,
        sss: file.course.tees.yellow.sss,
        courseRating: file.course.tees.yellow.courseRating,
        slope: file.course.tees.yellow.slope,
      },
      red: {
        yards: red.yards,
        par: red.par,
        sss: red.sss,
        courseRating: red.courseRatingMen,
        slope: red.slopeMen,
      },
    },
    holes: file.holes.map((hole) => ({
      number: hole.number,
      name: hole.name,
      par: hole.par,
      si: hole.si,
      yards: hole.yards,
      notes: hole.notes,
      tee: {
        position: ll(hole.tee.backTeeApprox),
        osmTeeId: hole.tee.osmTeeId,
        source: hole.tee.backTeeSource,
      },
      green: polygon(hole.green),
      nearbyBunkers: hole.nearbyBunkers.map(bunker),
      mappingConfidence: hole.mappingConfidence,
      mappingNote: hole.mappingNote,
    })),
    features: {
      boundary: file.features.boundary.map(ll),
      greens: file.features.greens.map(polygon),
      bunkers: file.features.bunkers.map(polygon),
      fairways: file.features.fairways.map(polygon),
      tees: file.features.tees.map(polygon),
      water: file.features.water.map(polygon),
      streams: file.features.streams.map((line) => line.map(ll)),
      practiceGreen: file.features.probablePracticeGreen
        ? polygon(file.features.probablePracticeGreen)
        : undefined,
    },
    attribution: file.course.attribution,
  }
}

const course = toCourseData(raw as unknown as RawCourseFile)

export const newMillsCourseProvider: CourseProvider = {
  id: 'new-mills-osm',
  getCourse() {
    return course
  },
}

export function getNewMillsCourse(): CourseData {
  return course
}
