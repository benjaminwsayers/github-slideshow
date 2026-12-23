export type MissPattern = 'straight' | 'pull' | 'push' | 'fade' | 'draw' | 'slice' | 'hook'

export interface Club {
  id: string
  name: string
  carryYds: number
  miss: MissPattern
}

export interface Bag {
  handicap: number
  clubs: Club[]
}

export const MISS_OPTIONS: MissPattern[] = [
  'straight',
  'pull',
  'push',
  'fade',
  'draw',
  'slice',
  'hook',
]

export const DEFAULT_BAG: Bag = {
  handicap: 16,
  clubs: [
    { id: 'driver', name: 'Driver', carryYds: 230, miss: 'fade' },
    { id: '3w', name: '3 Wood', carryYds: 210, miss: 'fade' },
    { id: '5h', name: '5 Hybrid', carryYds: 190, miss: 'straight' },
    { id: '5i', name: '5 Iron', carryYds: 175, miss: 'straight' },
    { id: '6i', name: '6 Iron', carryYds: 165, miss: 'fade' },
    { id: '7i', name: '7 Iron', carryYds: 155, miss: 'straight' },
    { id: '8i', name: '8 Iron', carryYds: 145, miss: 'straight' },
    { id: '9i', name: '9 Iron', carryYds: 132, miss: 'straight' },
    { id: 'pw', name: 'PW', carryYds: 118, miss: 'straight' },
    { id: '52', name: '52°', carryYds: 102, miss: 'straight' },
    { id: '56', name: '56°', carryYds: 86, miss: 'straight' },
    { id: 'putter', name: 'Putter', carryYds: 0, miss: 'straight' },
  ],
}

export function missSide(miss: MissPattern): 'left' | 'right' | 'none' {
  switch (miss) {
    case 'pull':
    case 'draw':
    case 'hook':
      return 'left'
    case 'push':
    case 'fade':
    case 'slice':
      return 'right'
    case 'straight':
      return 'none'
    default: {
      const exhaustive: never = miss
      return exhaustive
    }
  }
}
