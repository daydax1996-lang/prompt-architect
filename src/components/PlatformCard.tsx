import React from 'react';
import { ExternalLink } from 'lucide-react';
import { useApp } from '../context';
import type { Platform, PlatformCategory } from '../lib/platforms';
import { costLabel } from '../lib/platforms';

export const PLATFORM_CATEGORIES: PlatformCategory[] = ['hosting', 'backend', 'database', 'ai', 'agents', 'nocode', 'design', 'music', 'image', 'video', 'text', 'audio', 'payments', 'automation'];

/** Synthetic "spec sheet" for a platform: quality, pricing, limits, plans. */
export function PlatformCard({ platform, compact = false }: React.ComponentProps<'article'> & { platform: Platform; compact?: boolean }) {
  const { t } = useApp();
  const costColor = platform.costLevel <= 2 ? 'var(--ok)' : platform.costLevel === 3 ? 'var(--warn)' : 'var(--danger)';

  return (
    <article className="card p-4 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-semibold leading-tight">{platform.name}</h4>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{platform.summary}</p>
        </div>
        <a
          href={platform.url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost shrink-0"
          style={{ color: 'var(--accent)' }}
          title={t('platform.visit')}
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="chip" title={t('platform.quality')}>{t('platform.quality')} {platform.quality}/5</span>
        <span className="chip" style={{ color: costColor, borderColor: costColor }} title={t('platform.cost')}>{costLabel(platform.costLevel)}</span>
        {platform.freeTier
          ? <span className="chip" style={{ color: 'var(--ok)', borderColor: 'var(--ok)' }}>{t('platform.freeTier')}</span>
          : <span className="chip">{t('platform.noFreeTier')}</span>}
      </div>

      {!compact && (
        <>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="field-label inline mr-1">{t('platform.pricing')}</span>{platform.pricing}
          </div>
          <div className="flex flex-wrap gap-1">
            {platform.plans.map(p => (
              <span key={p.name} className="text-[11px] px-1.5 py-0.5" style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}>
                <b style={{ color: 'var(--text)' }}>{p.name}</b> · {p.price}
              </span>
            ))}
          </div>
          <div className="text-[11px] leading-snug" style={{ color: 'var(--text-faint)' }}>
            <span className="field-label inline mr-1">{t('platform.limits')}</span>{platform.limits}
          </div>
        </>
      )}
    </article>
  );
}
