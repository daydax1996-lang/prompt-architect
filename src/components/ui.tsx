import React from 'react';

/** Small presentational primitives shared by the screens. */

export function Spinner({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Badge({ children, tone = 'default' }: { children: React.ReactNode; tone?: 'default' | 'accent' | 'ok' | 'warn' | 'danger' }) {
  const toneClass =
    tone === 'accent' ? 'chip chip-accent'
    : tone === 'ok' ? 'chip'
    : tone === 'warn' ? 'chip'
    : tone === 'danger' ? 'chip'
    : 'chip';
  const style: React.CSSProperties | undefined =
    tone === 'ok' ? { color: 'var(--ok)', borderColor: 'var(--ok)' }
    : tone === 'warn' ? { color: 'var(--warn)', borderColor: 'var(--warn)' }
    : tone === 'danger' ? { color: 'var(--danger)', borderColor: 'var(--danger)' }
    : undefined;
  return <span className={toneClass} style={style}>{children}</span>;
}

export function Alert({ tone = 'danger', children }: { tone?: 'danger' | 'warn' | 'info'; children: React.ReactNode }) {
  const color = tone === 'danger' ? 'var(--danger)' : tone === 'warn' ? 'var(--warn)' : 'var(--accent)';
  return (
    <div role="alert" className="px-3 py-2.5 text-sm leading-snug" style={{ border: `1px solid ${color}`, borderRadius: 'var(--radius-md)', color }}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 className="field-label">{children}</h3>
      {aside}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-5 w-9 shrink-0 items-center transition-colors"
      style={{
        borderRadius: 999,
        background: checked ? 'var(--accent)' : 'var(--border-strong)',
      }}
    >
      <span
        className="inline-block h-3.5 w-3.5 bg-white transition-transform"
        style={{ borderRadius: 999, transform: checked ? 'translateX(18px)' : 'translateX(3px)' }}
      />
    </button>
  );
}
