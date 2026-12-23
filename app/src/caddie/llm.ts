import type { CaddieAdvice, CaddieInput } from './engine'
import { recommendShot } from './engine'

export async function maybeLlmAdvice(
  apiKey: string,
  input: CaddieInput,
  fallback: CaddieAdvice,
): Promise<CaddieAdvice> {
  const key = apiKey.trim()
  if (!key) return fallback

  const prompt = [
    'You are a concise golf caddie. Reply in 1-2 spoken sentences only.',
    `Hole ${input.holeNumber}, par ${input.par}. Remaining ${Math.round(input.remainingYards)} yards, plays like ${input.playsLikeYards}.`,
    `Lie: ${input.lie}. Suggested club from bag math: ${fallback.club}. Target: ${fallback.target}.`,
    input.bunker ? `Nearest bunker carry ${input.bunker.carryYds} yards (${input.bunker.side}).` : '',
    input.water ? `Nearest water carry ${input.water.carryYds} yards.` : '',
    `Miss memory today: left ${input.missMemory.left}, right ${input.missMemory.right}.`,
    'Recommend club, target line away from the miss, and a short commit cue.',
  ]
    .filter(Boolean)
    .join(' ')

  try {
    if (key.startsWith('sk-ant')) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 120,
          messages: [{ role: 'user', content: prompt }],
        }),
      })
      if (!response.ok) return fallback
      const data = (await response.json()) as { content?: Array<{ text?: string }> }
      const text = data.content?.[0]?.text?.trim()
      if (!text) return fallback
      return { ...fallback, spoken: text }
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 120,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    if (!response.ok) return fallback
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) return fallback
    return { ...fallback, spoken: text }
  } catch {
    return fallback
  }
}

export function localAdvice(input: CaddieInput): CaddieAdvice {
  return recommendShot(input)
}
