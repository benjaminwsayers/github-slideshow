import type { LatLng } from '../course/types'
import {
  alongTrackYards,
  interpolate,
  pointInPolygon,
  samplePolygon,
  yardsBetween,
} from '../geo/distance'

export type MapperSource = 'osm-draft' | 'manual' | 'verified'
export type HoleConfidence = 'verified' | 'check' | 'missing'
export type MapperPinId = 'tee' | 'fairway' | 'front' | 'center' | 'back'

export const YARDAGE_DELTA_LIMIT = 15
export const GREEN_DEPTH_MIN_YDS = 10
export const GREEN_DEPTH_MAX_YDS = 65

export interface MapperHole {
  number: number
  name: string
  par: number
  si: number
  cardYards: number
  yards?: { white: number; yellow: number; red: number }
  notes?: string
  tee?: LatLng
  fairway?: LatLng
  greenFront?: LatLng
  greenCenter?: LatLng
  greenBack?: LatLng
  greenPolygon?: LatLng[]
  signedOff?: boolean
  verifiedAt?: string
  source?: MapperSource
}

export interface MapperCourse {
  id?: string
  name: string
  location?: string
  clubhouse?: LatLng
  source?: MapperSource
  holes: MapperHole[]
}

export interface HoleAudit {
  number: number
  par: number
  cardYards: number
  mappedYards: number | null
  deltaYards: number | null
  greenDepthYards: number | null
  status: HoleConfidence
  reason: string
  signedOff: boolean
}

export interface CourseAudit {
  name: string
  holes: HoleAudit[]
  verified: number
  check: number
  missing: number
  signedOff: number
}

interface UnknownRecord {
  [key: string]: unknown
}

export function haversineYards(a: LatLng, b: LatLng): number {
  return yardsBetween(a, b)
}

export function holeLengthYards(hole: MapperHole): number | null {
  if (!hole.tee || !hole.greenCenter) return null
  if (hole.fairway) {
    return haversineYards(hole.tee, hole.fairway) + haversineYards(hole.fairway, hole.greenCenter)
  }
  return haversineYards(hole.tee, hole.greenCenter)
}

export function greenDepthYards(hole: MapperHole): number | null {
  if (!hole.greenFront || !hole.greenBack) return null
  return haversineYards(hole.greenFront, hole.greenBack)
}

export function yardageDelta(mappedYards: number, cardYards: number): number {
  return mappedYards - cardYards
}

export function requiredPins(hole: MapperHole): MapperPinId[] {
  if (hole.par >= 4) return ['tee', 'fairway', 'front', 'center', 'back']
  return ['tee', 'front', 'center', 'back']
}

