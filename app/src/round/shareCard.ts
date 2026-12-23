import type { CourseData } from '../course/types'
import { cardSummary, shareVerdict } from './debrief'
import { groupLeaderboard, roundTotals, type RoundState } from './scoring'

export function shareCardText(round: RoundState, course: CourseData, handicapIndex: number): string {
  const totals = roundTotals(round, course, handicapIndex)
  const date = new Date(round.startedAt).toLocaleDateString('en-GB')
  const board = groupLeaderboard(round)
  const lines = [
    course.name,
    date,
    `Gross ${totals.gross} · Net ${totals.net} · Stableford ${totals.stableford}`,
  ]
  if (board.length > 0) {
    lines.push(
      board
        .slice()
        .sort((a, b) => (a.gross === b.gross ? a.pickups - b.pickups : a.gross - b.gross))
        .map((player, index) =>
          player.gross === 0 && player.pickups > 0 && player.played === player.pickups
            ? `${index + 1}. ${player.name} pickup`
            : `${index + 1}. ${player.name} ${player.gross}${player.pickups ? ` (${player.pickups} pickup)` : ''}`,
        )
        .join('\n'),
    )
  }
  lines.push(shareVerdict(round, course, handicapIndex))
  return lines.join('\n')
}

export async function renderShareCard(
  round: RoundState,
  course: CourseData,
  handicapIndex: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 780
  canvas.height = 1040
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  if (document.fonts) {
    await Promise.all([
      document.fonts.load('500 52px "Newsreader"'),
      document.fonts.load('500 36px "Space Grotesk"'),
      document.fonts.load('400 28px Inter'),
      document.fonts.load('500 20px "IBM Plex Mono"'),
    ])
    await document.fonts.ready
  }

  ctx.fillStyle = '#F5F3EE'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#FCFBF8'
  ctx.fillRect(40, 40, 700, 960)
  ctx.strokeStyle = '#DDD8CE'
  ctx.strokeRect(40.5, 40.5, 699, 959)
  ctx.fillStyle = '#1B4332'
  ctx.fillRect(40, 40, 700, 4)

  const totals = roundTotals(round, course, handicapIndex)
  const date = new Date(round.startedAt).toLocaleDateString('en-GB')
  ctx.fillStyle = '#757870'
  ctx.font = '500 20px "IBM Plex Mono", monospace'
  ctx.fillText('NEW MILLS GOLF CLUB', 80, 110)
  ctx.fillStyle = '#191A18'
  ctx.font = '500 52px "Newsreader", serif'
  ctx.fillText('New Mills', 80, 172)
  ctx.fillStyle = '#565952'
  ctx.font = '400 24px Inter, sans-serif'
  ctx.fillText(date, 80, 216)

  ctx.fillStyle = '#191A18'
  ctx.font = '500 36px "Space Grotesk", sans-serif'
  ctx.fillText(`Gross ${totals.gross}`, 80, 290)
  ctx.fillText(`Net ${totals.net}`, 80, 340)
  ctx.fillText(`Stableford ${totals.stableford}`, 80, 390)

  let y = 460
  const board = groupLeaderboard(round)
  if (board.length > 0) {
    ctx.fillStyle = '#757870'
    ctx.font = '500 18px "IBM Plex Mono", monospace'
    ctx.fillText('FOURBALL', 80, y)
    y += 40
    ctx.fillStyle = '#191A18'
    ctx.font = '400 28px Inter, sans-serif'
    for (const player of board) {
      ctx.fillText(
        player.gross === 0 && player.pickups > 0 && player.played === player.pickups
          ? `${player.name}  pickup`
          : `${player.name}  ${player.gross}${player.pickups ? `  ·  ${player.pickups} pickup` : ''}`,
        80,
        y,
      )
      y += 40
    }
    y += 20
  }

  ctx.fillStyle = '#565952'
  ctx.font = '400 26px Inter, sans-serif'
  wrapText(ctx, shareVerdict(round, course, handicapIndex), 80, y, 620, 36)

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not render share card'))
    }, 'image/png')
  })
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const words = text.split(' ')
  let line = ''
  let cursor = y
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth) {
      ctx.fillText(line, x, cursor)
      line = word
      cursor += lineHeight
    } else {
      line = next
    }
  }
  if (line) ctx.fillText(line, x, cursor)
}

export { cardSummary }
