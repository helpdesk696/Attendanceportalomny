import type { SiteRecord } from '../types/attendance';

export interface SiteColorVariant {
  id: string;
  label: string;
  dot: string;
  bar: string;
  softBg: string;
  softText: string;
  softBorder: string;
  rowTint: string;
  ring: string;
  hex: string;
}

const SITE_PALETTE: SiteColorVariant[] = [
  {
    id: 'emerald',
    label: 'Forest',
    dot: 'bg-emerald-600',
    bar: 'bg-emerald-700',
    softBg: 'bg-emerald-50/90',
    softText: 'text-emerald-800',
    softBorder: 'border-emerald-200/90',
    rowTint: 'bg-emerald-50/40',
    ring: 'ring-emerald-600/25',
    hex: '#047857',
  },
  {
    id: 'sapphire',
    label: 'Sapphire',
    dot: 'bg-blue-600',
    bar: 'bg-blue-700',
    softBg: 'bg-blue-50/90',
    softText: 'text-blue-800',
    softBorder: 'border-blue-200/90',
    rowTint: 'bg-blue-50/40',
    ring: 'ring-blue-600/25',
    hex: '#1d4ed8',
  },
  {
    id: 'amber',
    label: 'Ochre',
    dot: 'bg-amber-600',
    bar: 'bg-amber-600',
    softBg: 'bg-amber-50/95',
    softText: 'text-amber-900',
    softBorder: 'border-amber-200/90',
    rowTint: 'bg-amber-50/45',
    ring: 'ring-amber-600/25',
    hex: '#b45309',
  },
  {
    id: 'slate',
    label: 'Graphite',
    dot: 'bg-slate-600',
    bar: 'bg-slate-700',
    softBg: 'bg-slate-100/90',
    softText: 'text-slate-800',
    softBorder: 'border-slate-300/80',
    rowTint: 'bg-slate-100/55',
    ring: 'ring-slate-600/25',
    hex: '#334155',
  },
  {
    id: 'violet',
    label: 'Plum',
    dot: 'bg-violet-600',
    bar: 'bg-violet-700',
    softBg: 'bg-violet-50/90',
    softText: 'text-violet-800',
    softBorder: 'border-violet-200/90',
    rowTint: 'bg-violet-50/40',
    ring: 'ring-violet-600/25',
    hex: '#6d28d9',
  },
  {
    id: 'teal',
    label: 'Teal',
    dot: 'bg-teal-600',
    bar: 'bg-teal-700',
    softBg: 'bg-teal-50/90',
    softText: 'text-teal-800',
    softBorder: 'border-teal-200/90',
    rowTint: 'bg-teal-50/40',
    ring: 'ring-teal-600/25',
    hex: '#0f766e',
  },
  {
    id: 'rose',
    label: 'Burgundy',
    dot: 'bg-rose-600',
    bar: 'bg-rose-700',
    softBg: 'bg-rose-50/90',
    softText: 'text-rose-800',
    softBorder: 'border-rose-200/90',
    rowTint: 'bg-rose-50/40',
    ring: 'ring-rose-600/25',
    hex: '#be123c',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    dot: 'bg-indigo-600',
    bar: 'bg-indigo-700',
    softBg: 'bg-indigo-50/90',
    softText: 'text-indigo-800',
    softBorder: 'border-indigo-200/90',
    rowTint: 'bg-indigo-50/40',
    ring: 'ring-indigo-600/25',
    hex: '#4338ca',
  },
];

const NEUTRAL_VARIANT: SiteColorVariant = {
  id: 'neutral',
  label: 'Neutral',
  dot: 'bg-zinc-400',
  bar: 'bg-zinc-400',
  softBg: 'bg-zinc-100',
  softText: 'text-zinc-700',
  softBorder: 'border-zinc-200',
  rowTint: 'bg-zinc-50',
  ring: 'ring-zinc-400/25',
  hex: '#52525b',
};

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Deterministic, architectural color variant assigned to each site.
 * Keeps Omnypark's four core sites visually distinct across Admin & HR views
 * and smoothly assigns palette colors to any newly added sites.
 */
export function getSiteColor(
  siteOrName?: Pick<SiteRecord, 'slug' | 'name' | 'id'> | string | null
): SiteColorVariant {
  if (!siteOrName) return NEUTRAL_VARIANT;

  const key =
    typeof siteOrName === 'string'
      ? siteOrName.trim().toLowerCase()
      : `${siteOrName.slug} ${siteOrName.name}`.trim().toLowerCase();

  if (!key || key === '__off__' || key === 'weekly off') {
    return NEUTRAL_VARIANT;
  }

  if (key.includes('souq') || key.includes('dip')) return SITE_PALETTE[0]; // Forest Emerald
  if (key.includes('emaar') || key.includes('avigna')) return SITE_PALETTE[1]; // Sapphire
  if (key.includes('first') || key.includes('avenue') || key.includes('mall')) {
    return SITE_PALETTE[2]; // Ochre
  }
  if (key.includes('office') || key.includes('omnypark') || key.includes('hq')) {
    return SITE_PALETTE[3]; // Graphite Slate
  }

  const fallbackPool = SITE_PALETTE.slice(4);
  return fallbackPool[hashString(key) % fallbackPool.length];
}

/**
 * Preferred display order for site cards/tabs across Admin & HR dashboards:
 * 1. Omnypark Office
 * 2. Emaar Avigna
 * 3. Remaining sites alphabetically (Weekly off always last when present).
 */
export function getSiteOrderRank(
  siteOrName?: Pick<SiteRecord, 'slug' | 'name' | 'id'> | string | null
): number {
  if (!siteOrName) return 999;
  const key =
    typeof siteOrName === 'string'
      ? siteOrName.trim().toLowerCase()
      : `${siteOrName.slug} ${siteOrName.name}`.trim().toLowerCase();

  if (!key || key === '__off__' || key === 'weekly off') return 1000;
  if (key.includes('omnypark') || key.includes('office') || key.includes('hq')) return 0;
  if (key.includes('emaar') || key.includes('avigna')) return 1;
  return 10;
}

export function sortSitesByDisplayOrder<
  T extends Pick<SiteRecord, 'slug' | 'name' | 'id'>,
>(sites: T[]): T[] {
  return [...sites].sort((a, b) => {
    const rankDiff = getSiteOrderRank(a) - getSiteOrderRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.name.localeCompare(b.name);
  });
}
