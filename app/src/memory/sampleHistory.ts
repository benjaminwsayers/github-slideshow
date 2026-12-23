import type { MemoryRound } from './history'

function hole(
  number: number,
  gross: number,
  extras: Partial<MemoryRound['holes'][number]> = {},
): MemoryRound['holes'][number] {
  return {
    hole: number,
    gross,
    pickup: false,
    putts: 2,
    fairway: extras.fairway ?? 'hit',
    missSide: extras.missSide ?? null,
    club: extras.club ?? null,
    outcome: extras.outcome ?? null,
  }
}

function round(id: string, holes: MemoryRound['holes'], clubShots: MemoryRound['clubShots']): MemoryRound {
  return {
    id,
    startedAt: `${id}T08:00:00.000Z`,
    finishedAt: `${id}T12:00:00.000Z`,
    tee: 'yellow',
    holes,
    clubShots,
    sample: true,
  }
}

export function sampleNewMillsHistory(): MemoryRound[] {
  return [
    round(
      'sample-1',
      [
        hole(1, 6, { fairway: 'right', missSide: 'right', club: '7 Iron', outcome: 'short' }),
        hole(2, 5, { fairway: 'left', missSide: 'left' }),
      ],
      [{ clubName: '7 Iron', outcome: 'short', yards: 144, hole: 1 }],
    ),
    round(
      'sample-2',
      [
        hole(1, 6, { fairway: 'right', missSide: 'right', club: '7 Iron', outcome: 'short' }),
        hole(2, 4, { fairway: 'hit' }),
      ],
      [{ clubName: '7 Iron', outcome: 'short', yards: 143, hole: 1 }],
    ),
    round(
      'sample-3',
      [
        hole(1, 5, { fairway: 'right', missSide: 'right', club: '7 Iron', outcome: 'short' }),
        hole(2, 5, { fairway: 'right', missSide: 'right' }),
      ],
      [{ clubName: '7 Iron', outcome: 'short', yards: 145, hole: 1 }],
    ),
    round(
      'sample-4',
      [
        hole(1, 5, { fairway: 'hit', club: '7 Iron', outcome: 'hit' }),
        hole(2, 4, { fairway: 'hit' }),
      ],
      [{ clubName: '7 Iron', outcome: 'hit', yards: 155, hole: 1 }],
    ),
  ]
}
