import type { Metadata } from 'next';
import Link from 'next/link';
import { Wordmark } from '../ui/icon.tsx';

export const metadata: Metadata = { title: 'Stránka nenalezena · Zdravka' };

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-page flex-col px-6 lg:px-12">
      <header className="py-4">
        <Wordmark href="/" large />
      </header>
      <main className="flex flex-col gap-4 py-12">
        <h1 className="text-title-1 text-fg">Stránka nenalezena</h1>
        <p className="text-fg-secondary">
          Odkaz je neplatný nebo neúplný.{' '}
          <Link className="text-accent-fg underline" href="/">
            Zpět na úvod
          </Link>
        </p>
      </main>
    </div>
  );
}
