import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible_Next } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

/**
 * Self-hosted at build time (no request to Google from the browser), with a
 * metric-adjusted fallback so the swap does not shift the layout (CLS).
 * Czech needs latin-ext. globals.css points the token family at this one.
 */
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  adjustFontFallback: true,
  variable: '--font-atkinson-next',
});

export const metadata: Metadata = {
  title: 'Zdravka — zdravotnický deník pro tábory',
  description:
    'Zdravotnický deník pro zdravotníka dětského tábora, který funguje i bez signálu. Ukázkový projekt.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme / data-contrast are set by /theme.js before React hydrates.
    <html lang="cs" className={`${atkinson.variable} zd-fonts`} suppressHydrationWarning>
      <head>
        {/* Render-blocking on purpose: the theme must be set before first paint. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body className="bg-canvas font-sans text-body text-fg antialiased">{children}</body>
    </html>
  );
}
