import React from 'react';
import { ShieldCheck, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { complianceBadges, type ComplianceTone } from '../lib/compliance';

const COLORS: Record<ComplianceTone, { fg: string; bg: string; border: string; icon: React.ComponentType<{ className?: string }> }> = {
  good: { fg: 'var(--ok)', bg: 'transparent', border: 'var(--ok)', icon: ShieldCheck },
  warn: { fg: 'var(--warn)', bg: 'transparent', border: 'var(--warn)', icon: ShieldAlert },
  bad: { fg: 'var(--danger)', bg: 'transparent', border: 'var(--danger)', icon: ShieldAlert },
  neutral: { fg: 'var(--text-muted)', bg: 'transparent', border: 'var(--border-strong)', icon: ShieldQuestion },
};

/** Coloured compliance badges (RGPD / résidence UE / entraînement / AI Act) for a model id. */
export function ComplianceBadges({ modelId, compact = false }: { modelId: string; compact?: boolean }) {
  const badges = complianceBadges(modelId);
  return (
    <div className="flex flex-wrap gap-1">
      {badges.map(b => {
        const c = COLORS[b.tone];
        const Icon = c.icon;
        return (
          <span
            key={b.label}
            title={b.title}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ color: c.fg, border: `1px solid ${c.border}`, borderRadius: 'var(--radius-sm)', background: c.bg }}
          >
            <Icon className="w-3 h-3" />
            {compact ? b.label.split(' ')[0] : b.label}
          </span>
        );
      })}
    </div>
  );
}
