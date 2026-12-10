import { DemoPanel } from '../features/landing/DemoPanel.tsx';
import {
  APK_RELEASE_URL,
  APK_SHA256,
  APK_SIZE,
  APK_URL,
  DEMO_ANCHOR,
  REPO_URL,
  adrUrl,
} from '../features/landing/links.ts';
import { Wordmark } from '../ui/icon.tsx';
import { SiteFooter } from '../ui/site.tsx';

const MOMENTS = [
  {
    time: '07:30',
    title: 'Ranní kolo léků',
    text: 'Připomínka přijde i v lese. Přejetím doprava je dávka zapsaná, s vibrací a bez dalšího klepání.',
  },
  {
    time: '14:20',
    title: 'Odřené koleno',
    text: 'Úraz, nemoc nebo poznámka nanejvýš na tři klepnutí. Opravy jsou nové záznamy, nic se nemaže.',
  },
  {
    time: '18:10',
    title: 'Klíště',
    text: 'Podržte prst na mapě těla. Kontroly za 3 a 14 dní se naplánují samy, ty po táboře půjdou rodičům.',
  },
  {
    time: '21:00',
    title: 'Večer v dosahu',
    text: 'Telefony zdravotníka a vedoucích se srovnají, jakmile chytí signál. Dvojí dávku aplikace neskryje.',
  },
] as const;

const FACTS = [
  {
    title: 'Offline jako výchozí stav',
    text: 'Fronta změn v telefonu, uspořádaný log změn na serveru, záznamy jen přibývají.',
    label: 'ADR-0008',
    href: adrUrl('0008-offline-sync-protocol.md'),
  },
  {
    title: 'Připomínky v režimu letadlo',
    text: 'Plánuje je telefon na 48 hodin dopředu, bez sítě a bez jmen na zamčené obrazovce.',
    label: 'ADR-0009',
    href: adrUrl('0009-notifications-local-and-push.md'),
  },
  {
    title: 'Data chráněná v telefonu',
    text: 'Zámek aplikace, skrytý náhled v přepínači aplikací, šifrovaná databáze na Androidu.',
    label: 'ADR-0012',
    href: adrUrl('0012-on-device-data-protection.md'),
  },
  {
    title: 'Smazání po 6 měsících',
    text: 'Server smaže tábor i soubory, jak ukládá zákon; telefon dřív.',
    label: 'US-21',
    href: `${REPO_URL}/blob/main/docs/01-brief.md`,
  },
] as const;

const link = 'text-accent-fg underline underline-offset-2 hover:no-underline';

