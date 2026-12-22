import type { Env } from './otp-provider.ts';

export const cors = (env: Env, request: Request): Record<string, string> => {
  const allowed = (env('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim());
  const origin = request.headers.get('origin') ?? '';
  return {
    ...(allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
};
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

/** O proxy do Supabase acrescenta o endereço real à esquerda de x-forwarded-for. */
export const clientIp = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
