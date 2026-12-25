import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Info } from 'lucide-react'
import { candidateById, meta, withdrawnCandidates } from '../data'
import { polls } from '../data/polls'
import type { Poll } from '../data/schema'
import { CandidateAvatar } from '../components/CandidateAvatar'
import { ExternalLink } from '../components/ExternalLink'
import { Card, Chip, cx, PageHeader } from '../components/ui'
import { formatDate, formatShortDate, fullName } from '../lib/format'
import { fieldDates, firstRoundGroups, formatScore, latestPolls, MIN_INSTITUTES, secondRoundGroups, type PollGroup } from '../lib/polls'

const withdrawn = new Set(withdrawnCandidates.map((c) => c.id))
const latest = latestPolls(polls)
const firstRound = firstRoundGroups(polls, withdrawn)
const secondRound = secondRoundGroups(polls, withdrawn)

const nameOf = (id: string) => (candidateById[id] ? fullName(candidateById[id]) : (polls.others[id] ?? id))
const lastName = (id: string) => candidateById[id]?.last_name ?? nameOf(id)
const colorOf = (id: string) => candidateById[id]?.color ?? 'var(--color-muted)'
const listFmt = new Intl.ListFormat('fr-FR', { type: 'conjunction' })
const groupLabel = (g: PollGroup) => {
  const names = g.members.map(lastName)
  if (g.members.length === polls.split.length) return `Offre large : ${listFmt.format(names)}`
  return names.length === 1 ? `${names[0]} seul` : listFmt.format(names)
}

function Name({ id }: { id: string }) {
  const c = candidateById[id]
  if (!c) return <span className="min-w-0 pl-10 font-medium text-ink">{nameOf(id)}</span>
  return (
    <Link to={`/candidats/${id}`} className="flex min-w-0 items-center gap-2 font-medium text-ink hover:underline">
      <CandidateAvatar candidate={c} size="sm" decorative />
      <span className="leading-tight">{fullName(c)}</span>
    </Link>
  )
}

