import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, Sparkles } from 'lucide-react';
import type { Domain } from '../lib/domain';
import { DOMAIN_LABELS } from '../lib/domain';

const ORDER: Domain[] = ['app', 'website', 'music', 'image', 'video', 'text', 'audio'];

interface Props {
  selected: Domain[];
  onChange: (next: Domain[]) => void;
  autoDetected?: Domain[];   // suggestion from the typed task
  t: (k: string, vars?: Record<string, string | number>) => string;
}

/** Dropdown "Type de besoin" — multi-select, with auto-detection hint. */
export function DomainSelect({ selected, onChange, autoDetected, t }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = (d: Domain) => {
    onChange(selected.includes(d) ? selected.filter(x => x !== d) : [...selected, d]);
  };

  const primary = selected[0];
  const summary = selected.length === 0
    ? t('domain.none')
    : selected.length === 1
      ? t(`domain.name.${selected[0]}`)
      : `${t(`domain.name.${primary}`)} +${selected.length - 1}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="field-label">{t('domain.label')}</label>
        {autoDetected && autoDetected.length > 0 && selected.length === 0 && (
          <button
            onClick={() => onChange(autoDetected)}
            className="btn-ghost"
            style={{ color: 'var(--accent)' }}
            title={t('domain.autoHint')}
          >
            <Sparkles className="w-3 h-3" /> {t('domain.auto')} : {autoDetected.map(d => t(`domain.name.${d}`)).join(' + ')}
          </button>
        )}
      </div>

      <div ref={ref} className="relative">
        <button
          onClick={() => setOpen(v => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm text-left"
          style={{ background: 'var(--bg-sunken)', border: `1px solid ${selected.length ? 'var(--accent)' : 'var(--border-strong)'}`, borderRadius: 'var(--radius-md)', color: selected.length ? 'var(--text)' : 'var(--text-faint)' }}
        >
          <span className="truncate">{summary}</span>
          <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <ul
            role="listbox"
            aria-multiselectable="true"
            className="absolute left-0 right-0 mt-1 z-30 p-1.5 max-h-72 overflow-y-auto scroll-thin"
            style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }}
          >
            {ORDER.map(d => {
              const on = selected.includes(d);
              const suggested = (autoDetected ?? []).includes(d);
              return (
                <li key={d}>
                  <button
                    role="option"
                    aria-selected={on}
                    onClick={() => toggle(d)}
                    className="w-full flex items-start gap-2 px-2.5 py-2 text-left text-sm rounded"
                    style={{ background: on ? 'var(--accent-soft)' : 'transparent', color: on ? 'var(--accent)' : 'var(--text)' }}
                  >
                    <span
                      className="w-4 h-4 mt-0.5 flex items-center justify-center shrink-0"
                      style={{ border: `1px solid ${on ? 'var(--accent)' : 'var(--border-strong)'}`, borderRadius: 3, background: on ? 'var(--accent)' : 'transparent' }}
                    >
                      {on && <Check className="w-3 h-3 text-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t(`domain.name.${d}`)}</span>
                      <span className="block text-[11px]" style={{ color: 'var(--text-faint)' }}>{t(`domain.desc.${d}`)}</span>
                    </span>
                    {suggested && !on && <span className="chip chip-accent shrink-0 mt-0.5">{t('domain.suggested')}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{t('domain.hint')}</p>
    </div>
  );
}
