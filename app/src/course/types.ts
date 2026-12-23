export type TeeColor = 'white' | 'yellow' | 'red'

export type MappingConfidence = 'high' | 'needs_confirmation'

export interface LatLng {
  lat: number
  lng: number
}

export interface PolygonFeature {
  osmId: number
  center: LatLng
  polygon: LatLng[]
}

export interface NearbyBunker extends PolygonFeature {
  distanceToGreenCenterYds: number
}

export interface HoleTee {
  position: LatLng
  osmTeeId?: number
  source: string
}

export interface HoleData {
  number: number
  name: string
  par: number
  si: number
  yards: Record<TeeColor, number>
  notes: string
  tee: HoleTee
  green: PolygonFeature
  nearbyBunkers: NearbyBunker[]
  mappingConfidence: MappingConfidence
  mappingNote?: string
}

export interface TeeRating {
  yards: number
  par: number
  sss: number
  courseRating: number
  slope: number
}

export interface CourseRatings {
  white: TeeRating
  yellow: TeeRating
  red: TeeRating
}

export interface CourseFeatures {
  boundary: LatLng[]
  greens: PolygonFeature[]
  bunkers: PolygonFeature[]
  fairways: PolygonFeature[]
  tees: PolygonFeature[]
  water: PolygonFeature[]
  streams: LatLng[][]
  practiceGreen?: PolygonFeature
}

export interface CourseData {
  id: string
  name: string
  location: string
  clubhouse: LatLng
  holesCount: number
  par: number
  ratings: CourseRatings
  holes: HoleData[]
  features: CourseFeatures
  attribution: string
}

export interface CourseProvider {
  readonly id: string
  getCourse(): CourseData | Promise<CourseData>
}
