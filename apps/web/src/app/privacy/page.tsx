import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DemoNotice } from '../../ui/form.tsx';
import { Wordmark } from '../../ui/icon.tsx';
import { SiteFooter } from '../../ui/site.tsx';

export const metadata: Metadata = { title: 'Zásady ochrany soukromí — Zdravka' };

/** Kept in sync with docs/store/privacy-policy.md (the source text for the store forms). */
const UPDATED = '9. 12. 2026';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-title-2 text-fg">{title}</h2>
      {children}
    </section>
  );
}

const p = 'text-body text-fg';
const list = 'list-disc pl-5 text-body text-fg';

/** 04 § B5 — plain document in the 720 column. */
export default function PrivacyPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-report flex-col px-6">
      <header className="py-4">
        <Wordmark href="/" large />
      </header>
      <main className="flex flex-1 flex-col gap-6 pt-4 pb-10">
        <div className="flex flex-col gap-2">
          <DemoNotice />
          <h1 className="text-title-1 text-fg">Zásady ochrany soukromí</h1>
          <p className="text-footnote text-fg-secondary">Naposledy upraveno {UPDATED}</p>
        </div>

        <Section title="Jaká data">
          <ul className={list}>
            <li>
              Zdravotník a vedoucí: jméno, které si sami zadají. Žádný e-mail, telefon ani heslo — účet patří
              telefonu.
            </li>
            <li>
              Děti: jméno, datum narození, kód zdravotní pojišťovny, alergie, léky, zdravotní deník (úrazy,
              nemoci, klíšťata), dokumenty od rodičů. Žádné rodné číslo ani číslo pojištěnce.
            </li>
            <li>Rodiče: jméno a telefon pro případ potřeby, odpovědi z dotazníku a podpis prohlášení.</li>
            <li>
              Technické: identifikátor zařízení a u Androidu token pro upozornění. IP adresy neukládáme.
            </li>
          </ul>
        </Section>

        <Section title="Kde jsou uložená">
          <p className={p}>
            Na serveru v EU: databáze Neon (Frankfurt) a soubory v úložišti Cloudflare R2 s jurisdikcí EU. V
            telefonu zdravotníka v šifrované databázi (Android). Upozornění na zamčené obrazovce nikdy
            neobsahují jména ani zdravotní údaje.
          </p>
        </Section>

        <Section title="Jak dlouho">
          <p className={p}>
            Šest měsíců od konce tábora (zákon 258/2000 Sb.), pak server smaže tábor i soubory. Telefony
            smažou data tábora 14 dní po jeho konci. Ukázkové tábory mizí po 24 hodinách (web) nebo po 7 dnech
            (aplikace).
          </p>
        </Section>

        <Section title="Kdo je vidí">
          <ul className={list}>
            <li>Zdravotník tábora: vše o dětech svého tábora.</li>
            <li>
              Vedoucí: jen to, co potřebují k podání léků a zápisu úrazu; dokumenty a došlé formuláře ne.
            </li>
            <li>Rodič: jen formulář a zprávu svého dítěte, zprávu až po zadání data narození.</li>
            <li>Nikdo jiný. Data neprodáváme, nesdílíme a nepoužíváme k reklamě ani k trénování AI.</li>
          </ul>
        </Section>

        <Section title="Vaše práva">
          <p className={p}>
            Máte právo na přístup, opravu a výmaz údajů a na podání stížnosti u Úřadu pro ochranu osobních
            údajů. Údaje dítěte opraví nebo smaže zdravotník tábora; účet v aplikaci smažete v Nastavení →
            Smazat účet.
          </p>
        </Section>

        <Section title="Kontakt">
          <p className={p}>
            Jde o ukázkový projekt do portfolia bez skutečných uživatelů. Dotazy přes stránku projektu na
            GitHubu.
          </p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