function Averages({ group }: { group: PollGroup }) {
  const scale = Math.max(...group.averages.map((a) => a.max)) * 1.05
  return (
    <ul className="space-y-3">
      {group.averages.map((a) => (
        <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[13rem_minmax(0,1fr)_12rem]">
          <Name id={a.id} />
          <span className="relative order-last col-span-2 h-2.5 rounded-full bg-surface-2 sm:order-none sm:col-span-1" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(a.average / scale) * 100}%`, backgroundColor: colorOf(a.id) }} />
            <span
              className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-ink ring-1 ring-surface"
              style={{ left: `${(a.min / scale) * 100}%`, width: `${((a.max - a.min) / scale) * 100}%` }}
            />
          </span>
          <span className="whitespace-nowrap text-right tabular-nums text-ink sm:text-left">
            <span className="font-semibold">{formatScore(a.average)} %</span>{' '}
            <span className="text-xs text-muted">
              · {a.min === a.max ? `${formatScore(a.min)} partout` : `de ${formatScore(a.min)} à ${formatScore(a.max)}`}
              {a.count < group.entries.length && ` (${a.count} inst.)`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Un institut par colonne, un candidat par ligne : qui donne quoi. */
function InstituteTable({ group }: { group: PollGroup }) {
  const averages = new Map(group.averages.map((a) => [a.id, a.average]))
  const ids = [...new Set(group.entries.flatMap((e) => Object.keys(e.results)))].sort(
    (a, b) => (averages.get(b) ?? -1) - (averages.get(a) ?? -1) || nameOf(a).localeCompare(nameOf(b), 'fr'),
  )
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scores publiés par chaque institut">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left align-bottom">
            <th scope="col" className="sticky left-0 z-10 bg-surface py-2 pl-5 pr-3 font-semibold text-ink sm:pl-6">
              Candidat
            </th>
            {group.entries.map(({ poll }) => (
              <th key={poll.id} scope="col" className="max-w-28 px-3 py-2 text-right font-semibold text-ink">
                <a href={`#${poll.id}`} className="hover:underline">
                  {poll.institute}
                </a>
                <span className="block text-xs font-normal text-muted">{formatShortDate(poll.field_end)}</span>
              </th>
            ))}
            <th scope="col" className="bg-surface-2 py-2 pl-3 pr-5 text-right font-semibold text-ink sm:pr-6">
              Moyenne
            </th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => (
            <tr key={id} className="border-b border-line last:border-0">
              <th scope="row" className="sticky left-0 z-10 max-w-36 bg-surface py-2 pl-5 pr-3 text-left font-medium text-ink sm:max-w-none sm:pl-6">
                {nameOf(id)}
                {withdrawn.has(id) && <span className="block text-xs font-normal text-muted">candidature retirée</span>}
              </th>
              {group.entries.map(({ poll, results }) => (
                <td key={poll.id} className={cx('px-3 py-2 text-right tabular-nums', id in results ? 'text-ink-2' : 'text-muted')}>
                  {id in results ? formatScore(results[id]) : <span aria-label="non testé">–</span>}
                </td>
              ))}
              <td className="bg-surface-2 py-2 pl-3 pr-5 text-right font-semibold tabular-nums text-ink sm:pr-6">
                {averages.has(id) ? formatScore(averages.get(id)) : <span className="font-normal text-muted" aria-label="pas de moyenne">–</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FirstRound() {
  const [key, setKey] = useState(firstRound[0]?.key)
  const group = firstRound.find((g) => g.key === key) ?? firstRound[0]
  if (!group) return null
  return (
    <section aria-labelledby="premier-tour" className="mb-12">
      <h2 id="premier-tour" className="mb-2 font-display text-2xl font-semibold text-ink">
        Premier tour
      </h2>
      <p className="mb-4 max-w-3xl text-sm text-ink-2">
        Les instituts testent plusieurs listes de candidats, et les scores en dépendent beaucoup. Choisissez les candidats du centre et de la droite
        présents : la moyenne ne réunit que des sondages comparables.
      </p>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Hypothèse de premier tour">
        {firstRound.map((g) => (
          <Chip key={g.key} active={g.key === group.key} onClick={() => setKey(g.key)}>
            {groupLabel(g)}
          </Chip>
        ))}
      </div>
      <Card className="mb-4 p-5 sm:p-6">
        <h3 className="mb-4 font-semibold text-ink">
          Moyenne de {group.entries.length} instituts <span className="font-normal text-muted">· en % des suffrages exprimés</span>
        </h3>
        <Averages group={group} />
        <p className="mt-5 text-xs text-muted">
          Le trait fin va du score le plus bas au plus haut. Moyenne calculée par ce site, sans valeur de prévision. Le total peut différer de 100, car
          tous les instituts ne testent pas les mêmes noms.
        </p>
      </Card>
      <Card className="overflow-hidden">
        <h3 className="px-5 pb-2 pt-5 font-semibold text-ink sm:px-6">Ce que donne chaque institut</h3>
        <InstituteTable group={group} />
        <p className="border-t border-line px-5 py-3 text-xs text-muted sm:px-6">
          « – » : non testé. « n.c. » : testé, sans score publié. Date : dernier jour des interviews.
        </p>
      </Card>
    </section>
  )
}

function Duel({ group }: { group: PollGroup }) {
  const [a, b] = group.averages
  return (
    <Card className="p-5">
      <h3 className="mb-3 flex items-center justify-between gap-3 text-sm font-semibold text-ink">
        {[a, b].map((x, i) => (
          <span key={x.id} className={cx('flex min-w-0 items-center gap-2', i === 1 && 'flex-row-reverse text-right')}>
            {candidateById[x.id] && <CandidateAvatar candidate={candidateById[x.id]} size="sm" decorative />}
            <span>
              {lastName(x.id)}
              <span className="block font-display text-xl tabular-nums">{formatScore(x.average)} %</span>
            </span>
          </span>
        ))}
      </h3>
      <div className="relative flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <span style={{ width: `${a.average}%`, backgroundColor: colorOf(a.id) }} />
        <span className="flex-1" style={{ backgroundColor: colorOf(b.id) }} />
      </div>
      <table className="mt-4 w-full text-sm">
        <caption className="sr-only">
          {lastName(a.id)} et {lastName(b.id)}, score par institut
        </caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">{lastName(a.id)}</th>
            <th scope="col">Institut</th>
            <th scope="col">{lastName(b.id)}</th>
          </tr>
        </thead>
        <tbody>
          {group.entries.map(({ poll, results }) => (
            <tr key={poll.id} className="border-t border-line">
              <td className="py-1.5 tabular-nums text-ink">{formatScore(results[a.id])}</td>
              <td className="py-1.5 text-center text-muted">{poll.institute}</td>
              <td className="py-1.5 text-right tabular-nums text-ink">{formatScore(results[b.id])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function SecondRound() {
  if (!secondRound.length) return null
  return (
    <section aria-labelledby="second-tour" className="mb-12">
      <h2 id="second-tour" className="mb-2 font-display text-2xl font-semibold text-ink">
        Second tour
      </h2>
      <p className="mb-4 max-w-3xl text-sm text-ink-2">
        Duels testés par au moins {MIN_INSTITUTES} instituts : moyenne en haut, score de chaque institut en dessous. Ce sont des hypothèses : personne ne sait encore qui sera qualifié.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {secondRound.map((g) => (
          <Duel key={g.key} group={g} />
        ))}
      </div>
    </section>
  )
}

function PollCard({ poll }: { poll: Poll }) {
  return (
    <Card className="p-5">
      <div id={poll.id} className="scroll-mt-24">
        <h3 className="font-semibold text-ink">
          {poll.institute} <span className="font-normal text-muted">pour {poll.client}</span>
        </h3>
        <p className="mt-1 text-sm text-ink-2">
          {poll.sample.toLocaleString('fr-FR')} personnes interrogées {fieldDates(poll)}
          {poll.registered !== poll.sample ? `, dont ${poll.registered.toLocaleString('fr-FR')} inscrites sur les listes électorales` : ', toutes inscrites sur les listes électorales'}. Marge d'erreur {poll.margin} selon le
          score. Publié le {formatDate(poll.published)}.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <ExternalLink href={poll.notice_url} className="text-accent hover:underline">
            Notice officielle (PDF)
          </ExternalLink>
          {poll.report_url && (
            <ExternalLink href={poll.report_url} className="text-accent hover:underline">
              Rapport de l'institut (PDF)
            </ExternalLink>
          )}
        </p>
      </div>
      <details className="group mt-3 border-t border-line pt-3 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-ink-2 hover:text-ink">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          Toutes les hypothèses testées ({poll.round1.length + poll.round2.length})
        </summary>
        <dl className="mt-3 space-y-3">
          {poll.round1.map((h) => (
            <div key={h.label}>
              <dt className="font-medium text-ink">Premier tour · {h.label}</dt>
              <dd className="text-ink-2">
                {Object.entries(h.results)
                  .sort(([, x], [, y]) => (typeof y === 'number' ? y : 0) - (typeof x === 'number' ? x : 0))
                  .map(([id, v]) => `${nameOf(id)} ${formatScore(v)}${v === null ? '' : ' %'}`)
                  .join(' · ')}
              </dd>
            </div>
          ))}
          {poll.round2.map((r) => (
            <div key={Object.keys(r).join()}>
              <dt className="font-medium text-ink">Second tour</dt>
              <dd className="text-ink-2">
                {Object.entries(r)
                  .map(([id, v]) => `${nameOf(id)} ${formatScore(v)} %`)
                  .join(' · ')}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </Card>
  )
}

export default function PollsPage() {
  return (
    <div>
      <PageHeader eyebrow="Intentions de vote" title="Sondages">
        La moyenne des derniers sondages de la présidentielle, et le détail de ce que donne chaque institut. Les chiffres viennent des notices déposées à la
        Commission des sondages.
      </PageHeader>
      <Card className="mb-10 flex items-start gap-3 p-5 text-sm text-ink-2">
        <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
        <p>
          <span className="font-semibold text-ink">Un sondage n'est pas une prédiction.</span> Il mesure des intentions à un moment donné, et tout sondage a des
          marges d'erreur : un écart de quelques points entre deux candidats peut ne rien vouloir dire. Relevé du {formatDate(polls.checked)}.
        </p>
      </Card>
      <FirstRound />
      <SecondRound />
      <section aria-labelledby="instituts" className="mb-12">
        <h2 id="instituts" className="mb-4 font-display text-2xl font-semibold text-ink">
          Les {latest.length} sondages pris en compte
        </h2>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {latest.map((p) => (
            <PollCard key={p.id} poll={p} />
          ))}
        </div>
      </section>
      <section aria-labelledby="calcul" className="max-w-3xl text-sm leading-relaxed text-ink-2">
        <h2 id="calcul" className="mb-3 font-display text-2xl font-semibold text-ink">
          Comment la moyenne est calculée
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Seul le dernier sondage de chaque institut compte, s'il a été publié dans les {polls.window_days} jours qui précèdent le plus récent.</li>
          <li>C'est une moyenne simple : chaque institut pèse autant, quels que soient son échantillon et son commanditaire.</li>
          <li>On ne mélange pas les hypothèses : une moyenne réunit les sondages où sont testés les mêmes candidats parmi {listFmt.format(polls.split.map(lastName))}. Le reste de la liste peut varier un peu d'un institut à l'autre.</li>
          <li>Il faut au moins {MIN_INSTITUTES} instituts. Un candidat non testé, ou sans score chiffré (« &lt; 1 », « n.c. »), n'est pas compté comme un zéro.</li>
          <li>Une candidature retirée reste visible dans le détail des sondages, mais n'a pas de moyenne.</li>
        </ul>
        <p className="mt-4">
          Cette moyenne est un calcul du site, pas un sondage. Toute personne peut consulter la notice de chaque sondage auprès de la{' '}
          <ExternalLink href="https://www.commission-des-sondages.fr/notices/" className="text-accent hover:underline">
            Commission des sondages
          </ExternalLink>
          . La loi interdit de publier un nouveau sondage la veille et le jour de chaque tour ({formatDate(meta.election.first_round)} et {formatDate(meta.election.second_round)}) : cette page n'est alors pas mise à jour.
        </p>
      </section>
    </div>
  )
}
