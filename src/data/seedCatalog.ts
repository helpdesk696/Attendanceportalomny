export interface SeedSite {
  id: string;
  name: string;
  overtimeEnabled: boolean;
  radiusMeters: number;
  note: string;
  accentHex: string;
  softBgClass: string;
  textAccentClass: string;
  topBarClass: string;
  dotColorClass: string;
}

export interface SeedEmployee {
  id: string;
  fullName: string;
  username: string;
  primarySiteId: string;
  shiftLabel: string;
  weeklyOff: string;
  isReliever?: boolean;
  scheduleSummary: string;
  weeklyPattern: Array<{
    day: string;
    site: string;
    shift: string;
    isOff?: boolean;
  }>;
}

export const SEED_SITES: SeedSite[] = [
  {
    id: 'souq-extra-dip',
    name: 'Souq Extra DIP',
    overtimeEnabled: true,
    radiusMeters: 100,
    note: 'Overtime enabled above 10h (max 2h per shift)',
    accentHex: '#b45309',
    softBgClass: 'bg-amber-50',
    textAccentClass: 'text-amber-800',
    topBarClass: 'bg-amber-500',
    dotColorClass: 'bg-amber-500',
  },
  {
    id: 'emaar-avigna',
    name: 'Emaar Avigna',
    overtimeEnabled: false,
    radiusMeters: 100,
    note: 'Standard attendance rules (no overtime)',
    accentHex: '#6d28d9',
    softBgClass: 'bg-violet-50',
    textAccentClass: 'text-violet-800',
    topBarClass: 'bg-violet-600',
    dotColorClass: 'bg-violet-600',
  },
  {
    id: 'first-avenue-mall',
    name: 'First Avenue Mall',
    overtimeEnabled: false,
    radiusMeters: 100,
    note: 'Standard attendance rules (no overtime)',
    accentHex: '#047857',
    softBgClass: 'bg-emerald-50',
    textAccentClass: 'text-emerald-800',
    topBarClass: 'bg-emerald-600',
    dotColorClass: 'bg-emerald-600',
  },
  {
    id: 'omnypark-office',
    name: 'Omnypark Office',
    overtimeEnabled: false,
    radiusMeters: 100,
    note: 'No overtime · Manual entries supported for direct site visits',
    accentHex: '#18181b',
    softBgClass: 'bg-zinc-100',
    textAccentClass: 'text-zinc-900',
    topBarClass: 'bg-zinc-900',
    dotColorClass: 'bg-zinc-800',
  },
];

