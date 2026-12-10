import type { ParentReportResponse } from '@zdravka/contracts';
import { regionLabel } from '@zdravka/domain';
import { Button } from '../../ui/form.tsx';
import { campRange, dateTimeOf } from '../parent-form/copy.ts';
import { BodyFigure } from './BodyFigure.tsx';
import {
  countLabels,
  czechDate,
  dosesLine,
  mappedEntries,
  otherEntries,
  reportCounts,
  watchItems,
} from './report-view.ts';

const KIND_LABEL: Record<string, string> = {
  injury: 'Úraz',
  illness: 'Nemoc',
  tick: 'Klíště',
  prn_medication: 'Lék podle potřeby',
  follow_up: 'Kontrola',
  observation: 'Poznámka',
  parent_contact: 'Hovor s rodiči',
};

/** One of three numbers in a row with dividers, as on the departure board (mi-W5). */
function Count({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col px-4 first:pl-0">
      <span className="text-title-1 text-fg tabular-nums">{value}</span>
      <span className="text-footnote text-fg-secondary">{label}</span>
    </div>
  );
}

/** B3 hierarchy 1–7; the demo notice (0) comes from the shell. */
export function ReportView({ report }: { report: ParentReportResponse }) {
  const counts = reportCounts(report);
  const mapped = mappedEntries(report.entries);
  const other = otherEntries(report.entries);
  const watch = watchItems(report);
  const labels = countLabels(counts);
  const quiet = counts.ticks === 0 && counts.injuries === 0;
  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-title-1 text-fg">Zpráva z tábora · {report.child.firstName}</h1>
        <p className="text-body text-fg-secondary">
          {report.camp.name} · {campRange(report.camp.startsOn, report.camp.endsOn)}
        </p>
        <div className="mt-2 print:hidden">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Vytisknout
          </Button>
        </div>
      </header>

      <section aria-label="Souhrn" className="grid grid-cols-3 divide-x divide-border-subtle">
        <Count value={counts.ticks} label={labels.ticks} />
        <Count value={counts.injuries} label={labels.injuries} />
        <Count value={counts.dosesGiven} label={labels.dosesGiven} />
      </section>

      {watch.length > 0 ? (
        <section className="report-entry flex flex-col gap-2 rounded-md border border-warning-border bg-warning-subtle px-4 py-3">
          <h2 className="text-title-3 text-warning-fg">Na co dávat pozor</h2>
          <ul className="list-disc pl-5 text-body text-fg">
            {watch.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {quiet ? (
        <p className="text-body text-fg">Během tábora jsme nezapsali žádný úraz ani klíště.</p>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-title-2 text-fg">Klíšťata a úrazy</h2>
          {/* MJ-2, N-W2: maps side by side above the list < 640; from 640 a 320 column (two 150 figures) left of the list. */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="grid shrink-0 grid-cols-2 gap-3 sm:w-80 sm:gap-5">
              <BodyFigure view="front" entries={mapped} />
              <BodyFigure view="back" entries={mapped} />
            </div>
            <ol className="flex flex-1 flex-col gap-3">
              {mapped.map((entry) => (
                <li key={entry.number} className="report-entry flex gap-3">
                  <span
                    aria-hidden
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-inverse text-footnote font-bold text-fg-inverse"
                  >
                    {entry.number}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-body font-semibold text-fg">
                      <span className="sr-only">{entry.number}. </span>
                      {KIND_LABEL[entry.kind]} · {entry.bodyPoint ? regionLabel(entry.bodyPoint.region) : ''}
                    </span>
                    <span className="text-footnote text-fg-secondary">{dateTimeOf(entry.occurredAt)}</span>
                    <span className="text-body text-fg">{entry.summary}</span>
                    {entry.details ? (
                      <span className="text-body text-fg-secondary">{entry.details}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {report.medications.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-title-2 text-fg">Léky</h2>
          <table className="w-full text-left text-body">
            <thead className="text-footnote text-fg-secondary">
              <tr>
                <th scope="col" className="py-1 pr-3 font-semibold">
                  Lék
                </th>
                <th scope="col" className="py-1 pr-3 font-semibold">
                  Dávka
                </th>
                <th scope="col" className="py-1 font-semibold">
                  Podání
                </th>
              </tr>
            </thead>
            <tbody>
              {report.medications.map((med) => (
                <tr
                  key={`${med.drugName}-${med.doseText}`}
                  className="report-entry border-t border-border-subtle"
                >
                  <td className="py-2 pr-3 text-fg">{med.drugName}</td>
                  <td className="py-2 pr-3 text-fg">
                    {med.doseText}
                    {med.asNeeded ? ' (podle potřeby)' : ''}
                  </td>
                  <td className="py-2 text-fg tabular-nums">{dosesLine(med)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {other.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-title-2 text-fg">Další záznamy</h2>
          <ul className="flex flex-col gap-3">
            {other.map((entry) => (
              <li key={`${entry.occurredAt}-${entry.summary}`} className="report-entry flex flex-col">
                <span className="text-body font-semibold text-fg">{KIND_LABEL[entry.kind] ?? 'Záznam'}</span>
                <span className="text-footnote text-fg-secondary">{dateTimeOf(entry.occurredAt)}</span>
                <span className="text-body text-fg">{entry.summary}</span>
                {entry.details ? <span className="text-body text-fg-secondary">{entry.details}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-footnote text-fg-secondary">
        Zpráva je zveřejněná od {czechDate(report.publishedAt.slice(0, 10))}. Zdravotní záznamy tábora se
        podle zákona po 6 měsících smažou, i s touto zprávou. Pokud ji chcete mít, vytiskněte si ji.
      </p>
    </article>
  );
}