export function pinPoint(hole: MapperHole, pin: MapperPinId): LatLng | undefined {
  switch (pin) {
    case 'tee':
      return hole.tee
    case 'fairway':
      return hole.fairway
    case 'front':
      return hole.greenFront
    case 'center':
      return hole.greenCenter
    case 'back':
      return hole.greenBack
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

export function missingRequiredReason(hole: MapperHole): string | null {
  const missing = requiredPins(hole).filter((pin) => pinPoint(hole, pin) == null)
  if (missing.length === 0) return null
  return `Missing ${missing.map(pinLabel).join(', ')}`
}

export function pinLabel(pin: MapperPinId): string {
  switch (pin) {
    case 'tee':
      return 'tee'
    case 'fairway':
      return 'fairway'
    case 'front':
      return 'front green'
    case 'center':
      return 'centre green'
    case 'back':
      return 'back green'
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

export function classifyHole(hole: MapperHole): HoleAudit {
  const mapped = holeLengthYards(hole)
  const depth = greenDepthYards(hole)
  const missing = missingRequiredReason(hole)
  const signedOff = Boolean(hole.signedOff)

  if (missing || mapped == null || depth == null) {
    return {
      number: hole.number,
      par: hole.par,
      cardYards: hole.cardYards,
      mappedYards: mapped == null ? null : roundYards(mapped),
      deltaYards: mapped == null ? null : roundYards(yardageDelta(mapped, hole.cardYards)),
      greenDepthYards: depth == null ? null : roundYards(depth),
      status: 'missing',
      reason: missing ?? 'Missing required coordinates',
      signedOff,
    }
  }

  const mappedYards = roundYards(mapped)
  const deltaYards = roundYards(yardageDelta(mapped, hole.cardYards))
  const greenDepth = roundYards(depth)
  const reasons: string[] = []
  if (Math.abs(deltaYards) > YARDAGE_DELTA_LIMIT) {
    reasons.push(`Yardage Δ ${formatDelta(deltaYards)} yds`)
  }
  if (greenDepth < GREEN_DEPTH_MIN_YDS || greenDepth > GREEN_DEPTH_MAX_YDS) {
    reasons.push(`Green depth ${greenDepth} yds`)
  }

  if (reasons.length > 0) {
    return {
      number: hole.number,
      par: hole.par,
      cardYards: hole.cardYards,
      mappedYards,
      deltaYards,
      greenDepthYards: greenDepth,
      status: 'check',
      reason: reasons.join('; '),
      signedOff,
    }
  }

  return {
    number: hole.number,
    par: hole.par,
    cardYards: hole.cardYards,
    mappedYards,
    deltaYards,
    greenDepthYards: greenDepth,
    status: 'verified',
    reason: 'Within 15 yds and green depth 10–65 yds',
    signedOff,
  }
}

export function auditCourse(course: MapperCourse): CourseAudit {
  const holes = course.holes.map(classifyHole)
  return {
    name: course.name,
    holes,
    verified: holes.filter((hole) => hole.status === 'verified').length,
    check: holes.filter((hole) => hole.status === 'check').length,
    missing: holes.filter((hole) => hole.status === 'missing').length,
    signedOff: holes.filter((hole) => hole.signedOff).length,
  }
}

export function holeStripStatus(hole: MapperHole): 'signed' | 'ok' | 'check' {
  if (hole.signedOff) return 'signed'
  const audit = classifyHole(hole)
  switch (audit.status) {
    case 'verified':
      return 'ok'
    case 'check':
    case 'missing':
      return 'check'
    default: {
      const exhaustive: never = audit.status
      return exhaustive
    }
  }
}

export function nextUnverifiedHole(course: MapperCourse, current: number): number {
  const ordered = [
    ...course.holes.filter((hole) => hole.number > current),
    ...course.holes.filter((hole) => hole.number <= current),
  ]
  const next = ordered.find((hole) => !hole.signedOff)
  return next?.number ?? current
}

export function signOffHole(course: MapperCourse, holeNumber: number, at = new Date().toISOString()): MapperCourse {
  return {
    ...course,
    holes: course.holes.map((hole) =>
      hole.number === holeNumber
        ? { ...hole, signedOff: true, verifiedAt: at, source: 'verified' }
        : hole,
    ),
  }
}

export function updateHole(course: MapperCourse, holeNumber: number, patch: Partial<MapperHole>): MapperCourse {
  return {
    ...course,
    holes: course.holes.map((hole) => (hole.number === holeNumber ? { ...hole, ...patch } : hole)),
  }
}

export function setPin(hole: MapperHole, pin: MapperPinId, point: LatLng): MapperHole {
  switch (pin) {
    case 'tee':
      return { ...hole, tee: point, signedOff: false, source: hole.source === 'osm-draft' ? 'manual' : hole.source }
    case 'fairway':
      return { ...hole, fairway: point, signedOff: false, source: hole.source === 'osm-draft' ? 'manual' : hole.source }
    case 'front':
      return { ...hole, greenFront: point, signedOff: false, source: hole.source === 'osm-draft' ? 'manual' : hole.source }
    case 'center':
      return { ...hole, greenCenter: point, signedOff: false, source: hole.source === 'osm-draft' ? 'manual' : hole.source }
    case 'back':
      return { ...hole, greenBack: point, signedOff: false, source: hole.source === 'osm-draft' ? 'manual' : hole.source }
    default: {
      const exhaustive: never = pin
      return exhaustive
    }
  }
}

export function greenEndsAlongApproach(
  approachFrom: LatLng,
  polygon: LatLng[],
  fallbackCenter: LatLng,
): { front: LatLng; back: LatLng; center: LatLng; depthYards: number } {
  const samples = polygon.length > 0 ? samplePolygon(polygon, 1.5) : [fallbackCenter]
  let front = samples[0] ?? fallbackCenter
  let back = samples[0] ?? fallbackCenter
  let minAlong = Number.POSITIVE_INFINITY
  let maxAlong = Number.NEGATIVE_INFINITY
  for (const point of samples) {
    const along = alongTrackYards(point, approachFrom, fallbackCenter)
    if (along < minAlong) {
      minAlong = along
      front = point
    }
    if (along > maxAlong) {
      maxAlong = along
      back = point
    }
  }
  return {
    front,
    back,
    center: fallbackCenter,
    depthYards: haversineYards(front, back),
  }
}

export function deriveFairwayLanding(
  tee: LatLng,
  green: LatLng,
  par: number,
  fairways: Array<{ center: LatLng; polygon: LatLng[] }>,
): LatLng | undefined {
  if (par < 4) return undefined
  const holeLen = haversineYards(tee, green)
  if (holeLen < 40) return interpolate(tee, green, 0.55)
  const targetAlong = par >= 5 ? Math.min(250, holeLen * 0.48) : Math.min(230, holeLen * 0.62)
  const t = Math.max(0.28, Math.min(0.72, targetAlong / holeLen))
  const aim = interpolate(tee, green, t)

  let best: { point: LatLng; score: number } | null = null
  for (const fairway of fairways) {
    const candidate = nearestPointOnFairway(aim, fairway)
    const offLine = Math.abs(crossTrackApprox(candidate, tee, green))
    const along = alongTrackYards(candidate, tee, green)
    if (along < 40 || along > holeLen - 30) continue
    const score = offLine + Math.abs(along - targetAlong) * 0.15
    if (!best || score < best.score) best = { point: candidate, score }
  }
  if (best && best.score < 45) return best.point
  return aim
}

export function completeHoleGeometry(
  hole: MapperHole,
  fairways: Array<{ center: LatLng; polygon: LatLng[] }> = [],
): MapperHole {
  const next: MapperHole = { ...hole }
  if (next.tee && next.greenCenter && next.par >= 4 && !next.fairway) {
    next.fairway = deriveFairwayLanding(next.tee, next.greenCenter, next.par, fairways)
  }
  const approachFrom = next.fairway ?? next.tee
  if (approachFrom && next.greenCenter && next.greenPolygon && next.greenPolygon.length > 0) {
    const ends = greenEndsAlongApproach(approachFrom, next.greenPolygon, next.greenCenter)
    if (!next.greenFront) next.greenFront = ends.front
    if (!next.greenBack) next.greenBack = ends.back
  } else if (approachFrom && next.greenCenter) {
    if (!next.greenFront) next.greenFront = interpolate(approachFrom, next.greenCenter, 0.97)
    if (!next.greenBack) {
      const extra = interpolate(next.greenCenter, approachFrom, -0.04)
      next.greenBack = extra
    }
  }
  return next
}

export function parseMapperCourse(raw: unknown): MapperCourse {
  if (!isRecord(raw)) throw new Error('Course JSON must be an object')
  if (isNewMillsFile(raw)) return completeCourse(fromNewMills(raw))
  if (Array.isArray(raw.holes)) return completeCourse(fromMapperShape(raw))
  throw new Error('Unrecognised course JSON. Expected New Mills course data or mapper holes.')
}

export function serializeMapperCourse(course: MapperCourse): MapperCourse {
  return {
    id: course.id,
    name: course.name,
    location: course.location,
    clubhouse: course.clubhouse,
    source: course.source,
    holes: course.holes.map((hole) => ({
      number: hole.number,
      name: hole.name,
      par: hole.par,
      si: hole.si,
      cardYards: hole.cardYards,
      yards: hole.yards,
      notes: hole.notes,
      tee: hole.tee,
      fairway: hole.fairway,
      greenFront: hole.greenFront,
      greenCenter: hole.greenCenter,
      greenBack: hole.greenBack,
      greenPolygon: hole.greenPolygon,
      signedOff: hole.signedOff,
      verifiedAt: hole.verifiedAt,
      source: hole.source,
    })),
  }
}

export function mapperCourseToJson(course: MapperCourse): string {
  return `${JSON.stringify(serializeMapperCourse(course), null, 2)}\n`
}

export function formatAuditTable(audit: CourseAudit): string {
  const header = padRow(['Hole', 'Par', 'Card', 'Map', 'Δ', 'Depth', 'Status', 'Reason'])
  const lines = audit.holes.map((hole) =>
    padRow([
      String(hole.number),
      String(hole.par),
      String(hole.cardYards),
      hole.mappedYards == null ? '—' : String(hole.mappedYards),
      hole.deltaYards == null ? '—' : formatDelta(hole.deltaYards),
      hole.greenDepthYards == null ? '—' : String(hole.greenDepthYards),
      hole.status,
      hole.reason,
    ]),
  )
  return [
    `${audit.name}`,
    header,
    ...lines,
    `verified ${audit.verified}  check ${audit.check}  missing ${audit.missing}  signed off ${audit.signedOff}`,
  ].join('\n')
}

export function roundYards(value: number): number {
  return Math.round(value)
}

export function formatDelta(value: number): string {
  if (value > 0) return `+${value}`
  return String(value)
}

function completeCourse(course: MapperCourse): MapperCourse {
  return {
    ...course,
    holes: course.holes
      .slice()
      .sort((a, b) => a.number - b.number)
      .map((hole) => completeHoleGeometry(hole)),
  }
}

function fromNewMills(raw: UnknownRecord): MapperCourse {
  const course = isRecord(raw.course) ? raw.course : {}
  const features = isRecord(raw.features) ? raw.features : {}
  const fairways = readPolygons(features.fairways)
  const holesRaw = Array.isArray(raw.holes) ? raw.holes : []
  const holes = holesRaw.map((item, index) => fromNewMillsHole(item, index, fairways))
  return {
    id: 'new-mills',
    name: readString(course.name) ?? 'New Mills Golf Club',
    location: readString(course.location),
    clubhouse: readLatLng(course.clubhouse),
    source: 'manual',
    holes,
  }
}

function fromNewMillsHole(
  raw: unknown,
  index: number,
  fairways: Array<{ center: LatLng; polygon: LatLng[] }>,
): MapperHole {
  const hole = isRecord(raw) ? raw : {}
  const yards = isRecord(hole.yards) ? hole.yards : {}
  const white = readNumber(yards.white) ?? 0
  const yellow = readNumber(yards.yellow) ?? white
  const red = readNumber(yards.red) ?? white
  const tee = isRecord(hole.tee) ? readLatLng(hole.tee.backTeeApprox) ?? readLatLng(hole.tee.position) : readLatLng(hole.tee)
  const green = isRecord(hole.green) ? hole.green : {}
  const greenCenter = readLatLng(green.center)
  const greenPolygon = readPolygon(green.polygon)
  const par = readNumber(hole.par) ?? 4
  const mapped: MapperHole = {
    number: readNumber(hole.number) ?? index + 1,
    name: readString(hole.name) ?? `Hole ${index + 1}`,
    par,
    si: readNumber(hole.si) ?? index + 1,
    cardYards: white,
    yards: { white, yellow, red },
    notes: readString(hole.notes),
    tee,
    greenCenter,
    greenPolygon,
    signedOff: hole.signedOff === true,
    verifiedAt: readString(hole.verifiedAt),
    source: readSource(hole.source) ?? 'manual',
  }
  return completeHoleGeometry(mapped, fairways)
}

function fromMapperShape(raw: UnknownRecord): MapperCourse {
  const holesRaw = Array.isArray(raw.holes) ? raw.holes : []
  return {
    id: readString(raw.id),
    name: readString(raw.name) ?? readString(isRecord(raw.course) ? raw.course.name : undefined) ?? 'Mapped course',
    location: readString(raw.location),
    clubhouse: readLatLng(raw.clubhouse),
    source: readSource(raw.source),
    holes: holesRaw.map((item, index) => fromMapperHole(item, index)),
  }
}

function fromMapperHole(raw: unknown, index: number): MapperHole {
  const hole = isRecord(raw) ? raw : {}
  const yards = isRecord(hole.yards) ? hole.yards : undefined
  const cardYards =
    readNumber(hole.cardYards) ??
    readNumber(hole.yards) ??
    (yards ? readNumber(yards.white) : undefined) ??
    0
  const green = isRecord(hole.green) ? hole.green : {}
  return {
    number: readNumber(hole.number) ?? index + 1,
    name: readString(hole.name) ?? `Hole ${index + 1}`,
    par: readNumber(hole.par) ?? 4,
    si: readNumber(hole.si) ?? index + 1,
    cardYards,
    yards: yards
      ? {
          white: readNumber(yards.white) ?? cardYards,
          yellow: readNumber(yards.yellow) ?? cardYards,
          red: readNumber(yards.red) ?? cardYards,
        }
      : undefined,
    notes: readString(hole.notes),
    tee: readLatLng(hole.tee) ?? (isRecord(hole.tee) ? readLatLng(hole.tee.position) ?? readLatLng(hole.tee.backTeeApprox) : undefined),
    fairway: readLatLng(hole.fairway),
    greenFront: readLatLng(hole.greenFront) ?? readLatLng(hole.front),
    greenCenter: readLatLng(hole.greenCenter) ?? readLatLng(hole.center) ?? readLatLng(green.center),
    greenBack: readLatLng(hole.greenBack) ?? readLatLng(hole.back),
    greenPolygon: readPolygon(hole.greenPolygon) ?? readPolygon(green.polygon),
    signedOff: hole.signedOff === true,
    verifiedAt: readString(hole.verifiedAt),
    source: readSource(hole.source),
  }
}

function isNewMillsFile(raw: UnknownRecord): boolean {
  if (!isRecord(raw.course) || !Array.isArray(raw.holes) || raw.holes.length === 0) return false
  const first = raw.holes[0]
  if (!isRecord(first)) return false
  const tee = first.tee
  const green = first.green
  return isRecord(tee) && ('backTeeApprox' in tee || 'position' in tee) && isRecord(green) && 'center' in green
}

function nearestPointOnFairway(
  aim: LatLng,
  fairway: { center: LatLng; polygon: LatLng[] },
): LatLng {
  if (fairway.polygon.length > 0 && pointInPolygon(aim, fairway.polygon)) return aim
  const samples = fairway.polygon.length > 0 ? samplePolygon(fairway.polygon, 4) : [fairway.center]
  let best = fairway.center
  let bestYards = haversineYards(aim, best)
  for (const point of samples) {
    const yards = haversineYards(aim, point)
    if (yards < bestYards) {
      best = point
      bestYards = yards
    }
  }
  return best
}

function crossTrackApprox(point: LatLng, start: LatLng, end: LatLng): number {
  const hole = haversineYards(start, end)
  if (hole === 0) return haversineYards(point, start)
  const a = haversineYards(start, point)
  const b = haversineYards(point, end)
  const s = (a + b + hole) / 2
  const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - hole)))
  return (2 * area) / hole
}

function readPolygons(raw: unknown): Array<{ center: LatLng; polygon: LatLng[] }> {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (!isRecord(item)) return null
      const center = readLatLng(item.center)
      const polygon = readPolygon(item.polygon) ?? []
      if (!center) return null
      return { center, polygon }
    })
    .filter((item): item is { center: LatLng; polygon: LatLng[] } => item != null)
}

