import React, { useMemo, useState } from 'react';
import { Search, ExternalLink } from 'lucide-react';
import { useApp } from '../context';
import { TOOLS, type ToolCategory, type ToolPricing } from '../lib/catalog';
import { PLATFORMS, type PlatformCategory } from '../lib/platforms';
import { PlatformCard, PLATFORM_CATEGORIES } from '../components/PlatformCard';
import { recommendPlatformsForTask } from '../lib/roadmap';
import { detectNeed } from '../lib/brief';

type PricingFilter = 'all' | ToolPricing;
type CategoryFilter = 'all' | ToolCategory;

export function ToolsScreen() {
  const { t, advice } = useApp();
  const [view, setView] = useState<'tools' | 'platforms'>('tools');
  const [query, setQuery] = useState('');
  const [pricing, setPricing] = useState<PricingFilter>('all');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [platformCat, setPlatformCat] = useState<'all' | PlatformCategory>('all');
  const [recommendedOnly, setRecommendedOnly] = useState(false);

  // Soft link with the Studio analysis: when a task exists, recommend platforms for it.
  const needKind = advice?.task ? detectNeed(advice.task).kind : null;
  const recommended = useMemo(
    () => (advice?.task ? recommendPlatformsForTask(advice.task, advice.profile ?? 'economique') : []),
    [advice?.task, advice?.profile],
  );
  const recommendedIds = useMemo(() => new Set(recommended.map(r => r.platform.id)), [recommended]);

  const categories: CategoryFilter[] = ['all', 'text', 'image', 'video', 'music', 'code', 'research', 'productivity'];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter(tool => {
      if (pricing !== 'all' && tool.pricing !== pricing) return false;
      if (category !== 'all' && tool.category !== category) return false;
      if (q && !`${tool.name} ${tool.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, pricing, category]);

  const pricingBadge = (p: ToolPricing) => (
    <span className="chip" style={{ color: p === 'free' ? 'var(--ok)' : p === 'paid' ? 'var(--warn)' : 'var(--accent)' }}>
      {t(`tools.${p}` as any)}
    </span>
  );

  const platformList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLATFORMS.filter(p => {
      if (platformCat !== 'all' && p.category !== platformCat) return false;
      if (recommendedOnly && recommendedIds.size > 0 && !recommendedIds.has(p.id)) return false;
      if (q && !`${p.name} ${p.summary} ${p.pricing}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, platformCat, recommendedOnly, recommendedIds]);

  return (
    <div className="space-y-5">
      {/* Task link: recommend tools for the current Studio need */}
      {advice?.task && recommended.length > 0 && (
        <div className="panel p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div className="text-sm min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              {t('tools.forNeed', { need: needKind ?? '—' })}
            </div>
            <div className="truncate" style={{ color: 'var(--text-muted)' }}>« {advice.task} »</div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {recommended.slice(0, 6).map(r => <span key={r.platform.id} className="chip chip-accent">{r.platform.name}</span>)}
            </div>
          </div>
          <button
            onClick={() => { setView('platforms'); setRecommendedOnly(true); }}
            className="btn-primary px-3 py-1.5 text-xs shrink-0"
          >
            {t('tools.showRecommended')}
          </button>
        </div>
      )}

      {/* View switch */}
      <div className="inline-flex gap-1 p-1" style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
        {(['tools', 'platforms'] as const).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className="px-4 py-1.5 text-xs font-semibold transition-colors"
            style={{
              borderRadius: 'var(--radius-sm)',
              background: view === v ? 'var(--accent)' : 'transparent',
              color: view === v ? '#fff' : 'var(--text-muted)',
            }}
          >
            {t(`tools.view.${v}`)}
          </button>
        ))}
      </div>

      {view === 'platforms' ? (
        <>
          <div className="panel p-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('platforms.searchPh')}
                aria-label={t('platforms.searchPh')}
                className="input-field pl-9"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['all', ...PLATFORM_CATEGORIES] as ('all' | PlatformCategory)[]).map(c => (
                <button
                  key={c}
                  onClick={() => setPlatformCat(c)}
                  aria-pressed={platformCat === c}
                  className="px-2.5 py-1.5 text-[11px] font-semibold"
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${platformCat === c ? 'var(--accent)' : 'var(--border-strong)'}`,
                    background: platformCat === c ? 'var(--accent-soft)' : 'transparent',
                    color: platformCat === c ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {c === 'all' ? t('tools.category.all') : t(`platforms.cat.${c}`)}
                </button>
              ))}
              {recommendedIds.size > 0 && (
                <button
                  onClick={() => setRecommendedOnly(v => !v)}
                  aria-pressed={recommendedOnly}
                  className="px-2.5 py-1.5 text-[11px] font-semibold"
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${recommendedOnly ? 'var(--accent)' : 'var(--border-strong)'}`,
                    background: recommendedOnly ? 'var(--accent)' : 'transparent',
                    color: recommendedOnly ? '#fff' : 'var(--text-muted)',
                  }}
                >
                  {t('tools.recommendedOnly')}
                </button>
              )}
            </div>
          </div>
          {platformList.length === 0 ? (
            <div className="panel p-8 text-center text-sm" style={{ color: 'var(--text-faint)' }}>{t('tools.empty')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {platformList.map(p => <PlatformCard key={p.id} platform={p} />)}
            </div>
          )}
        </>
      ) : (
        <>
      <div className="panel p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('tools.searchPh')}
            aria-label={t('tools.searchPh')}
            className="input-field pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={category}
            onChange={e => setCategory(e.target.value as CategoryFilter)}
            className="input-field w-auto py-1.5 text-xs"
            aria-label={t('tools.category.all')}
          >
            {categories.map(c => (
              <option key={c} value={c}>{c === 'all' ? t('tools.category.all') : t(`tools.category.${c}` as any)}</option>
            ))}
          </select>
          <div className="flex gap-1.5 flex-wrap">
            {(['all', 'free', 'freemium', 'paid'] as PricingFilter[]).map(p => (
              <button
                key={p}
                onClick={() => setPricing(p)}
                aria-pressed={pricing === p}
                className="px-2.5 py-1.5 text-[11px] font-semibold"
                style={{
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${pricing === p ? 'var(--accent)' : 'var(--border-strong)'}`,
                  background: pricing === p ? 'var(--accent-soft)' : 'transparent',
                  color: pricing === p ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {t(`tools.filter.${p}` as any)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel p-8 text-center text-sm" style={{ color: 'var(--text-faint)' }}>{t('tools.empty')}</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(tool => (
            <article key={tool.id} className="panel p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-tight">{tool.name}</h3>
                {pricingBadge(tool.pricing)}
              </div>
              <p className="text-sm leading-snug flex-1" style={{ color: 'var(--text-muted)' }}>{tool.description}</p>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="chip">{t(`tools.category.${tool.category}` as any)}</span>
                <a
                  href={tool.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost"
                  style={{ color: 'var(--accent)' }}
                >
                  {t('tools.visit')} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
