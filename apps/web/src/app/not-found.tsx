import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col justify-center gap-4 px-5 py-12">
      <h1 className="text-title-1 text-fg">Stránka nenalezena</h1>
      <p className="text-fg-secondary">
        Odkaz je neplatný nebo neúplný.{' '}
        <Link className="text-accent-fg underline" href="/">
          Zpět na úvod
        </Link>
      </p>
    </main>
  );
}
