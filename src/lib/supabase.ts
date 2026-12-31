import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/^["']|["']$/g, '');
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')
  .trim()
  .replace(/^["']|["']$/g, '');

function normalizeSupabaseUrl(value: string): string {
  if (!value || value.includes('YOUR_PROJECT_REF')) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

const supabaseUrl = normalizeSupabaseUrl(rawSupabaseUrl);
const isPlaceholderKey =
  !supabasePublishableKey || supabasePublishableKey.includes('YOUR_KEY_HERE');

export const isSupabaseConfigured = Boolean(supabaseUrl) && !isPlaceholderKey;

/**
 * Browser-side Supabase client using ONLY the public publishable key (sb_publishable_...).
 * Row Level Security protects every table. Secret keys never exist in front-end code.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
