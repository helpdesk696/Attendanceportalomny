import { getSiteColor } from '../../lib/siteColors';
import type { SiteRecord } from '../../types/attendance';

interface SiteBadgeProps {
  site?: Pick<SiteRecord, 'id' | 'slug' | 'name'> | null;
  name?: string;
  compact?: boolean;
}

export function SiteBadge({ site, name, compact = false }: SiteBadgeProps) {
  const displayName = site?.name ?? name ?? '—';
  if (!site && (!name || name === '—' || name.toLowerCase() === 'weekly off')) {
    return <span className="text-zinc-400">{displayName}</span>;
  }

  const color = getSiteColor(site ?? displayName);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap ${color.softBg} ${color.softText} ${color.softBorder} ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${color.dot}`}
      />
      <span>{displayName}</span>
    </span>
  );
}
