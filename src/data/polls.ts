import type { Polls } from './schema'
import pollsRaw from './polls.json'
import { cachedData } from '.'

// Module à part : chargé seulement par la page Sondages.
export const polls: Polls = cachedData?.polls ?? (pollsRaw as Polls)
