import { DEMO_NOTICE } from './form.tsx';

const link = 'text-accent-fg underline underline-offset-2 hover:no-underline';

/** The footer of the public pages (04 § B4 hierarchy 8, § B5): demo notice, not a medical device, privacy. */
export function SiteFooter() {
  return (
    <footer className="flex flex-col gap-1 border-t border-border-subtle py-6 text-footnote text-fg-secondary sm:flex-row sm:justify-between">
      <span>Zdravka · ukázkový projekt do portfolia. {DEMO_NOTICE}.</span>
      <span>
        Není zdravotnický prostředek ·{' '}
        <a className={link} href="/privacy">
          Zásady ochrany soukromí
        </a>
      </span>
    </footer>
  );
}
