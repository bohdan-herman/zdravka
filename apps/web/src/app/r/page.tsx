import type { Metadata } from 'next';
import { ReportApp } from '../../features/report/ReportApp.tsx';

export const metadata: Metadata = {
  title: 'Zpráva z tábora — Zdravka',
  // The token lives in the fragment; no referrer leaves the page (T-21).
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default function ReportPage() {
  return <ReportApp />;
}
