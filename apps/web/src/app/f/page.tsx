import type { Metadata } from 'next';
import { ParentApp } from '../../features/parent-form/ParentApp.tsx';

export const metadata: Metadata = {
  title: 'Formulář pro rodiče — Zdravka',
  // The link carries its token in the fragment; the page itself never leaks it (T-21).
  referrer: 'no-referrer',
};

export default function ParentFormPage() {
  return <ParentApp />;
}
