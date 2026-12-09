'use client';

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  RefObject,
  TextareaHTMLAttributes,
} from 'react';
import { Icon, type IconName } from './icon.tsx';
import { plural } from './plural.ts';

/** Web form primitives per 03-components.md (buttons, text field, checkbox, callout, demo notice). */

const BUTTON = {
  primary: 'bg-accent text-fg-on-accent hover:bg-accent-hover',
  secondary: 'bg-control text-fg hover:bg-control-hover active:bg-control-pressed',
  outline: 'border-(length:--zd-border-control) border-border-strong text-fg hover:bg-control-hover',
  ghost: 'text-accent-fg hover:bg-control-hover',
} as const;

/** A ghost button has no container, also when disabled (mi-W10). */
const DISABLED = {
  primary: 'disabled:bg-control disabled:text-fg-disabled',
  secondary: 'disabled:bg-control disabled:text-fg-disabled',
  outline: 'disabled:bg-control disabled:text-fg-disabled',
  ghost: 'disabled:bg-transparent disabled:text-fg-disabled',
} as const;

export function Button({
  variant = 'primary',
  size = 'md',
  busy = false,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON;
  size?: 'lg' | 'md' | 'sm';
  busy?: boolean;
}) {
  const height = size === 'lg' ? 'min-h-14' : size === 'md' ? 'min-h-12' : 'min-h-10';
  return (
    <button
      type="button"
      aria-busy={busy || undefined}
      className={`${BUTTON[variant]} ${height} inline-flex items-center justify-center gap-2 rounded-md px-4 text-body font-semibold ${DISABLED[variant]} ${className}`}
      {...props}
    >
      {busy ? (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}

const describedBy = (id: string, helper?: string, error?: string) =>
  [error ? `${id}-error` : null, helper && !error ? `${id}-helper` : null].filter(Boolean).join(' ') ||
  undefined;

function FieldShell({
  id,
  label,
  helper,
  error,
  children,
}: {
  id: string;
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body font-semibold text-fg">
        {label}
      </label>
      {children}
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : helper ? (
        <p id={`${id}-helper`} className="text-footnote text-fg-secondary">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

/** The one inline error line of every field and group (03 § Text field, mi-W11). */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-footnote font-semibold text-danger-fg">
      <Icon name="circle-alert" className="mt-0.5" />
      <span>{children}</span>
    </p>
  );
}

/** Field boundary: 1.5 px control border; an invalid field gets 2 px danger (03 § Text field). */
export const fieldBorder = (invalid: boolean) =>
  invalid ? 'border-2 border-danger' : 'border-(length:--zd-border-control) border-border-strong';

const FIELD =
  'w-full rounded-md bg-raised px-3 text-body text-fg focus:outline-2 focus:-outline-offset-2 focus:outline-focus';

export function TextField({
  id,
  label,
  helper,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
}) {
  return (
    <FieldShell id={id} label={label} helper={helper} error={error}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, helper, error)}
        className={`${FIELD} min-h-14 ${fieldBorder(Boolean(error))}`}
        {...props}
      />
    </FieldShell>
  );
}

export function TextArea({
  id,
  label,
  helper,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  id: string;
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
}) {
  return (
    <FieldShell id={id} label={label} helper={helper} error={error}>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, helper, error)}
        className={`${FIELD} field-sizing-content max-h-[calc(8lh+1.5rem)] min-h-[calc(3lh+1.5rem)] py-3 ${fieldBorder(Boolean(error))}`}
        {...props}
      />
    </FieldShell>
  );
}

export function Checkbox({
  id,
  label,
  checked,
  onChange,
  invalid = false,
}: {
  id: string;
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  invalid?: boolean;
}) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.checked)}
        className={`mt-0.5 size-6 shrink-0 accent-accent ${invalid ? 'outline-2 outline-danger' : ''}`}
      />
      <span className="text-body text-fg">{label}</span>
    </label>
  );
}

type Tone = 'info' | 'warning' | 'danger' | 'success';
const CALLOUT_ICON: Record<Tone, IconName> = {
  info: 'info',
  warning: 'circle-alert',
  danger: 'circle-alert',
  success: 'check',
};
const CALLOUT: Record<Tone, string> = {
  info: 'bg-info-subtle text-info-fg border-info-border',
  warning: 'bg-warning-subtle text-warning-fg border-warning-border',
  danger: 'bg-danger-subtle text-danger-fg border-danger-border',
  success: 'bg-success-subtle text-success-fg border-success-border',
};

export function Callout({
  tone,
  children,
  role,
}: {
  tone: Tone;
  children: ReactNode;
  role?: 'alert' | 'status';
}) {
  return (
    <div role={role} className={`flex gap-2 rounded-md border px-4 py-3 text-body ${CALLOUT[tone]}`}>
      <Icon name={CALLOUT_ICON[tone]} size={20} className="mt-0.5" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** One text everywhere (03 § Demo notice). */
export const DEMO_NOTICE = 'Ukázková data · nejde o právní ani zdravotní radu';

export function DemoNotice() {
  return (
    <p className="flex items-start gap-2 rounded-sm bg-info-subtle px-3 py-2 text-footnote text-info-fg">
      <Icon name="info" className="mt-0.5" />
      {DEMO_NOTICE}
    </p>
  );
}

/** Error summary at the top of a step; focus moves here on a blocked submit (03 § Text field). */
export function ErrorSummary({
  errors,
  ref,
}: {
  errors: Record<string, string>;
  ref: RefObject<HTMLDivElement | null>;
}) {
  const entries = Object.entries(errors);
  if (entries.length === 0) return null;
  const title =
    entries.length === 1
      ? 'Zkontrolujte jeden údaj'
      : `Zkontrolujte ${entries.length} ${plural(entries.length, { one: 'údaj', few: 'údaje', other: 'údajů' })}`;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="rounded-md border border-danger-border bg-danger-subtle px-4 py-3"
    >
      <h2 className="text-title-3 text-danger-fg">{title}</h2>
      <ul className="mt-1 list-disc pl-5">
        {entries.map(([field, message]) => (
          <li key={field}>
            <a href={`#${field}`} className="text-danger-fg underline">
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A page that cannot go on (03 § Error states: the empty-state layout): icon,
 * the sentence as the H1, the next step, and *Zkusit znovu* where it helps.
 */
export function ErrorState({
  icon = 'circle-alert',
  title,
  children,
  onRetry,
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
  onRetry?: (() => void) | undefined;
}) {
  return (
    <section className="flex flex-col items-start gap-3 pt-4">
      {/* N-W4: error states use the secondary ink (03 § Error states); empty states keep the accent. */}
      <Icon name={icon} size={32} className="text-fg-secondary" />
      <h1 className="text-title-1 text-fg">{title}</h1>
      <p className="text-body text-fg-secondary">{children}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Zkusit znovu
        </Button>
      ) : null}
    </section>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="h-5 rounded-sm bg-subtle motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