function readPolygon(raw: unknown): LatLng[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const points = raw.map(readLatLng).filter((point): point is LatLng => point != null)
  return points.length > 0 ? points : undefined
}

export function readLatLng(raw: unknown): LatLng | undefined {
  if (Array.isArray(raw) && raw.length >= 2) {
    const lat = readNumber(raw[0])
    const lng = readNumber(raw[1])
    if (lat == null || lng == null) return undefined
    return { lat, lng }
  }
  if (!isRecord(raw)) return undefined
  const lat = readNumber(raw.lat)
  const lng = readNumber(raw.lng)
  if (lat == null || lng == null) return undefined
  return { lat, lng }
}

function readSource(raw: unknown): MapperSource | undefined {
  if (raw === 'osm-draft' || raw === 'manual' || raw === 'verified') return raw
  return undefined
}

function readString(raw: unknown): string | undefined {
  return typeof raw === 'string' && raw.trim() ? raw : undefined
}

function readNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim() && Number.isFinite(Number(raw))) return Number(raw)
  return undefined
}

function isRecord(raw: unknown): raw is UnknownRecord {
  return typeof raw === 'object' && raw != null && !Array.isArray(raw)
}

function padRow(cells: string[]): string {
  const widths = [4, 3, 4, 4, 4, 5, 9, 36]
  return cells
    .map((cell, index) => cell.padEnd(widths[index] ?? cell.length))
    .join('  ')
    .trimEnd()
}
