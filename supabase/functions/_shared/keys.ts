import type { Env } from './otp-provider.ts';

/** Usa as chaves novas do Supabase (sb_secret / sb_publishable) e aceita as antigas como alternativa. */
export function apiKey(env: Env, kind: 'secret' | 'publishable'): string {
  const modern = env(kind === 'secret' ? 'SUPABASE_SECRET_KEYS' : 'SUPABASE_PUBLISHABLE_KEYS');
  const value = modern ? (JSON.parse(modern) as { default?: string }).default : undefined;
  const key = value ?? env(kind === 'secret' ? 'SUPABASE_SERVICE_ROLE_KEY' : 'SUPABASE_ANON_KEY');
  if (!key) throw new Error(`Chave ${kind} do Supabase ausente.`);
  return key;
}