export function getSiteById(siteId: string): SeedSite {
  return SEED_SITES.find((s) => s.id === siteId) ?? SEED_SITES[0];
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function buildUniformPattern(site: string, shift: string, offDays: string[]) {
  return WEEKDAYS.map((day) => {
    const isOff = offDays.includes(day);
    return {
      day,
      site: isOff ? '—' : site,
      shift: isOff ? 'Weekly off' : shift,
      isOff,
    };
  });
}

export const SEED_EMPLOYEES: SeedEmployee[] = [
  {
    id: 'stewart-robles',
    fullName: 'Stewart Jan Claud Robles',
    username: 'stewart.robles',
    primarySiteId: 'souq-extra-dip',
    shiftLabel: '07:00–19:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '07:00–19:00 · Off Sat',
    weeklyPattern: buildUniformPattern('Souq Extra DIP', '07:00–19:00', ['Sat']),
  },
  {
    id: 'yeboah-enock',
    fullName: 'Yeboah Enock',
    username: 'yeboah.enock',
    primarySiteId: 'souq-extra-dip',
    shiftLabel: '19:00–07:00',
    weeklyOff: 'Friday',
    scheduleSummary: '19:00–07:00 (Night) · Off Fri',
    weeklyPattern: buildUniformPattern('Souq Extra DIP', '19:00–07:00', ['Fri']),
  },
  {
    id: 'abdul-basit',
    fullName: 'Abdul Basit',
    username: 'abdul.basit',
    primarySiteId: 'emaar-avigna',
    shiftLabel: '08:00–17:00',
    weeklyOff: 'Sunday',
    scheduleSummary: '08:00–17:00 · Off Sun',
    weeklyPattern: buildUniformPattern('Emaar Avigna', '08:00–17:00', ['Sun']),
  },
  {
    id: 'ahammed-emad',
    fullName: 'Ahammed Emad Emad E',
    username: 'ahammed.emad',
    primarySiteId: 'emaar-avigna',
    shiftLabel: '10:00–20:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '10:00–20:00 · Off Sat',
    weeklyPattern: buildUniformPattern('Emaar Avigna', '10:00–20:00', ['Sat']),
  },
  {
    id: 'zubair',
    fullName: 'Zubair',
    username: 'zubair',
    primarySiteId: 'emaar-avigna',
    shiftLabel: '08:00–17:00',
    weeklyOff: 'Sunday',
    scheduleSummary: '08:00–17:00 · Off Sun',
    weeklyPattern: buildUniformPattern('Emaar Avigna', '08:00–17:00', ['Sun']),
  },
  {
    id: 'niru-niraula',
    fullName: 'Niru Niraula',
    username: 'niru.niraula',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '07:00–17:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '07:00–17:00 · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '07:00–17:00', ['Sat']),
  },
  {
    id: 'jocel-flores',
    fullName: 'Jocel A. Flores',
    username: 'jocel.flores',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '07:00–17:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '07:00–17:00 · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '07:00–17:00', ['Sat']),
  },
  {
    id: 'may-jay-arcao',
    fullName: 'May Jay Cloma Arcao',
    username: 'mayjay.arcao',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '16:00–02:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '16:00–02:00 (Night) · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '16:00–02:00', ['Sat']),
  },
  {
    id: 'manuela-benida',
    fullName: 'Manuela Reambonanza Benida (Ella)',
    username: 'ella.benida',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '16:00–02:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '16:00–02:00 (Night) · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '16:00–02:00', ['Sat']),
  },
  {
    id: 'gabanya-timothy',
    fullName: 'Gabanya Timothy',
    username: 'gabanya.timothy',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '10:00–20:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '10:00–20:00 · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '10:00–20:00', ['Sat']),
  },
  {
    id: 'james-mufumbiro',
    fullName: 'James Mufumbiro',
    username: 'james.mufumbiro',
    primarySiteId: 'first-avenue-mall',
    shiftLabel: '20:00–07:00',
    weeklyOff: 'Saturday',
    scheduleSummary: '20:00–07:00 (Night) · Off Sat',
    weeklyPattern: buildUniformPattern('First Avenue Mall', '20:00–07:00', ['Sat']),
  },
  {
    id: 'harish-ramachandran',
    fullName: 'Harish Ramachandran',
    username: 'harish.r',
    primarySiteId: 'omnypark-office',
    shiftLabel: '07:30–16:30',
    weeklyOff: 'Sat, Sun',
    scheduleSummary: '07:30–16:30 · Off Sat, Sun',
    weeklyPattern: buildUniformPattern('Omnypark Office', '07:30–16:30', ['Sat', 'Sun']),
  },
  {
    id: 'nizamuddin',
    fullName: 'Nizamuddin',
    username: 'nizamuddin',
    primarySiteId: 'omnypark-office',
    shiftLabel: '07:30–16:30',
    weeklyOff: 'Sunday',
    scheduleSummary: '07:30–16:30 · Off Sun',
    weeklyPattern: buildUniformPattern('Omnypark Office', '07:30–16:30', ['Sun']),
  },
  {
    id: 'withanage-reliever',
    fullName: 'Withanage Gayindu Nethmika Withanage',
    username: 'withanage',
    primarySiteId: 'emaar-avigna',
    shiftLabel: 'Split reliever',
    weeklyOff: 'Sunday',
    isReliever: true,
    scheduleSummary: 'Mon–Thu Emaar · Fri–Sat Souq DIP · Off Sun',
    weeklyPattern: [
      { day: 'Mon', site: 'Emaar Avigna', shift: '12:00–22:00' },
      { day: 'Tue', site: 'Emaar Avigna', shift: '12:00–22:00' },
      { day: 'Wed', site: 'Emaar Avigna', shift: '12:00–22:00' },
      { day: 'Thu', site: 'Emaar Avigna', shift: '12:00–22:00' },
      { day: 'Fri', site: 'Souq Extra DIP', shift: '19:00–07:00' },
      { day: 'Sat', site: 'Souq Extra DIP', shift: '07:00–19:00' },
      { day: 'Sun', site: '—', shift: 'Weekly off', isOff: true },
    ],
  },
];

export function getSiteName(siteId: string): string {
  return SEED_SITES.find((s) => s.id === siteId)?.name ?? siteId;
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