/** 04 § B4 — landing and the web-only demo (US-24). */
export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-page flex-col px-6 lg:px-12">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <Wordmark large />
        <nav aria-label="Hlavní" className="flex flex-wrap gap-x-4 gap-y-1 text-footnote">
          <a className={link} href="#den">
            Jak to funguje
          </a>
          <a className={link} href="#rodice">
            Pro rodiče
          </a>
          <a className={link} href="#pod-kapotou">
            Pod kapotou
          </a>
          <a className={link} href="/privacy">
            Soukromí
          </a>
          <a className={link} href={REPO_URL}>
            GitHub
          </a>
        </nav>
      </header>

      <main className="flex flex-col gap-16 pb-16">
        <section className="flex flex-col gap-5 pt-8 lg:w-7/12">
          <p className="text-footnote font-semibold text-fg-secondary">Pro zdravotníky dětských táborů</p>
          <h1 className="text-hero text-fg">Zdravotnický deník, který funguje i bez signálu.</h1>
          <p className="max-w-(--zd-measure) text-lead text-fg-secondary">
            Léky na čas s připomínkou v režimu letadlo, klíšťata na mapě těla, prohlášení od rodičů v jedné
            schránce a zpráva pro každou rodinu po táboře.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a
              href={APK_URL}
              className="inline-flex min-h-14 items-center justify-center whitespace-nowrap rounded-md bg-accent px-5 text-body font-semibold text-fg-on-accent hover:bg-accent-hover"
            >
              Stáhnout pro Android
            </a>
            <a
              href={`#${DEMO_ANCHOR}`}
              className="inline-flex min-h-14 items-center justify-center whitespace-nowrap rounded-md border-(length:--zd-border-control) border-border-strong px-5 text-body font-semibold text-fg hover:bg-control-hover"
            >
              Vyzkoušet formulář rodiče
            </a>
          </div>
          <p className="text-footnote text-fg-secondary">
            APK pro Android, {APK_SIZE}. Před instalací povolte prohlížeči „Instalace neznámých aplikací“.
            Otisk SHA-256 je v{' '}
            <a className="underline" href={APK_RELEASE_URL}>
              poznámkách k vydání
            </a>
            : <span className="break-all font-mono">{APK_SHA256}</span>. iPhone: aplikace běží jen v Expo Go.
            Ukázkový projekt — všechna data jsou smyšlená.
          </p>
        </section>

        <section lang="en" aria-labelledby="en-h" className="border-y border-border-subtle py-6">
          <div className="grid gap-3 md:grid-cols-12">
            <h2 id="en-h" className="text-title-3 text-fg md:col-span-3">
              In English
            </h2>
            <div className="flex flex-col gap-3 md:col-span-7">
              <p className="text-body text-fg">
                Zdravka is an offline-first health diary for the medic of a Czech children&apos;s camp:
                medication rounds with reminders that work in airplane mode, ticks on a body map,
                parents&apos; questionnaires and declarations in one inbox, and a health report for every
                family after the camp.
              </p>
              <ul className="flex flex-col">
                <li>
                  <a className={`${link} flex min-h-12 items-center`} href={APK_URL}>
                    Install the Android APK
                  </a>
                </li>
                <li>
                  <a className={`${link} flex min-h-12 items-center`} href={`#${DEMO_ANCHOR}`}>
                    Try the parent form in this browser — nothing to install
                  </a>
                </li>
              </ul>
              <p className="text-footnote text-fg-secondary">
                Android APK, {APK_SIZE}; allow your browser to install unknown apps. SHA-256 in the{' '}
                <a className="underline" href={APK_RELEASE_URL}>
                  release notes
                </a>
                . On iPhone the app runs in Expo Go only.
              </p>
              <p className="text-footnote text-fg-secondary">
                A portfolio project. Demo data · not legal or medical advice.
              </p>
            </div>
          </div>
        </section>

        <section id="den" className="flex flex-col gap-4">
          <h2 className="text-title-1 text-fg">Jeden den na táboře</h2>
          <p className="max-w-(--zd-measure) text-body text-fg-secondary">
            Zákon 258/2000 Sb. chce po zdravotníkovi deník, prohlášení rodičů a informace pro rodiče o každém
            zdravotním problému. Zdravka to dělá cestou.
          </p>
          <ol className="grid gap-6 border-t-2 border-fg pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {MOMENTS.map((moment) => (
              <li key={moment.time} className="flex flex-col gap-1">
                <time className="text-title-3 text-accent-fg tabular-nums">{moment.time}</time>
                <h3 className="text-body font-semibold text-fg">{moment.title}</h3>
                <p className="text-body text-fg-secondary">{moment.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="rodice" className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <h2 className="text-title-1 text-fg">Rodiče nic neinstalují</h2>
            <p className="text-body text-fg-secondary">
              Dostanou odkaz. Vyplní zdravotní dotazník, vyfotí posudek a v den odjezdu se podepíšou prstem —
              na zastávce, jednou rukou, i na pomalém připojení.
            </p>
            <ol className="list-decimal pl-5 text-body text-fg">
              <li>Formulář si pamatuje rozepsané odpovědi.</li>
              <li>Prohlášení jde podepsat jen den před odjezdem nebo v den odjezdu.</li>
              <li>Po táboře na stejném odkazu najdou zprávu o svém dítěti.</li>
            </ol>
          </div>
          <DemoPanel />
        </section>

        <section id="pod-kapotou" className="flex flex-col gap-4">
          <h2 className="text-title-1 text-fg">Pod kapotou</h2>
          <p className="text-body text-fg-secondary">
            Pro ty, kdo čtou kód. Každé rozhodnutí má v repozitáři svůj záznam (ADR).
          </p>
          <ul className="grid gap-4 sm:grid-cols-2">
            {FACTS.map((fact) => (
              <li key={fact.label} className="flex flex-col gap-1 rounded-md border border-border-subtle p-4">
                <span className="text-body font-semibold text-fg">{fact.title}</span>
                <span className="text-body text-fg-secondary">{fact.text}</span>
                <a className={link} href={fact.href}>
                  {fact.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
