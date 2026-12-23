import { extractClubName } from './clubs'
import type { ShotOutcome } from '../round/scoring'

export type Lie = 'fairway' | 'rough' | 'bunker' | 'trees' | 'green' | 'tee' | 'unknown'

export interface PreshotIntent {
  kind: 'preshot'
  raw: string
  distanceYds?: number
  lie: Lie
  trouble?: string
  uphill: boolean
  downhill: boolean
  playSafe: boolean
  missSide?: 'left' | 'right'
}

export interface PostholeIntent {
  kind: 'posthole'
  raw: string
  score?: number
  fairway?: 'hit' | 'left' | 'right' | 'miss'
  gir?: boolean
  putts?: number
  missSide?: 'left' | 'right'
  pickup?: boolean
  club?: string
  outcome?: ShotOutcome
}

export interface FourballScore {
  name: string
  score?: number
  pickup: boolean
}

export interface FourballIntent {
  kind: 'fourball'
  raw: string
  scores: FourballScore[]
}

export interface UnknownIntent {
  kind: 'unknown'
  raw: string
}

export type VoiceIntent = PreshotIntent | PostholeIntent | FourballIntent | UnknownIntent

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  a: 1,
  once: 1,
}

const RESERVED_NAMES = new Set([
  'hole',
  'par',
  'birdie',
  'bogey',
  'eagle',
  'double',
  'triple',
  'putt',
  'putts',
  'iron',
  'wood',
  'hybrid',
  'driver',
  'wedge',
  'fairway',
  'green',
  'rough',
  'bunker',
  'left',
  'right',
  'short',
  'long',
  'made',
  'score',
  'took',
  'had',
  'missed',
  'hit',
  'the',
  'and',
  'with',
  'from',
  'came',
  'up',
  'picked',
  'pickup',
  'blob',
  'yards',
  'yard',
  'safe',
  'play',
])

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9+\-\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseNumberToken(token: string): number | undefined {
  if (/^\d+$/.test(token)) return Number(token)
  return WORD_NUMBERS[token]
}

function titleName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

function extractYards(text: string): number | undefined {
  const match = text.match(/\b(\d{2,3})\s*(yards?|yds?|yard)?\b/)
  if (match) {
    const value = Number(match[1])
    if (value >= 20 && value <= 350) return value
  }
  return undefined
}

function extractPutts(text: string): number | undefined {
  const digit = text.match(/\b(\d)\s*putts?\b/)
  if (digit) return Number(digit[1])
  const word = text.match(/\b(one|two|three|four|1|2|3|4)\s*putts?\b/)
  if (word) return parseNumberToken(word[1])
  if (/\bone putt\b/.test(text) || /\bsingle putt\b/.test(text)) return 1
  if (/\btwo putts?\b/.test(text)) return 2
  if (/\bthree putts?\b/.test(text) || /\b3 jack\b/.test(text)) return 3
  if (/\bno putts?\b/.test(text) || /\bchipped in\b/.test(text) || /\bholed\b/.test(text)) return 0
  return undefined
}

function extractScore(text: string, par: number): number | undefined {
  const made = text.match(/\bmade\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/)
  if (made) return parseNumberToken(made[1])
  if (/\b(hole in one|ace)\b/.test(text)) return 1
  if (/\balbatross\b/.test(text)) return Math.max(1, par - 3)
  if (/\beagle\b/.test(text)) return Math.max(1, par - 2)
  if (/\bbirdie\b/.test(text)) return Math.max(1, par - 1)
  if (/\bdouble bogey\b/.test(text) || /\bdouble\b/.test(text)) return par + 2
  if (/\btriple\b/.test(text)) return par + 3
  if (/\bbogey\b/.test(text)) return par + 1
  if (/\bpar\b/.test(text) && !/\bpar\s+\d/.test(text)) return par
  const scored = text.match(/\b(?:scored|score|took|had)\s+(\d+|one|two|three|four|five|six|seven|eight)\b/)
  if (scored) return parseNumberToken(scored[1])
  const leading = text.match(/^(\d{1,2})\b/)
  if (leading) {
    const value = Number(leading[1])
    if (value >= 1 && value <= 15) return value
  }
  return undefined
}

function extractFairway(text: string): PostholeIntent['fairway'] | undefined {
  if (/\bhit the fairway\b/.test(text) || /\bfairway hit\b/.test(text) || /\bfound the fairway\b/.test(text)) {
    return 'hit'
  }
  if (
    /\bmissed (the )?fairway left\b/.test(text) ||
    /\bmissed left off the tee\b/.test(text) ||
    /\bmissed left\b/.test(text) ||
    /\bblocked (drive |tee shot )?left\b/.test(text)
  ) {
    return 'left'
  }
  if (
    /\bmissed (the )?fairway right\b/.test(text) ||
    /\bmissed right off the tee\b/.test(text) ||
    /\bmissed right\b/.test(text) ||
    /\bblocked (drive |tee shot )?right\b/.test(text) ||
    /\bblocked drive right\b/.test(text)
  ) {
    return 'right'
  }
  if (/\bmissed (the )?fairway\b/.test(text)) return 'miss'
  return undefined
}

