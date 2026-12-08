/**
 * Placeholder landing (M0). The designed landing (docs/design/04-screens.md
 * § B4) replaces it in M7.2.
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col justify-center gap-6 px-5 py-12">
      <p className="text-footnote text-fg-secondary">Zdravka</p>
      <h1 className="text-display text-fg">Zdravotnický deník, který funguje i bez signálu.</h1>
      <p className="max-w-(--zd-measure) text-lead text-fg-secondary">
        Léky na čas s připomínkou v režimu letadlo, klíšťata na mapě těla, prohlášení od rodičů v jedné
        schránce a zpráva pro každou rodinu po táboře.
      </p>
      <section lang="en" className="border-y border-border-subtle py-4 text-fg-secondary">
        <h2 className="text-title-3 text-fg">In English</h2>
        <p className="max-w-(--zd-measure)">
          Zdravka is an offline-first health diary for the medic of a Czech children&apos;s camp. This page is
          a placeholder while the app is being built. A portfolio project — demo data, not legal or medical
          advice.
        </p>
      </section>
      <p className="rounded-sm bg-info-subtle px-3 py-2 text-footnote text-info-fg">
        Ukázková data · nejde o právní ani zdravotní radu
      </p>
    </main>
  );
}
