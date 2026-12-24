#!/usr/bin/env node
/**
 * Agent-first OSM golf course draft + offline audit.
 *
 *   node app/scripts/draft-course.mjs --name "New Mills Golf Club" --lat 53.3753 --lng -2.0093
 *   node app/scripts/draft-course.mjs --audit app/src/data/new-mills.json
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const EARTH_RADIUS_M = 6371000
const METERS_TO_YARDS = 1.0936133
const YARDAGE_DELTA_LIMIT = 15
const GREEN_DEPTH_MIN_YDS = 10
const GREEN_DEPTH_MAX_YDS = 65
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function haversineYards(a, b) {
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const dLat = lat2 - lat1
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))) * METERS_TO_YARDS
}

function interpolate(a, b, t) {
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }
}

function toLocalMeters(point, origin) {
  const north = (point.lat - origin.lat) * 111320
  const east = (point.lng - origin.lng) * 111320 * Math.cos(toRad(origin.lat))
  return { east, north }
}

function alongTrackYards(point, start, end) {
  const p = toLocalMeters(point, start)
  const e = toLocalMeters(end, start)
  const len = Math.hypot(e.east, e.north)
  if (len === 0) return 0
  return ((p.east * e.east + p.north * e.north) / len) * METERS_TO_YARDS
}

function pointInPolygon(point, polygon) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i]
    const pj = polygon[j]
    const intersect =
      pi.lng > point.lng !== pj.lng > point.lng &&
      point.lat < ((pj.lat - pi.lat) * (point.lng - pi.lng)) / (pj.lng - pi.lng + Number.EPSILON) + pi.lat
    if (intersect) inside = !inside
  }
  return inside
}

function samplePolygon(polygon, stepYards = 2) {
  if (!polygon.length) return []
  const samples = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    samples.push(a)
    const edge = haversineYards(a, b)
    const steps = Math.max(1, Math.ceil(edge / stepYards))
    for (let s = 1; s < steps; s++) samples.push(interpolate(a, b, s / steps))
  }
  return samples
}

function centroid(points) {
  if (!points.length) return null
  const sum = points.reduce((acc, point) => ({ lat: acc.lat + point.lat, lng: acc.lng + point.lng }), {
    lat: 0,
    lng: 0,
  })
  return { lat: sum.lat / points.length, lng: sum.lng / points.length }
}

function readLatLng(raw) {
  if (Array.isArray(raw) && raw.length >= 2 && Number.isFinite(Number(raw[0])) && Number.isFinite(Number(raw[1]))) {
    return { lat: Number(raw[0]), lng: Number(raw[1]) }
  }
  if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.lat)) && Number.isFinite(Number(raw.lng))) {
    return { lat: Number(raw.lat), lng: Number(raw.lng) }
  }
  return null
}

function holeLengthYards(hole) {
  if (!hole.tee || !hole.greenCenter) return null
  if (hole.fairway) return haversineYards(hole.tee, hole.fairway) + haversineYards(hole.fairway, hole.greenCenter)
  return haversineYards(hole.tee, hole.greenCenter)
}

function greenDepthYards(hole) {
  if (!hole.greenFront || !hole.greenBack) return null
  return haversineYards(hole.greenFront, hole.greenBack)
}

function requiredPins(hole) {
  return hole.par >= 4 ? ['tee', 'fairway', 'greenFront', 'greenCenter', 'greenBack'] : ['tee', 'greenFront', 'greenCenter', 'greenBack']
}

function classifyHole(hole) {
  const mapped = holeLengthYards(hole)
  const depth = greenDepthYards(hole)
  const missing = requiredPins(hole).filter((key) => !hole[key])
  if (missing.length || mapped == null || depth == null) {
    return {
      number: hole.number,
      par: hole.par,
      cardYards: hole.cardYards,
      mappedYards: mapped == null ? null : Math.round(mapped),
      deltaYards: mapped == null ? null : Math.round(mapped - hole.cardYards),
      greenDepthYards: depth == null ? null : Math.round(depth),
      status: 'missing',
      reason: missing.length ? `Missing ${missing.join(', ')}` : 'Missing required coordinates',
    }
  }
  const mappedYards = Math.round(mapped)
  const deltaYards = Math.round(mapped - hole.cardYards)
  const greenDepth = Math.round(depth)
  const reasons = []
  if (Math.abs(deltaYards) > YARDAGE_DELTA_LIMIT) reasons.push(`Yardage Δ ${deltaYards > 0 ? '+' : ''}${deltaYards} yds`)
  if (greenDepth < GREEN_DEPTH_MIN_YDS || greenDepth > GREEN_DEPTH_MAX_YDS) reasons.push(`Green depth ${greenDepth} yds`)
  return {
    number: hole.number,
    par: hole.par,
    cardYards: hole.cardYards,
    mappedYards,
    deltaYards,
    greenDepthYards: greenDepth,
    status: reasons.length ? 'check' : 'verified',
    reason: reasons.length ? reasons.join('; ') : 'Within 15 yds and green depth 10–65 yds',
  }
}

function formatDelta(value) {
  return value > 0 ? `+${value}` : String(value)
}

function printAudit(course) {
  const holes = course.holes.map(classifyHole)
  const header = ['Hole', 'Par', 'Card', 'Map', 'Δ', 'Depth', 'Status', 'Reason']
  console.log(course.name)
  console.log(header.map((cell, i) => cell.padEnd([4, 3, 4, 4, 4, 5, 9, 36][i])).join('  ').trimEnd())
  for (const hole of holes) {
    const cells = [
      String(hole.number),
      String(hole.par),
      String(hole.cardYards ?? '—'),
      hole.mappedYards == null ? '—' : String(hole.mappedYards),
      hole.deltaYards == null ? '—' : formatDelta(hole.deltaYards),
      hole.greenDepthYards == null ? '—' : String(hole.greenDepthYards),
      hole.status,
      hole.reason,
    ]
    console.log(cells.map((cell, i) => cell.padEnd([4, 3, 4, 4, 4, 5, 9, 36][i])).join('  ').trimEnd())
  }
  const verified = holes.filter((hole) => hole.status === 'verified').length
  const check = holes.filter((hole) => hole.status === 'check').length
  const missing = holes.filter((hole) => hole.status === 'missing').length
  console.log(`verified ${verified}  check ${check}  missing ${missing}`)
  return holes
}

function parseCourseFile(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Course JSON must be an object')
  if (raw.course && Array.isArray(raw.holes) && raw.holes[0]?.green?.center) {
    return fromNewMills(raw)
  }
  if (Array.isArray(raw.holes)) return fromMapperShape(raw)
  throw new Error('Unrecognised course JSON')
}

function fromNewMills(raw) {
  const fairways = (raw.features?.fairways ?? []).map((item) => ({
    center: readLatLng(item.center),
    polygon: (item.polygon ?? []).map(readLatLng).filter(Boolean),
  }))
  return {
    name: raw.course?.name ?? 'Mapped course',
    location: raw.course?.location,
    clubhouse: readLatLng(raw.course?.clubhouse),
    source: 'manual',
    holes: raw.holes.map((hole, index) => completeHole(fromNewMillsHole(hole, index), fairways)),
  }
}

function fromNewMillsHole(hole, index) {
  const white = Number(hole.yards?.white ?? 0)
  return {
    number: Number(hole.number ?? index + 1),
    name: hole.name ?? `Hole ${index + 1}`,
    par: Number(hole.par ?? 4),
    si: Number(hole.si ?? index + 1),
    cardYards: white,
    yards: hole.yards,
    notes: hole.notes,
    tee: readLatLng(hole.tee?.backTeeApprox) ?? readLatLng(hole.tee?.position) ?? readLatLng(hole.tee),
    greenCenter: readLatLng(hole.green?.center),
    greenPolygon: (hole.green?.polygon ?? []).map(readLatLng).filter(Boolean),
    signedOff: hole.signedOff === true,
    verifiedAt: hole.verifiedAt,
    source: hole.source ?? 'manual',
  }
}

function fromMapperShape(raw) {
  return {
    name: raw.name ?? raw.course?.name ?? 'Mapped course',
    location: raw.location,
    clubhouse: readLatLng(raw.clubhouse),
    source: raw.source,
    holes: raw.holes.map((hole, index) => completeHole(fromMapperHole(hole, index))),
  }
}

function fromMapperHole(hole, index) {
  const cardYards = Number(hole.cardYards ?? hole.yards?.white ?? hole.yards ?? 0)
  return {
    number: Number(hole.number ?? index + 1),
    name: hole.name ?? `Hole ${index + 1}`,
    par: Number(hole.par ?? 4),
    si: Number(hole.si ?? index + 1),
    cardYards,
    yards: hole.yards,
    notes: hole.notes,
    tee: readLatLng(hole.tee) ?? readLatLng(hole.tee?.position) ?? readLatLng(hole.tee?.backTeeApprox),
    fairway: readLatLng(hole.fairway),
    greenFront: readLatLng(hole.greenFront) ?? readLatLng(hole.front),
    greenCenter: readLatLng(hole.greenCenter) ?? readLatLng(hole.center) ?? readLatLng(hole.green?.center),
    greenBack: readLatLng(hole.greenBack) ?? readLatLng(hole.back),
    greenPolygon: (hole.greenPolygon ?? hole.green?.polygon ?? []).map(readLatLng).filter(Boolean),
    signedOff: hole.signedOff === true,
    verifiedAt: hole.verifiedAt,
    source: hole.source,
  }
}

function completeHole(hole, fairways = []) {
  const next = { ...hole }
  if (next.tee && next.greenCenter && next.par >= 4 && !next.fairway) {
    next.fairway = deriveFairwayLanding(next.tee, next.greenCenter, next.par, fairways)
  }
  const approachFrom = next.fairway ?? next.tee
  if (approachFrom && next.greenCenter && next.greenPolygon?.length) {
    const ends = greenEndsAlongApproach(approachFrom, next.greenPolygon, next.greenCenter)
    if (!next.greenFront) next.greenFront = ends.front
    if (!next.greenBack) next.greenBack = ends.back
  }
  return next
}

function greenEndsAlongApproach(approachFrom, polygon, fallbackCenter) {
  const samples = polygon.length ? samplePolygon(polygon, 1.5) : [fallbackCenter]
  let front = samples[0] ?? fallbackCenter
  let back = samples[0] ?? fallbackCenter
  let minAlong = Infinity
  let maxAlong = -Infinity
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
  return { front, back }
}

function deriveFairwayLanding(tee, green, par, fairways) {
  const holeLen = haversineYards(tee, green)
  if (holeLen < 40) return interpolate(tee, green, 0.55)
  const targetAlong = par >= 5 ? Math.min(250, holeLen * 0.48) : Math.min(230, holeLen * 0.62)
  const t = Math.max(0.28, Math.min(0.72, targetAlong / holeLen))
  const aim = interpolate(tee, green, t)
  let best = null
  for (const fairway of fairways) {
    if (!fairway.center) continue
    const candidate = nearestPointOnFairway(aim, fairway)
    const along = alongTrackYards(candidate, tee, green)
    if (along < 40 || along > holeLen - 30) continue
    const offLine = Math.abs(haversineYards(candidate, interpolate(tee, green, along / holeLen)))
    const score = offLine + Math.abs(along - targetAlong) * 0.15
    if (!best || score < best.score) best = { point: candidate, score }
  }
  if (best && best.score < 45) return best.point
  return aim
}

function nearestPointOnFairway(aim, fairway) {
  if (fairway.polygon?.length && pointInPolygon(aim, fairway.polygon)) return aim
  const samples = fairway.polygon?.length ? samplePolygon(fairway.polygon, 4) : [fairway.center]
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

function parseArgs(argv) {
  const args = { radius: 1200 }
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    const next = argv[i + 1]
    switch (token) {
      case '--audit':
        args.audit = next
        i++
        break
      case '--name':
        args.name = next
        i++
        break
      case '--lat':
        args.lat = Number(next)
        i++
        break
      case '--lng':
        args.lng = Number(next)
        i++
        break
      case '--radius':
        args.radius = Number(next)
        i++
        break
      case '--scorecard':
        args.scorecard = next
        i++
        break
      case '--out':
        args.out = next
        i++
        break
      case '--help':
      case '-h':
        args.help = true
        break
      default:
        if (token.startsWith('--')) throw new Error(`Unknown flag ${token}`)
    }
  }
  return args
}

function usage() {
  return `Usage:
  node app/scripts/draft-course.mjs --name "<Club Name>" --lat <lat> --lng <lng> [--radius 1200] [--scorecard <path.json>] [--out <path.json>]
  node app/scripts/draft-course.mjs --audit <course.json>`
}

function loadScorecard(path) {
  if (!path) return new Map()
  const raw = JSON.parse(readFileSync(resolve(path), 'utf8'))
  const holes = Array.isArray(raw) ? raw : raw.holes ?? []
  const map = new Map()
  for (const hole of holes) {
    const number = Number(hole.number ?? hole.hole)
    if (!Number.isFinite(number)) continue
    map.set(number, {
      par: hole.par != null ? Number(hole.par) : undefined,
      si: hole.si != null ? Number(hole.si) : undefined,
      cardYards: Number(hole.cardYards ?? hole.yards?.white ?? hole.yards ?? hole.yardage ?? 0) || undefined,
      name: hole.name,
    })
  }
  return map
}

async function queryOverpass(lat, lng, radius) {
  const query = `
    [out:json][timeout:90];
    (
      nwr["leisure"="golf_course"](around:${radius},${lat},${lng});
      nwr["golf"="hole"](around:${radius},${lat},${lng});
      nwr["golf"="green"](around:${radius},${lat},${lng});
      nwr["golf"="tee"](around:${radius},${lat},${lng});
      nwr["golf"="fairway"](around:${radius},${lat},${lng});
    );
    out geom;
  `
  let lastError = null
  for (const url of OVERPASS_URLS) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 25000)
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'new-mills-caddie-course-mapper/0.1 (github-slideshow)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!response.ok) {
        lastError = new Error(`Overpass ${url} HTTP ${response.status}`)
        continue
      }
      return await response.json()
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('Overpass query failed')
}

function wayPoints(element) {
  if (Array.isArray(element.geometry)) {
    return element.geometry.map((point) => ({ lat: point.lat, lng: point.lon }))
  }
  if (element.lat != null && element.lon != null) return [{ lat: element.lat, lng: element.lon }]
  if (element.center) return [{ lat: element.center.lat, lng: element.center.lon }]
  return []
}

function featureFrom(element) {
  const polygon = wayPoints(element)
  const center = centroid(polygon)
  if (!center) return null
  return {
    id: element.id,
    tags: element.tags ?? {},
    polygon,
    center,
  }
}

function holeRef(tags) {
  const raw = tags.ref ?? tags.hole ?? tags.name
  const match = String(raw ?? '').match(/\d+/)
  return match ? Number(match[0]) : null
}

function nearest(point, features) {
  let best = null
  for (const feature of features) {
    const yards = haversineYards(point, feature.center)
    if (!best || yards < best.yards) best = { feature, yards }
  }
  return best
}

function bearingDegrees(from, to) {
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const dLng = toRad(to.lng - from.lng)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function destinationPoint(from, bearingDeg, yards) {
  const distM = yards / METERS_TO_YARDS
  const brng = toRad(bearingDeg)
  const lat1 = toRad(from.lat)
  const lng1 = toRad(from.lng)
  const ang = distM / EARTH_RADIUS_M
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(brng))
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(ang) * Math.cos(lat1),
      Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2),
    )
  return { lat: (lat2 * 180) / Math.PI, lng: ((((lng2 * 180) / Math.PI) + 540) % 360) - 180 }
}

function closestOnSegment(point, a, b) {
  const dx = b.lng - a.lng
  const dy = b.lat - a.lat
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return a
  const t = Math.max(0, Math.min(1, ((point.lng - a.lng) * dx + (point.lat - a.lat) * dy) / len2))
  return { lat: a.lat + t * dy, lng: a.lng + t * dx }
}

function fairwayCorridorYards(tee, green, fairways) {
  if (!fairways.length) return 0
  let best = Infinity
  for (const fairway of fairways) {
    const points = fairway.polygon.length ? fairway.polygon : [fairway.center]
    for (const point of points) {
      const closest = closestOnSegment(point, tee, green)
      best = Math.min(best, haversineYards(point, closest))
    }
  }
  return best
}

function pickGreen(tee, cardYards, par, greens, extras, fairways, used) {
  const target = cardYards || (par >= 5 ? 500 : par === 3 ? 160 : 360)
  const pool = [...greens, ...extras].filter((item) => !used.has(item.id))
  let best = null
  for (const green of pool) {
    const yards = haversineYards(tee, green.center)
    if (yards < 45 || yards > 680) continue
    const err = Math.abs(yards - target)
    const corridor = par >= 4 ? Math.min(fairwayCorridorYards(tee, green.center, fairways), 80) : 0
    const extraPenalty = extras.some((item) => item.id === green.id) ? 12 : 0
    const cost = err + corridor * 0.55 + extraPenalty
    if (!best || cost < best.cost) best = { green, cost, yards }
  }
  return best?.green ?? pool[0] ?? null
}

function draftFromHoleWays(holeWays, greens, tees, fairways, scorecard) {
  const usedGreens = new Set()
  const drafted = []
  for (let number = 1; number <= 18; number++) {
    const card = scorecard.get(number) ?? {}
    const holeWay = holeWays.find((hole) => holeRef(hole.tags) === number)
    const teeGuess = (holeWay && holeWay.polygon[0]) || tees.find((tee) => holeRef(tee.tags) === number)?.center || null
    const greenGuessEnd = holeWay ? holeWay.polygon[holeWay.polygon.length - 1] : teeGuess
    let green = null
    if (greenGuessEnd) {
      const ranked = greens
        .filter((item) => !usedGreens.has(item.id))
        .map((item) => ({ item, yards: haversineYards(greenGuessEnd, item.center) }))
        .sort((a, b) => a.yards - b.yards)
      green = ranked[0]?.item ?? nearest(greenGuessEnd, greens)?.feature ?? null
    }
    if (green) usedGreens.add(green.id)
    const teeFromOsm = teeGuess ? nearest(teeGuess, tees)?.feature : null
    const tee = teeGuess ?? teeFromOsm?.center ?? null
    const par = card.par ?? (holeWay?.tags.par ? Number(holeWay.tags.par) : 4)
    drafted.push(
      completeHole(
        {
          number,
          name: card.name ?? holeWay?.tags.name ?? `Hole ${number}`,
          par,
          si: card.si ?? number,
          cardYards: card.cardYards ?? 0,
          tee: tee ?? undefined,
          greenCenter: green?.center,
          greenPolygon: green?.polygon,
          source: 'osm-draft',
        },
        fairways,
      ),
    )
  }
  return drafted
}

function draftByWalking(greens, tees, fairways, scorecard, clubhouse) {
  const used = new Set()
  const usedTees = new Set()
  const drafted = []
  let prevGreen = null
  let prevTee = null

  for (let number = 1; number <= 18; number++) {
    const card = scorecard.get(number) ?? {}
    const par = card.par ?? 4
    const tagged = tees.find((tee) => holeRef(tee.tags) === number && !usedTees.has(tee.id))
    let tee = tagged?.center ?? null
    if (tagged) usedTees.add(tagged.id)
    if (!tee && !prevGreen) {
      const start = nearest(clubhouse, tees)?.feature
      tee = start?.center ?? clubhouse
      if (start) usedTees.add(start.id)
    }
    if (!tee && prevGreen) {
      const nearby = tees
        .filter((item) => !usedTees.has(item.id) && haversineYards(item.center, prevGreen) < 95)
        .sort((a, b) => haversineYards(a.center, prevGreen) - haversineYards(b.center, prevGreen))
      if (nearby[0]) {
        tee = nearby[0].center
        usedTees.add(nearby[0].id)
      } else {
        const bearing = prevTee ? bearingDegrees(prevTee, prevGreen) : bearingDegrees(clubhouse, prevGreen)
        tee = destinationPoint(prevGreen, bearing, 28)
      }
    }

    const extras = tees.filter((item) => !used.has(item.id) && !usedTees.has(item.id))
    const green = pickGreen(tee, card.cardYards ?? 0, par, greens, extras, fairways, used)
    if (green) used.add(green.id)
    drafted.push(
      completeHole(
        {
          number,
          name: card.name ?? `Hole ${number}`,
          par,
          si: card.si ?? number,
          cardYards: card.cardYards ?? 0,
          tee: tee ?? undefined,
          greenCenter: green?.center,
          greenPolygon: green?.polygon,
          source: 'osm-draft',
        },
        fairways,
      ),
    )
    prevTee = tee
    prevGreen = green?.center ?? prevGreen
  }
  return drafted
}

function draftFromOsm(osm, opts, scorecard) {
  const elements = osm.elements ?? []
  const holeWays = elements.filter((el) => el.tags?.golf === 'hole').map(featureFrom).filter(Boolean)
  const greens = elements.filter((el) => el.tags?.golf === 'green').map(featureFrom).filter(Boolean)
  const tees = elements.filter((el) => el.tags?.golf === 'tee').map(featureFrom).filter(Boolean)
  const fairways = elements.filter((el) => el.tags?.golf === 'fairway').map(featureFrom).filter(Boolean)
  const clubhouse = { lat: opts.lat, lng: opts.lng }
  const numberedWays = holeWays.filter((hole) => {
    const ref = holeRef(hole.tags)
    return ref != null && ref >= 1 && ref <= 18
  })
  const holes =
    numberedWays.length >= 9
      ? draftFromHoleWays(holeWays, greens, tees, fairways, scorecard)
      : draftByWalking(greens, tees, fairways, scorecard, clubhouse)

  return {
    name: opts.name,
    clubhouse,
    source: 'osm-draft',
    holes,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || process.argv.length <= 2) {
    console.log(usage())
    process.exit(args.help ? 0 : 1)
  }

  if (args.audit) {
    const raw = JSON.parse(readFileSync(resolve(args.audit), 'utf8'))
    const course = parseCourseFile(raw)
    printAudit(course)
    return
  }

  if (!args.name || !Number.isFinite(args.lat) || !Number.isFinite(args.lng)) {
    console.error(usage())
    process.exit(1)
  }

  const scorecard = loadScorecard(args.scorecard)
  const osm = await queryOverpass(args.lat, args.lng, args.radius || 1200)
  const course = draftFromOsm(osm, args, scorecard)
  const outPath = resolve(args.out ?? `${slug(args.name)}-draft.json`)
  writeFileSync(outPath, `${JSON.stringify(course, null, 2)}\n`)
  printAudit(course)
  console.log(`wrote ${outPath}`)
}

function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course'
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
