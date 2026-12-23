export interface ClubAlias {
  id: string
  name: string
  aliases: string[]
}

export const CLUB_ALIASES: ClubAlias[] = [
  { id: 'driver', name: 'Driver', aliases: ['driver'] },
  { id: '3w', name: '3 Wood', aliases: ['3 wood', 'three wood', '3w'] },
  { id: '5h', name: '5 Hybrid', aliases: ['5 hybrid', 'five hybrid', 'hybrid'] },
  { id: '5i', name: '5 Iron', aliases: ['5 iron', 'five iron', '5i'] },
  { id: '6i', name: '6 Iron', aliases: ['6 iron', 'six iron', '6i'] },
  { id: '7i', name: '7 Iron', aliases: ['7 iron', 'seven iron', '7i'] },
  { id: '8i', name: '8 Iron', aliases: ['8 iron', 'eight iron', '8i'] },
  { id: '9i', name: '9 Iron', aliases: ['9 iron', 'nine iron', '9i'] },
  { id: 'pw', name: 'PW', aliases: ['pw', 'pitching wedge'] },
  { id: '52', name: '52°', aliases: ['52', 'gap wedge'] },
  { id: '56', name: '56°', aliases: ['56', 'sand wedge'] },
]

export function extractClubName(text: string): string | undefined {
  const ranked = CLUB_ALIASES.flatMap((club) => club.aliases.map((alias) => ({ club, alias }))).sort(
    (a, b) => b.alias.length - a.alias.length,
  )
  for (const item of ranked) {
    const pattern = new RegExp(`\\b${item.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
    if (pattern.test(text)) return item.club.name
  }
  return undefined
}
