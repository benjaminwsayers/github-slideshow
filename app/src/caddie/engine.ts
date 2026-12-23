import type { Club } from '../bag/defaults'
import { missSide } from '../bag/defaults'
import type { HazardCarry } from '../geo/hazards'
import type { Lie } from '../voice/intentParser'

export interface MissMemory {
  left: number
  right: number
}

export interface CaddieInput {
  holeNumber: number
  par: number
  remainingYards: number
  playsLikeYards: number
  lie: Lie
  onGreen: boolean
  clubs: Club[]
  typicalMiss: Club['miss']
  missMemory: MissMemory
  bunker: HazardCarry | null
  water: HazardCarry | null
  playSafe: boolean
  uphill: boolean
  downhill: boolean
  holeNotes?: string
  tilt?: boolean
}

export interface CaddieAdvice {
  club: string
  target: string
  cue: string
  spoken: string
  playsLikeYards: number
}

function playingClubs(clubs: Club[]): Club[] {
  return clubs.filter((club) => club.id !== 'putter' && club.carryYds > 0).sort((a, b) => a.carryYds - b.carryYds)
}

export function selectClub(clubs: Club[], yards: number, lie: Lie): Club {
  const bag = playingClubs(clubs)
  if (bag.length === 0) {
    return { id: 'pw', name: 'PW', carryYds: 118, miss: 'straight' }
  }
  if (lie === 'bunker') {
    const sand = bag.find((club) => club.id === '56') ?? bag[0]
    return sand
  }
  const adjusted = lie === 'rough' ? yards + 8 : lie === 'trees' ? yards + 6 : yards
  const covering = bag.find((club) => club.carryYds >= adjusted)
  if (covering) return covering
  return bag[bag.length - 1]
}

function dominantMiss(input: CaddieInput): 'left' | 'right' | 'none' {
  if (input.missMemory.right >= 2 && input.missMemory.right > input.missMemory.left) return 'right'
  if (input.missMemory.left >= 2 && input.missMemory.left > input.missMemory.right) return 'left'
  return missSide(input.typicalMiss)
}

function targetLine(input: CaddieInput): string {
  const miss = dominantMiss(input)
  const bunker = input.bunker
  const water = input.water

  if (input.playSafe) return 'middle of the green'
  if (water && water.carryYds < input.remainingYards + 15) {
    return water.side === 'left' ? 'right-centre, short of the water' : 'left-centre, short of the water'
  }
  if (bunker && bunker.carryYds > input.remainingYards - 25 && bunker.carryYds < input.remainingYards + 20) {
    if (bunker.side === 'left') return 'right-centre, away from the left bunker'
    if (bunker.side === 'right') return 'left-centre, away from the right bunker'
    return 'carry the front bunker, middle of the green'
  }
  if (miss === 'right') {
    if (input.missMemory.right >= 2) return "left-centre — you've missed right twice today"
    return 'left-centre, away from your right miss'
  }
  if (miss === 'left') {
    if (input.missMemory.left >= 2) return "right-centre — you've missed left twice today"
    return 'right-centre, away from your left miss'
  }
  return 'middle of the green'
}

function spokenClub(name: string): string {
  const words: Record<string, string> = {
    Driver: 'Driver',
    '3 Wood': 'Three wood',
    '5 Hybrid': 'Five hybrid',
    '5 Iron': 'Five iron',
    '6 Iron': 'Six iron',
    '7 Iron': 'Seven iron',
    '8 Iron': 'Eight iron',
    '9 Iron': 'Nine iron',
    PW: 'Pitching wedge',
    '52°': 'Gap wedge',
    '56°': 'Sand wedge',
    Putter: 'Putter',
  }
  return words[name] ?? name
}

function commitCue(lie: Lie, playSafe: boolean): string {
  if (lie === 'bunker') return 'Take enough sand and hold the finish.'
  if (lie === 'rough') return 'Hold the face through the strike.'
  if (playSafe) return 'Pick the middle of the green.'
  return 'Commit to that start line.'
}

export function recommendShot(input: CaddieInput): CaddieAdvice {
  if (input.onGreen || input.lie === 'green' || input.remainingYards <= 8) {
    const feet = Math.max(1, Math.round(input.remainingYards * 3))
    const spoken = `On the green, about ${feet} feet. Lag it close.`
    return {
      club: 'Putter',
      target: 'the hole',
      cue: 'Lag it close.',
      spoken,
      playsLikeYards: input.playsLikeYards,
    }
  }

  const tiltSafe = Boolean(input.tilt) && input.remainingYards >= 200 && input.lie !== 'bunker'
  const club = tiltSafe
    ? (playingClubs(input.clubs).find((item) => item.id === '3w') ??
      playingClubs(input.clubs).find((item) => item.id === '5h') ??
      selectClub(input.clubs, input.playsLikeYards, input.lie))
    : selectClub(input.clubs, input.playsLikeYards, input.lie)
  const target = tiltSafe ? 'middle of the fairway' : targetLine(input)
  const cue = tiltSafe ? 'Last hole got away, so keep this one in play.' : commitCue(input.lie, input.playSafe || tiltSafe)
  const lieBit =
    input.lie === 'bunker'
      ? ' from the sand'
      : input.lie === 'rough'
        ? ' from the rough'
        : input.lie === 'trees'
          ? ' from the trees'
          : ''
  const spoken = `${spokenClub(club.name)}${lieBit}, aim ${target}. ${cue}`
  return {
    club: club.name,
    target,
    cue,
    spoken,
    playsLikeYards: input.playsLikeYards,
  }
}

export function missMemoryFromRound(
  holes: Array<{ fairway?: 'hit' | 'left' | 'right' | 'miss' | null; missSide?: 'left' | 'right' | null }>,
): MissMemory {
  let left = 0
  let right = 0
  for (const hole of holes) {
    if (hole.fairway === 'left' || hole.missSide === 'left') left += 1
    if (hole.fairway === 'right' || hole.missSide === 'right') right += 1
  }
  return { left, right }
}
