import React from 'react';
import type { ApiModel } from '../lib/api';
import type { Profile } from '../context';
import { recommendByPhase, complexityLabel, type Complexity, type Domain } from '../lib/phases';
import { formatMoney } from '../lib/api';

const COLORS: Record<Complexity, string> = {
  simple: 'var(--ok)',
  moyenne: 'var(--warn)',
  elevee: 'var(--danger)',
};

interface Props {
  models: ApiModel[];
  task: string;
  profile: Profile;
  currency: string;
  rate: number;
  locale: string;
  t: (k: string, vars?: Record<string, string | number>) => string;
  domains?: Domain[];
}

/** "Plan par phases" : un modèle adapté à la complexité de chaque phase. */
export function PhasePlan({ models, task, profile, currency, rate, locale, t, domains }: Props) {
  const recs = recommendByPhase(models, task, profile, domains);
  if (!recs.length) return null;
  const fmt = (usd: number) => formatMoney(usd, rate, currency, locale);

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex items-start sm:items-center justify-between gap-2 mb-1 flex-wrap">
        <h3 className="field-label">{t('phases.title')}</h3>
        <span className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('phases.subtitle')}</span>
      </div>
      <p className="text-xs mb-4" style={{ color: 'var(--text-faint)' }}>{t('phases.hint')}</p>

      <div className="space-y-2">
        {recs.map(r => (
          <div key={r.phase.id} className="card p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center gap-2 md:gap-4 min-w-0">
            <div className="flex items-center gap-2.5 md:w-64 shrink-0 min-w-0">
              <span className="chip chip-accent shrink-0">{r.phase.order}</span>
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight">{r.phase.label}</div>
                <div className="text-[11px] leading-tight mt-0.5" style={{ color: 'var(--text-faint)' }}>{r.phase.description}</div>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <span className="text-sm font-semibold">{r.model.name}</span>
                <span className="chip" style={{ color: COLORS[r.phase.complexity], borderColor: COLORS[r.phase.complexity] }}>
                  {t('phases.complexity')} {complexityLabel(r.phase.complexity)}
                </span>
                {r.model.quality?.aaIndex !== undefined && <span className="chip">AA {r.model.quality.aaIndex}</span>}
                {r.costPerTaskUsd !== undefined && <span className="text-[11px] font-mono" style={{ color: 'var(--text-faint)' }}>≈ {fmt(r.costPerTaskUsd)}/tâche</span>}
              </div>
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>{r.reason}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
