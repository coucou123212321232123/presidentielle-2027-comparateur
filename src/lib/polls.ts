import type { Poll, Polls } from '../data/schema'

/** Score publié ; « <1 » tel quel ; null : candidat testé sans score publié. */
export type PollScore = Poll['round1'][number]['results'][string]

export interface AverageRow {
  id: string
  average: number
  min: number
  max: number
  /** Nombre d'instituts dont le score entre dans la moyenne. */
  count: number
}

export interface PollEntry {
  poll: Poll
  results: Record<string, PollScore>
}

export interface PollGroup {
  key: string
  /** Premier tour : candidats du centre et de la droite présents. Second tour : les deux finalistes. */
  members: string[]
  entries: PollEntry[]
  averages: AverageRow[]
}

/** Une moyenne n'est affichée qu'à partir de trois instituts. */
export const MIN_INSTITUTES = 3

const DAY = 86_400_000

/** Dernier sondage de chaque institut publié dans la fenêtre qui précède le sondage le plus récent. */
export function latestPolls(data: Polls): Poll[] {
  const sorted = data.polls.slice().sort((a, b) => b.published.localeCompare(a.published) || b.field_end.localeCompare(a.field_end))
  if (!sorted.length) return []
  const limit = Date.parse(sorted[0].published) - data.window_days * DAY
  const seen = new Set<string>()
  return sorted.filter((p) => {
    if (Date.parse(p.published) < limit || seen.has(p.institute)) return false
    seen.add(p.institute)
    return true
  })
}

/** Moyenne simple : chaque institut compte autant, et seuls les scores chiffrés sont pris en compte. */
function averagesOf(entries: PollEntry[], excluded: Set<string>): AverageRow[] {
  const ids = [...new Set(entries.flatMap((e) => Object.keys(e.results)))].filter((id) => !excluded.has(id))
  return ids
    .flatMap((id) => {
      const scores = entries.map((e) => e.results[id]).filter((v): v is number => typeof v === 'number')
      if (scores.length < MIN_INSTITUTES) return []
      return [{ id, average: scores.reduce((a, b) => a + b, 0) / scores.length, min: Math.min(...scores), max: Math.max(...scores), count: scores.length }]
    })
    .sort((a, b) => b.average - a.average || a.id.localeCompare(b.id))
}

/**
 * Premier tour : on ne compare que des hypothèses semblables, c'est-à-dire où les mêmes candidats du centre et de la
 * droite (`split`) sont présents. Si un institut en teste plusieurs dans un même groupe, on garde la plus large.
 */
export function firstRoundGroups(data: Polls, withdrawn: Set<string>): PollGroup[] {
  const groups = new Map<string, PollGroup>()
  for (const poll of latestPolls(data)) {
    const best = new Map<string, Record<string, PollScore>>()
    // Un ancien président testé à la place d'un candidat change la nature de l'hypothèse : elle reste dans le détail.
    for (const { results, variant } of poll.round1) {
      if (variant) continue
      const key = data.split.filter((id) => id in results).join('+')
      const known = best.get(key)
      if (!known || Object.keys(results).length > Object.keys(known).length) best.set(key, results)
    }
    for (const [key, results] of best) {
      const g = groups.get(key) ?? { key, members: key ? key.split('+') : [], entries: [], averages: [] }
      g.entries.push({ poll, results })
      groups.set(key, g)
    }
  }
  return [...groups.values()]
    .filter((g) => g.entries.length >= MIN_INSTITUTES)
    .map((g) => ({ ...g, averages: averagesOf(g.entries, withdrawn) }))
    .sort((a, b) => b.members.length - a.members.length || b.entries.length - a.entries.length || a.key.localeCompare(b.key))
}

export function secondRoundGroups(data: Polls, withdrawn: Set<string>): PollGroup[] {
  const groups = new Map<string, PollGroup>()
  for (const poll of latestPolls(data))
    for (const results of poll.round2) {
      const members = Object.keys(results).sort()
      if (members.some((id) => withdrawn.has(id))) continue
      const key = members.join('+')
      const g = groups.get(key) ?? { key, members, entries: [], averages: [] }
      g.entries.push({ poll, results })
      groups.set(key, g)
    }
  return [...groups.values()]
    .filter((g) => g.entries.length >= MIN_INSTITUTES)
    .map((g) => ({ ...g, averages: averagesOf(g.entries, withdrawn) }))
    .sort((a, b) => b.entries.length - a.entries.length || a.key.localeCompare(b.key))
}

/** Une décimale au plus, à la française : « 30,6 ». */
export const formatScore = (v: PollScore | undefined) =>
  v === undefined ? '' : v === null ? 'n.c.' : typeof v === 'string' ? '< 1' : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

/** « du 15 au 17 décembre 2026 », « du 26 novembre au 3 décembre 2026 ». */
export function fieldDates(p: Pick<Poll, 'field_start' | 'field_end'>) {
  const d = (iso: string) => new Date(`${iso}T12:00:00`)
  const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', o).format(d(iso))
  const end = f(p.field_end, { day: 'numeric', month: 'long', year: 'numeric' })
  if (p.field_start === p.field_end) return `le ${end}`
  const sameMonth = p.field_start.slice(0, 7) === p.field_end.slice(0, 7)
  return `du ${f(p.field_start, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} au ${end}`
}
