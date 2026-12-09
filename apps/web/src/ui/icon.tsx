import type { ReactNode } from 'react';

/**
 * Lucide icons used on the web (02 § 8: 2 px stroke, 16/20/24/32), inlined
 * so there is no new dependency. Paths from lucide.dev, ISC licence
 * (c) Lucide Contributors.
 */
const PATHS = {
  'circle-alert': (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  'arrow-left': (
    <>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </>
  ),
  x: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  lock: (
    <>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  'wifi-off': (
    <>
      <path d="M12 20h.01" />
      <path d="M8.5 16.429a5 5 0 0 1 7 0" />
      <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
      <path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
      <path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
      <path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
      <path d="m2 2 20 20" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

const SIZE = { 16: 'size-4', 20: 'size-5', 24: 'size-6', 32: 'size-8' } as const;

/** Decorative only: the text next to it carries the meaning. */
export function Icon({
  name,
  size = 16,
  className = '',
}: {
  name: IconName;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${SIZE[size]} shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

/** The ✚ mark of the wordmark as a shape, not a font glyph (mi-W9). */
export function Wordmark({
  href,
  large = false,
  className = '',
}: {
  href?: string;
  large?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <svg
        aria-hidden
        focusable="false"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`${large ? 'size-5' : 'size-4'} shrink-0`}
      >
        <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" />
      </svg>
      Zdravka
    </>
  );
  const classes = `inline-flex items-center gap-1.5 font-bold text-accent-fg ${large ? 'text-title-3' : 'text-body'} ${className}`;
  return href ? (
    <a href={href} className={`${classes} min-h-12 hover:underline`}>
      {content}
    </a>
  ) : (
    <p className={classes}>{content}</p>
  );
}
