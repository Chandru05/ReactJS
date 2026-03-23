import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Lazy factory to avoid throwing during module evaluation if env vars are absent in dev.
let _admin: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error('Missing env NEXT_PUBLIC_SUPABASE_URL');
  if (!serviceKey) throw new Error('Missing env SUPABASE_SERVICE_ROLE_KEY (server-side only)');
  _admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  return _admin;
}