function extractMissSide(text: string): 'left' | 'right' | undefined {
  if (/\b(left rough|missed left|pulled|hook|draw|short left|long left|blocked drive left)\b/.test(text)) return 'left'
  if (/\b(right rough|missed right|pushed|slice|fade|short right|long right|blocked drive right)\b/.test(text)) {
    return 'right'
  }
  if (/\bleft\b/.test(text) && !/\bright\b/.test(text)) return 'left'
  if (/\bright\b/.test(text) && !/\bleft\b/.test(text)) return 'right'
  return undefined
}

function extractOutcome(text: string): ShotOutcome | undefined {
  if (/\b(came up short|left it short|short of the green|came up)\b/.test(text) || /\bshort\b/.test(text)) {
    return 'short'
  }
  if (/\b(went long|through the green|over the green|too much club|long)\b/.test(text)) return 'long'
  if (/\bmissed left\b/.test(text)) return 'left'
  if (/\bmissed right\b/.test(text)) return 'right'
  return undefined
}

function extractLie(text: string): Lie {
  if (/\bbunker\b/.test(text) || /\bsand\b/.test(text) || /\btrap\b/.test(text)) return 'bunker'
  if (/\btrees?\b/.test(text) || /\bwoods\b/.test(text)) return 'trees'
  if (/\brough\b/.test(text) || /\bcabbage\b/.test(text)) return 'rough'
  if (/\bon the green\b/.test(text) || /\bputting\b/.test(text)) return 'green'
  if (/\btee\b/.test(text) && !/\boff the tee\b/.test(text)) return 'tee'
  if (/\bfairway\b/.test(text)) return 'fairway'
  return 'unknown'
}

function isPickup(text: string): boolean {
  return /\b(picked up|pick up|pickup|blob)\b/.test(text)
}

function extractFourball(text: string): FourballScore[] {
  const scores: FourballScore[] = []
  const pattern = /\b([a-z]{2,12})\s+(picked up|pick up|pickup|blob|\d{1,2})\b/g
  let match = pattern.exec(text)
  while (match) {
    const name = match[1]
    const value = match[2]
    if (!RESERVED_NAMES.has(name)) {
      if (value === 'picked up' || value === 'pick up' || value === 'pickup' || value === 'blob') {
        scores.push({ name: titleName(name), pickup: true })
      } else {
        const score = Number(value)
        if (score >= 1 && score <= 15) scores.push({ name: titleName(name), score, pickup: false })
      }
    }
    match = pattern.exec(text)
  }
  return scores
}

function isPosthole(text: string): boolean {
  if (/\b(what's the play|whats the play|what club|how far|yardage)\b/.test(text)) return false
  if (isPickup(text)) return true
  if (/\b(made|putts?|birdie|bogey|eagle|double|triple|gir|hit the fairway|missed (left|right|the fairway)|blocked drive)\b/.test(text)) {
    return true
  }
  if (/^(par|birdie|bogey|double)\b/.test(text)) return true
  if (/\b(one|two|three) putts?\b/.test(text)) return true
  if (/^\d{1,2}\b/.test(text) && Number(text.match(/^\d{1,2}/)?.[0]) <= 15) return true
  if (extractClubName(text) && /\b(short|long|came up)\b/.test(text)) return true
  return false
}

function isPreshot(text: string): boolean {
  return /\b(what's the play|whats the play|what club|how far|play it|playing|uphill|downhill|rough|bunker|safe|yards?)\b/.test(
    text,
  )
}

export function parseVoiceIntent(raw: string, holePar: number): VoiceIntent {
  const text = normalize(raw)
  if (!text) return { kind: 'unknown', raw }

  const fourball = extractFourball(text)
  if (fourball.length >= 2) {
    return { kind: 'fourball', raw, scores: fourball }
  }

  if (isPosthole(text) && !isPreshot(text)) {
    const fairway = extractFairway(text)
    const putts = extractPutts(text)
    const pickup = isPickup(text)
    const score = pickup ? undefined : extractScore(text, holePar)
    const missSide = extractMissSide(text)
    const club = extractClubName(text)
    const outcome = extractOutcome(text)
    const gir =
      /\bgir\b/.test(text) || /\bhit the green\b/.test(text) || /\bon in regulation\b/.test(text)
        ? true
        : /\bmissed the green\b/.test(text) || /\bmissed gir\b/.test(text)
          ? false
          : putts !== undefined && score !== undefined
            ? score - putts <= holePar - 2
            : undefined
    return {
      kind: 'posthole',
      raw,
      score,
      fairway,
      gir,
      putts,
      missSide,
      pickup,
      club,
      outcome,
    }
  }

  if (isPreshot(text) || extractYards(text) !== undefined || extractLie(text) !== 'unknown' || /\bplay\b/.test(text)) {
    const lie = extractLie(text)
    return {
      kind: 'preshot',
      raw,
      distanceYds: extractYards(text),
      lie,
      trouble: lie === 'bunker' || lie === 'trees' || lie === 'rough' ? lie : undefined,
      uphill: /\buphill\b/.test(text) || /\bup hill\b/.test(text),
      downhill: /\bdownhill\b/.test(text) || /\bdown hill\b/.test(text),
      playSafe: /\b(safe|lay up|layup|centre|center|middle of the green)\b/.test(text),
      missSide: extractMissSide(text),
    }
  }

  return { kind: 'unknown', raw }
}

export function fourballConfirm(holeNumber: number, scores: FourballScore[]): string {
  const bits = scores.map((item) => (item.pickup ? `${item.name} pickup` : `${item.name} ${item.score}`))
  return `Logged Hole ${holeNumber}: ${bits.join(', ')}.`
}
